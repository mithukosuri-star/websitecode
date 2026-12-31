import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView, type HTMLMotionProps } from 'framer-motion';
import { EASE_OUT_EXPO, cn, useCoarsePointer, usePrefersReducedMotion } from '../../lib/utils';

interface RevealProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  delay?: number;
  y?: number;
  blur?: boolean;
  className?: string;
  once?: boolean;
}

export function Reveal({
  children,
  delay = 0,
  y = 24,
  blur = true,
  className,
  once = true,
  ...rest
}: RevealProps) {
  const reduced = usePrefersReducedMotion();
  // Animating `filter: blur()` is a main-thread paint on every frame. On touch
  // hardware the same entrance reads identically without it, so it is dropped
  // there and kept everywhere else.
  const coarse = useCoarsePointer();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y, filter: blur && !coarse ? 'blur(5px)' : 'blur(0px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once, margin: '-80px' }}
      transition={{ duration: 0.8, delay, ease: EASE_OUT_EXPO }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface StaggerCardProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  index: number;
  columns?: number;
  className?: string;
}

export function StaggerCard({
  children,
  index,
  columns = 3,
  className = '',
  ...rest
}: StaggerCardProps) {
  const reduced = usePrefersReducedMotion();
  const coarse = useCoarsePointer();
  const delay = (index % columns) * 0.075 + Math.floor(index / columns) * 0.05;

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={
        coarse
          ? { opacity: 0, y: 28, scale: 0.97 }
          : { opacity: 0, y: 28, scale: 0.97, filter: 'blur(4px)' }
      }
      whileInView={
        coarse ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      }
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.8, delay, ease: EASE_OUT_EXPO }}
      style={{ willChange: 'transform, opacity' }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface WordRevealProps {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
  once?: boolean;
  onMount?: boolean;
  accent?: boolean;
  ready?: boolean;
}

export function WordReveal({
  text,
  className,
  delay = 0,
  stagger = 0.055,
  once = true,
  onMount = false,
  accent = false,
  ready = true,
}: WordRevealProps) {
  const reduced = usePrefersReducedMotion();
  const words = text.split(' ');

  if (reduced) {
    return (
      <span className={cn(className, accent && 'text-gradient-word')}>
        {text}
      </span>
    );
  }

  const triggerProps = onMount
    ? {
        animate: ready
          ? { y: '0%', rotate: 0, opacity: 1 }
          : { y: '112%', rotate: 3, opacity: 0 },
      }
    : {
        whileInView: { y: '0%', rotate: 0, opacity: 1 },
        viewport: { once, margin: '-75px' },
      };

  return (
    <span className={className}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden align-bottom pb-[0.12em] -mb-[0.12em]"
        >
          <motion.span
            className={cn(
              'inline-block will-change-transform',
              accent && 'text-gradient-word'
            )}
            initial={{ y: '112%', rotate: 3, opacity: 0 }}
            {...triggerProps}
            transition={{ duration: 0.95, delay: delay + idx * stagger, ease: EASE_OUT_EXPO }}
          >
            {word}
            {idx < words.length - 1 ? '\u00A0' : ''}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

interface EyebrowProps {
  index: string;
  children: ReactNode;
  className?: string;
}

export function Eyebrow({ index, children, className = '' }: EyebrowProps) {
  return (
    <Reveal y={14} blur={false} className={cn('flex items-center gap-3.5', className)}>
      <span className="inline-flex items-center gap-2 rounded-full border border-violet/30 bg-violet/10 px-2.5 py-1 font-mono-tech text-[10.5px] tracking-[0.26em] text-violet-soft uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
        <span className="h-1.5 w-1.5 rounded-full bg-violet" />
        {index}
      </span>
      <span className="h-px w-8 bg-gradient-to-r from-violet/70 to-transparent" />
      <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
        {children}
      </span>
    </Reveal>
  );
}

interface CountUpProps {
  value: number;
  suffix?: string;
}

export function CountUp({ value, suffix = '' }: CountUpProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, margin: '-50px' });
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduced) {
      // Synchronize with the browser or reset transient UI state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDisplay(value);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const duration = 1400;

    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      setDisplay(Math.round(eased * value));
      if (p < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, reduced]);

  return (
    <span ref={ref}>
      {display}
      {suffix}
    </span>
  );
}

/**
 * Subtle section transition bridge inspired by Watermelon UI telemetry blocks.
 * Connects adjacent chapters with an optical hairline & coordinates marker.
 */
export function SectionBridge({
  fromLabel,
  toLabel,
  nextHref,
}: {
  fromLabel: string;
  toLabel: string;
  nextHref: string;
}) {
  const reduced = usePrefersReducedMotion();

  return (
    <div className="relative mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12" aria-hidden="true">
      <div className="relative -my-3.5 z-20 flex items-center justify-between">
        <span className="hidden rounded-full border border-white/8 bg-ink-2/95 px-3 py-1 font-mono-tech text-[9px] tracking-[0.28em] text-white/30 uppercase backdrop-blur-md sm:inline-flex">
          {fromLabel}
        </span>
        <motion.a
          href={nextHref}
          tabIndex={-1}
          initial={reduced ? false : { opacity: 0.6, scale: 0.96 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          whileHover={{ scale: 1.05 }}
          className="mx-auto inline-flex items-center gap-2 rounded-full border border-violet/25 bg-ink-2/95 px-3.5 py-1 font-mono-tech text-[9px] tracking-[0.26em] text-violet-soft/80 uppercase shadow-[0_6px_20px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-colors hover:border-violet/55 hover:text-white sm:mx-0"
        >
          <span className="h-1 w-1 rounded-full bg-terminal" />
          <span>Next · {toLabel}</span>
        </motion.a>
      </div>
    </div>
  );
}
