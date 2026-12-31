import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';

const BOOT_LINES = [
  { text: './init --club coders --campus bbit', tone: 'cmd' as const },
  { text: 'mounting /dev/curiosity ............ OK', tone: 'info' as const },
  { text: 'loading modules: dsa · web · ml · app · uiux', tone: 'info' as const },
  { text: 'compiling competitive-programming .... OK', tone: 'info' as const },
  { text: 'syncing member directory ..... 101 verified', tone: 'info' as const },
  { text: 'indexing event archive ......... 4 records', tone: 'info' as const },
  { text: 'linking project repository ... 1 live build', tone: 'info' as const },
  { text: 'establishing uplink: kolkata · IN ..... OK', tone: 'info' as const },
  { text: 'status ............................. ACTIVE', tone: 'accent' as const },
];

const TOTAL_CHARS = BOOT_LINES.reduce((acc, l) => acc + l.text.length + 1, 0);
const CHARS_PER_SEC = 1350;
const LINE_PAUSE_SEC = 0.008;
const SHUTTER_COUNT = 3;

const TONE_CLASS = {
  cmd: 'text-terminal',
  info: 'text-white/55',
  accent: 'text-violet-soft',
};

export function Preloader({
  onComplete,
  onReveal,
}: {
  /** Fired once the overlay has fully left the screen (safe to unmount). */
  onComplete: () => void;
  /**
   * Fired the moment the shutter wipe starts. The page content behind the
   * overlay is already painted at that point, so the hero reveal can run *under*
   * the wipe instead of waiting for it: same choreography, ~0.5 s less before
   * the largest contentful paint becomes visible.
   */
  onReveal?: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<'boot' | 'ready' | 'exit'>('boot');
  const [charsTyped, setCharsTyped] = useState(reduced ? TOTAL_CHARS : 0);
  const doneRef = useRef(false);
  const cbRef = useRef(onComplete);
  const revealRef = useRef(onReveal);

  useEffect(() => {
    cbRef.current = onComplete;
    revealRef.current = onReveal;
  }, [onComplete, onReveal]);

  const lineStops = useMemo(() => BOOT_LINES.map((_, i) =>
    BOOT_LINES.slice(0, i + 1).reduce((total, line) => total + line.text.length + 1, 0)), []);

  const triggerExit = useCallback(() => {
    if (!doneRef.current) {
      doneRef.current = true;
      setPhase('exit');
      revealRef.current?.();
    }
  }, []);

  useEffect(() => {
    if (reduced) {
      const id = window.setTimeout(triggerExit, 550);
      return () => window.clearTimeout(id);
    }

    let raf = 0;
    let last = performance.now();
    let pauseUntil = 0;
    let cursor = 0;

    const tick = (now: number) => {
      if (now < pauseUntil) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let next = Math.min(cursor + dt * CHARS_PER_SEC, TOTAL_CHARS);
      for (const stop of lineStops) {
        if (cursor < stop && next >= stop) {
          next = stop;
          pauseUntil = now + LINE_PAUSE_SEC * 1000;
          break;
        }
      }
      cursor = next;
      setCharsTyped(cursor);
      if (cursor >= TOTAL_CHARS) {
        window.setTimeout(() => setPhase('ready'), 120);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, triggerExit, lineStops]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const id = window.setTimeout(triggerExit, reduced ? 120 : 140);
    return () => window.clearTimeout(id);
  }, [phase, reduced, triggerExit]);

  useEffect(() => {
    if (phase !== 'exit') return;
    const id = window.setTimeout(() => cbRef.current(), reduced ? 240 : 460);
    return () => window.clearTimeout(id);
  }, [phase, reduced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') triggerExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [triggerExit]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const renderedLines = useMemo(() => {
    return BOOT_LINES.map((line, index) => {
      const start = index === 0 ? 0 : lineStops[index - 1];
      const visible = Math.max(0, Math.min(line.text.length, Math.floor(charsTyped - start)));
      return {
        ...line,
        visible,
        complete: visible >= line.text.length,
      };
    });
  }, [charsTyped, lineStops]);

  const progress = useMemo(
    () => (phase === 'boot' ? Math.min(96, Math.round((charsTyped / TOTAL_CHARS) * 96)) : 100),
    [phase, charsTyped]
  );

  return (
    <div
      className="fixed inset-0 z-[100] overflow-x-hidden pointer-events-auto"
      role="status"
      aria-live="polite"
      aria-busy={phase === 'boot'}
      aria-label="Coders’ Club BBIT is loading"
    >
      {/* 3 vertical shutters */}
      <div className="absolute inset-0 flex">
        {Array.from({ length: SHUTTER_COUNT }).map((_, idx) => (
          <motion.div
            key={idx}
            initial={{ y: '0%' }}
            animate={phase === 'exit' ? { y: '-101%' } : { y: '0%' }}
            transition={{
              duration: reduced ? 0.28 : 0.5,
              delay: phase === 'exit' ? (reduced ? 0 : 0.06 + idx * 0.045) : 0,
              ease: [0.76, 0, 0.24, 1],
            }}
            className="h-full flex-1 bg-[#050409]"
            style={{ willChange: 'transform' }}
          />
        ))}
      </div>

      <motion.div
        animate={
          phase === 'exit'
            ? { opacity: 0, scale: 0.985 }
            : { opacity: 1, scale: 1 }
        }
        transition={{ duration: reduced ? 0.2 : 0.34, ease: EASE_OUT_EXPO }}
        className="relative h-full w-full"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(75%_55%_at_50%_38%,rgba(90,42,150,0.20),transparent_70%)]" />

        <div className="relative mx-auto flex h-full w-full max-w-[1440px] flex-col justify-between px-5 py-6 sm:px-8 sm:py-8 lg:px-12">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet/25 bg-white/[0.03]">
                <img src="/logo.svg" alt="" className="h-5 w-5 opacity-95" />
              </span>
              <span className="flex flex-col leading-none">
                <span className="font-mono-tech text-[12px] font-medium tracking-[0.26em] text-white uppercase sm:text-[13px]">
                  CODERS’ CLUB
                </span>
                <span className="font-mono-tech text-[12px] font-medium tracking-[0.26em] text-violet uppercase sm:text-[13px]">
                  BBIT
                </span>
              </span>
            </div>
            <span className="hidden font-mono-tech text-[10px] tracking-[0.28em] text-white/35 uppercase sm:block">
              EST. 2022 · KOLKATA
            </span>
          </div>

          <div className="mx-auto w-full max-w-[560px]">
            <div className="mb-5 flex items-center gap-3 font-mono-tech text-[10px] tracking-[0.3em] text-white/35 uppercase">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-terminal" />
              Initializing developer environment
            </div>

            <div
              className="min-h-[248px] font-mono-tech text-[10px] leading-[1.9] sm:text-[12.5px]"
              aria-hidden="true"
            >
              {renderedLines.map((line, idx) => (
                <div
                  key={idx}
                  className={`flex gap-2 whitespace-nowrap sm:gap-3 ${
                    line.complete || line.visible > 0 ? '' : 'opacity-0'
                  }`}
                >
                  <span className="shrink-0 text-white/25">{idx === 0 ? '$' : '>'}</span>
                  <span className={`overflow-hidden ${TONE_CLASS[line.tone]}`}>
                    {line.text.slice(0, line.visible)}
                    {line.visible > 0 && line.visible < line.text.length && (
                      <span className="ml-0.5 inline-block h-[1em] w-[0.5em] translate-y-[0.15em] bg-terminal/90" />
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <div className="flex items-baseline justify-between font-mono-tech text-[10px] tracking-[0.26em] text-white/45 uppercase">
                <span>{phase === 'boot' ? 'Loading modules' : 'Sequence complete'}</span>
                <span className="tabular-nums text-white/80">{progress}%</span>
              </div>
              <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet via-violet-soft to-terminal transition-[width] duration-200 ease-linear"
                  style={{ width: `${Math.max(progress, 2)}%` }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between font-mono-tech text-[9.5px] tracking-[0.24em] text-white/25 uppercase">
                <span>coders-club · bbit · v2.6</span>
                <span className="hidden sm:inline">esc to skip</span>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={
                phase === 'ready' || phase === 'exit'
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 8 }
              }
              transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
              className="relative mt-9"
              style={phase === 'boot' ? { visibility: 'hidden' } : undefined}
            >
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-gradient-to-r from-terminal/70 to-transparent" />
                <span className="font-mono-tech text-[10px] tracking-[0.34em] text-terminal uppercase">
                  system ready
                </span>
                <span className="h-px flex-1 bg-gradient-to-l from-terminal/70 to-transparent" />
              </div>
              <div className="relative mt-4 overflow-hidden text-center">
                <h2 className="font-display text-[clamp(2rem,6vw,3.6rem)] leading-none font-semibold tracking-[-0.03em] text-white uppercase">
                  Welcome to the club
                </h2>
                {!reduced && phase === 'ready' && (
                  <>
                    <span
                      aria-hidden="true"
                      className="glitch-slice-a pointer-events-none absolute inset-0 font-display text-[clamp(2rem,6vw,3.6rem)] leading-none font-semibold tracking-[-0.03em] text-terminal/70 uppercase"
                    >
                      Welcome to the club
                    </span>
                    <span
                      aria-hidden="true"
                      className="glitch-slice-b pointer-events-none absolute inset-0 font-display text-[clamp(2rem,6vw,3.6rem)] leading-none font-semibold tracking-[-0.03em] text-violet/70 uppercase"
                    >
                      Welcome to the club
                    </span>
                  </>
                )}
              </div>
            </motion.div>
          </div>

          <button
            type="button"
            onClick={triggerExit}
            className="ml-auto cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-4 py-1.5 font-mono-tech text-[10px] tracking-[0.26em] text-white/55 uppercase transition-colors hover:border-violet/50 hover:text-white"
          >
            Skip intro →
          </button>
        </div>
      </motion.div>
    </div>
  );
}
