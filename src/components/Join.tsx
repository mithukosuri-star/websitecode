import { useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowUpRight, RotateCcw, Sparkles } from 'lucide-react';
import { CLUB, VIBE_CHECK } from '../data/clubData';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { openJoinClubModal } from '../lib/joinModal';
import { Eyebrow, Reveal, WordReveal } from './ui/Reveal';
import { MorphingPingInput } from './ui/WatermelonPrimitives';
import { SpecularButton } from './ui/SpecularButton';

export function Join() {
  const reduced = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start end', 'end start'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 26, restDelta: 0.001 });
  const bgY = useTransform(smooth, [0, 1], ['-7%', '7%']);

  const finished = step >= VIBE_CHECK.questions.length;
  const result = finished
    ? (() => {
        const tally: Record<string, number> = {};
        for (const a of answers) tally[a] = (tally[a] ?? 0) + 1;
        const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'ship';
        return VIBE_CHECK.results[top];
      })()
    : null;

  const answer = (id: string) => {
    setAnswers((prev) => [...prev, id]);
    setStep((prev) => prev + 1);
  };

  const retake = () => {
    setAnswers([]);
    setStep(0);
  };

  return (
    <section id="join" ref={sectionRef} className="relative isolate overflow-hidden border-b border-white/6">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <motion.div
          style={reduced ? undefined : { y: bgY, scale: 1.12, willChange: 'transform' }}
          className="h-full w-full bg-cover bg-center"
        >
          {/*
            The portal backdrop used to be an inline `backgroundImage` url, which
            made every phone download the full 1376x768 asset. The `.join-portal-bg`
            class picks a 640w AVIF/WebP on small screens and the large one only on
            wide viewports. Purely a delivery change — same image, same crop.
          */}
          <div className="join-portal-bg h-full w-full bg-cover bg-center" />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/88 to-ink/60" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-ink/75" />
      </div>

      <div className="mx-auto max-w-[1440px] px-5 py-28 sm:px-8 sm:py-36 lg:px-12 lg:py-44">
        <Eyebrow index="06">Join the club</Eyebrow>

        <div className="mt-10 grid gap-12 lg:mt-16 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <h2 className="font-display text-[clamp(2.6rem,6vw,5.6rem)] leading-[0.9] font-semibold tracking-[-0.04em] text-white">
              <WordReveal text="Join the" />{' '}
              <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
                <WordReveal text="club." delay={0.12} />
              </span>
            </h2>
            <Reveal delay={0.15}>
              <p className="mt-6 max-w-md text-[15px] leading-relaxed text-mist">
                From beginners writing their first line of code to competitive programmers chasing national
                rankings — everyone belongs here. Take the vibe check, then submit your membership application right here.
              </p>
            </Reveal>
            <Reveal delay={0.25} className="mt-8 flex flex-wrap items-center gap-3">
              <SpecularButton onClick={() => openJoinClubModal()} tone="solid" size="md">
                Join now
                <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </SpecularButton>
              <a
                href={CLUB.socials[1].href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3.5 text-[12px] font-semibold tracking-[0.16em] text-white uppercase backdrop-blur-md transition-colors hover:border-violet/60 hover:bg-violet/10"
              >
                Join the Discord
              </a>
            </Reveal>
            <Reveal delay={0.32} className="mt-6">
              <MorphingPingInput clubEmail={CLUB.email} />
            </Reveal>
          </div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-violet/25 bg-[linear-gradient(160deg,rgba(155,109,255,0.14),rgba(13,10,20,0.94)_58%)] p-7 sm:p-10">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono-tech text-[11px] tracking-[0.28em] text-violet-soft uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  {VIBE_CHECK.title}
                </span>
                <span className="font-mono-tech text-[11px] tracking-[0.24em] text-white/40 uppercase">
                  {finished ? 'Result' : `${step + 1} / ${VIBE_CHECK.questions.length}`}
                </span>
              </div>

              <div className="mt-5 flex gap-1.5">
                {VIBE_CHECK.questions.map((q, idx) => (
                  <span
                    key={q}
                    className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
                      idx < step || finished ? 'bg-violet' : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-8 min-h-[300px]">
                <AnimatePresence mode="wait">
                  {finished && result ? (
                    <motion.div
                      key="result"
                      initial={reduced ? false : { opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0 }}
                      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                    >
                      <p className="font-mono-tech text-[11px] tracking-[0.24em] text-white/45 uppercase">You are</p>
                      <h3 className="mt-3 font-display text-3xl leading-tight font-semibold tracking-tight text-white sm:text-5xl">
                        {result.archetype}
                      </h3>
                      <p className="mt-4 max-w-md text-[15px] leading-relaxed text-mist">{result.line}</p>
                      <div className="mt-7">
                        <span className="font-mono-tech text-[10px] tracking-[0.24em] text-white/40 uppercase">
                          Recommended domains
                        </span>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {result.domains.map((d) => (
                            <span
                              key={d}
                              className="rounded-full border border-violet/40 bg-violet/15 px-3.5 py-1.5 font-mono-tech text-[11px] text-violet-soft"
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="mt-8 flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() =>
                            openJoinClubModal({
                              archetype: result.archetype,
                              domain: result.domains[0],
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-ink uppercase transition-colors hover:bg-violet-soft"
                        >
                          <span>Claim your spot</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={retake}
                          className="inline-flex cursor-pointer items-center gap-1.5 font-mono-tech text-[11px] tracking-[0.2em] text-white/50 uppercase transition-colors hover:text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retake
                        </button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`q-${step}`}
                      initial={reduced ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    >
                      <p className="font-mono-tech text-[11px] tracking-[0.22em] text-white/45 uppercase">
                        {VIBE_CHECK.subtitle}
                      </p>
                      <h3 className="mt-3 font-display text-2xl leading-snug font-semibold tracking-tight text-white sm:text-3xl">
                        {VIBE_CHECK.questions[step]}
                      </h3>
                      <div className="mt-6 grid gap-3 sm:grid-cols-2">
                        {VIBE_CHECK.options.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => answer(opt.id)}
                            className="group cursor-pointer rounded-2xl border border-white/10 bg-ink/60 p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-violet/50 hover:bg-violet/10"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-display text-lg font-semibold tracking-tight text-white">{opt.label}</span>
                              <ArrowUpRight className="h-4 w-4 text-white/30 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-violet-soft" />
                            </div>
                            <p className="mt-1.5 text-xs text-mist">{opt.line}</p>
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
