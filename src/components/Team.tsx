import { useCallback, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  ArrowUpRight,
  Building2,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  Mail,
  Phone,
  Sparkles,
} from 'lucide-react';
import { AMBIENT_CONSTELLATION_DOTS } from '../data/clubData';
import type { MemberGroup } from '../admin/lib/types';
import { usePublicMembers, type PublicConstellationNode } from '../lib/publicMembers';
import { getInitials, usePrefersReducedMotion } from '../lib/utils';
import { safeMailto } from '../lib/safeUrl';
import { openJoinClubModal } from '../lib/joinModal';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import { FluidTabs } from './ui/WatermelonPrimitives';

const GROUP_COLOR: Record<MemberGroup, string> = {
  Leadership: '#9b6dff',
  'Domain leads': '#c4a8ff',
  'Faculty & mentors': '#3ecf8e',
  Divisions: '#6d8dff',
  'Core team': '#f59e0b',
  Member: '#38bdf8',
};

function mapSvgX(x: number): number {
  return 8 + x * 1.34; // Maps 0..100 into viewBox width 0..150 with comfortable side padding
}

function MemberSocialLinks({
  member,
  compact = false,
}: {
  member: PublicConstellationNode;
  compact?: boolean;
}) {
  const hasAny =
    Boolean(member.email) ||
    Boolean(member.phone) ||
    Boolean(member.githubUrl) ||
    Boolean(member.linkedinUrl) ||
    Boolean(member.instagramUrl);

  if (!hasAny) return null;
  const mailto = safeMailto(member.email);

  const btnClass = compact
    ? 'inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 font-mono-tech text-[9.5px] text-white/75 transition-colors hover:border-violet/50 hover:text-white'
    : 'inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 py-1.5 font-mono-tech text-[10px] text-white/80 transition-colors hover:border-violet/55 hover:bg-violet/10 hover:text-white';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {mailto && (
        <a href={mailto} className={btnClass} title={member.email ?? undefined}>
          <Mail className="h-3 w-3 text-violet-soft" />
          <span className="max-w-[155px] truncate">{compact ? 'Email' : member.email}</span>
        </a>
      )}
      {member.phone && (
        <span className={btnClass}>
          <Phone className="h-3 w-3 text-terminal" />
          <span>{member.phone}</span>
        </span>
      )}
      {member.githubUrl && (
        <a
          href={member.githubUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={btnClass}
          aria-label={`${member.name} GitHub`}
        >
          <Github className="h-3 w-3" />
          <span>GitHub</span>
        </a>
      )}
      {member.linkedinUrl && (
        <a
          href={member.linkedinUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={btnClass}
          aria-label={`${member.name} LinkedIn`}
        >
          <Linkedin className="h-3 w-3 text-[#7cc0ff]" />
          <span>LinkedIn</span>
        </a>
      )}
      {member.instagramUrl && (
        <a
          href={member.instagramUrl}
          target="_blank"
          rel="noreferrer noopener"
          className={btnClass}
          aria-label={`${member.name} profile link`}
        >
          <Globe className="h-3 w-3 text-violet-soft" />
          <span>Profile</span>
        </a>
      )}
    </div>
  );
}

/**
 * Watermelon UI `team-1` / `team-2` photo treatment + hover reveal,
 * adapted to the club's duotone-violet photography style.
 */
function TeamPhoto({ member, large = false }: { member: PublicConstellationNode; large?: boolean }) {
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

type HoverAnchor = {
  id: string;
  xPct: number;
  yPct: number;
};

export function Team() {
  const reduced = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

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
  const [hoverAnchor, setHoverAnchor] = useState<HoverAnchor | null>(null);
  const [filter, setFilter] = useState<string>('All');
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start 0.85', 'end 0.3'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const scale = useTransform(smooth, [0, 0.45], [0.94, 1]);
  const opacity = useTransform(smooth, [0, 0.35], [0.45, 1]);

  const filterGroups = useMemo(() => {
    const base: string[] = ['All'];
    const order: MemberGroup[] = [
      'Leadership',
      'Domain leads',
      'Faculty & mentors',
      'Core team',
      'Member',
      'Divisions',
    ];
    for (const g of order) {
      if (constellationNodes.some((n) => n.group === g)) {
        base.push(g);
      }
    }
    return base;
  }, [constellationNodes]);

  const activeFilter = filterGroups.includes(filter) ? filter : 'All';

  const selected = useMemo(
    () => constellationNodes.find((n) => n.id === selectedId) ?? constellationNodes[0] ?? null,
    [constellationNodes, selectedId]
  );

  const hoveredNode = useMemo(
    () => (hoverAnchor ? constellationNodes.find((n) => n.id === hoverAnchor.id) ?? null : null),
    [constellationNodes, hoverAnchor]
  );

  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ from: PublicConstellationNode; to: PublicConstellationNode; key: string }> = [];
    for (const node of constellationNodes) {
      for (const targetId of node.connectTo) {
        const target = constellationNodes.find((n) => n.id === targetId);
        if (!target) continue;
        const key = [node.id, target.id].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ from: node, to: target, key });
      }
    }
    return list;
  }, [constellationNodes]);

  const cancelHoverClose = useCallback(() => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const scheduleHoverClose = useCallback(() => {
    cancelHoverClose();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoverAnchor(null);
    }, 180);
  }, [cancelHoverClose]);

  const activateNodeFromElement = useCallback(
    (node: PublicConstellationNode, el: Element | null, showPopover: boolean) => {
      cancelHoverClose();
      setSelectedId(node.id);
      if (!showPopover || !el || !canvasWrapRef.current) return;
      const wrapRect = canvasWrapRef.current.getBoundingClientRect();
      const nodeRect = el.getBoundingClientRect();
      if (!wrapRect.width || !wrapRect.height) return;
      const cx = ((nodeRect.left + nodeRect.width / 2 - wrapRect.left) / wrapRect.width) * 100;
      const cy = ((nodeRect.top + nodeRect.height / 2 - wrapRect.top) / wrapRect.height) * 100;
      setHoverAnchor({
        id: node.id,
        xPct: Math.min(94, Math.max(6, cx)),
        yPct: Math.min(92, Math.max(8, cy)),
      });
    },
    [cancelHoverClose]
  );

  const selectByName = useCallback(
    (name: string) => {
      const match = constellationNodes.find((n) => n.name.toLowerCase() === name.toLowerCase());
      if (match) setSelectedId(match.id);
    },
    [constellationNodes]
  );

  const markPhotoFailed = useCallback((url: string) => {
    setFailedPhotos((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  return (
    <section id="team" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      {/* Hidden image preloaders so broken external URLs fall back cleanly to initials inside SVG */}
      <div className="hidden" aria-hidden="true">
        {constellationNodes.map((n) =>
          n.photoUrl ? (
            <img key={n.id} src={n.photoUrl} alt="" onError={() => markPhotoFailed(n.photoUrl!)} />
          ) : null
        )}
      </div>

      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="05">Team & member constellation</Eyebrow>
        {rosterLoading && <p role="status" className="mt-4 text-mist">Loading team roster…</p>}
        {rosterError && <p role="alert" className="mt-4 text-mist">Unable to load the team roster. Please try again later.</p>}
        {!rosterLoading && !rosterError && constellationNodes.length === 0 && <p className="mt-4 text-mist">No team members are currently published.</p>}

        <div className="mt-10 flex flex-col justify-between gap-8 lg:mt-16 lg:flex-row lg:items-end">
          <h2 className="font-display text-[clamp(2.4rem,5.6vw,5.4rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
            <WordReveal text="The people" />{' '}
            <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
              <WordReveal text="behind it." delay={0.12} />
            </span>
          </h2>
          <Reveal delay={0.15}>
            <p className="max-w-md text-[15px] leading-relaxed text-mist">
              A student-led community — founded in 2022 by Vicky Prasad Mahato. Hover across any constellation node to inspect member photos and personal details.
            </p>
          </Reveal>
        </div>

        <motion.div
          ref={sectionRef}
          style={reduced ? undefined : { scale, opacity, willChange: 'transform, opacity' }}
          className="mt-14 overflow-hidden rounded-3xl border border-white/10 bg-ink-2/90 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-white/[0.02] px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-3.5 w-3.5 text-violet" />
              <span className="font-mono-tech text-[10.5px] tracking-[0.24em] text-white/80 uppercase">
                Interactive Member Constellation · Hover nodes for personal details
              </span>
            </div>
            <FluidTabs
              ariaLabel="Filter constellation nodes"
              tabs={filterGroups.map((g) => ({ id: g, label: g }))}
              activeId={activeFilter}
              onChange={(id) => setFilter(id)}
            />
          </div>

          <div className="grid lg:grid-cols-12">
            {/* Interactive SVG Constellation Canvas + Floating Hover Card */}
            <div
              ref={canvasWrapRef}
              onMouseLeave={scheduleHoverClose}
              className="relative h-[380px] w-full border-b border-white/8 bg-[radial-gradient(65%_65%_at_50%_50%,rgba(155,109,255,0.14),rgba(7,6,11,0.92)_78%)] sm:h-[470px] lg:col-span-8 lg:h-[520px] lg:border-r lg:border-b-0"
            >
              <svg
                viewBox="0 0 150 100"
                preserveAspectRatio="xMidYMid meet"
                className="h-full w-full select-none"
                role="img"
                aria-label="Interactive Coders Club BBIT member constellation"
              >
                <defs>
                  {constellationNodes.map((node) => {
                    const isSelected = selected?.id === node.id;
                    const avatarR =
                      node.group === 'Leadership'
                        ? isSelected
                          ? 5.0
                          : 4.3
                        : isSelected
                          ? 4.4
                          : 3.7;
                    const sx = mapSvgX(node.x);
                    return (
                      <clipPath key={`clip-${node.id}`} id={`node-avatar-clip-${node.id}`}>
                        <circle cx={sx} cy={node.y} r={avatarR} />
                      </clipPath>
                    );
                  })}
                </defs>

                {/* Subtle orbital rings */}
                <ellipse
                  cx="75"
                  cy="50"
                  rx="29"
                  ry="21"
                  fill="none"
                  stroke="rgba(255,255,255,0.05)"
                  strokeWidth="0.22"
                  strokeDasharray="1.2 1.2"
                />
                <ellipse
                  cx="75"
                  cy="50"
                  rx="52"
                  ry="37"
                  fill="none"
                  stroke="rgba(155,109,255,0.11)"
                  strokeWidth="0.24"
                />

                {/* Ambient star dust */}
                {AMBIENT_CONSTELLATION_DOTS.map((dot) => (
                  <circle
                    key={dot.id}
                    cx={mapSvgX(dot.x)}
                    cy={dot.y}
                    r={dot.size * 0.34}
                    fill="rgba(196,168,255,0.26)"
                  />
                ))}

                {/* Constellation edges */}
                {edges.map(({ from, to, key }) => {
                  const isHighlighted = selected?.id === from.id || selected?.id === to.id;
                  const isMuted =
                    activeFilter !== 'All' &&
                    from.group !== activeFilter &&
                    to.group !== activeFilter;
                  return (
                    <line
                      key={key}
                      x1={mapSvgX(from.x)}
                      y1={from.y}
                      x2={mapSvgX(to.x)}
                      y2={to.y}
                      stroke={
                        isHighlighted ? 'rgba(176, 138, 255, 0.85)' : 'rgba(255, 255, 255, 0.12)'
                      }
                      strokeWidth={isHighlighted ? '0.52' : '0.24'}
                      opacity={isMuted ? 0.18 : 1}
                    />
                  );
                })}

                {/* Member Avatar Nodes */}
                {constellationNodes.map((node) => {
                  const isSelected = selected?.id === node.id;
                  const isConnected = selected ? selected.connectTo.includes(node.id) : false;
                  const visible = activeFilter === 'All' || node.group === activeFilter;
                  const color = GROUP_COLOR[node.group] ?? '#9b6dff';
                  const sx = mapSvgX(node.x);
                  const avatarR =
                    node.group === 'Leadership'
                      ? isSelected
                        ? 5.0
                        : 4.3
                      : isSelected
                        ? 4.4
                        : 3.7;
                  const hasValidPhoto = Boolean(node.photoUrl) && !failedPhotos.has(node.photoUrl!);
                  const shortLabel =
                    node.group === 'Divisions'
                      ? node.name.split(' ')[0]
                      : node.name.replace(/^(Prof\.\s*\(Dr\.\)|Mr\.|Ms\.|Dr\.)\s*/i, '').split(' ')[0];

                  return (
                    <g
                      key={node.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`${node.name} — ${node.role}`}
                      onClick={(e) => activateNodeFromElement(node, e.currentTarget, true)}
                      onMouseEnter={(e) => activateNodeFromElement(node, e.currentTarget, true)}
                      onFocus={(e) => activateNodeFromElement(node, e.currentTarget, true)}
                      onBlur={scheduleHoverClose}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          activateNodeFromElement(node, e.currentTarget, true);
                        }
                      }}
                      className="cursor-pointer outline-none"
                      opacity={visible ? 1 : 0.22}
                    >
                      {/* Invisible generous hit target for smooth hovering */}
                      <circle cx={sx} cy={node.y} r={avatarR + 2.4} fill="transparent" />

                      {/* Active / connected halo */}
                      {isSelected && (
                        <>
                          <circle
                            cx={sx}
                            cy={node.y}
                            r={avatarR + 2.1}
                            fill={color}
                            opacity="0.16"
                          />
                          <circle
                            cx={sx}
                            cy={node.y}
                            r={avatarR + 1.35}
                            fill="none"
                            stroke={color}
                            strokeWidth="0.4"
                            strokeDasharray="1.1 0.8"
                            opacity="0.95"
                          />
                        </>
                      )}

                      {/* Avatar backdrop + fallback monogram */}
                      <circle cx={sx} cy={node.y} r={avatarR} fill="#120d22" />
                      <text
                        x={sx}
                        y={node.y + avatarR * 0.34}
                        textAnchor="middle"
                        fill="#e9ddff"
                        fontSize={avatarR * 0.82}
                        fontWeight="600"
                        fontFamily="Space Grotesk, sans-serif"
                      >
                        {getInitials(node.name)}
                      </text>

                      {/* Member photo clipped inside the constellation node */}
                      {hasValidPhoto && (
                        <image
                          href={node.photoUrl!}
                          x={sx - avatarR}
                          y={node.y - avatarR}
                          width={avatarR * 2}
                          height={avatarR * 2}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#node-avatar-clip-${node.id})`}
                        />
                      )}

                      {/* Node ring */}
                      <circle
                        cx={sx}
                        cy={node.y}
                        r={avatarR}
                        fill="none"
                        stroke={isSelected ? '#ffffff' : color}
                        strokeWidth={isSelected ? '0.55' : isConnected ? '0.42' : '0.32'}
                        opacity={isSelected || isConnected ? 1 : 0.85}
                      />

                      {/* Small group status dot on bottom-right of avatar */}
                      <circle
                        cx={sx + avatarR * 0.72}
                        cy={node.y + avatarR * 0.72}
                        r="0.95"
                        fill={color}
                        stroke="#09070f"
                        strokeWidth="0.28"
                      />

                      {/* Node caption */}
                      <text
                        x={sx}
                        y={node.y + avatarR + 2.9}
                        textAnchor="middle"
                        fill={isSelected ? '#ffffff' : 'rgba(255,255,255,0.72)'}
                        fontSize="2.35"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Floating Personal Details Popover on Node Hover */}
              <AnimatePresence>
                {hoveredNode && hoverAnchor && (
                  <motion.div
                    key={hoveredNode.id}
                    initial={{ opacity: 0, scale: 0.95, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 4 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    onMouseEnter={cancelHoverClose}
                    onMouseLeave={scheduleHoverClose}
                    style={{
                      left:
                        hoverAnchor.xPct > 54
                          ? undefined
                          : `min(calc(100% - 296px), calc(${hoverAnchor.xPct}% + 18px))`,
                      right:
                        hoverAnchor.xPct > 54
                          ? `min(calc(100% - 296px), calc(${100 - hoverAnchor.xPct}% + 18px))`
                          : undefined,
                      top: `clamp(12px, calc(${hoverAnchor.yPct}% - 76px), calc(100% - 210px))`,
                    }}
                    className="z-20 hidden w-[284px] rounded-2xl border border-violet/35 bg-[#0d0a18]/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.75),0_0_30px_rgba(155,109,255,0.18)] backdrop-blur-xl sm:block"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className="size-14 shrink-0 overflow-hidden rounded-xl border bg-ink-3"
                        style={{ borderColor: `${GROUP_COLOR[hoveredNode.group] ?? '#9b6dff'}66` }}
                      >
                        {hoveredNode.photoUrl && !failedPhotos.has(hoveredNode.photoUrl) ? (
                          <img
                            src={hoveredNode.photoUrl}
                            alt={hoveredNode.name}
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center bg-violet/20 font-display text-base font-semibold text-white">
                            {getInitials(hoveredNode.name)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span
                          className="inline-block font-mono-tech text-[9px] tracking-[0.22em] uppercase"
                          style={{ color: GROUP_COLOR[hoveredNode.group] ?? '#c4a8ff' }}
                        >
                          {hoveredNode.group}
                        </span>
                        <h4 className="truncate font-display text-base leading-tight font-semibold text-white">
                          {hoveredNode.name}
                        </h4>
                        <p className="mt-0.5 truncate font-mono-tech text-[10px] tracking-[0.14em] text-terminal uppercase">
                          {hoveredNode.role}
                        </p>
                      </div>
                    </div>

                    {(hoveredNode.department || hoveredNode.year) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {hoveredNode.department && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[9.5px] text-white/75">
                            <Building2 className="h-2.5 w-2.5 text-violet-soft" />
                            {hoveredNode.department}
                          </span>
                        )}
                        {hoveredNode.year && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono-tech text-[9.5px] text-white/75">
                            <GraduationCap className="h-2.5 w-2.5 text-violet-soft" />
                            {hoveredNode.year}
                          </span>
                        )}
                      </div>
                    )}

                    {hoveredNode.bio && (
                      <p className="mt-2.5 line-clamp-3 text-[12px] leading-relaxed text-mist">
                        {hoveredNode.bio}
                      </p>
                    )}

                    <div className="mt-3">
                      <MemberSocialLinks member={hoveredNode} compact />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Right-Hand Full Personal Details Inspector */}
            {selected && (
              <div className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-4">
                <div>
                  <div className="flex items-start gap-4">
                    <div
                      className="size-20 shrink-0 overflow-hidden rounded-2xl border bg-ink-3 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
                      style={{ borderColor: `${GROUP_COLOR[selected.group] ?? '#9b6dff'}66` }}
                    >
                      {selected.photoUrl && !failedPhotos.has(selected.photoUrl) ? (
                        <img
                          src={selected.photoUrl}
                          alt={selected.name}
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center bg-[radial-gradient(80%_80%_at_50%_20%,rgba(155,109,255,0.35),rgba(13,10,20,0.95))] font-display text-xl font-semibold text-white">
                          {getInitials(selected.name)}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-mono-tech text-[10px] tracking-[0.26em] uppercase"
                        style={{ color: GROUP_COLOR[selected.group] ?? '#c4a8ff' }}
                      >
                        {selected.group}
                      </div>
                      <h3 className="mt-1.5 font-display text-2xl leading-tight font-semibold tracking-tight text-white">
                        {selected.name}
                      </h3>
                      <div className="mt-1 font-mono-tech text-[11px] tracking-[0.18em] text-terminal uppercase">
                        {selected.role}
                      </div>
                    </div>
                  </div>

                  {(selected.department || selected.year) && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {selected.department && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono-tech text-[10px] tracking-[0.12em] text-white/80 uppercase">
                          <Building2 className="h-3 w-3 text-violet-soft" />
                          {selected.department}
                        </span>
                      )}
                      {selected.year && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono-tech text-[10px] tracking-[0.12em] text-white/80 uppercase">
                          <GraduationCap className="h-3 w-3 text-violet-soft" />
                          {selected.year}
                        </span>
                      )}
                    </div>
                  )}

                  {selected.bio && (
                    <p className="mt-4 text-sm leading-relaxed text-mist">{selected.bio}</p>
                  )}

                  <div className="mt-4">
                    <MemberSocialLinks member={selected} />
                  </div>

                  <div className="mt-6 border-t border-white/8 pt-4">
                    <div className="font-mono-tech text-[10px] tracking-[0.22em] text-white/40 uppercase">
                      Connected Nodes ({selected.connectTo.length})
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selected.connectTo.map((id) => {
                        const node = constellationNodes.find((n) => n.id === id);
                        if (!node) return null;
                        const peerHasPhoto = Boolean(node.photoUrl) && !failedPhotos.has(node.photoUrl!);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setSelectedId(node.id)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-ink px-2.5 py-1 font-mono-tech text-[10px] text-white/75 transition-colors hover:border-violet/50 hover:text-white"
                          >
                            <span className="size-4 overflow-hidden rounded-full border border-white/15 bg-ink-3">
                              {peerHasPhoto ? (
                                <img
                                  src={node.photoUrl!}
                                  alt=""
                                  className="size-full object-cover"
                                />
                              ) : (
                                <span className="flex size-full items-center justify-center text-[7px] text-violet-soft">
                                  {getInitials(node.name)}
                                </span>
                              )}
                            </span>
                            <span>{node.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-white/8 pt-4">
                  <button
                    type="button"
                    onClick={() => openJoinClubModal()}
                    className="group inline-flex cursor-pointer items-center gap-2 font-mono-tech text-[10.5px] tracking-[0.22em] text-violet-soft uppercase transition-colors hover:text-white"
                  >
                    <span>Apply to join the club roster</span>
                    <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>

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
                  <TeamPhoto member={member} large />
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
                      {[member.department, member.year].filter(Boolean).join(' · ')}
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
                  <TeamPhoto member={member} />
                  <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-white">
                    {member.name}
                  </h3>
                  <p className="mt-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                    {member.role}
                  </p>
                  {(member.department || member.year) && (
                    <p className="mt-1 font-mono-tech text-[10px] tracking-[0.15em] text-violet-soft/75 uppercase">
                      {[member.department, member.year].filter(Boolean).join(' · ')}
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
                  <TeamPhoto member={member} />
                  <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-white">
                    {member.name}
                  </h3>
                  <p className="mt-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">
                    {member.role}
                  </p>
                  {(member.department || member.year) && (
                    <p className="mt-1 font-mono-tech text-[10px] tracking-[0.15em] text-violet-soft/75 uppercase">
                      {[member.department, member.year].filter(Boolean).join(' · ')}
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
                const hasPhoto = Boolean(member.photoUrl) && !failedPhotos.has(member.photoUrl!);
                return (
                  <StaggerCard
                    key={member.memberId}
                    index={idx}
                    columns={3}
                    onMouseEnter={() => selectByName(member.name)}
                    className="group flex items-start gap-5 rounded-2xl border border-white/8 bg-ink-2/90 p-6 transition-colors duration-500 hover:border-violet/35 sm:p-7"
                  >
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-violet/25 bg-[radial-gradient(80%_80%_at_50%_20%,rgba(155,109,255,0.35),rgba(13,10,20,0.95))]">
                      {hasPhoto ? (
                        <img
                          src={member.photoUrl!}
                          alt={member.name}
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
                        <p className="mt-2 text-xs leading-relaxed text-mist">{member.bio}</p>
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
                The teams that make everything possible — from technical setups to the final frame.
              </p>
            </Reveal>
            <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-white/8 bg-white/6 sm:grid-cols-2 lg:grid-cols-5">
              {divisions.map((division, idx) => {
                const hasPhoto =
                  Boolean(division.photoUrl) && !failedPhotos.has(division.photoUrl!);
                return (
                  <StaggerCard
                    key={division.memberId}
                    index={idx}
                    columns={5}
                    onMouseEnter={() => selectByName(division.name)}
                    className="group bg-ink-2/90 p-6 transition-colors duration-500 hover:bg-[#130e1e] sm:p-7"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono-tech text-[10px] tracking-[0.28em] text-violet/80">
                        0{idx + 1}
                      </span>
                      {hasPhoto && (
                        <img
                          src={division.photoUrl!}
                          alt={division.name}
                          onError={() => markPhotoFailed(division.photoUrl!)}
                          className="size-9 rounded-lg border border-white/15 object-cover"
                        />
                      )}
                    </div>
                    <h4 className="mt-6 font-display text-lg leading-snug font-semibold tracking-tight text-white">
                      {division.name}
                    </h4>
                    <p className="mt-3 text-xs leading-relaxed text-mist">{division.bio}</p>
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
