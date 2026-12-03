import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import { ArrowUpRight, Calendar, ChevronDown, Clock, MapPin, Trophy } from 'lucide-react';
import { EVENTS as STATIC_EVENTS, HALL_OF_FAME, CLUB, type EventRecord } from '../data/clubData';
import { usePublicContent } from '../lib/usePublicContent';
import { useEventRegistration } from '../lib/eventRegistration';
import { mapEvent } from '../lib/contentMappers';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import { FluidTabs } from './ui/WatermelonPrimitives';

const BASE_KIND_FILTERS = ['All', 'Weekly class', 'College seminar'] as const;

export function Events() {
  const { openRegistration } = useEventRegistration();

  // Live events from the admin dashboard, with the bundled archive as fallback.
  const { data: events } = usePublicContent<EventRecord>('events', STATIC_EVENTS, {
    order: 'starts_at',
    ascending: false,
    map: mapEvent,
  });

  // Headline counters follow whatever the dashboard has published.
  const eventStats = useMemo(() => {
    const upcoming = events.filter((e) => e.timing === 'upcoming').length;
    return { total: events.length, upcoming };
  }, [events]);

  // The dashboard can publish any kind, so the filter row grows to fit.
  const kindFilters = useMemo(() => {
    const extra = [...new Set(events.map((e) => e.kind))].filter(
      (k) => !BASE_KIND_FILTERS.includes(k as (typeof BASE_KIND_FILTERS)[number])
    );
    return [...BASE_KIND_FILTERS, ...extra];
  }, [events]);

  const reduced = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [kindFilter, setKindFilter] = useState<string>('All');

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.55', 'end 0.65'],
  });
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 160, damping: 28, restDelta: 0.001 });

  scrollYProgress.on('change', (v) => {
    const idx = Math.min(events.length - 1, Math.max(0, Math.floor(v * events.length)));
    setActive(idx);
  });

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpTo = (idx: number) => {
    setActive(idx);
    cardRefs.current[idx]?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  };

  const filteredEvents = useMemo(() => {
    if (kindFilter === 'All') return events;
    return events.filter((ev) => ev.kind === kindFilter);
  }, [events, kindFilter]);

  // Live data replaces the bundled archive after load, so the selected index
  // can point past the end of the shorter list. Clamp it for rendering.
  const activeIndex = Math.min(active, Math.max(0, events.length - 1));
  const currentEvent = events[activeIndex];

  return (
    <section id="events" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="03">Featured events & chronology</Eyebrow>

        <div className="mt-10 flex flex-col justify-between gap-8 lg:mt-16 lg:flex-row lg:items-end">
          <h2 className="font-display text-[clamp(2.4rem,5.6vw,5.4rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
            <WordReveal text="Sessions &" />{' '}
            <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
              <WordReveal text="gatherings." delay={0.12} />
            </span>
          </h2>
          <Reveal delay={0.15} className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 font-mono-tech text-[11px] tracking-[0.2em] text-white/70 uppercase">
              <Calendar className="h-3.5 w-3.5 text-violet" />
              {eventStats.total} archive records
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 font-mono-tech text-[11px] tracking-[0.2em] text-white/70 uppercase">
              {eventStats.upcoming} upcoming · {eventStats.total - eventStats.upcoming} archived
            </span>
          </Reveal>
        </div>

        <Reveal delay={0.2}>
          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-mist">
            {eventStats.upcoming > 0
              ? `${eventStats.upcoming} gathering${eventStats.upcoming === 1 ? '' : 's'} still ahead — register early to secure your spot.`
              : 'No upcoming events seeded — the next gathering is TBA. Join us at our next gathering — register early to secure your spot.'}
          </p>
        </Reveal>

        {/* Interactive kind filter — reference: Watermelon UI `filter-disclosure` / `fluid-tabs` */}
        <Reveal delay={0.25} className="mt-8">
          <FluidTabs
            ariaLabel="Filter events by kind"
            tabs={kindFilters.map((k) => ({
              id: k,
              label: k,
              count: k === 'All' ? events.length : events.filter((e) => e.kind === k).length,
            }))}
            activeId={kindFilter}
            onChange={(id) => setKindFilter(id)}
          />
        </Reveal>

        <div ref={sectionRef} className="mt-14 grid gap-10 lg:mt-20 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            <div className="rounded-3xl border border-white/8 bg-ink-2 p-6 sm:p-7 lg:sticky lg:top-28">
              <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-[0.26em] text-white/45 uppercase">
                <span>Active Milestone</span>
                <span className="text-violet-soft">
                  {String(events.length ? activeIndex + 1 : 0).padStart(2, '0')} /{' '}
                  {String(events.length).padStart(2, '0')}
                </span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentEvent.id}
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -10 }}
                  transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
                  className="mt-4"
                >
                  <div className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                    {currentEvent.date}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 font-mono-tech text-[11px] tracking-[0.18em] text-mist uppercase">
                    {currentEvent.time && (
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3 w-3 text-violet" />
                        {currentEvent.time}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 text-violet" />
                      {currentEvent.location}
                    </span>
                  </div>
                  {currentEvent.poster && (
                    <img
                      src={currentEvent.poster}
                      alt={`${currentEvent.title} poster`}
                      loading="lazy"
                      className="mt-4 h-36 w-full rounded-2xl border border-white/10 object-cover"
                    />
                  )}
                  <p className="mt-4 line-clamp-2 text-xs leading-relaxed text-white/75">{currentEvent.title}</p>
                </motion.div>
              </AnimatePresence>

              <div className="mt-6 space-y-1.5 border-t border-white/8 pt-5">
                {events.map((ev, idx) => {
                  const passed = idx <= activeIndex;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => jumpTo(idx)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left font-mono-tech text-[10.5px] tracking-[0.16em] uppercase transition-colors ${
                        isActive
                          ? 'bg-violet/15 text-white'
                          : passed
                          ? 'text-white/70 hover:bg-white/[0.03]'
                          : 'text-white/35 hover:text-white/70'
                      }`}
                    >
                      <span>
                        0{idx + 1} · {ev.date}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isActive ? 'bg-violet' : passed ? 'bg-violet/50' : 'bg-white/15'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {currentEvent?.timing === 'upcoming' && (
                <button
                  type="button"
                  onClick={() =>
                    openRegistration({
                      id: currentEvent.id,
                      title: currentEvent.title,
                      date: currentEvent.date,
                      time: currentEvent.time,
                      location: currentEvent.location,
                    })
                  }
                  className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-ink uppercase transition-colors hover:bg-violet-soft"
                >
                  Register for this event
                </button>
              )}

              <div className="mt-6 border-t border-white/8 pt-4">
                <a
                  href={CLUB.eventsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-2 font-mono-tech text-[11px] tracking-[0.22em] text-violet-soft uppercase transition-colors hover:text-white"
                >
                  <span>Open event registry</span>
                </a>
              </div>
            </div>
          </div>

          <div className="relative pl-7 sm:pl-10 lg:col-span-8">
            <div aria-hidden="true" className="absolute top-2 bottom-2 left-2 w-[2px] bg-white/10 sm:left-3" />
            <motion.div
              aria-hidden="true"
              style={{ scaleY: reduced ? 1 : smoothProgress, transformOrigin: 'top', willChange: 'transform' }}
              className="absolute top-2 bottom-2 left-2 w-[2px] bg-gradient-to-b from-violet via-violet-soft to-terminal sm:left-3"
            />
            <div className="space-y-6">
              {filteredEvents.map((ev) => {
                const idx = events.findIndex((e) => e.id === ev.id);
                const passed = idx <= activeIndex;
                const tooLong = ev.description.length > 175;
                const isOpen = !!expanded[ev.id];
                return (
                  <motion.article
                    key={ev.id}
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    initial={reduced ? false : { opacity: 0, y: 26 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.75, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                    onMouseEnter={() => setActive(idx)}
                    className={`group relative rounded-3xl border p-6 transition-colors duration-500 sm:p-8 ${
                      idx === activeIndex ? 'border-violet/40 bg-ink-2' : 'border-white/8 bg-ink-2/60 hover:border-white/18'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-8 -left-[27px] flex h-4 w-4 items-center justify-center rounded-full border transition-transform duration-300 sm:-left-[35px] ${
                        passed ? 'scale-110 border-violet bg-ink' : 'scale-100 border-white/25 bg-ink'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full transition-colors ${passed ? 'bg-violet' : 'bg-white/25'}`} />
                    </span>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-[11px] tracking-[0.25em] text-violet/90">0{idx + 1}</span>
                        <span className="rounded-full border border-violet/30 bg-violet/10 px-3 py-1 font-mono-tech text-[10px] tracking-[0.2em] text-violet-soft uppercase">
                          {ev.kind}
                        </span>
                        <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/40 uppercase">{ev.mode}</span>
                        {ev.extras?.map((extra) => (
                          <span
                            key={extra}
                            className="rounded-full border border-terminal/30 bg-terminal/10 px-3 py-1 font-mono-tech text-[10px] tracking-[0.2em] text-terminal uppercase"
                          >
                            {extra}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono-tech text-[11px] tracking-[0.18em] text-white/55 uppercase">
                        {[ev.date, ev.time].filter(Boolean).join(' · ')}
                      </span>
                    </div>

                    <div className="mt-4 flex gap-4 sm:gap-5">
                      {ev.poster && (
                        <img
                          src={ev.poster}
                          alt={`${ev.title} poster`}
                          loading="lazy"
                          className={`shrink-0 rounded-2xl border border-white/10 object-cover ${
                            isOpen ? 'h-40 w-28 sm:h-48 sm:w-36' : 'h-24 w-20 sm:h-28 sm:w-24'
                          }`}
                        />
                      )}
                      <div className="min-w-0">
                        <h3 className="font-display text-xl leading-snug font-semibold tracking-tight text-white sm:text-2xl">
                          {ev.title}
                        </h3>
                        <p className={`mt-3 text-sm leading-relaxed text-mist ${tooLong && !isOpen ? 'line-clamp-2' : ''}`}>
                          {ev.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10.5px] tracking-[0.18em] text-white/45 uppercase">
                          <MapPin className="h-3.5 w-3.5 text-violet" />
                          {ev.location}
                        </span>
                        {ev.timing === 'upcoming' && (
                          <button
                            type="button"
                            onClick={() =>
                              openRegistration({
                                id: ev.id,
                                title: ev.title,
                                date: ev.date,
                                time: ev.time,
                                location: ev.location,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-violet/40 bg-violet/12 px-3.5 py-1.5 font-mono-tech text-[10px] tracking-[0.18em] text-violet-soft uppercase transition-colors hover:bg-violet/25 hover:text-white"
                          >
                            Register
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {tooLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(ev.id)}
                          aria-expanded={isOpen}
                          className="inline-flex cursor-pointer items-center gap-1.5 font-mono-tech text-[10.5px] tracking-[0.2em] text-violet-soft uppercase transition-colors hover:text-white"
                        >
                          <span>{isOpen ? 'Show less' : 'Read full session note'}</span>
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                    </div>
                  </motion.article>
                );
              })}
              {filteredEvents.length === 0 && (
                <div className="rounded-3xl border border-dashed border-white/15 bg-ink-2/40 p-10 text-center">
                  <p className="font-mono-tech text-xs tracking-[0.2em] text-white/45 uppercase">
                    No records in this filter yet.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-24 lg:mt-32">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-2 font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
                <Trophy className="h-3.5 w-3.5 text-violet" />
                Hall of fame
              </span>
              <h3 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                Our legacy of competitions.
              </h3>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-mist">
              The teams and individuals who represented the club in national hackathons and competitions.
            </p>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {HALL_OF_FAME.map((item, idx) => (
              <StaggerCard
                key={`${item.title}-${item.year}-${item.rank}`}
                index={idx}
                columns={5}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-6 transition-transform duration-500 hover:-translate-y-1 ${
                  idx === 0 ? 'border-violet/35 bg-gradient-to-b from-violet/12 to-ink-2' : 'border-white/8 bg-ink-2 hover:border-violet/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase">
                    <span>{item.year}</span>
                    <span className="text-violet-soft">{item.rank}</span>
                  </div>
                  <h4 className="mt-6 font-display text-xl leading-tight font-semibold tracking-tight text-white">{item.title}</h4>
                </div>
                <ul className="mt-8 space-y-1.5 border-t border-white/8 pt-4">
                  {item.team.map((member) => (
                    <li key={member} className="text-xs text-mist">
                      {member}
                    </li>
                  ))}
                </ul>
              </StaggerCard>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
