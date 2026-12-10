import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { DOMAINS } from '../data/clubData';
import { useWebGLAvailable, usePrefersReducedMotion, useViewportActive } from '../lib/utils';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
const DomainCanvas = lazy(() => import('./three/DomainCanvas').then((module) => ({ default: module.DomainCanvas })));

export function Domains() {
  const webglOk = useWebGLAvailable();
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(DOMAINS[0]);
  const [lockUntil, setLockUntil] = useState(0);
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const { containerRef: canvasViewportRef, active: canvasVisible } = useViewportActive('200px');

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.45', 'end 0.65'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    if (Date.now() < lockUntil) return;
    const idx = Math.min(DOMAINS.length - 1, Math.max(0, Math.floor(v * DOMAINS.length)));
    setActive(DOMAINS[idx]);
  });

  const select = (d: (typeof DOMAINS)[number]) => {
    setLockUntil(Date.now() + 1800);
    setActive(d);
  };

  // Command palette integration: jumping from ⌘K focuses a domain directly.
  useEffect(() => {
    const onSelect = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const match = DOMAINS.find((d) => d.id === id);
      if (match) select(match);
    };
    window.addEventListener('coders:select-domain', onSelect);
    return () => window.removeEventListener('coders:select-domain', onSelect);
  }, []);

  return (
    <section id="domains" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: 'radial-gradient(90% 60% at 20% 40%, rgba(90,42,150,0.18) 0%, transparent 70%)',
        }}
      />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="02">Technical domains</Eyebrow>

        <div className="mt-10 grid gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-6">
            <div className="sticky top-20 z-20 lg:top-28">
              <div ref={canvasViewportRef} className="relative h-60 w-full overflow-hidden rounded-3xl border border-white/8 bg-[radial-gradient(70%_70%_at_50%_45%,rgba(155,109,255,0.16),rgba(7,6,11,0.94)_70%)] sm:h-80 lg:aspect-square lg:h-auto">
                <div className="bg-dots pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(60%_60%_at_50%_50%,black,transparent)]" />
                {webglOk === false ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="animate-pulse-slow h-40 w-40 rounded-full border border-violet/40 bg-violet/10" />
                  </div>
                ) : canvasVisible ? (
                  <Suspense fallback={<div className="absolute inset-0" aria-hidden="true" />}>
                    <DomainCanvas shape={active.shape} className="absolute inset-0" />
                  </Suspense>
                ) : null}
                <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-4 font-mono-tech text-[10px] tracking-[0.28em] text-white/45 uppercase sm:p-6">
                  <span>
                    Domain {active.index} / 0{DOMAINS.length}
                  </span>
                  <span className="text-violet-soft">Scroll or drag to orbit</span>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent p-4 sm:p-6">
                  <motion.div
                    key={active.id}
                    initial={reduced ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45 }}
                    className="flex flex-wrap items-end justify-between gap-3"
                  >
                    <span className="font-display text-xl font-semibold tracking-tight text-white sm:text-3xl">
                      {active.title}
                    </span>
                    <span className="flex flex-wrap gap-1.5 sm:gap-2">
                      {active.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono-tech text-[9.5px] tracking-[0.18em] text-white/75 uppercase sm:px-3 sm:text-[10px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </span>
                  </motion.div>
                </div>
              </div>
              <p className="mt-3 px-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/35 uppercase">
                {active.focusMetric}
              </p>
            </div>
          </div>

          <div ref={sectionRef} className="lg:col-span-6 lg:pl-6">
            <h2 className="font-display text-[clamp(2.3rem,5vw,4.6rem)] leading-[0.94] font-semibold tracking-[-0.04em] text-white">
              <WordReveal text="Where the" />{' '}
              <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
                <WordReveal text="curiosity" delay={0.1} />
              </span>{' '}
              <WordReveal text="goes to work." delay={0.18} />
            </h2>
            <Reveal delay={0.2}>
              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-mist">
                Five technical domains the club works across. Scroll through or select a domain to reshape the
                sculpture.
              </p>
            </Reveal>

            <div className="mt-10 border-t border-white/10">
              {DOMAINS.map((domain, idx) => {
                const isActive = domain.id === active.id;
                return (
                  <StaggerCard key={domain.id} index={idx} columns={1}>
                    <button
                      type="button"
                      onMouseEnter={() => select(domain)}
                      onFocus={() => select(domain)}
                      onClick={() => select(domain)}
                      aria-pressed={isActive}
                      className="group relative flex w-full cursor-pointer items-start gap-5 border-b border-white/10 py-7 text-left transition-colors sm:py-8"
                    >
                      <span
                        className={`pointer-events-none absolute inset-y-0 left-0 w-[2px] origin-top bg-violet transition-transform duration-500 ${
                          isActive ? 'scale-y-100' : 'scale-y-0'
                        }`}
                      />
                      <span
                        className={`mt-1.5 pl-3 font-mono-tech text-[11px] tracking-[0.28em] transition-colors ${
                          isActive ? 'text-violet' : 'text-white/35'
                        }`}
                      >
                        {domain.index}
                      </span>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-4">
                          <span
                            className={`font-display text-2xl font-semibold tracking-tight transition-transform duration-500 sm:text-3xl lg:text-[34px] ${
                              isActive
                                ? 'translate-x-2 text-white'
                                : 'text-white/65 group-hover:translate-x-1 group-hover:text-white'
                            }`}
                          >
                            {domain.title}
                          </span>
                        </div>
                        <p
                          className={`mt-2 max-w-md text-sm leading-relaxed transition-colors duration-500 ${
                            isActive ? 'text-mist' : 'text-white/40'
                          }`}
                        >
                          {domain.blurb}
                        </p>
                      </div>
                    </button>
                  </StaggerCard>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
