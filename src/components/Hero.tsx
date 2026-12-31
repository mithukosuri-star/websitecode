import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Sparkles } from 'lucide-react';
import { HERO_DATA } from '../data/clubData';
import type { PublicEventItem } from '../lib/publicEvents';
import { EASE_OUT_EXPO, useIsMobile, usePrefersReducedMotion, useWebGLAvailable } from '../lib/utils';
import { WordReveal } from './ui/Reveal';
import { Magnetic } from './ui/Magnetic';
const HeroCanvas = lazy(() => import('./three/HeroCanvas').then((module) => ({ default: module.HeroCanvas })));

function HeroFallback() {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute top-1/2 left-1/2 h-[58vmin] w-[58vmin] -translate-x-1/2 -translate-y-[56%] rounded-full bg-[radial-gradient(circle,rgba(155,109,255,0.34),rgba(90,42,150,0.12)_48%,transparent_70%)]" />
      <div className="animate-pulse-slow absolute top-1/2 left-1/2 h-[42vmin] w-[42vmin] -translate-x-1/2 -translate-y-[56%] rounded-full border border-violet/30" />
      <div className="absolute top-1/2 left-1/2 h-[28vmin] w-[28vmin] -translate-x-1/2 -translate-y-[56%] rotate-45 rounded-3xl border border-white/10" />
    </div>
  );
}

export function Hero({
  ready = true,
  featuredEvent = null,
}: {
  ready?: boolean;
  featuredEvent?: PublicEventItem | null;
}) {
  const webglOk = useWebGLAvailable();
  const reduced = usePrefersReducedMotion();
  const isMobile = useIsMobile(768);
  const allow3DScroll = !reduced && !isMobile;

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const scrollProgressRef = useRef(0);
  // The WebGL hero pulls the three.js chunk (~187 kB gzip). It is mounted only
  // after the intro reveal has started so it never competes with the fonts,
  // CSS and first paint for bandwidth on a phone. The CSS fallback below is
  // pixel-compatible with the canvas, so there is no layout or visual jump:
  // the canvas fades in behind content that is already on screen.
  const [canvasEligible, setCanvasEligible] = useState(false);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 150, damping: 28, restDelta: 0.001 });

  useEffect(() => smooth.on('change', (v) => (scrollProgressRef.current = v)), [smooth]);

  useEffect(() => {
    if (!ready) return;
    // Respect an explicit data-saver preference: the CSS fallback stays.
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const delay = isMobile ? 260 : 0;
    if (delay === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCanvasEligible(true);
      return;
    }
    const id = window.setTimeout(() => setCanvasEligible(true), delay);
    return () => window.clearTimeout(id);
  }, [ready, isMobile]);

  const scale = useTransform(smooth, [0, 1], [1, 0.915]);
  const rotateX = useTransform(smooth, [0, 1], [0, 9.5]);
  const y = useTransform(smooth, [0, 1], [0, -24]);
  const borderOpacity = useTransform(smooth, [0, 0.25, 1], [0, 1, 1]);
  const headlineY = useTransform(smooth, [0, 1], ['0%', '-16%']);
  const headlineScale = useTransform(smooth, [0, 1], [1, 0.95]);
  const footerOpacity = useTransform(smooth, [0, 0.75], [1, 0.25]);
  const footerY = useTransform(smooth, [0, 1], [0, -18]);

  return (
    <section
      id="home"
      ref={sectionRef}
      className={`relative isolate w-full border-b border-white/6 ${
        allow3DScroll ? 'min-h-[142svh]' : 'min-h-[100svh] overflow-hidden'
      }`}
    >
      <div
        className={
          allow3DScroll
            ? 'sticky top-0 flex h-[100svh] w-full items-center justify-center overflow-hidden px-0 md:px-4 lg:px-6'
            : 'relative min-h-[100svh] w-full'
        }
        style={allow3DScroll ? { perspective: '1300px' } : undefined}
      >
        <motion.div
          style={allow3DScroll ? { scale, rotateX, y, transformOrigin: 'center center', willChange: 'transform' } : undefined}
          className="relative isolate flex min-h-[100svh] w-full flex-col justify-between overflow-hidden bg-ink/30 md:rounded-[28px]"
        >
          {allow3DScroll && (
            <motion.div
              aria-hidden="true"
              style={{ opacity: borderOpacity }}
              className="pointer-events-none absolute inset-0 z-20 rounded-[28px] border border-violet/30"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                'radial-gradient(120% 80% at 50% 0%, rgba(90,42,150,0.28) 0%, rgba(22,16,25,0.34) 45%, transparent 82%)',
            }}
          />
          <div
            aria-hidden="true"
            className="bg-grid-lines pointer-events-none absolute inset-0 -z-10 opacity-40 [mask-image:radial-gradient(70%_60%_at_50%_35%,black,transparent)]"
          />
          {webglOk === false || !canvasEligible ? (
            <HeroFallback />
          ) : (
            <Suspense fallback={<HeroFallback />}>
              <HeroCanvas scrollProgressRef={scrollProgressRef} className="absolute inset-0 -z-10" />
            </Suspense>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[62%] bg-gradient-to-t from-ink/75 via-ink/30 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-36 bg-gradient-to-b from-ink/55 to-transparent"
          />

          <div className="mx-auto flex min-h-[100svh] w-full max-w-[1440px] flex-col justify-between px-5 pt-28 pb-7 sm:px-8 lg:px-12 lg:pt-32 lg:pb-10">
            <motion.div
              style={allow3DScroll ? { y: footerY } : undefined}
              initial={reduced ? false : { opacity: 0, y: -12 }}
              animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: 0.9, delay: 0.15, ease: EASE_OUT_EXPO }}
              className="flex flex-wrap items-start justify-between gap-4"
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-violet" />
                  </span>
                  <span className="font-mono-tech text-[11px] tracking-[0.3em] text-white/80 uppercase">
                    {HERO_DATA.eyebrow}
                  </span>
                </div>
                {featuredEvent && (
                  <a
                    href="#events"
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById('events')
                        ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
                      window.dispatchEvent(
                        new CustomEvent('coders:open-event-form', { detail: featuredEvent.id })
                      );
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-terminal/35 bg-terminal/10 px-3 py-1 font-mono-tech text-[10px] tracking-[0.18em] text-terminal uppercase transition-colors hover:border-terminal/60 hover:bg-terminal/18"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-terminal" />
                    <span className="max-w-[180px] truncate sm:max-w-[240px]">
                      {featuredEvent.title}
                    </span>
                    <span className="text-white/80">· Register →</span>
                  </a>
                )}
              </div>
              <div className="hidden items-center gap-6 font-mono-tech text-[11px] tracking-[0.22em] text-mist uppercase md:flex">
                {HERO_DATA.terminal.slice(1).map((item) => {
                  const value =
                    item.k === 'next event' && featuredEvent
                      ? featuredEvent.title.slice(0, 18)
                      : item.v;
                  return (
                    <span key={item.k} className="flex items-center gap-2">
                      <span className="text-white/40">{item.k}</span>
                      {item.k === 'next event' && featuredEvent ? (
                        <a
                          href="#events"
                          className="text-terminal transition-colors hover:text-white"
                        >
                          {value}
                        </a>
                      ) : (
                        <span className={item.k === 'status' ? 'text-violet-soft' : 'text-white'}>
                          {value}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </motion.div>

            <motion.div
              style={allow3DScroll ? { y: headlineY, scale: headlineScale, willChange: 'transform' } : undefined}
              className="mt-auto pt-[30vh] sm:pt-[28vh] lg:pt-[24vh]"
            >
              <h1 className="font-display text-center text-[clamp(3.1rem,11.6vw,13.5rem)] leading-[0.84] font-semibold tracking-[-0.05em] text-white uppercase">
                <span className="block">
                  <WordReveal text="We build" delay={0.22} onMount ready={ready} />
                </span>
                <span className="block">
                  <WordReveal text="what’s next." delay={0.38} onMount accent ready={ready} />
                </span>
              </h1>

              <div className="mt-8 flex flex-col items-start justify-between gap-8 border-t border-white/10 pt-6 lg:mt-12 lg:flex-row lg:items-end">
                <motion.p
                  initial={reduced ? false : { opacity: 0, y: 18 }}
                  animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
                  transition={{ duration: 0.9, delay: 0.7, ease: EASE_OUT_EXPO }}
                  className="max-w-md text-[15px] leading-relaxed text-mist sm:text-base"
                >
                  {HERO_DATA.support}
                </motion.p>

                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 18 }}
                  animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
                  transition={{ duration: 0.9, delay: 0.85, ease: EASE_OUT_EXPO }}
                  className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center"
                >
                  <Magnetic>
                    <a
                      href={HERO_DATA.primaryCta.href}
                      className="group relative inline-flex w-full items-center justify-center gap-3 overflow-hidden rounded-full bg-white px-7 py-4 text-[13px] font-semibold tracking-[0.16em] text-ink uppercase transition-transform duration-300 hover:scale-[1.02] sm:w-auto"
                    >
                      <span className="relative z-10">{HERO_DATA.primaryCta.label}</span>
                      <ArrowUpRight className="relative z-10 h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      <span className="absolute inset-0 translate-y-full bg-gradient-to-r from-violet-soft via-white to-violet-soft transition-transform duration-500 group-hover:translate-y-0" />
                    </a>
                  </Magnetic>
                  <Magnetic>
                    <a
                      href={HERO_DATA.secondaryCta.href}
                      className="group inline-flex w-full items-center justify-center gap-3 rounded-full border border-white/15 bg-white/[0.03] px-7 py-4 text-[13px] font-semibold tracking-[0.16em] text-white uppercase backdrop-blur-md transition-colors duration-300 hover:border-violet/60 hover:bg-violet/10 sm:w-auto"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-violet" />
                      <span>{HERO_DATA.secondaryCta.label}</span>
                    </a>
                  </Magnetic>
                </motion.div>
              </div>
            </motion.div>

            <motion.div
              style={allow3DScroll ? { opacity: footerOpacity } : undefined}
              initial={reduced ? false : { opacity: 0 }}
              animate={ready ? { opacity: 1 } : { opacity: 0 }}
              transition={{ duration: 0.9, delay: 1 }}
              className="mt-6 flex items-center justify-between font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase"
            >
              <span className="hidden items-center gap-2 sm:inline-flex">
                <span className="text-terminal">$</span>
                <span>{HERO_DATA.terminal[0].v}</span>
              </span>
              <a href="#about" className="group ml-auto flex items-center gap-3 text-white/60 transition-colors hover:text-white">
                <span>Scroll</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 transition-colors group-hover:border-violet/60">
                  <ArrowDown className="h-3 w-3 transition-transform duration-500 group-hover:translate-y-0.5" />
                </span>
              </a>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
