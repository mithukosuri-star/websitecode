import { Component, type ReactNode } from 'react';
import { AMBIENT_CONSTELLATION_DOTS } from '../../data/clubData';
import type { PublicConstellationNode } from '../../lib/publicMembers';
import { getInitials } from '../../lib/utils';
import {
  GROUP_VISUAL_META,
  matchesConstellationFilter,
  shortMemberLabel,
} from './constellationMath';

function mapSvgX(x: number): number {
  return 8 + x * 1.34;
}

interface ConstellationFallbackProps {
  nodes: PublicConstellationNode[];
  selectedId: string | null;
  hoveredId: string | null;
  activeFilter: string;
  hasSelectionFocus: boolean;
  failedPhotos: Set<string>;
  onSelectNode: (id: string) => void;
  onHoverNode: (id: string | null) => void;
}

export function ConstellationFallback({
  nodes,
  selectedId,
  hoveredId,
  activeFilter,
  hasSelectionFocus,
  failedPhotos,
  onSelectNode,
  onHoverNode,
}: ConstellationFallbackProps) {
  const selected = nodes.find((n) => n.id === selectedId) ?? null;

  const edges: Array<{ from: PublicConstellationNode; to: PublicConstellationNode; key: string }> =
    [];
  const seen = new Set<string>();
  for (const node of nodes) {
    for (const targetId of node.connectTo) {
      const target = nodes.find((n) => n.id === targetId);
      if (!target) continue;
      const key = [node.id, target.id].sort().join('--');
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from: node, to: target, key });
    }
  }

  return (
    <div className="relative h-full w-full">
      <svg
        viewBox="0 0 150 100"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full select-none"
        role="img"
        aria-label="Interactive Coders Club BBIT member constellation"
      >
        <defs>
          {nodes.map((node) => {
            const isSelected = selectedId === node.id;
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
              <clipPath key={`fb-clip-${node.id}`} id={`fb-node-clip-${node.id}`}>
                <circle cx={sx} cy={node.y} r={avatarR} />
              </clipPath>
            );
          })}
        </defs>

        <ellipse
          cx="75"
          cy="50"
          rx="29"
          ry="21"
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="0.22"
          strokeDasharray="1.2 1.2"
        />
        <ellipse
          cx="75"
          cy="50"
          rx="52"
          ry="37"
          fill="none"
          stroke="rgba(155,109,255,0.14)"
          strokeWidth="0.24"
        />

        {AMBIENT_CONSTELLATION_DOTS.map((dot) => (
          <circle
            key={dot.id}
            cx={mapSvgX(dot.x)}
            cy={dot.y}
            r={dot.size * 0.32}
            fill="rgba(196,168,255,0.25)"
          />
        ))}

        {edges.map(({ from, to, key }) => {
          const activeId = hoveredId ?? (hasSelectionFocus ? selectedId : null);
          const isHighlighted =
            activeId !== null && (from.id === activeId || to.id === activeId);
          const filterVisible =
            matchesConstellationFilter(from, activeFilter) ||
            matchesConstellationFilter(to, activeFilter);

          return (
            <line
              key={key}
              x1={mapSvgX(from.x)}
              y1={from.y}
              x2={mapSvgX(to.x)}
              y2={to.y}
              stroke={
                isHighlighted ? 'rgba(62, 207, 142, 0.85)' : 'rgba(155, 109, 255, 0.22)'
              }
              strokeWidth={isHighlighted ? '0.52' : '0.24'}
              opacity={!filterVisible ? 0.12 : hasSelectionFocus && !isHighlighted ? 0.18 : 1}
            />
          );
        })}

        {nodes.map((node) => {
          const isSelected = selectedId === node.id;
          const isConnected = selected ? selected.connectTo.includes(node.id) : false;
          const inFilter = matchesConstellationFilter(node, activeFilter);
          const dimmed =
            !inFilter || (hasSelectionFocus && !isSelected && !isConnected);
          const color = GROUP_VISUAL_META[node.group]?.color ?? '#9b6dff';
          const sx = mapSvgX(node.x);
          const avatarR =
            node.group === 'Leadership'
              ? isSelected
                ? 5.0
                : 4.3
              : isSelected
                ? 4.4
                : 3.7;
          const hasValidPhoto =
            Boolean(node.photoUrl) && !failedPhotos.has(node.photoUrl!);

          return (
            <g
              key={node.id}
              tabIndex={0}
              role="button"
              aria-label={`${node.name} — ${node.role}`}
              onClick={() => onSelectNode(node.id)}
              onMouseEnter={() => onHoverNode(node.id)}
              onMouseLeave={() => onHoverNode(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectNode(node.id);
                }
              }}
              className="cursor-pointer outline-none"
              opacity={dimmed ? 0.22 : 1}
            >
              <circle cx={sx} cy={node.y} r={avatarR + 2.2} fill="transparent" />
              {isSelected && (
                <circle
                  cx={sx}
                  cy={node.y}
                  r={avatarR + 1.5}
                  fill="none"
                  stroke="#3ecf8e"
                  strokeWidth="0.4"
                  strokeDasharray="1.1 0.8"
                />
              )}
              <circle cx={sx} cy={node.y} r={avatarR} fill="#120d22" />
              <text
                x={sx}
                y={node.y + avatarR * 0.34}
                textAnchor="middle"
                fill="#e9ddff"
                fontSize={avatarR * 0.82}
                fontWeight="600"
                fontFamily="Inter Tight, sans-serif"
              >
                {getInitials(node.name)}
              </text>
              {hasValidPhoto && (
                <image
                  href={node.photoUrl!}
                  x={sx - avatarR}
                  y={node.y - avatarR}
                  width={avatarR * 2}
                  height={avatarR * 2}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#fb-node-clip-${node.id})`}
                />
              )}
              <circle
                cx={sx}
                cy={node.y}
                r={avatarR}
                fill="none"
                stroke={isSelected ? '#ffffff' : color}
                strokeWidth={isSelected ? '0.55' : '0.34'}
              />
              <text
                x={sx}
                y={node.y + avatarR + 2.9}
                textAnchor="middle"
                fill={isSelected ? '#ffffff' : 'rgba(255,255,255,0.72)'}
                fontSize="2.35"
                fontFamily="JetBrains Mono, monospace"
              >
                {shortMemberLabel(node)}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="pointer-events-none absolute bottom-3 left-4 rounded-full border border-white/10 bg-[#080612]/85 px-3 py-1 font-mono-tech text-[9.5px] tracking-[0.2em] text-white/55 uppercase backdrop-blur-md">
        2D Constellation Fallback Mode
      </div>
    </div>
  );
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

export class ConstellationErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}
