import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  MapPin,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { HALL_OF_FAME } from '../data/clubData';
import { parseGoogleFormInput } from '../lib/googleForms';
import type { PublicEventItem, PublicEventsState } from '../lib/publicEvents';
import { EASE_OUT_EXPO, usePrefersReducedMotion } from '../lib/utils';
// Registration dialogs (Google Form + built-in) are only needed after a click,
// so they are split out of the initial bundle.
const EventGoogleFormModal = lazy(() =>
  import('./EventFormModal').then((m) => ({ default: m.EventGoogleFormModal }))
);
const EventBuiltInRegistrationModal = lazy(() =>
  import('./EventFormModal').then((m) => ({ default: m.EventBuiltInRegistrationModal }))
);
import { openJoinClubModal } from '../lib/joinModal';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import { FluidTabs } from './ui/WatermelonPrimitives';
import { BorderGlow } from './ui/BorderGlow';

function EventRegistrationActions({
  event,
  compact = false,
  onOpenGoogleForm,
  onOpenBuiltIn,
}: {
  event: PublicEventItem;
  compact?: boolean;
  onOpenGoogleForm: (ev: PublicEventItem) => void;
  onOpenBuiltIn: (ev: PublicEventItem) => void;
}) {
  if (event.source !== 'live' || !event.registrationOpen) return null;

  const formInfo = parseGoogleFormInput(event.googleFormUrl);
  const hasGoogleForm = !formInfo.empty && formInfo.valid;

  if (hasGoogleForm) {
    if (formInfo.embedUrl) {
      return (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenGoogleForm(event)}
            className={`group/cta inline-flex cursor-pointer items-center gap-2 rounded-full bg-white font-semibold tracking-[0.15em] text-ink uppercase transition-all duration-300 hover:bg-violet-soft ${
              compact ? 'px-4 py-2 text-[10.5px]' : 'px-5 py-2.5 text-[11.5px]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-ink" />
            <span>Register · Fill Form</span>
          </button>
          {formInfo.externalUrl && (
            <a
              href={formInfo.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.03] font-mono-tech tracking-[0.16em] text-white/75 uppercase transition-colors hover:border-violet/50 hover:bg-violet/10 hover:text-white ${
                compact ? 'px-3 py-1.5 text-[9.5px]' : 'px-4 py-2.5 text-[10.5px]'
              }`}
            >
              <span>Open Google Form</span>
              <ArrowUpRight className="h-3 w-3" />
            </a>
          )}
        </div>
      );
    }

    if (formInfo.externalUrl) {
      return (
        <a
          href={formInfo.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`group/cta inline-flex items-center gap-2 rounded-full bg-white font-semibold tracking-[0.15em] text-ink uppercase transition-all duration-300 hover:bg-violet-soft ${
            compact ? 'px-4 py-2 text-[10.5px]' : 'px-5 py-2.5 text-[11.5px]'
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-ink" />
          <span>Register · Google Form</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/cta:translate-x-0.5 group-hover/cta:-translate-y-0.5" />
        </a>
      );
    }
  }

  return (
    <button
      type="button"
      onClick={() => onOpenBuiltIn(event)}
      className={`inline-flex cursor-pointer items-center gap-2 rounded-full bg-white font-semibold tracking-[0.15em] text-ink uppercase transition-all duration-300 hover:bg-violet-soft ${
        compact ? 'px-4 py-2 text-[10.5px]' : 'px-5 py-2.5 text-[11.5px]'
      }`}
    >
      <Sparkles className="h-3.5 w-3.5 text-ink" />
      <span>Register now</span>
    </button>
  );
}

export function Events({ eventsState }: { eventsState: PublicEventsState }) {
  const { events, activeEvents, archiveCount, loading } = eventsState;

  const reduced = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const handledUrlParam = useRef(false);

  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [kindFilter, setKindFilter] = useState<string>('All');
  const [googleFormEvent, setGoogleFormEvent] = useState<PublicEventItem | null>(null);
  // The registration dialogs are code-split. `modalsMounted` flips on the first
  // open request and stays true afterwards, so close transitions still animate
  // and the chunk is only ever fetched once.
  const [modalsMounted, setModalsMounted] = useState(false);
  const [builtInRegEvent, setBuiltInRegEvent] = useState<PublicEventItem | null>(null);

  const openGoogleFormModal = useCallback((ev: PublicEventItem | null) => {
    if (ev) setModalsMounted(true);
    setGoogleFormEvent(ev);
  }, []);
  const openBuiltInModal = useCallback((ev: PublicEventItem | null) => {
    if (ev) setModalsMounted(true);
    setBuiltInRegEvent(ev);
  }, []);

  const kindTabs = useMemo(() => {
    const distinctKinds: string[] = [];
    for (const ev of events) {
      if (!distinctKinds.includes(ev.kind)) distinctKinds.push(ev.kind);
    }
    return ['All', ...distinctKinds];
  }, [events]);

  const activeFilter = kindTabs.includes(kindFilter) ? kindFilter : 'All';

  const filteredEvents = useMemo(() => {
    if (activeFilter === 'All') return events;
    return events.filter((ev) => ev.kind === activeFilter);
  }, [events, activeFilter]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.55', 'end 0.65'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 28,
    restDelta: 0.001,
  });

  useEffect(() => {
    if (events.length === 0) return;
    return scrollYProgress.on('change', (v) => {
      const idx = Math.min(events.length - 1, Math.max(0, Math.floor(v * events.length)));
      setActive(idx);
    });
  }, [scrollYProgress, events.length]);

  // Support deep links like `/?event=<uuid>#events` so shared links open the form directly.
  useEffect(() => {
    if (handledUrlParam.current || events.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('event');
    if (!targetId) return;

    const match = events.find((ev) => ev.id === targetId && ev.registrationOpen);
    if (!match) return;
    handledUrlParam.current = true;

    document.getElementById('events')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    queueMicrotask(() => {
      if (match.googleFormUrl) {
        openGoogleFormModal(match);
      } else if (match.source === 'live') {
        openBuiltInModal(match);
      }
    });
  }, [events, reduced, openGoogleFormModal, openBuiltInModal]);

  // Listen for custom open-event-form triggers (e.g. from Hero banner).
  useEffect(() => {
    const handler = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const match = events.find((ev) => ev.id === id && ev.registrationOpen);
      if (!match) return;
      if (match.googleFormUrl) {
        const info = parseGoogleFormInput(match.googleFormUrl);
        if (info.embedUrl) {
          openGoogleFormModal(match);
        } else if (info.externalUrl) {
          window.open(info.externalUrl, '_blank', 'noopener,noreferrer');
        }
      } else if (match.source === 'live') {
        openBuiltInModal(match);
      }
    };
    window.addEventListener('coders:open-event-form', handler);
    return () => window.removeEventListener('coders:open-event-form', handler);
  }, [events, openGoogleFormModal, openBuiltInModal]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpTo = (idx: number) => {
    setActive(idx);
    cardRefs.current[idx]?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  const safeActive = Math.min(active, Math.max(0, events.length - 1));
  const currentEvent = events[safeActive] ?? events[0];
  const formatIdx = (n: number) => String(n + 1).padStart(2, '0');

  const headerNote =
    activeEvents.length > 0
      ? `${activeEvents.length} organized ${activeEvents.length === 1 ? 'session is' : 'sessions are'} currently open for registration — fill out the form below to confirm your spot.`
      : events.length > 0
        ? 'Browse past club sessions below — new workshops and gatherings open for registration here as soon as they are scheduled.'
        : 'Upcoming sessions, weekly classes, and hackathons will appear here once published by the club team.';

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
              {archiveCount} archive {archiveCount === 1 ? 'record' : 'records'}
            </span>
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono-tech text-[11px] tracking-[0.2em] uppercase ${
                activeEvents.length > 0
                  ? 'border-terminal/35 bg-terminal/10 text-terminal'
                  : 'border-white/10 bg-white/[0.03] text-white/70'
              }`}
            >
              {activeEvents.length > 0 && (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-terminal opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-terminal" />
                </span>
              )}
              {activeEvents.length} active · open now
            </span>
          </Reveal>
        </div>

        <Reveal delay={0.2}>
          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-mist">{headerNote}</p>
        </Reveal>

        {/* Interactive kind filter */}
        {events.length > 0 && (
          <Reveal delay={0.25} className="mt-8">
            <FluidTabs
              ariaLabel="Filter events by kind"
              tabs={kindTabs.map((k) => ({
                id: k,
                label: k,
                count: k === 'All' ? events.length : events.filter((e) => e.kind === k).length,
              }))}
              activeId={activeFilter}
              onChange={(id) => setKindFilter(id)}
            />
          </Reveal>
        )}

        {loading && events.length === 0 ? (
          <div ref={sectionRef} className="mt-14 rounded-3xl border border-white/8 bg-ink-2/60 p-10 text-center lg:mt-20">
            <p className="font-mono-tech text-xs tracking-[0.22em] text-white/45 uppercase">
              Loading club sessions…
            </p>
          </div>
        ) : events.length === 0 ? (
          <div
            ref={sectionRef}
            className="mt-14 rounded-3xl border border-dashed border-white/12 bg-ink-2/60 p-10 text-center sm:p-14 lg:mt-20"
          >
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-violet/25 bg-violet/10">
              <Calendar className="h-5 w-5 text-violet-soft" />
            </div>
            <h3 className="mt-5 font-display text-2xl font-semibold tracking-tight text-white">
              No sessions scheduled right now
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-mist">
              Workshops, weekly coding classes, seminars, and hackathons added by the club admins appear here automatically.
            </p>
          </div>
        ) : (
        <div ref={sectionRef} className="mt-14 grid gap-10 lg:mt-20 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            {currentEvent && (
              <div className="rounded-3xl border border-white/8 bg-ink-2 p-6 sm:p-7 lg:sticky lg:top-28">
                <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-[0.26em] text-white/45 uppercase">
                  <span>Active Milestone</span>
                  <span className="text-violet-soft">
                    {formatIdx(safeActive)} / {formatIdx(events.length - 1)}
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
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3 w-3 text-violet" />
                        {currentEvent.time}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-violet" />
                        {currentEvent.location}
                      </span>
                    </div>
                    <p className="mt-4 line-clamp-2 text-xs leading-relaxed text-white/75">
                      {currentEvent.title}
                    </p>

                    {currentEvent.source === 'live' && currentEvent.registrationOpen && (
                      <div className="mt-4 pt-1">
                        <EventRegistrationActions
                          event={currentEvent}
                          compact
                          onOpenGoogleForm={openGoogleFormModal}
                          onOpenBuiltIn={openBuiltInModal}
                        />
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="mt-6 space-y-1.5 border-t border-white/8 pt-5">
                  {events.map((ev, idx) => {
                    const passed = idx <= safeActive;
                    const isActive = idx === safeActive;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => jumpTo(idx)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left font-mono-tech text-[10.5px] tracking-[0.16em] uppercase transition-colors ${
                          isActive
                            ? 'bg-violet/15 text-white'
                            : passed
                              ? 'text-white/70 hover:bg-white/[0.03]'
                              : 'text-white/35 hover:text-white/70'
                        }`}
                      >
                        <span className="truncate">
                          {formatIdx(idx)} · {ev.date}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {ev.source === 'live' && ev.registrationOpen && (
                            <span className="rounded bg-terminal/15 px-1.5 py-0.5 text-[8.5px] tracking-[0.12em] text-terminal">
                              OPEN
                            </span>
                          )}
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isActive ? 'bg-violet' : passed ? 'bg-violet/50' : 'bg-white/15'
                            }`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 border-t border-white/8 pt-4">
                  <button
                    type="button"
                    onClick={() => openJoinClubModal()}
                    className="group inline-flex cursor-pointer items-center gap-2 font-mono-tech text-[11px] tracking-[0.22em] text-violet-soft uppercase transition-colors hover:text-white"
                  >
                    <span>Join the club for session updates</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="relative pl-7 sm:pl-10 lg:col-span-8">
            <div
              aria-hidden="true"
              className="absolute top-2 bottom-2 left-2 w-[2px] bg-white/10 sm:left-3"
            />
            <motion.div
              aria-hidden="true"
              style={{
                scaleY: reduced ? 1 : smoothProgress,
                transformOrigin: 'top',
                willChange: 'transform',
              }}
              className="absolute top-2 bottom-2 left-2 w-[2px] bg-gradient-to-b from-violet via-violet-soft to-terminal sm:left-3"
            />
            <div className="space-y-6">
              {filteredEvents.map((ev) => {
                const idx = events.findIndex((e) => e.id === ev.id);
                const passed = idx <= safeActive;
                const tooLong = ev.description.length > 175;
                const isOpen = !!expanded[ev.id];
                const isLiveOpen = ev.source === 'live' && ev.registrationOpen;
                return (
                  <motion.article
                    key={ev.id}
                    ref={(el) => {
                      if (idx >= 0) cardRefs.current[idx] = el;
                    }}
                    initial={reduced ? false : { opacity: 0, y: 26 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.75, delay: Math.min(idx, 5) * 0.06, ease: EASE_OUT_EXPO }}
                    onMouseEnter={() => {
                      if (idx >= 0) setActive(idx);
                    }}
                    className={`group relative rounded-3xl border p-6 transition-colors duration-500 sm:p-8 ${
                      isLiveOpen
                        ? 'border-violet/45 bg-[linear-gradient(160deg,rgba(155,109,255,0.10),rgba(13,10,20,0.94)_58%)]'
                        : idx === safeActive
                          ? 'border-violet/40 bg-ink-2'
                          : 'border-white/8 bg-ink-2/60 hover:border-white/18'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-8 -left-[27px] flex h-4 w-4 items-center justify-center rounded-full border transition-transform duration-300 sm:-left-[35px] ${
                        isLiveOpen
                          ? 'scale-110 border-terminal bg-ink'
                          : passed
                            ? 'scale-110 border-violet bg-ink'
                            : 'scale-100 border-white/25 bg-ink'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full transition-colors ${
                          isLiveOpen ? 'bg-terminal' : passed ? 'bg-violet' : 'bg-white/25'
                        }`}
                      />
                    </span>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-[11px] tracking-[0.25em] text-violet/90">
                          {formatIdx(Math.max(0, idx))}
                        </span>
                        <span className="rounded-full border border-violet/30 bg-violet/10 px-3 py-1 font-mono-tech text-[10px] tracking-[0.2em] text-violet-soft uppercase">
                          {ev.kind}
                        </span>
                        <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/40 uppercase">
                          {ev.mode}
                        </span>
                        {ev.source === 'live' &&
                          (ev.registrationOpen ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-terminal/35 bg-terminal/12 px-3 py-1 font-mono-tech text-[10px] tracking-[0.18em] text-terminal uppercase">
                              <span className="h-1.5 w-1.5 rounded-full bg-terminal" />
                              Registration Open
                            </span>
                          ) : (
                            <span className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 font-mono-tech text-[10px] tracking-[0.18em] text-white/45 uppercase">
                              Closed
                            </span>
                          ))}
                        {ev.capacity ? (
                          <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] tracking-[0.18em] text-white/50 uppercase">
                            <Users className="h-3 w-3 text-violet" />
                            {ev.capacity} seats
                          </span>
                        ) : null}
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
                        {ev.date} · {ev.time}
                      </span>
                    </div>

                    {ev.posterUrl && (
                      <div className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-black/40">
                        <img
                          src={ev.posterUrl}
                          alt={`Poster for ${ev.title}`}
                          loading="lazy"
                          decoding="async"
                          className="max-h-[320px] w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                        />
                      </div>
                    )}

                    <h3 className="mt-4 font-display text-xl leading-snug font-semibold tracking-tight text-white sm:text-2xl">
                      {ev.title}
                    </h3>
                    {ev.description && (
                      <p
                        className={`mt-3 text-sm leading-relaxed text-mist ${
                          tooLong && !isOpen ? 'line-clamp-2' : ''
                        }`}
                      >
                        {ev.description}
                      </p>
                    )}

                    {isLiveOpen && (
                      <div className="mt-5">
                        <EventRegistrationActions
                          event={ev}
                          onOpenGoogleForm={openGoogleFormModal}
                          onOpenBuiltIn={openBuiltInModal}
                        />
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4">
                      <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10.5px] tracking-[0.18em] text-white/45 uppercase">
                        <MapPin className="h-3.5 w-3.5 text-violet" />
                        {ev.location}
                      </span>
                      {tooLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(ev.id)}
                          aria-expanded={isOpen}
                          className="inline-flex cursor-pointer items-center gap-1.5 font-mono-tech text-[10.5px] tracking-[0.2em] text-violet-soft uppercase transition-colors hover:text-white"
                        >
                          <span>{isOpen ? 'Show less' : 'Read full session note'}</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-300 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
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
        )}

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
              The teams and individuals who represented the club in national hackathons and
              competitions.
            </p>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {HALL_OF_FAME.map((item, idx) => (
              <StaggerCard
                key={`${item.title}-${item.year}-${item.rank}`}
                index={idx}
                columns={5}
                className={`group relative isolate flex flex-col justify-between overflow-hidden rounded-2xl border p-6 transition-transform duration-500 hover:-translate-y-1 ${
                  idx === 0
                    ? 'border-violet/35 bg-gradient-to-b from-violet/12 to-ink-2'
                    : 'border-white/8 bg-ink-2 hover:border-violet/30'
                }`}
              >
                <BorderGlow
                  color={
                    idx === 0
                      ? 'rgba(196,168,255,0.9)'
                      : 'rgba(155,109,255,0.75)'
                  }
                  radius={200}
                  intensity={idx === 0 ? 1 : 0.85}
                />
                <div className="relative z-[2]">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] tracking-[0.24em] text-white/45 uppercase">
                    <span>{item.year}</span>
                    <span className="text-violet-soft">{item.rank}</span>
                  </div>
                  <h4 className="mt-6 font-display text-xl leading-tight font-semibold tracking-tight text-white">
                    {item.title}
                  </h4>
                </div>
                <ul className="relative z-[2] mt-8 space-y-1.5 border-t border-white/8 pt-4">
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

      {modalsMounted && (
        <Suspense fallback={null}>
          <EventGoogleFormModal event={googleFormEvent} onClose={() => openGoogleFormModal(null)} />
          <EventBuiltInRegistrationModal
            event={builtInRegEvent}
            onClose={() => openBuiltInModal(null)}
          />
        </Suspense>
      )}
    </section>
  );
}
