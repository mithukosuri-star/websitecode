import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Command, Menu, X } from 'lucide-react';
import { CLUB, NAV_LINKS } from '../data/clubData';
import { EASE_OUT_EXPO } from '../lib/utils';
import { openJoinClubModal } from '../lib/joinModal';
import { Magnetic } from './ui/Magnetic';
// ⌘K palette: ~14 kB of markup/logic that nobody needs before they ask for it.
const CommandPalette = lazy(() =>
  import('./ui/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

/**
 * Navigation — reference: Watermelon UI `navigation-1` / `navigation-2` blocks
 * + `command-search` animated component for the ⌘K palette trigger.
 * Adapted: obsidian glass header, violet active pill (layoutId), full-screen
 * staggered mobile sheet, and a dedicated command-palette launcher button.
 */
export function Navbar({ active }: { active: string }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Stays true after the first open so the palette's exit animation can finish
  // (and so the lazy chunk is only fetched once).
  const [paletteMounted, setPaletteMounted] = useState(false);
  const isJoinActive = active === 'join';

  const openPalette = useCallback(() => {
    setPaletteMounted(true);
    setPaletteOpen(true);
  }, []);

  useEffect(() => {
    let frame = 0;
    const updateScrolled = () => {
      frame = 0;
      const next = window.scrollY > 24;
      setScrolled((current) => (current === next ? current : next));
    };
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(updateScrolled);
    };
    updateScrolled();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMeta = e.metaKey || e.ctrlKey;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      const typingInField = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if (isMeta && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteMounted(true);
        setPaletteOpen((prev) => !prev);
      } else if (e.key === '/' && !typingInField && !paletteOpen) {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, openPalette]);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
          scrolled
            ? 'py-3 max-lg:border-b max-lg:border-white/8 max-lg:bg-ink/85 max-lg:backdrop-blur-xl'
            : 'py-5'
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 transition-all duration-500 sm:px-8 lg:px-12">
          <a href="#home" className="group flex items-center gap-3" aria-label="Coders' Club BBIT — home">
            <span className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-violet/25 bg-white/[0.03] transition-colors group-hover:border-violet/60">
              <img src="/logo.svg" alt="" className="h-5 w-5 opacity-95" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-[13px] font-semibold tracking-[0.16em] whitespace-nowrap text-white uppercase sm:text-[15px] sm:tracking-[0.18em]">
                {CLUB.name}
              </span>
              <span className="font-display text-[13px] font-semibold tracking-[0.16em] whitespace-nowrap text-violet uppercase sm:text-[15px] sm:tracking-[0.18em]">
                {CLUB.college}
              </span>
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full border border-white/10 bg-ink/65 px-2 py-1.5 backdrop-blur-md lg:flex"
          >
            {NAV_LINKS.map((link) => {
              const id = link.href.slice(1);
              const isActive = active === id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`relative rounded-full px-4 py-1.5 text-[13px] tracking-wide transition-colors ${
                    isActive ? 'text-white' : 'text-mist hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full border border-violet/40 bg-violet/15"
                    />
                  )}
                  <span className="relative z-10">{link.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openPalette}
              aria-label="Open command palette (Cmd+K)"
              className="hidden cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 font-mono-tech text-[11px] tracking-[0.1em] text-white/55 backdrop-blur-md transition-colors hover:border-violet/50 hover:text-white sm:inline-flex"
            >
              <Command className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search</span>
              <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9.5px] text-white/40">
                ⌘K
              </span>
            </button>

            <div className="hidden sm:block">
              <Magnetic>
                <button
                  type="button"
                  onClick={() => openJoinClubModal()}
                  className={`group relative inline-flex cursor-pointer items-center gap-2 overflow-hidden rounded-full px-5 py-2.5 text-[13px] font-medium tracking-wide transition-transform duration-300 hover:scale-[1.03] ${
                    isJoinActive ? 'bg-violet text-white ring-2 ring-violet-soft/60' : 'bg-white text-ink'
                  }`}
                >
                  <span className="relative z-10">Join now</span>
                  <ArrowUpRight className="relative z-10 h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </Magnetic>
            </div>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.03] text-white backdrop-blur-md transition-colors hover:border-violet/50 lg:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div
          className={`mx-auto mt-3 hidden h-px max-w-[1440px] bg-gradient-to-r from-transparent via-violet/30 to-transparent transition-opacity duration-500 lg:block ${
            scrolled ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-40 bg-ink/95 backdrop-blur-xl lg:hidden"
          >
            <div className="relative flex h-full flex-col justify-between px-6 pt-28 pb-10">
              <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
                {NAV_LINKS.map((link, idx) => (
                  <motion.a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04 + idx * 0.04, duration: 0.5, ease: EASE_OUT_EXPO }}
                    className="group flex items-baseline gap-4 border-b border-white/8 py-3"
                  >
                    <span className="font-mono-tech text-[11px] text-violet/80">0{idx + 1}</span>
                    <span className="font-display text-3xl font-semibold tracking-tight text-white transition-colors group-hover:text-violet-soft sm:text-4xl">
                      {link.label}
                    </span>
                  </motion.a>
                ))}
              </nav>

              <div className="flex flex-col gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openPalette();
                  }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3.5 text-sm font-medium text-white backdrop-blur-md"
                >
                  <Command className="h-4 w-4" />
                  Open command palette
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openJoinClubModal();
                  }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-medium text-ink"
                >
                  Join the club
                  <ArrowUpRight className="h-4 w-4" />
                </button>
                <p className="font-mono-tech text-[11px] tracking-[0.2em] text-mist uppercase">
                  {CLUB.collegeFull} · {CLUB.city}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {(paletteOpen || paletteMounted) && (
        <Suspense fallback={null}>
          <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
