import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { Compass } from 'lucide-react';
import type { MemberGroup } from '../admin/lib/types';
import { usePublicMembers, type PublicConstellationNode } from '../lib/publicMembers';
import {
  getInitials,
  useIsMobile,
  usePrefersReducedMotion,
  useViewportActive,
  useWebGLAvailable,
} from '../lib/utils';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import type { FluidTabItem } from './ui/WatermelonPrimitives';
import { computeConstellation3DLayout } from './constellation/constellationMath';
import type { CameraFocusRequest } from './constellation/CameraRig3D';
import {
  ConstellationErrorBoundary,
  ConstellationFallback,
} from './constellation/ConstellationFallback';
import {
  ConstellationTopBar,
  ConstellationViewportControls,
} from './constellation/ConstellationHUD';
import { MemberProfilePanel } from './constellation/MemberProfilePanel';
import { MemberSocialLinks } from './constellation/MemberSocialLinks';

const ConstellationScene3D = lazy(
  () => import('./constellation/ConstellationScene3D')
);

/**
 * Watermelon UI `team-1` / `team-2` photo treatment + hover reveal,
 * adapted to the club's duotone-violet photography style.
 */
function TeamPhoto({
  member,
  large = false,
}: {
  member: PublicConstellationNode;
  large?: boolean;
}) {
  const [errored, setErrored] = useState(false);
  const hasPhoto = Boolean(member.photoUrl) && !errored;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-ink-3 ${
        large ? 'aspect-[4/5]' : 'aspect-square'
      }`}
    >
      {hasPhoto ? (
        <>
          <img
            src={member.photoUrl!}
            alt={member.name}
            loading="lazy"
            decoding="async"
            onError={() => setErrored(true)}
            className="h-full w-full object-cover grayscale contrast-115 brightness-85 transition-all duration-700 group-hover:scale-105 group-hover:grayscale-0 group-hover:brightness-100"
          />
          <div className="pointer-events-none absolute inset-0 bg-violet/45 mix-blend-color transition-opacity duration-700 group-hover:opacity-0" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(80%_80%_at_50%_20%,rgba(155,109,255,0.35),rgba(13,10,20,0.95))]">
          <span className="font-display text-4xl font-semibold tracking-tight text-white/90">
            {getInitials(member.name)}
          </span>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/90 to-transparent" />
      <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-violet/0 transition-all duration-500 group-hover:ring-violet/50" />
    </div>
  );
}

function ConstellationLoadingSkeleton() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[radial-gradient(65%_65%_at_50%_50%,rgba(155,109,255,0.16),rgba(7,6,11,0.96)_78%)]">
      <div className="relative flex size-12 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full border border-violet/40" />
        <span className="size-3 rounded-full bg-violet shadow-[0_0_18px_rgba(155,109,255,0.9)]" />
      </div>
      <span className="font-mono-tech text-[10px] tracking-[0.26em] text-violet-soft/80 uppercase">
        Initializing 3D Constellation…
      </span>
    </div>
  );
}

export function Team() {
  const reduced = usePrefersReducedMotion();
  const isMobile = useIsMobile(768);
  const webglAvailable = useWebGLAvailable();

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const constellationAnchorRef = useRef<HTMLDivElement | null>(null);
  const { containerRef: viewportTrackRef, active: isViewportActive } =
    useViewportActive('320px');

  const [shouldMount3D, setShouldMount3D] = useState(false);

  useEffect(() => {
    if (isViewportActive && !shouldMount3D) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShouldMount3D(true);
    }
  }, [isViewportActive, shouldMount3D]);

  const {
    constellationNodes,
    leadership,
    domainLeads,
    facultyMentors,
    coreMembers,
    divisions,
    loading: rosterLoading,
    error: rosterError,
  } = usePublicMembers();

  const [selectedId, setSelectedId] = useState('akash');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hasSelectionFocus, setHasSelectionFocus] = useState(false);
  const [filter, setFilter] = useState<string>('All');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const [focusRequest, setFocusRequest] = useState<CameraFocusRequest>({
    mode: 'overview',
    nonce: 0,
  });

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.88', 'end 0.3'],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const scale = useTransform(smooth, [0, 0.4], [0.95, 1]);
  const opacity = useTransform(smooth, [0, 0.32], [0.5, 1]);

  // Precompute 3D spatial layout, curved edges, and orbital rings from real member data
  const { spatialNodes, edges, orbitalRings } = useMemo(
    () => computeConstellation3DLayout(constellationNodes),
    [constellationNodes]
  );

  const filterTabs: FluidTabItem[] = useMemo(() => {
    const tabs: FluidTabItem[] = [
      { id: 'All', label: 'All', count: constellationNodes.length },
    ];
    const order: MemberGroup[] = [
      'Leadership',
      'Domain leads',
      'Faculty & mentors',
      'Core team',
      'Member',
      'Divisions',
    ];
    for (const g of order) {
      const count = constellationNodes.filter((n) => n.group === g).length;
      if (count > 0) {
        tabs.push({ id: g, label: g, count });
      }
    }
    return tabs;
  }, [constellationNodes]);

  const activeFilter = filterTabs.some((t) => t.id === filter) ? filter : 'All';

  const selected = useMemo(
    () =>
      constellationNodes.find((n) => n.id === selectedId) ??
      constellationNodes[0] ??
      null,
    [constellationNodes, selectedId]
  );

  const spatialSelected = useMemo(
    () =>
      selected
        ? spatialNodes.find((s) => s.node.id === selected.id)
        : undefined,
    [spatialNodes, selected]
  );

  const markPhotoFailed = useCallback((url: string) => {
    setFailedPhotos((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const handleSelectAndFocusNode = useCallback(
    (id: string) => {
      const target = constellationNodes.find((n) => n.id === id);
      if (!target) return;
      if (activeFilter !== 'All' && target.group !== activeFilter) {
        setFilter('All');
      }
      setSelectedId(id);
      setHasSelectionFocus(true);
      setFocusRequest((prev) => ({
        mode: 'node',
        nodeId: id,
        nonce: prev.nonce + 1,
      }));
    },
    [constellationNodes, activeFilter]
  );

  const handleFilterChange = useCallback(
    (nextGroup: string) => {
      setFilter(nextGroup);
      if (nextGroup !== 'All') {
        const firstInGroup = constellationNodes.find((n) => n.group === nextGroup);
        if (firstInGroup && selected?.group !== nextGroup) {
          setSelectedId(firstInGroup.id);
        }
        setHasSelectionFocus(false);
      } else {
        setHasSelectionFocus(false);
      }
      setFocusRequest((prev) => ({
        mode: 'group',
        group: nextGroup,
        nonce: prev.nonce + 1,
      }));
    },
    [constellationNodes, selected]
  );

  const handleResetCamera = useCallback(() => {
    setHasSelectionFocus(false);
    setHoveredId(null);
    setFocusRequest((prev) => ({
      mode: 'overview',
      nonce: prev.nonce + 1,
    }));
  }, []);

  const selectByName = useCallback(
    (name: string, flyAndScroll = false) => {
      const match = constellationNodes.find(
        (n) => n.name.toLowerCase() === name.toLowerCase()
      );
      if (!match) return;
      if (flyAndScroll) {
        handleSelectAndFocusNode(match.id);
        constellationAnchorRef.current?.scrollIntoView({
          behavior: reduced ? 'auto' : 'smooth',
          block: 'center',
        });
      } else {
        setSelectedId(match.id);
      }
    },
    [constellationNodes, handleSelectAndFocusNode, reduced]
  );

  // Support Cmd+K CommandPalette `coders:select-member` event
  useEffect(() => {
    const onSelectMemberEvent = (e: Event) => {
      const id = (e as CustomEvent<string | undefined>).detail;
      if (id) {
        setShouldMount3D(true);
        handleSelectAndFocusNode(id);
      }
    };
    window.addEventListener('coders:select-member', onSelectMemberEvent);
    return () =>
      window.removeEventListener('coders:select-member', onSelectMemberEvent);
  }, [handleSelectAndFocusNode]);

  // Escape key & scroll lock for Fullscreen Exploration Mode
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const fallbackElement = (
    <ConstellationFallback
      nodes={constellationNodes}
      selectedId={selected?.id ?? null}
      hoveredId={hoveredId}
      activeFilter={activeFilter}
      hasSelectionFocus={hasSelectionFocus}
      failedPhotos={failedPhotos}
      onSelectNode={handleSelectAndFocusNode}
      onHoverNode={setHoveredId}
    />
  );

  const renderViewportContent = (activeScene: boolean) => {
    if (webglAvailable === false) {
      return fallbackElement;
    }
    if (!shouldMount3D && !isFullscreen) {
      return <ConstellationLoadingSkeleton />;
    }
    return (
      <ConstellationErrorBoundary fallback={fallbackElement}>
        <Suspense fallback={<ConstellationLoadingSkeleton />}>
          <ConstellationScene3D
            spatialNodes={spatialNodes}
            edges={edges}
            orbitalRings={orbitalRings}
            selectedId={selected?.id ?? null}
            hoveredId={hoveredId}
            activeFilter={activeFilter}
            hasSelectionFocus={hasSelectionFocus}
            focusRequest={focusRequest}
            autoOrbit={autoOrbit}
            isMobile={isMobile}
            reduced={reduced}
            isViewportActive={activeScene}
            failedPhotos={failedPhotos}
            onPhotoError={markPhotoFailed}
            onSelectNode={handleSelectAndFocusNode}
            onHoverNode={setHoveredId}
            onClearFocus={() => setHasSelectionFocus(false)}
          />
        </Suspense>
      </ConstellationErrorBoundary>
    );
  };

  return (
    <section
      id="team"
      className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40"
    >
      {/* Load portrait probes only as the team experience approaches the viewport. */}
      {shouldMount3D && (
        <div className="hidden" aria-hidden="true">
          {constellationNodes.map((n) =>
            n.photoUrl ? (
              <img
                key={n.id}
                src={n.photoUrl}
                alt=""
                decoding="async"
                fetchPriority="low"
                onError={() => markPhotoFailed(n.photoUrl!)}
              />
            ) : null
          )}
        </div>
      )}

      {/* Atmospheric midnight-purple section glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(75% 50% at 35% 22%, rgba(155,109,255,0.11) 0%, rgba(56,189,248,0.04) 42%, transparent 72%)',
        }}
      />

      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="05">Team & 3D member constellation</Eyebrow>
        {rosterLoading && (
          <p role="status" className="mt-4 text-mist">
            Loading team roster…
          </p>
        )}
        {rosterError && (
          <p role="alert" className="mt-4 text-mist">
            Unable to load the team roster. Please try again later.
          </p>
        )}
        {!rosterLoading && !rosterError && constellationNodes.length === 0 && (
          <p className="mt-4 text-mist">
            No team members are currently published.
          </p>
        )}

        <div className="mt-10 flex flex-col justify-between gap-8 lg:mt-16 lg:flex-row lg:items-end">
          <h2 className="font-display text-[clamp(2.4rem,5.6vw,5.4rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
            <WordReveal text="The people" />{' '}
            <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
              <WordReveal text="behind it." delay={0.12} />
            </span>
          </h2>
          <Reveal delay={0.15}>
            <p className="max-w-md text-[15px] leading-relaxed text-mist">
              A student-led digital universe — founded in 2022 by Vicky Prasad
              Mahato. Orbit, zoom, search, or click any 3D constellation node to
              trace live relationships across the club.
            </p>
          </Reveal>
        </div>

        {/* Inline 3D Constellation Universe Container */}
        <div ref={constellationAnchorRef} id="team-constellation">
          <motion.div
            ref={(el) => {
              sectionRef.current = el;
              viewportTrackRef.current = el;
            }}
            style={
              reduced
                ? undefined
                : { scale, opacity, willChange: 'transform, opacity' }
            }
            className="mt-14 overflow-hidden rounded-3xl border border-white/12 bg-[#07050f]/95 shadow-[0_32px_90px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl"
          >
            <ConstellationTopBar
              filterTabs={filterTabs}
              activeFilter={activeFilter}
              onFilterChange={handleFilterChange}
              nodes={constellationNodes}
              failedPhotos={failedPhotos}
              onSearchSelectNode={handleSelectAndFocusNode}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => {
                setShouldMount3D(true);
                setIsFullscreen(true);
              }}
            />

            <div className="grid lg:grid-cols-12">
              {/* 3D Interactive Universe Viewport */}
              <div className="relative h-[440px] w-full overflow-hidden border-b border-white/8 bg-[radial-gradient(75%_75%_at_50%_48%,rgba(32,16,64,0.65),rgba(6,4,12,0.98)_78%)] sm:h-[520px] lg:col-span-8 lg:h-[600px] lg:border-r lg:border-b-0">
                {/* Subtle optical vignette */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 shadow-[inset_0_0_70px_rgba(4,3,9,0.85)]"
                />

                <ConstellationViewportControls
                  autoOrbit={autoOrbit}
                  onToggleAutoOrbit={() => setAutoOrbit((v) => !v)}
                  onResetCamera={handleResetCamera}
                  hasSelectionFocus={hasSelectionFocus}
                  edgeCount={edges.length}
                />

                {!isFullscreen && renderViewportContent(isViewportActive)}
              </div>

              {/* Right-Side Glassmorphic Member Profile Experience */}
              {selected && (
                <div className="lg:col-span-4 lg:h-[600px]">
                  <MemberProfilePanel
                    selected={selected}
                    spatialSelected={spatialSelected}
                    allNodes={constellationNodes}
                    failedPhotos={failedPhotos}
                    onPhotoError={markPhotoFailed}
                    onSelectMember={handleSelectAndFocusNode}
                    onHoverPeer={setHoveredId}
                    onFocusSelected={() => handleSelectAndFocusNode(selected.id)}
                  />
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* Fullscreen Exploration Mode Portal */}
        {isFullscreen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Fullscreen 3D Coders Club Constellation"
              className="fixed inset-0 z-[65] flex flex-col bg-[#05030b]"
            >
              <ConstellationTopBar
                filterTabs={filterTabs}
                activeFilter={activeFilter}
                onFilterChange={handleFilterChange}
                nodes={constellationNodes}
                failedPhotos={failedPhotos}
                onSearchSelectNode={handleSelectAndFocusNode}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => setIsFullscreen(false)}
              />

              <div className="relative flex-1 overflow-hidden bg-[radial-gradient(75%_75%_at_42%_50%,rgba(36,18,74,0.62),rgba(5,3,11,0.99)_78%)]">
                <ConstellationViewportControls
                  autoOrbit={autoOrbit}
                  onToggleAutoOrbit={() => setAutoOrbit((v) => !v)}
                  onResetCamera={handleResetCamera}
                  hasSelectionFocus={hasSelectionFocus}
                  edgeCount={edges.length}
                />

                {renderViewportContent(true)}

                {/* Floating Glassmorphic Profile Inspector in Fullscreen */}
                {selected && (
                  <div className="pointer-events-auto absolute top-4 right-4 z-30 hidden w-[360px] lg:block xl:w-[390px]">
                    <MemberProfilePanel
                      selected={selected}
                      spatialSelected={spatialSelected}
                      allNodes={constellationNodes}
                      failedPhotos={failedPhotos}
                      onPhotoError={markPhotoFailed}
                      onSelectMember={handleSelectAndFocusNode}
                      onHoverPeer={setHoveredId}
                      onFocusSelected={() => handleSelectAndFocusNode(selected.id)}
                      isFullscreen
                    />
                  </div>
                )}
              </div>
            </div>,
            document.body
          )}

        {/* Leadership */}
        {leadership.length > 0 && (
          <div className="mt-16 lg:mt-24">
            <Reveal className="flex items-center gap-4">
              <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
                Leadership
              </span>
              <span className="h-px flex-1 bg-white/8" />
            </Reveal>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {leadership.map((member, idx) => (
                <StaggerCard
                  key={member.memberId}
                  index={idx}
                  columns={3}
                  onMouseEnter={() => selectByName(member.name)}
                  className="group"
                >
                  <div className="relative">
                    <TeamPhoto member={member} large />
                    {member.showInConstellation && (
                      <button
                        type="button"
                        onClick={() => selectByName(member.name, true)}
                        className="absolute top-3 right-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-[#090612]/80 px-3 py-1 font-mono-tech text-[9px] tracking-[0.18em] text-white/80 uppercase opacity-0 backdrop-blur-md transition-all duration-300 group-hover:opacity-100 hover:border-violet/60 hover:text-white"
                      >
                        <Compass className="h-3 w-3 text-violet-soft" />
                        <span>Locate in 3D</span>
                      </button>
                    )}
                  </div>
                  <div className="mt-5 flex items-baseline justify-between gap-4">
                    <h3 className="font-display text-2xl font-semibold tracking-tight text-white">
                      {member.name}
                    </h3>
                    <span className="font-mono-tech text-[10px] tracking-[0.24em] text-violet-soft uppercase">
                      {member.role}
                    </span>
                  </div>
                  {(member.department || member.year) && (
                    <p className="mt-1 font-mono-tech text-[10px] tracking-[0.16em] text-white/45 uppercase">
                      {[member.department, member.year]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {member.bio && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-mist">
                      {member.bio}
                    </p>
                  )}
                  <div className="mt-3">
                    <MemberSocialLinks member={member} compact />
                  </div>
                </StaggerCard>
              ))}
            </div>
          </div>
        )}

        {/* Domain leads */}
        {domainLeads.length > 0 && (
          <div className="mt-20 lg:mt-28">
            <Reveal className="flex items-center gap-4">
              <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
                Domain leads
              </span>
              <span className="h-px flex-1 bg-white/8" />
            </Reveal>
            <div className="mt-8 grid gap-6 sm:grid-cols-3 lg:gap-8">
              {domainLeads.map((member, idx) => (
                <StaggerCard
                  key={member.memberId}
                  index={idx}
                  columns={3}
                  onMouseEnter={() => selectByName(member.name)}
                  className="group"
                >
                  <div className="relative">
                    <TeamPhoto member={member} />
                    {member.showInConstellation && (
                      <button
                        type="button"
                        onClick={() => selectByName(member.name, true)}
                        className="absolute top-3 right-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-[#090612]/80 px-2.5 py-1 font-mono-tech text-[9px] tracking-[0.16em] text-white/80 uppercase opacity-0 backdrop-blur-md transition-all duration-300 group-hover:opacity-100 hover:border-violet/60 hover:text-white"
                      >
                        <Compass className="h-3 w-3 text-violet-soft" />
                        <span>3D</span>
                      </button>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-white">
                    {member.name}
                  </h3>
                  <p className="mt-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                    {member.role}
                  </p>
                  {(member.department || member.year) && (
                    <p className="mt-1 font-mono-tech text-[10px] tracking-[0.15em] text-violet-soft/75 uppercase">
                      {[member.department, member.year]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {member.bio && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-mist">
                      {member.bio}
                    </p>
                  )}
                  <div className="mt-3">
                    <MemberSocialLinks member={member} compact />
                  </div>
                </StaggerCard>
              ))}
            </div>
          </div>
        )}

        {/* Core Team & Members (shown automatically when added via Admin) */}
        {coreMembers.length > 0 && (
          <div className="mt-20 lg:mt-28">
            <Reveal className="flex items-center gap-4">
              <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
                Core team & members
              </span>
              <span className="h-px flex-1 bg-white/8" />
            </Reveal>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {coreMembers.map((member, idx) => (
                <StaggerCard
                  key={member.memberId}
                  index={idx}
                  columns={4}
                  onMouseEnter={() => selectByName(member.name)}
                  className="group"
                >
                  <div className="relative">
                    <TeamPhoto member={member} />
                    {member.showInConstellation && (
                      <button
                        type="button"
                        onClick={() => selectByName(member.name, true)}
                        className="absolute top-3 right-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-[#090612]/80 px-2.5 py-1 font-mono-tech text-[9px] tracking-[0.16em] text-white/80 uppercase opacity-0 backdrop-blur-md transition-all duration-300 group-hover:opacity-100 hover:border-violet/60 hover:text-white"
                      >
                        <Compass className="h-3 w-3 text-violet-soft" />
                        <span>3D</span>
                      </button>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-white">
                    {member.name}
                  </h3>
                  <p className="mt-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                    {member.role}
                  </p>
                  {(member.department || member.year) && (
                    <p className="mt-1 font-mono-tech text-[10px] tracking-[0.15em] text-violet-soft/75 uppercase">
                      {[member.department, member.year]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {member.bio && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-mist">
                      {member.bio}
                    </p>
                  )}
                  <div className="mt-3">
                    <MemberSocialLinks member={member} compact />
                  </div>
                </StaggerCard>
              ))}
            </div>
          </div>
        )}

        {/* Faculty & mentors */}
        {facultyMentors.length > 0 && (
          <div className="mt-20 lg:mt-28">
            <Reveal className="flex items-center gap-4">
              <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
                Faculty & mentors
              </span>
              <span className="h-px flex-1 bg-white/8" />
            </Reveal>
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {facultyMentors.map((member, idx) => {
                const hasPhoto =
                  Boolean(member.photoUrl) && !failedPhotos.has(member.photoUrl!);
                return (
                  <StaggerCard
                    key={member.memberId}
                    index={idx}
                    columns={3}
                    onMouseEnter={() => selectByName(member.name)}
                    onClick={() => selectByName(member.name, true)}
                    className="group flex cursor-pointer items-start gap-5 rounded-2xl border border-white/8 bg-ink-2/90 p-6 transition-colors duration-500 hover:border-violet/35 sm:p-7"
                  >
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-violet/25 bg-[radial-gradient(80%_80%_at_50%_20%,rgba(155,109,255,0.35),rgba(13,10,20,0.95))]">
                      {hasPhoto ? (
                        <img
                          src={member.photoUrl!}
                          alt={member.name}
                          loading="lazy"
                          decoding="async"
                          onError={() => markPhotoFailed(member.photoUrl!)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="font-display text-lg font-semibold text-white">
                          {getInitials(member.name)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-lg leading-snug font-semibold tracking-tight text-white">
                        {member.name}
                      </h3>
                      <p className="mt-1 font-mono-tech text-[10px] tracking-[0.22em] text-violet-soft uppercase">
                        {member.role}
                      </p>
                      {member.bio && (
                        <p className="mt-2 text-xs leading-relaxed text-mist">
                          {member.bio}
                        </p>
                      )}
                      <div className="mt-3">
                        <MemberSocialLinks member={member} compact />
                      </div>
                    </div>
                  </StaggerCard>
                );
              })}
            </div>
          </div>
        )}

        {/* Execution divisions */}
        {divisions.length > 0 && (
          <div className="mt-20 lg:mt-28">
            <Reveal className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">
                  Specialized domains
                </span>
                <h3 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                  The execution divisions.
                </h3>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-mist">
                The teams that make everything possible — from technical setups
                to the final frame.
              </p>
            </Reveal>
            <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-white/8 bg-white/6 sm:grid-cols-2 lg:grid-cols-5">
              {divisions.map((division, idx) => {
                const hasPhoto =
                  Boolean(division.photoUrl) &&
                  !failedPhotos.has(division.photoUrl!);
                return (
                  <StaggerCard
                    key={division.memberId}
                    index={idx}
                    columns={5}
                    onMouseEnter={() => selectByName(division.name)}
                    onClick={() => selectByName(division.name, true)}
                    className="group cursor-pointer bg-ink-2/90 p-6 transition-colors duration-500 hover:bg-[#130e1e] sm:p-7"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono-tech text-[10px] tracking-[0.28em] text-violet/80">
                        0{idx + 1}
                      </span>
                      {hasPhoto && (
                        <img
                          src={division.photoUrl!}
                          alt={division.name}
                          loading="lazy"
                          decoding="async"
                          onError={() => markPhotoFailed(division.photoUrl!)}
                          className="size-9 rounded-lg border border-white/15 object-cover"
                        />
                      )}
                    </div>
                    <h4 className="mt-6 font-display text-lg leading-snug font-semibold tracking-tight text-white">
                      {division.name}
                    </h4>
                    <p className="mt-3 text-xs leading-relaxed text-mist">
                      {division.bio}
                    </p>
                  </StaggerCard>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
