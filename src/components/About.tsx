import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useScroll } from 'framer-motion';
import { Code2, GitBranch, Mic, Trophy, Users, Zap } from 'lucide-react';
import { ABOUT_STORY, CLUB_STATS, CORE_ACTIVITIES } from '../data/clubData';
import { usePublicContent } from '../lib/usePublicContent';
import { mapEvent, mapMember, mapProject } from '../lib/contentMappers';
import type { EventRecord, ProjectItem } from '../data/clubData';
import type { PublicMember } from '../lib/publicQueries';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { CountUp, Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import { FluidTabs, SpotlightCard } from './ui/WatermelonPrimitives';

const STAGES = [
  { id: 'origin', step: '01', kicker: 'Est. 2022 · BBIT Kolkata', heading: 'Origin & Community' },
  { id: 'mission', step: '02', kicker: ABOUT_STORY.mission.label, heading: 'Empowering Builders' },
  { id: 'vision', step: '03', kicker: ABOUT_STORY.vision.label, heading: 'Campus to Industry' },
];

const ACTIVITY_ICONS: Record<string, ReactNode> = {
  code: <Code2 className="h-4 w-4" />,
  trophy: <Trophy className="h-4 w-4" />,
  git: <GitBranch className="h-4 w-4" />,
  mic: <Mic className="h-4 w-4" />,
  cpu: <Zap className="h-4 w-4" />,
  users: <Users className="h-4 w-4" />,
};

export function About() {
  const reduced = usePrefersReducedMotion();

  // Counts come from the same tables the dashboard writes, so the telemetry
  // panel cannot drift away from what the club has actually published.
  const { data: liveEvents } = usePublicContent<EventRecord>('events', [], { map: mapEvent });
  const { data: liveProjects } = usePublicContent<ProjectItem>('projects', [], { map: mapProject });
  const { data: liveMembers } = usePublicContent<PublicMember>('members', [], { map: mapMember });

  const stats = useMemo<typeof CLUB_STATS>(() => {
    const published = { members: liveMembers.length, events: liveEvents.length, projects: liveProjects.length };
    // Fall back per-figure to the bundled baseline until rows exist.
    return CLUB_STATS.map((stat) => {
      if (stat.label === 'Active members' && published.members) {
        return { ...stat, value: published.members };
      }
      if (stat.label === 'Events hosted' && published.events) {
        return { ...stat, value: published.events };
      }
      if (stat.label === 'Club projects' && published.projects) {
        return { ...stat, value: published.projects };
      }
      return stat;
    });
  }, [liveEvents.length, liveProjects.length, liveMembers.length]);

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeStage, setActiveStage] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.35', 'end 0.7'],
  });

  scrollYProgress.on('change', (v) => {
    if (Date.now() < lockUntil) return;
    setActiveStage(Math.min(2, Math.max(0, Math.floor(v * 3))));
  });

  const hoverStage = (idx: number) => {
    if (Date.now() < lockUntil) return;
    setActiveStage(idx);
  };

  const jumpStage = (idx: number) => {
    setLockUntil(Date.now() + 1400);
    setActiveStage(idx);
    cardRefs.current[idx]?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  return (
    <section id="about" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="01">About the club</Eyebrow>

        <div className="mt-10 max-w-4xl lg:mt-16">
          <h2 className="font-display text-[clamp(2.5rem,6.4vw,6.2rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
            <WordReveal text="More than just" />{' '}
            <span className="font-editorial text-[1.12em] font-normal tracking-[-0.01em] text-violet-soft italic">
              <WordReveal text="writing code." delay={0.14} />
            </span>
          </h2>
        </div>

        <div ref={sectionRef} className="mt-14 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-12 lg:col-span-6 lg:space-y-24">
            {[
              {
                chapter: 'Chapter 01 · Origin',
                badge: `Founded ${ABOUT_STORY.lead.includes('2022') ? '2022' : ''}`,
                content: (
                  <>
                    <p className="mt-5 text-lg leading-relaxed text-white/90 sm:text-xl">{ABOUT_STORY.lead}</p>
                    <p className="mt-4 text-[15px] leading-relaxed text-mist">{ABOUT_STORY.body}</p>
                    <p className="mt-6 border-l border-violet/60 pl-5 font-editorial text-2xl leading-snug text-white italic sm:text-[28px]">
                      “{ABOUT_STORY.tagline}”
                    </p>
                  </>
                ),
              },
              {
                chapter: `Chapter 02 · ${ABOUT_STORY.mission.label}`,
                badge: '4 Execution Loops',
                content: (
                  <>
                    <p className="mt-5 text-lg leading-relaxed text-white/90">{ABOUT_STORY.mission.text}</p>
                    <ul className="mt-6 space-y-3 border-t border-white/8 pt-5">
                      {ABOUT_STORY.mission.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-3 text-sm text-mist">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-violet" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ),
              },
              {
                chapter: `Chapter 03 · ${ABOUT_STORY.vision.label}`,
                badge: 'Long-Term Horizon',
                content: (
                  <>
                    <p className="mt-5 text-lg leading-relaxed text-white/90">{ABOUT_STORY.vision.text}</p>
                    <ul className="mt-6 space-y-3 border-t border-white/8 pt-5">
                      {ABOUT_STORY.vision.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-3 text-sm text-mist">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-terminal" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ),
              },
            ].map((block, idx) => (
              <div
                key={block.chapter}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                onMouseEnter={() => hoverStage(idx)}
                className={`rounded-3xl border p-6 transition-colors duration-500 sm:p-8 ${
                  activeStage === idx ? 'border-violet/40 bg-ink-2' : 'border-white/8 bg-ink-2/40'
                }`}
              >
                <div className="flex items-center justify-between font-mono-tech text-[10.5px] tracking-[0.28em] uppercase">
                  <span className="text-violet-soft">{block.chapter}</span>
                  <span className="text-white/40">{block.badge}</span>
                </div>
                {block.content}
              </div>
            ))}
          </div>

          <div className="lg:col-span-6">
            <div className="lg:sticky lg:top-28">
              <div className="overflow-hidden rounded-3xl border border-white/10 bg-ink-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-white/[0.02] px-5 py-4 sm:px-6">
                  <FluidTabs
                    ariaLabel="About the club story stages"
                    tabs={STAGES.map((s) => ({ id: s.id, label: `${s.step} · ${s.id}` }))}
                    activeId={STAGES[activeStage].id}
                    onChange={(id) => jumpStage(STAGES.findIndex((s) => s.id === id))}
                  />
                  <span className="font-mono-tech text-[10px] tracking-[0.24em] text-white/40 uppercase">
                    0{activeStage + 1} / 03
                  </span>
                </div>

                <div className="relative min-h-[380px] p-6 sm:min-h-[420px] sm:p-8">
                  <div className="bg-dots pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(65%_65%_at_50%_50%,black,transparent)]" />
                  <AnimatePresence mode="wait">
                    {activeStage === 0 && (
                      <motion.div
                        key="stage-origin"
                        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduced ? undefined : { opacity: 0, y: -16, scale: 0.98 }}
                        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                        className="relative flex h-full flex-col justify-between"
                      >
                        <div className="flex items-center justify-between font-mono-tech text-[10.5px] tracking-[0.24em] text-violet-soft uppercase">
                          <span>Verified Club Telemetry</span>
                          <span>Founded by Vicky Prasad Mahato</span>
                        </div>
                        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/8 bg-white/8">
                          {stats.map((stat) => (
                            <div key={stat.label} className="bg-ink p-5 sm:p-6">
                              <div className="font-display text-3xl leading-none font-semibold tracking-[-0.04em] text-white sm:text-5xl">
                                <CountUp value={stat.value} suffix={stat.suffix} />
                              </div>
                              <div className="mt-3 text-sm font-medium text-white/90">{stat.label}</div>
                              <div className="mt-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/40 uppercase">
                                {stat.note}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="mt-6 flex items-center justify-between rounded-2xl border border-white/8 bg-ink/80 px-4 py-3 font-mono-tech text-[10.5px] tracking-[0.2em] text-mist uppercase">
                          <span>Budge Budge Institute of Technology</span>
                          <span className="text-terminal">Active · Kolkata</span>
                        </div>
                      </motion.div>
                    )}
                    {activeStage === 1 && (
                      <motion.div
                        key="stage-mission"
                        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduced ? undefined : { opacity: 0, y: -16, scale: 0.98 }}
                        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                        className="relative flex h-full flex-col justify-between"
                      >
                        <div>
                          <span className="font-mono-tech text-[10.5px] tracking-[0.26em] text-violet-soft uppercase">
                            Execution Architecture · {ABOUT_STORY.mission.label}
                          </span>
                          <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                            Four weekly engines turning beginners into builders.
                          </h3>
                        </div>
                        <div className="mt-6 space-y-2.5">
                          {ABOUT_STORY.mission.points.map((pt, idx) => (
                            <motion.div
                              key={pt}
                              initial={reduced ? false : { opacity: 0, x: 16 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: idx * 0.06, duration: 0.4, ease: EASE_OUT_EXPO }}
                              className="flex items-center gap-4 rounded-2xl border border-white/8 bg-ink/85 px-4 py-3.5"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-violet/35 bg-violet/15 font-mono-tech text-[11px] text-violet-soft">
                                0{idx + 1}
                              </span>
                              <span className="text-sm font-medium text-white/90">{pt}</span>
                            </motion.div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                    {activeStage === 2 && (
                      <motion.div
                        key="stage-vision"
                        initial={reduced ? false : { opacity: 0, y: 18, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={reduced ? undefined : { opacity: 0, y: -16, scale: 0.98 }}
                        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                        className="relative flex h-full flex-col justify-between"
                      >
                        <div>
                          <span className="font-mono-tech text-[10.5px] tracking-[0.26em] text-terminal uppercase">
                            Campus-to-Industry Trajectory · {ABOUT_STORY.vision.label}
                          </span>
                          <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                            Portfolios, open-source commits & national rankings.
                          </h3>
                        </div>
                        <div className="mt-6 grid gap-3 sm:grid-cols-2">
                          {ABOUT_STORY.vision.points.map((pt, idx) => (
                            <motion.div
                              key={pt}
                              initial={reduced ? false : { opacity: 0, y: 14 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.07, duration: 0.4, ease: EASE_OUT_EXPO }}
                              className="flex flex-col justify-between rounded-2xl border border-white/8 bg-ink/85 p-4"
                            >
                              <span className="font-mono-tech text-[10px] tracking-[0.24em] text-terminal uppercase">
                                Vector 0{idx + 1}
                              </span>
                              <p className="mt-3 text-sm leading-snug font-medium text-white/90">{pt}</p>
                            </motion.div>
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

        <div className="mt-24 lg:mt-32">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">Our core activities</span>
              <h3 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">What we do</h3>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-mist">
              Six pillars that define how we learn, compete, build, and grow together as a community.
            </p>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_ACTIVITIES.map((activity, idx) => (
              <StaggerCard key={activity.index} index={idx} columns={3}>
                <SpotlightCard className="h-full p-7 sm:p-9">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet/30 bg-violet/10 text-violet-soft">
                      {ACTIVITY_ICONS[activity.iconKey]}
                    </span>
                    <span className="font-mono-tech text-[11px] tracking-[0.3em] text-violet/80">{activity.index}</span>
                  </div>
                  <h4 className="mt-8 font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                    {activity.title}
                  </h4>
                  <p className="mt-3 text-sm leading-relaxed text-mist">{activity.body}</p>
                  <p className="mt-5 border-t border-white/8 pt-3 font-mono-tech text-[9.5px] tracking-[0.22em] text-white/40 uppercase">
                    {activity.cadence}
                  </p>
                </SpotlightCard>
              </StaggerCard>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
