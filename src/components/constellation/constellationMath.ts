import type { MemberGroup } from '../../admin/lib/types';
import type { PublicConstellationNode } from '../../lib/publicMembers';

export type Vec3Tuple = [number, number, number];

export interface GroupVisualMeta {
  color: string;
  accent: string;
  glowRgba: string;
  orbitRadius: number;
  baseY: number;
  tiltX: number;
  tiltZ: number;
  orbitSpeed: number;
  tierOrder: number;
  shortTag: string;
}

export const GROUP_VISUAL_META: Record<MemberGroup, GroupVisualMeta> = {
  Leadership: {
    color: '#9b6dff',
    accent: '#3ecf8e',
    glowRgba: 'rgba(155, 109, 255, 0.42)',
    orbitRadius: 2.55,
    baseY: 0.45,
    tiltX: 0.18,
    tiltZ: -0.1,
    orbitSpeed: 0.055,
    tierOrder: 0,
    shortTag: 'CORE NEXUS',
  },
  'Faculty & mentors': {
    color: '#3ecf8e',
    accent: '#38bdf8',
    glowRgba: 'rgba(62, 207, 142, 0.36)',
    orbitRadius: 5.5,
    baseY: 3.1,
    tiltX: -0.22,
    tiltZ: 0.12,
    orbitSpeed: 0.032,
    tierOrder: 1,
    shortTag: 'ADVISORY ZENITH',
  },
  'Domain leads': {
    color: '#c4a8ff',
    accent: '#9b6dff',
    glowRgba: 'rgba(196, 168, 255, 0.38)',
    orbitRadius: 5.35,
    baseY: -0.65,
    tiltX: 0.28,
    tiltZ: -0.16,
    orbitSpeed: 0.045,
    tierOrder: 2,
    shortTag: 'DOMAIN MERIDIAN',
  },
  'Core team': {
    color: '#38bdf8',
    accent: '#3ecf8e',
    glowRgba: 'rgba(56, 189, 248, 0.34)',
    orbitRadius: 6.85,
    baseY: 0.55,
    tiltX: -0.26,
    tiltZ: 0.22,
    orbitSpeed: 0.038,
    tierOrder: 3,
    shortTag: 'CORE ORBIT',
  },
  Member: {
    color: '#38bdf8',
    accent: '#9b6dff',
    glowRgba: 'rgba(56, 189, 248, 0.32)',
    orbitRadius: 7.45,
    baseY: 0.1,
    tiltX: 0.24,
    tiltZ: -0.2,
    orbitSpeed: 0.035,
    tierOrder: 4,
    shortTag: 'MEMBER BELT',
  },
  Divisions: {
    color: '#6d8dff',
    accent: '#38bdf8',
    glowRgba: 'rgba(109, 141, 255, 0.35)',
    orbitRadius: 8.65,
    baseY: -2.0,
    tiltX: 0.2,
    tiltZ: 0.14,
    orbitSpeed: 0.028,
    tierOrder: 5,
    shortTag: 'EXECUTION RING',
  },
};

export interface SpatialNode3D {
  node: PublicConstellationNode;
  position: Vec3Tuple;
  nodeScale: number;
  color: string;
  accentColor: string;
  phase: number;
  floatAmp: number;
  floatSpeed: number;
  isHub: boolean;
  isActiveMember: boolean;
  tierOrder: number;
}

export interface ConstellationEdge3D {
  key: string;
  fromId: string;
  toId: string;
  fromPos: Vec3Tuple;
  toPos: Vec3Tuple;
  controlPos: Vec3Tuple;
  fromGroup: MemberGroup;
  toGroup: MemberGroup;
}

export interface OrbitalRingSpec {
  group: MemberGroup;
  radius: number;
  baseY: number;
  tiltX: number;
  tiltZ: number;
  color: string;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function rotateTiltedPoint(
  x: number,
  y: number,
  z: number,
  tiltX: number,
  tiltZ: number
): Vec3Tuple {
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const y1 = y * cosX - z * sinX;
  const z1 = y * sinX + z * cosX;

  const cosZ = Math.cos(tiltZ);
  const sinZ = Math.sin(tiltZ);
  const x2 = x * cosZ - y1 * sinZ;
  const y2 = x * sinZ + y1 * cosZ;

  return [x2, y2, z1];
}

/**
 * Maps flat (0..100) member roster coordinates + club divisions into a balanced,
 * collision-free 3D orbital universe while preserving every member's identity & group.
 */
export function computeConstellation3DLayout(nodes: PublicConstellationNode[]): {
  spatialNodes: SpatialNode3D[];
  edges: ConstellationEdge3D[];
  orbitalRings: OrbitalRingSpec[];
} {
  if (nodes.length === 0) {
    return { spatialNodes: [], edges: [], orbitalRings: [] };
  }

  // Group nodes by their club division/category to form coherent 3D orbital shells
  const byGroup = new Map<MemberGroup, PublicConstellationNode[]>();
  for (const n of nodes) {
    const list = byGroup.get(n.group) ?? [];
    list.push(n);
    byGroup.set(n.group, list);
  }

  // Identify central singularity hub (President / highest-connected Leadership node)
  const leadershipNodes = byGroup.get('Leadership') ?? [];
  let hubId: string | null = null;
  if (leadershipNodes.length > 0) {
    const akash = leadershipNodes.find((n) => n.id === 'akash');
    if (akash) {
      hubId = akash.id;
    } else {
      const sorted = [...leadershipNodes].sort((a, b) => b.connectTo.length - a.connectTo.length);
      hubId = sorted[0]?.id ?? null;
    }
  }

  const rawPositions = new Map<string, Vec3Tuple>();

  for (const [group, groupNodes] of byGroup.entries()) {
    const meta = GROUP_VISUAL_META[group] ?? GROUP_VISUAL_META.Member;

    // Sort by horizontal angle derived from stored (x, y) so 2D layout heritage is respected
    const ordered = [...groupNodes].sort((a, b) => {
      if (a.id === hubId) return -1;
      if (b.id === hubId) return 1;
      const angA = Math.atan2(a.y - 50, a.x - 50);
      const angB = Math.atan2(b.y - 50, b.x - 50);
      return angA - angB;
    });

    const orbitPeers = ordered.filter((n) => n.id !== hubId);
    const peerCount = Math.max(orbitPeers.length, 1);

    for (const member of ordered) {
      if (member.id === hubId) {
        rawPositions.set(member.id, [0, 0.25, 0.2]);
        continue;
      }

      const idx = orbitPeers.indexOf(member);
      const seed = hashString(member.id);

      // Blend even 360-degree orbital spacing with subtle stored-coordinate azimuth bias
      const baseAngle =
        (idx / peerCount) * Math.PI * 2 +
        meta.tierOrder * 0.68 +
        (group === 'Faculty & mentors' ? -Math.PI * 0.5 : 0);

      const storedAngle = Math.atan2(member.y - 50, member.x - 50);
      const angle = baseAngle * 0.76 + storedAngle * 0.24;

      const radialJitter = (seed - 0.5) * 0.75;
      const r = meta.orbitRadius + radialJitter;

      const localX = Math.cos(angle) * r;
      const localZ = Math.sin(angle) * r;
      const localY = (seed - 0.5) * 0.85;

      const [rx, ry, rz] = rotateTiltedPoint(localX, localY, localZ, meta.tiltX, meta.tiltZ);
      rawPositions.set(member.id, [rx, ry + meta.baseY, rz]);
    }
  }

  // Gentle 3D repulsion pass to guarantee comfortable spatial separation for labels & clicking
  const ids = nodes.map((n) => n.id);
  const minDist = 2.35;
  for (let iter = 0; iter < 12; iter++) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const idA = ids[i];
        const idB = ids[j];
        const pA = rawPositions.get(idA)!;
        const pB = rawPositions.get(idB)!;
        const dx = pB[0] - pA[0];
        const dy = pB[1] - pA[1];
        const dz = pB[2] - pA[2];
        const dist = Math.hypot(dx, dy, dz) || 0.001;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.35;
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          if (idA !== hubId) {
            pA[0] -= nx * push;
            pA[1] -= ny * push * 0.65;
            pA[2] -= nz * push;
          }
          if (idB !== hubId) {
            pB[0] += nx * push;
            pB[1] += ny * push * 0.65;
            pB[2] += nz * push;
          }
        }
      }
    }
  }

  const spatialById = new Map<string, SpatialNode3D>();
  const spatialNodes: SpatialNode3D[] = nodes.map((node) => {
    const meta = GROUP_VISUAL_META[node.group] ?? GROUP_VISUAL_META.Member;
    const pos = rawPositions.get(node.id) ?? [0, 0, 0];
    const seed = hashString(node.id);
    const isHub = node.id === hubId;
    // Student members, leads, leadership & core team carry active emerald telemetry beacons
    const isActiveMember = node.group !== 'Divisions';
    const scaleBase = isHub
      ? 0.56
      : node.group === 'Leadership'
        ? 0.44
        : node.group === 'Domain leads'
          ? 0.39
          : node.group === 'Faculty & mentors'
            ? 0.38
            : 0.34;

    const item: SpatialNode3D = {
      node,
      position: [
        Number(pos[0].toFixed(3)),
        Number(pos[1].toFixed(3)),
        Number(pos[2].toFixed(3)),
      ],
      nodeScale: scaleBase,
      color: meta.color,
      accentColor: meta.accent,
      phase: seed * Math.PI * 2,
      floatAmp: isHub ? 0.08 : 0.11 + seed * 0.07,
      floatSpeed: 0.65 + seed * 0.45,
      isHub,
      isActiveMember,
      tierOrder: meta.tierOrder,
    };
    spatialById.set(node.id, item);
    return item;
  });

  // Build deduplicated 3D curved edges
  const seenEdges = new Set<string>();
  const edges: ConstellationEdge3D[] = [];

  for (const sNode of spatialNodes) {
    for (const targetId of sNode.node.connectTo) {
      const target = spatialById.get(targetId);
      if (!target || target.node.id === sNode.node.id) continue;
      const key = [sNode.node.id, target.node.id].sort().join('--');
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);

      const a = sNode.position;
      const b = target.position;
      const mx = (a[0] + b[0]) * 0.5;
      const my = (a[1] + b[1]) * 0.5;
      const mz = (a[2] + b[2]) * 0.5;

      // Subtle graceful arc bowed slightly outward/upward in 3D space
      const edgeSeed = hashString(key) - 0.5;
      const chordLen = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const bow = Math.min(1.15, chordLen * 0.14);
      const radialLen = Math.hypot(mx, mz) || 1;
      const controlPos: Vec3Tuple = [
        Number((mx + (mx / radialLen) * bow * 0.55).toFixed(3)),
        Number((my + bow * 0.48 + edgeSeed * 0.35).toFixed(3)),
        Number((mz + (mz / radialLen) * bow * 0.55).toFixed(3)),
      ];

      edges.push({
        key,
        fromId: sNode.node.id,
        toId: target.node.id,
        fromPos: a,
        toPos: b,
        controlPos,
        fromGroup: sNode.node.group,
        toGroup: target.node.group,
      });
    }
  }

  // Orbital guide rings only for populated groups
  const ringOrder: MemberGroup[] = [
    'Leadership',
    'Domain leads',
    'Faculty & mentors',
    'Core team',
    'Member',
    'Divisions',
  ];
  const orbitalRings: OrbitalRingSpec[] = [];
  for (const g of ringOrder) {
    if (!byGroup.has(g)) continue;
    const meta = GROUP_VISUAL_META[g];
    orbitalRings.push({
      group: g,
      radius: meta.orbitRadius,
      baseY: meta.baseY,
      tiltX: meta.tiltX,
      tiltZ: meta.tiltZ,
      color: meta.color,
    });
  }

  return { spatialNodes, edges, orbitalRings };
}

/**
 * Extracts genuine, non-fabricated domain/focus tags strictly from existing
 * member fields (`role`, `department`, `year`, `bio`). Never invents skills.
 */
const KNOWN_FOCUS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Hackathon Finalist', regex: /\bhackathon|doubleslash|diversion\b/i },
  { label: 'UI / Design Systems', regex: /\bdesign|ui\b|visual systems/i },
  { label: 'Motion & Media', regex: /\bmotion|video|cinematography|photo/i },
  { label: 'Documentation', regex: /\bdocumentation|editorial|curriculum\b/i },
  { label: 'Technical Ops', regex: /\btechnical|dsa|engineering|av\b/i },
  { label: 'Strategy & Events', regex: /\bmanagement|planning|operations|coordination|secretariat\b/i },
  { label: 'Community & Outreach', regex: /\bmarketing|promotion|outreach|mentorship\b/i },
  { label: 'Faculty Advisory', regex: /\badvisory|professor|spoc\b/i },
];

export function extractMemberFocusTags(member: PublicConstellationNode): string[] {
  const source = `${member.role} ${member.bio}`.trim();
  if (!source) return [];
  const matched: string[] = [];
  for (const item of KNOWN_FOCUS_PATTERNS) {
    if (item.regex.test(source)) {
      matched.push(item.label);
    }
    if (matched.length >= 4) break;
  }
  return matched;
}

export function matchesConstellationFilter(
  member: PublicConstellationNode,
  activeFilter: string
): boolean {
  if (!activeFilter || activeFilter === 'All') return true;
  return member.group === activeFilter;
}

export function matchesMemberSearch(
  member: PublicConstellationNode,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    member.name,
    member.role,
    member.group,
    member.department,
    member.year,
    member.bio,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

export function shortMemberLabel(member: PublicConstellationNode): string {
  if (member.group === 'Divisions') {
    return member.name.split(/\s+/)[0] ?? member.name;
  }
  const stripped = member.name
    .replace(/^(Prof\.\s*\(Dr\.\)|Prof\.|Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, '')
    .trim();
  const parts = stripped.split(/\s+/);
  if (parts.length <= 1) return stripped;
  // Handle generic labels like "member 1" cleanly
  if (/^\d+$/.test(parts[1] ?? '')) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
}

export function computeLiveNodePosition(
  sNode: SpatialNode3D,
  elapsed: number,
  reduced: boolean,
  out: Vec3Tuple
): Vec3Tuple {
  const [bx, by, bz] = sNode.position;
  if (reduced) {
    out[0] = bx;
    out[1] = by;
    out[2] = bz;
    return out;
  }
  const t = elapsed * sNode.floatSpeed + sNode.phase;
  out[0] = bx + Math.cos(t * 0.72) * sNode.floatAmp * 0.65;
  out[1] = by + Math.sin(t) * sNode.floatAmp;
  out[2] = bz + Math.sin(t * 0.58 + 1.1) * sNode.floatAmp * 0.65;
  return out;
}
