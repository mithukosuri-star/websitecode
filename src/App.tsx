import { useEffect, useMemo, useState } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { SECTION_IDS } from './data/clubData';
import { Preloader } from './components/Preloader';
import { Cursor } from './components/Cursor';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { About } from './components/About';
import { Domains } from './components/Domains';
import { Events } from './components/Events';
import { Projects } from './components/Projects';
import { Team } from './components/Team';
import { Join } from './components/Join';
import { TerminalSection } from './components/TerminalSection';
import { Contact } from './components/Contact';
import { Footer } from './components/Footer';
import { JoinClubModal } from './components/JoinClubModal';
import { InstallAppButton } from './components/InstallAppButton';
import { GitHubSky } from '@/components/ui/git-hub-sky';
import { usePublicEvents } from './lib/publicEvents';

function App() {
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<string>('home');
  const eventsState = usePublicEvents();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 140, damping: 26, restDelta: 0.001 });

  useEffect(() => {
    const targets = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => !!el
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-32% 0px -45% 0px', threshold: [0, 0.2, 0.5, 0.8] }
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const activeIndex = useMemo(() => Math.max(SECTION_IDS.indexOf(active as (typeof SECTION_IDS)[number]), 0), [active]);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="noise relative min-h-screen bg-ink text-white"
    >
      <GitHubSky variant="background" starCount={300} seed={42} />

      {!ready && <Preloader onComplete={() => setReady(true)} />}

      <motion.div
        style={{ scaleX: smoothProgress }}
        className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-violet via-violet-soft to-electric"
      />

      <Cursor />
      <Navbar active={active} />
      {ready && <InstallAppButton />}

      {/* Desktop section index rail */}
      <nav
        aria-label="Section index rail"
        className="fixed top-1/2 right-5 z-40 hidden -translate-y-1/2 flex-col items-end gap-2.5 xl:flex"
      >
        <span className="font-mono-tech text-[10px] tracking-[0.28em] text-white/40 uppercase">
          0{activeIndex + 1} / 0{SECTION_IDS.length}
        </span>
        <div className="flex flex-col items-end gap-1.5">
          {SECTION_IDS.map((id, idx) => {
            const isActive = idx === activeIndex;
            return (
              <a
                key={id}
                href={`#${id}`}
                aria-label={`Jump to ${id} section`}
                className="group flex items-center gap-2.5 py-0.5"
              >
                <span
                  className={`font-mono-tech text-[9.5px] tracking-[0.22em] uppercase transition-opacity duration-300 ${
                    isActive ? 'text-violet-soft opacity-100' : 'text-white/45 opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {id}
                </span>
                <span
                  className={`h-[2px] transition-all duration-500 ${
                    isActive ? 'w-8 bg-violet' : 'w-3 bg-white/20 group-hover:w-5 group-hover:bg-white/55'
                  }`}
                />
              </a>
            );
          })}
        </div>
      </nav>

      <main className="relative z-10">
        <Hero ready={ready} featuredEvent={eventsState.featuredEvent} />
        <About />
        <Domains />
        <Events eventsState={eventsState} />
        <Projects />
        <Team />
        <Join />
        <TerminalSection />
        <Contact />
      </main>

      <Footer />
      <JoinClubModal />
    </div>
  );
}

export default App;
