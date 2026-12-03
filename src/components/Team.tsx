import { useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import {
  AMBIENT_CONSTELLATION_DOTS,
  CLUB,
  CONSTELLATION_NODES,
  DOMAIN_LEADS as STATIC_DOMAIN_LEADS,
  EXECUTION_DIVISIONS,
  FACULTY_MENTORS,
  LEADERSHIP as STATIC_LEADERSHIP,
  type ConstellationNode,
  type TeamPerson,
} from '../data/clubData';
import { getInitials, usePrefersReducedMotion } from '../lib/utils';
import { usePublicContent } from '../lib/usePublicContent';
import { mapMember } from '../lib/contentMappers';
import type { PublicMember } from '../lib/publicQueries';
import { Eyebrow, Reveal, StaggerCard, WordReveal } from './ui/Reveal';
import { FluidTabs } from './ui/WatermelonPrimitives';

/**
 * Reference: Watermelon UI `team-1` / `team-2` photo treatment + hover reveal,
 * adapted to the club's duotone-violet photography style.
 */
function TeamPhoto({ member, large = false }: { member: TeamPerson; large?: boolean }) {
  const [errored, setErrored] = useState(false);
  const hasPhoto = !!member.photo && !errored;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-ink-3 ${
        large ? 'aspect-[4/5]' : 'aspect-square'
      }`}
    >
      {hasPhoto ? (
        <>
          <img
            src={member.photo}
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

const FILTER_GROUPS = ['All', 'Leadership', 'Domain leads', 'Faculty & mentors', 'Divisions'] as const;

const GROUP_COLOR: Record<ConstellationNode['group'], string> = {
  Leadership: '#9b6dff',
  'Domain leads': '#c4a8ff',
  'Faculty & mentors': '#3ecf8e',
  Divisions: '#6d8dff',
};

export function Team() {
  const reduced = usePrefersReducedMotion();

  // Live roster from the admin dashboard; falls back to the bundled list.
  const { data: roster } = usePublicContent<PublicMember>('members', [
    ...(STATIC_LEADERSHIP as PublicMember[]),
    ...(STATIC_DOMAIN_LEADS as PublicMember[]),
  ], {
    order: 'sort_order',
    ascending: true,
    map: mapMember,
  });

  const LEADERSHIP = useMemo(
    () => roster.filter((person) => person.group === 'Leadership'),
    [roster]
  );
  const DOMAIN_LEADS = useMemo(
    () => roster.filter((person) => person.group === 'Domain leads'),
    [roster]
  );
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState('akash');
  const [filter, setFilter] = useState<(typeof FILTER_GROUPS)[number]>('All');

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start 0.85', 'end 0.3'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const scale = useTransform(smooth, [0, 0.45], [0.94, 1]);
  const opacity = useTransform(smooth, [0, 0.35], [0.45, 1]);

  const selected = useMemo(
    () => CONSTELLATION_NODES.find((n) => n.id === selectedId) ?? CONSTELLATION_NODES[0],
    [selectedId]
  );

  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ from: ConstellationNode; to: ConstellationNode; key: string }> = [];
    for (const node of CONSTELLATION_NODES) {
      for (const targetId of node.connectTo) {
        const target = CONSTELLATION_NODES.find((n) => n.id === targetId);
        if (!target) continue;
        const key = [node.id, target.id].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ from: node, to: target, key });
      }
    }
    return list;
  }, []);

  const selectByName = (name: string) => {
    const match = CONSTELLATION_NODES.find((n) => n.name === name);
    if (match) setSelectedId(match.id);
  };

  return (
    <section id="team" className="relative border-b border-white/6 py-24 sm:py-32 lg:py-40">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <Eyebrow index="05">Team & member constellation</Eyebrow>

        <div className="mt-10 flex flex-col justify-between gap-8 lg:mt-16 lg:flex-row lg:items-end">
          <h2 className="font-display text-[clamp(2.4rem,5.6vw,5.4rem)] leading-[0.92] font-semibold tracking-[-0.04em] text-white">
            <WordReveal text="The people" />{' '}
            <span className="font-editorial text-[1.12em] font-normal text-violet-soft italic">
              <WordReveal text="behind it." delay={0.12} />
            </span>
          </h2>
          <Reveal delay={0.15}>
            <p className="max-w-md text-[15px] leading-relaxed text-mist">
              A student-led community — founded in 2022 by Vicky Prasad Mahato, and run by the builders below.
            </p>
          </Reveal>
        </div>

        <motion.div
          ref={sectionRef}
          style={reduced ? undefined : { scale, opacity, willChange: 'transform, opacity' }}
          className="mt-14 overflow-hidden rounded-3xl border border-white/10 bg-ink-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-white/[0.02] px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-3.5 w-3.5 text-violet" />
              <span className="font-mono-tech text-[10.5px] tracking-[0.24em] text-white/80 uppercase">
                101+ Verified Member Constellation
              </span>
            </div>
            <FluidTabs
              ariaLabel="Filter constellation nodes"
              tabs={FILTER_GROUPS.map((g) => ({ id: g, label: g }))}
              activeId={filter}
              onChange={(id) => setFilter(id as (typeof FILTER_GROUPS)[number])}
            />
          </div>

          <div className="grid lg:grid-cols-12">
            <div className="relative h-[320px] w-full border-b border-white/8 bg-[radial-gradient(65%_65%_at_50%_50%,rgba(155,109,255,0.12),rgba(7,6,11,0.95)_75%)] sm:h-[400px] lg:col-span-8 lg:border-r lg:border-b-0">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="xMidYMid meet"
                className="h-full w-full"
                role="img"
                aria-label="Interactive Coders Club BBIT member constellation"
              >
                <circle cx="50" cy="50" r="20" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.2" strokeDasharray="1 1" />
                <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(155,109,255,0.10)" strokeWidth="0.2" />
                {AMBIENT_CONSTELLATION_DOTS.map((dot) => (
                  <circle key={dot.id} cx={dot.x} cy={dot.y} r={dot.size * 0.35} fill="rgba(196,168,255,0.28)" />
                ))}
                {edges.map(({ from, to, key }) => {
                  const isHighlighted = selected.id === from.id || selected.id === to.id;
                  const isMuted = filter !== 'All' && from.group !== filter && to.group !== filter;
                  return (
                    <line
                      key={key}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={isHighlighted ? 'rgba(155, 109, 255, 0.78)' : 'rgba(255, 255, 255, 0.11)'}
                      strokeWidth={isHighlighted ? '0.45' : '0.22'}
                      opacity={isMuted ? 0.2 : 1}
                    />
                  );
                })}
                {CONSTELLATION_NODES.map((node) => {
                  const isSelected = selected.id === node.id;
                  const isConnected = selected.connectTo.includes(node.id);
                  const visible = filter === 'All' || node.group === filter;
                  const color = GROUP_COLOR[node.group];
                  return (
                    <g
                      key={node.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`${node.name} — ${node.role}`}
                      onClick={() => setSelectedId(node.id)}
                      onMouseEnter={() => setSelectedId(node.id)}
                      onFocus={() => setSelectedId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(node.id);
                        }
                      }}
                      className="cursor-pointer outline-none"
                      opacity={visible ? 1 : 0.24}
                    >
                      {isSelected && (
                        <circle cx={node.x} cy={node.y} r={node.radius * 0.58} fill="none" stroke={color} strokeWidth="0.35" opacity="0.85" />
                      )}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.radius * (isSelected ? 0.34 : isConnected ? 0.28 : 0.24)}
                        fill={color}
                      />
                      <text
                        x={node.x}
                        y={node.y + node.radius * 0.52 + 2.2}
                        textAnchor="middle"
                        fill={isSelected ? '#ffffff' : 'rgba(255,255,255,0.62)'}
                        fontSize="2.3"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.name.split(' ').slice(-1)[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-4">
              <div>
                <div className="font-mono-tech text-[10px] tracking-[0.26em] text-violet-soft uppercase">{selected.group}</div>
                <h3 className="mt-2 font-display text-2xl font-semibold tracking-tight text-white">{selected.name}</h3>
                <div className="mt-1 font-mono-tech text-[11px] tracking-[0.2em] text-terminal uppercase">{selected.role}</div>
                <p className="mt-4 text-sm leading-relaxed text-mist">{selected.detail}</p>
                <div className="mt-6 border-t border-white/8 pt-4">
                  <div className="font-mono-tech text-[10px] tracking-[0.22em] text-white/40 uppercase">
                    Connected Nodes ({selected.connectTo.length})
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {selected.connectTo.map((id) => {
                      const node = CONSTELLATION_NODES.find((n) => n.id === id);
                      if (!node) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedId(node.id)}
                          className="cursor-pointer rounded-full border border-white/12 bg-ink px-2.5 py-1 font-mono-tech text-[10px] text-white/75 transition-colors hover:border-violet/50 hover:text-white"
                        >
                          {node.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="mt-6 border-t border-white/8 pt-4">
                <a
                  href={CLUB.membersUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-2 font-mono-tech text-[10.5px] tracking-[0.22em] text-violet-soft uppercase transition-colors hover:text-white"
                >
                  <span>Explore 101+ member directory</span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Leadership */}
        <div className="mt-16 lg:mt-24">
          <Reveal className="flex items-center gap-4">
            <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">Leadership</span>
            <span className="h-px flex-1 bg-white/8" />
          </Reveal>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
            {LEADERSHIP.map((member, idx) => (
              <StaggerCard key={member.name} index={idx} columns={3} onMouseEnter={() => selectByName(member.name)} className="group">
                <TeamPhoto member={member} large />
                <div className="mt-5 flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-2xl font-semibold tracking-tight text-white">{member.name}</h3>
                  <span className="font-mono-tech text-[10px] tracking-[0.24em] text-violet-soft uppercase">{member.role}</span>
                </div>
              </StaggerCard>
            ))}
          </div>
        </div>

        {/* Domain leads */}
        <div className="mt-20 lg:mt-28">
          <Reveal className="flex items-center gap-4">
            <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">Domain leads</span>
            <span className="h-px flex-1 bg-white/8" />
          </Reveal>
          <div className="mt-8 grid gap-6 sm:grid-cols-3 lg:gap-8">
            {DOMAIN_LEADS.map((member, idx) => (
              <StaggerCard key={member.name} index={idx} columns={3} onMouseEnter={() => selectByName(member.name)} className="group">
                <TeamPhoto member={member} />
                <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-white">{member.name}</h3>
                <p className="mt-1 font-mono-tech text-[10px] tracking-[0.2em] text-white/50 uppercase">{member.role}</p>
              </StaggerCard>
            ))}
          </div>
        </div>

        {/* Faculty & mentors */}
        <div className="mt-20 lg:mt-28">
          <Reveal className="flex items-center gap-4">
            <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">Faculty & mentors</span>
            <span className="h-px flex-1 bg-white/8" />
          </Reveal>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {FACULTY_MENTORS.map((member, idx) => (
              <StaggerCard
                key={member.name}
                index={idx}
                columns={3}
                onMouseEnter={() => selectByName(member.name)}
                className="group flex items-start gap-5 rounded-2xl border border-white/8 bg-ink-2 p-6 transition-colors duration-500 hover:border-violet/35 sm:p-7"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-violet/25 bg-[radial-gradient(80%_80%_at_50%_20%,rgba(155,109,255,0.35),rgba(13,10,20,0.95))]">
                  <span className="font-display text-lg font-semibold text-white">{getInitials(member.name)}</span>
                </div>
                <div>
                  <h3 className="font-display text-lg leading-snug font-semibold tracking-tight text-white">{member.name}</h3>
                  <p className="mt-1 font-mono-tech text-[10px] tracking-[0.22em] text-violet-soft uppercase">{member.role}</p>
                  {member.meta && <p className="mt-2 text-xs leading-relaxed text-mist">{member.meta}</p>}
                </div>
              </StaggerCard>
            ))}
          </div>
        </div>

        {/* Execution divisions */}
        <div className="mt-20 lg:mt-28">
          <Reveal className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <span className="font-mono-tech text-[11px] tracking-[0.3em] text-mist uppercase">Specialized domains</span>
              <h3 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                The execution divisions.
              </h3>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-mist">
              The teams that make everything possible — from technical setups to the final frame.
            </p>
          </Reveal>
          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border border-white/8 bg-white/6 sm:grid-cols-2 lg:grid-cols-5">
            {EXECUTION_DIVISIONS.map((division, idx) => (
              <StaggerCard
                key={division.title}
                index={idx}
                columns={5}
                onMouseEnter={() => selectByName(division.title)}
                className="group bg-ink-2 p-6 transition-colors duration-500 hover:bg-[#130e1e] sm:p-7"
              >
                <span className="font-mono-tech text-[10px] tracking-[0.28em] text-violet/80">0{idx + 1}</span>
                <h4 className="mt-6 font-display text-lg leading-snug font-semibold tracking-tight text-white">
                  {division.title}
                </h4>
                <p className="mt-3 text-xs leading-relaxed text-mist">{division.body}</p>
              </StaggerCard>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
