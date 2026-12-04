import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Building2,
  Crosshair,
  GraduationCap,
  Network,
  Sparkles,
} from 'lucide-react';
import type { PublicConstellationNode } from '../../lib/publicMembers';
import { EASE_OUT_EXPO, getInitials, usePrefersReducedMotion } from '../../lib/utils';
import { openJoinClubModal } from '../../lib/joinModal';
import {
  extractMemberFocusTags,
  GROUP_VISUAL_META,
  type SpatialNode3D,
} from './constellationMath';
import { MemberSocialLinks } from './MemberSocialLinks';

interface MemberProfilePanelProps {
  selected: PublicConstellationNode;
  spatialSelected?: SpatialNode3D;
  allNodes: PublicConstellationNode[];
  failedPhotos: Set<string>;
  onPhotoError: (url: string) => void;
  onSelectMember: (id: string) => void;
  onHoverPeer: (id: string | null) => void;
  onFocusSelected: () => void;
  isFullscreen?: boolean;
}

export function MemberProfilePanel({
  selected,
  spatialSelected,
  allNodes,
  failedPhotos,
  onPhotoError,
  onSelectMember,
  onHoverPeer,
  onFocusSelected,
  isFullscreen = false,
}: MemberProfilePanelProps) {
  const reduced = usePrefersReducedMotion();
  const groupMeta = GROUP_VISUAL_META[selected.group] ?? GROUP_VISUAL_META.Member;
  const focusTags = extractMemberFocusTags(selected);
  const isActiveMember = selected.group !== 'Divisions';
  const hasPhoto = Boolean(selected.photoUrl) && !failedPhotos.has(selected.photoUrl!);

  const coordsLabel = spatialSelected
    ? `[${spatialSelected.position[0].toFixed(1)}, ${spatialSelected.position[1].toFixed(1)}, ${spatialSelected.position[2].toFixed(1)}]`
    : `[${selected.x.toFixed(0)}, ${selected.y.toFixed(0)}, 0.0]`;

  const connectedNodes = selected.connectTo
    .map((id) => allNodes.find((n) => n.id === id))
    .filter((n): n is PublicConstellationNode => Boolean(n));

  return (
    <aside
      aria-label="Selected member profile"
      className={`relative flex flex-col justify-between overflow-hidden ${
        isFullscreen
          ? 'max-h-[calc(100vh-5.5rem)] rounded-3xl border border-white/12 bg-[#0a0714]/88 p-5 shadow-[0_28px_80px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-2xl sm:p-6'
          : 'h-full bg-gradient-to-b from-[#0d0919]/90 via-[#090612]/95 to-[#07050e]/98 p-6 sm:p-7'
      }`}
    >
      {/* Dynamic orbital group radial aura */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(120% 80% at 90% 0%, ${groupMeta.glowRgba}, transparent 62%)`,
        }}
        className="pointer-events-none absolute inset-0 opacity-55 transition-all duration-700"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet/45 to-transparent"
      />

      <div className="relative z-10 overflow-y-auto pr-0.5">
        {/* Telemetry header bar */}
        <div className="flex items-center justify-between gap-2 pb-4">
          <div className="inline-flex items-center gap-2">
            <span
              style={{
                backgroundColor: isActiveMember ? '#3ecf8e' : '#38bdf8',
                boxShadow: isActiveMember
                  ? '0 0 10px rgba(62,207,142,0.8)'
                  : '0 0 10px rgba(56,189,248,0.8)',
              }}
              className="size-1.5 rounded-full"
            />
            <span className="font-mono-tech text-[9.5px] tracking-[0.24em] text-white/55 uppercase">
              {groupMeta.shortTag} · {coordsLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onFocusSelected}
            title="Fly camera to this node"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-tech text-[9px] tracking-[0.18em] text-violet-soft uppercase transition-all hover:border-violet/55 hover:bg-violet/15 hover:text-white"
          >
            <Crosshair className="h-3 w-3" />
            <span>Focus</span>
          </button>
        </div>

        {/* Animated Member Identity Card */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={selected.id}
            initial={
              reduced
                ? { opacity: 1 }
                : { opacity: 0, y: 12, filter: 'blur(6px)' }
            }
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: -10, filter: 'blur(5px)' }
            }
            transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
          >
            {/* Glassmorphic Identity Header */}
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_36px_rgba(0,0,0,0.45)]">
              <div className="flex items-start gap-4">
                {/* Portrait / Monogram */}
                <div className="relative shrink-0">
                  <div
                    style={{
                      borderColor: `${groupMeta.color}88`,
                      boxShadow: `0 10px 28px rgba(0,0,0,0.55), 0 0 24px ${groupMeta.color}2e`,
                    }}
                    className="size-20 overflow-hidden rounded-2xl border bg-[#120c24]"
                  >
                    {hasPhoto ? (
                      <img
                        src={selected.photoUrl!}
                        alt={selected.name}
                        onError={() => onPhotoError(selected.photoUrl!)}
                        className="size-full object-cover"
                      />
                    ) : (
                      <div
                        style={{
                          background: `radial-gradient(85% 85% at 35% 20%, ${groupMeta.color}55, rgba(11,8,20,0.96))`,
                        }}
                        className="flex size-full items-center justify-center font-display text-xl font-semibold tracking-tight text-white"
                      >
                        {getInitials(selected.name)}
                      </div>
                    )}
                  </div>
                  <span
                    style={{
                      backgroundColor: isActiveMember ? '#3ecf8e' : '#38bdf8',
                    }}
                    title={isActiveMember ? 'Active Member' : 'Execution Division'}
                    className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full border-2 border-[#0c0818] shadow-[0_0_10px_rgba(62,207,142,0.75)]"
                  />
                </div>

                {/* Name, Group & Role */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      style={{
                        color: groupMeta.color,
                        borderColor: `${groupMeta.color}45`,
                        backgroundColor: `${groupMeta.color}14`,
                      }}
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tech text-[9px] tracking-[0.22em] uppercase"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      {selected.group}
                    </span>
                    {isActiveMember && (
                      <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono-tech text-[8.5px] tracking-[0.2em] text-emerald-300 uppercase">
                        Active
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 font-display text-[22px] leading-[1.12] font-semibold tracking-tight text-white sm:text-2xl">
                    {selected.name}
                  </h3>

                  <div className="mt-1.5 font-mono-tech text-[10.5px] tracking-[0.18em] text-emerald-300/95 uppercase">
                    {selected.role}
                  </div>
                </div>
              </div>

              {/* Department, Year & Real Focus/Domain Pills */}
              {(selected.department || selected.year || focusTags.length > 0) && (
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/8 pt-3.5">
                  {selected.department && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-tech text-[9.5px] tracking-[0.12em] text-white/85 uppercase">
                      <Building2 className="h-3 w-3 text-violet-soft" />
                      {selected.department}
                    </span>
                  )}
                  {selected.year && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono-tech text-[9.5px] tracking-[0.12em] text-white/85 uppercase">
                      <GraduationCap className="h-3 w-3 text-sky-300" />
                      {selected.year}
                    </span>
                  )}
                  {focusTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full border border-violet/25 bg-violet/[0.08] px-2.5 py-1 font-mono-tech text-[9.5px] tracking-[0.12em] text-violet-soft uppercase"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Bio / Narrative */}
            {selected.bio && (
              <p className="mt-4 text-[13.5px] leading-relaxed text-mist">
                {selected.bio}
              </p>
            )}

            {/* Social / Contact Links */}
            <div className="mt-4">
              <MemberSocialLinks member={selected} />
            </div>

            {/* Connected Constellation Nodes */}
            <div className="mt-5 border-t border-white/8 pt-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] tracking-[0.22em] text-white/45 uppercase">
                  <Network className="h-3 w-3 text-violet-soft" />
                  Connected Nodes ({connectedNodes.length})
                </span>
                <span className="font-mono-tech text-[9px] tracking-[0.16em] text-white/30 uppercase">
                  Click to fly
                </span>
              </div>

              {connectedNodes.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {connectedNodes.map((peer) => {
                    const peerHasPhoto =
                      Boolean(peer.photoUrl) && !failedPhotos.has(peer.photoUrl!);
                    const peerColor =
                      GROUP_VISUAL_META[peer.group]?.color ?? '#9b6dff';

                    return (
                      <button
                        key={peer.id}
                        type="button"
                        onClick={() => onSelectMember(peer.id)}
                        onMouseEnter={() => onHoverPeer(peer.id)}
                        onMouseLeave={() => onHoverPeer(null)}
                        onFocus={() => onHoverPeer(peer.id)}
                        onBlur={() => onHoverPeer(null)}
                        className="group/peer inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-[#0b0816]/90 py-1 pr-3 pl-1.5 font-mono-tech text-[10px] text-white/80 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet/55 hover:bg-violet/15 hover:text-white"
                      >
                        <span
                          style={{ borderColor: `${peerColor}88` }}
                          className="relative size-5 shrink-0 overflow-hidden rounded-full border bg-ink-3"
                        >
                          {peerHasPhoto ? (
                            <img
                              src={peer.photoUrl!}
                              alt=""
                              onError={() => onPhotoError(peer.photoUrl!)}
                              className="size-full object-cover"
                            />
                          ) : (
                            <span className="flex size-full items-center justify-center text-[7.5px] font-semibold text-violet-soft">
                              {getInitials(peer.name)}
                            </span>
                          )}
                        </span>
                        <span className="max-w-[140px] truncate">{peer.name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 font-mono-tech text-[10px] text-white/35">
                  Standalone orbital node
                </p>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer CTA */}
      <div className="relative z-10 mt-5 border-t border-white/8 pt-4">
        <button
          type="button"
          onClick={() => openJoinClubModal()}
          className="group inline-flex cursor-pointer items-center gap-2 font-mono-tech text-[10.5px] tracking-[0.22em] text-violet-soft uppercase transition-colors hover:text-white"
        >
          <span>Apply to join the club roster</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </button>
      </div>
    </aside>
  );
}
