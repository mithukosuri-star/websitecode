import { useRef } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { CLUB, FOOTER_META, NAV_LINKS } from '../data/clubData';
import { useIsMobile, usePrefersReducedMotion } from '../lib/utils';

/**
 * Footer — reference: Watermelon UI `footer-1` / `footer-10` layout
 * (brand + link columns + bottom bar) with the club's existing giant
 * wordmark parallax reveal preserved and enhanced with hover micro-interactions.
 */
export function Footer() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const isMobile = useIsMobile(768);
  const allowParallax = !reduced && !isMobile;

  const { scrollYProgress } = useScroll({ target: containerRef, offset: ['start end', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 26, restDelta: 0.001 });
  const containerY = useTransform(smooth, [0, 1], [-44, 0]);
  const containerOpacity = useTransform(smooth, [0, 0.55, 1], [0.35, 0.8, 1]);
  const wordmarkY = useTransform(smooth, [0.15, 1], ['36%', '0%']);
  const wordmarkScale = useTransform(smooth, [0.15, 1], [0.95, 1]);
  const wordmarkOpacity = useTransform(smooth, [0.15, 1], [0.12, 1]);
  const hairlineScale = useTransform(smooth, [0.1, 0.85], [0, 1]);

  return (
    <footer ref={containerRef} className="relative z-10 overflow-hidden bg-ink/55 pt-20 pb-10 backdrop-blur-[2px] sm:pt-28">
      <motion.div
        style={allowParallax ? { y: containerY, opacity: containerOpacity, willChange: 'transform, opacity' } : undefined}
        className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12"
      >
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet/25 bg-white/[0.03]">
                <img src="/logo.svg" alt="" className="h-5 w-5" />
              </span>
              <span className="flex flex-col leading-none">
                <span className="font-display text-base font-semibold tracking-[0.18em] text-white uppercase">
                  {CLUB.name}
                </span>
                <span className="font-display text-base font-semibold tracking-[0.18em] text-violet uppercase">
                  {CLUB.college}
                </span>
              </span>
            </div>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-mist">{FOOTER_META.tagline}</p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-mono-tech text-[10px] tracking-[0.28em] text-white/40 uppercase">Quick links</h3>
            <ul className="mt-5 space-y-2.5">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="group inline-flex items-center gap-1.5 text-sm text-white/75 transition-colors hover:text-violet-soft"
                  >
                    <span className="relative">
                      {link.label}
                      <span className="absolute inset-x-0 -bottom-0.5 h-px origin-left scale-x-0 bg-violet-soft transition-transform duration-300 group-hover:scale-x-100" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-mono-tech text-[10px] tracking-[0.28em] text-white/40 uppercase">Contact</h3>
            <ul className="mt-5 space-y-2.5 text-sm text-white/75">
              <li>
                <a href={`mailto:${CLUB.email}`} className="transition-colors hover:text-violet-soft">
                  {CLUB.email}
                </a>
              </li>
              <li className="text-mist">{CLUB.address}</li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-mono-tech text-[10px] tracking-[0.28em] text-white/40 uppercase">Social</h3>
            <ul className="mt-5 space-y-2.5">
              {CLUB.socials.map((s) => (
                <li key={s.label}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noreferrer"
                    className="group inline-flex items-center gap-1.5 text-sm text-white/75 transition-colors hover:text-violet-soft"
                  >
                    <span>{s.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-white/30 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-violet-soft" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative mt-16 select-none overflow-hidden pt-8 sm:mt-20">
          <motion.div
            aria-hidden="true"
            style={allowParallax ? { scaleX: hairlineScale, transformOrigin: 'left', willChange: 'transform' } : undefined}
            className="absolute inset-x-0 top-0 h-px bg-white/10"
          />
          <motion.div
            style={
              allowParallax
                ? { y: wordmarkY, scale: wordmarkScale, opacity: wordmarkOpacity, willChange: 'transform, opacity' }
                : undefined
            }
            className="bg-gradient-to-b from-white/24 to-white/[0.03] bg-clip-text text-center font-display text-[clamp(2.6rem,12.4vw,12rem)] leading-[0.82] font-semibold tracking-[-0.05em] text-transparent uppercase"
          >
            Coders’ Club
          </motion.div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-white/8 pt-6 sm:flex-row sm:items-center">
          <p className="font-mono-tech text-[10px] tracking-[0.22em] text-white/40 uppercase">{FOOTER_META.copyright}</p>
          <div className="flex items-center gap-6">
            <span className="font-mono-tech text-[10px] tracking-[0.22em] text-white/40 uppercase">{FOOTER_META.madeBy}</span>
            <a
              href="#home"
              aria-label="Back to top"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 text-white/70 transition-colors hover:border-violet/60 hover:text-white"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </motion.div>
    </footer>
  );
}
