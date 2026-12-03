import { useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { useIsMobile, usePrefersReducedMotion } from '../lib/utils';
import { Eyebrow, Reveal, WordReveal } from './ui/Reveal';
import { ClubTerminal } from './terminal/ClubTerminal';

export function TerminalSection() {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  const reduced = usePrefersReducedMotion();
  const isMobile = useIsMobile(768);

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start 0.88', 'center 0.52'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 150, damping: 26, restDelta: 0.001 });
  const rotateX = useTransform(smooth, [0, 1], [14, 0]);
  const scale = useTransform(smooth, [0, 1], [0.94, 1]);
  const y = useTransform(smooth, [0, 1], [42, 0]);
  const opacity = useTransform(smooth, [0, 0.45, 1], [0.25, 0.85, 1]);

  const allow3D = !reduced && !isMobile;

  return (
    <section id="terminal" ref={sectionRef} className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(75% 55% at 50% 40%, rgba(62,207,142,0.06) 0%, transparent 70%), radial-gradient(80% 60% at 20% 20%, rgba(90,42,150,0.15) 0%, transparent 70%)',
        }}
      />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="07">Club terminal</Eyebrow>

        <div className="mt-10 grid gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-[clamp(2.4rem,5.6vw,5.4rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
              <WordReveal text="Talk to the" />{' '}
              <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
                <WordReveal text="machine." delay={0.12} />
              </span>
            </h2>
            <Reveal delay={0.15}>
              <p className="mt-6 max-w-md text-[15px] leading-relaxed text-mist">
                A simulated Bash-style shell wired into the club's own data. Type a command — or tap a suggestion —
                to query members, events, projects and domains. Nothing is executed: the shell only answers from a
                fixed command set.
              </p>
            </Reveal>
            <Reveal delay={0.25} className="mt-8">
              <div className="rounded-2xl border border-white/8 bg-ink-2 p-5">
                <div className="font-mono-tech text-[10px] tracking-[0.26em] text-terminal uppercase">Quick start</div>
                <div className="mt-3 grid grid-cols-2 gap-2 font-mono-tech text-xs">
                  <span className="text-white/80">
                    <strong className="text-violet-soft">help</strong> · list commands
                  </span>
                  <span className="text-white/80">
                    <strong className="text-violet-soft">members</strong> · club roster
                  </span>
                  <span className="text-white/80">
                    <strong className="text-violet-soft">projects</strong> · live builds
                  </span>
                  <span className="text-white/80">
                    <strong className="text-violet-soft">events</strong> · sessions
                  </span>
                </div>
              </div>
            </Reveal>
          </div>

          <div className="lg:col-span-7" style={allow3D ? { perspective: '1200px' } : undefined}>
            <motion.div
              style={
                allow3D
                  ? {
                      rotateX: focused ? 0 : rotateX,
                      scale: focused ? 1 : scale,
                      y: focused ? 0 : y,
                      opacity,
                      transformOrigin: 'center bottom',
                      willChange: 'transform, opacity',
                    }
                  : undefined
              }
            >
              <ClubTerminal onFocusChange={setFocused} />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
