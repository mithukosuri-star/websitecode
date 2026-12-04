import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CONSTELLATION_NODES,
  DOMAIN_LEADS,
  EXECUTION_DIVISIONS,
  FACULTY_MENTORS,
  LEADERSHIP,
} from '../data/clubData';
import { isSupabaseConfigured, mediaUrl, supabase } from '../admin/lib/supabase';
import type { Member, MemberGroup } from '../admin/lib/types';

export interface PublicConstellationNode {
  id: string;
  memberId: string;
  name: string;
  role: string;
  group: MemberGroup;
  department: string;
  year: string;
  bio: string;
  email: string | null;
  phone: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  instagramUrl: string | null;
  photoUrl: string | null;
  x: number;
  y: number;
  radius: number;
  connectTo: string[];
  showInConstellation: boolean;
}

const GROUP_RADIUS: Record<MemberGroup, number> = {
  Leadership: 6.2,
  'Domain leads': 5.2,
  'Faculty & mentors': 4.8,
  'Core team': 4.6,
  Member: 4.3,
  Divisions: 4.4,
};

function normalizeUrl(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function computeAutoNodePosition(
  index: number,
  placed: Array<{ x: number; y: number }>
): { x: number; y: number } {
  let best = { x: 50, y: 50 };
  let bestMinDist = -1;

  // Sample golden-angle candidates across comfortable orbital bands
  for (let attempt = 0; attempt < 36; attempt++) {
    const k = index + attempt * 0.75;
    const angle = k * 2.399963229728653;
    const band = 20 + ((index * 9 + attempt * 5) % 24);
    const x = Math.min(88, Math.max(12, Number((50 + Math.cos(angle) * band * 1.12).toFixed(1))));
    const y = Math.min(86, Math.max(14, Number((50 + Math.sin(angle) * band * 0.92).toFixed(1))));

    let minDist = Infinity;
    for (const p of placed) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < minDist) minDist = d;
    }

    if (placed.length === 0 || minDist >= 13) {
      return { x, y };
    }
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      best = { x, y };
    }
  }

  return best;
}

function buildFallbackMembers(): PublicConstellationNode[] {
  const byName = new Map<string, { photo?: string; meta?: string }>();
  for (const m of [...LEADERSHIP, ...DOMAIN_LEADS, ...FACULTY_MENTORS]) {
    byName.set(m.name.toLowerCase(), { photo: m.photo, meta: m.meta });
  }
  for (const d of EXECUTION_DIVISIONS) {
    byName.set(d.title.toLowerCase(), { meta: d.body });
  }

  return CONSTELLATION_NODES.map((node) => {
    const extra = byName.get(node.name.toLowerCase());
    return {
      id: node.id,
      memberId: node.id,
      name: node.name,
      role: node.role,
      group: node.group,
      department: '',
      year: '',
      bio: node.detail || extra?.meta || '',
      email: null,
      phone: null,
      githubUrl: null,
      linkedinUrl: null,
      instagramUrl: null,
      photoUrl: node.photo ?? extra?.photo ?? null,
      x: node.x,
      y: node.y,
      radius: node.radius,
      connectTo: [...node.connectTo],
      showInConstellation: true,
    };
  });
}

const FALLBACK_NODES = buildFallbackMembers();

function mapLiveMembers(rows: Member[]): PublicConstellationNode[] {
  if (rows.length === 0) return [];

  const fallbackByKey = new Map(FALLBACK_NODES.map((n) => [n.id, n]));
  const fallbackByName = new Map(FALLBACK_NODES.map((n) => [n.name.toLowerCase(), n]));

  const aliasToCanonical = new Map<string, string>();
  for (const row of rows) {
    const canonical = row.constellation_key?.trim() || row.id;
    aliasToCanonical.set(canonical, canonical);
    aliasToCanonical.set(row.id, canonical);
    if (row.constellation_key?.trim()) {
      aliasToCanonical.set(row.constellation_key.trim(), canonical);
    }
  }

  const placed: Array<{ x: number; y: number }> = [];
  for (const row of rows) {
    if (row.node_x !== null && row.node_x !== undefined && row.node_y !== null && row.node_y !== undefined) {
      placed.push({ x: Number(row.node_x), y: Number(row.node_y) });
    }
  }

  const mapped: PublicConstellationNode[] = rows.map((row, idx) => {
    const canonicalId = row.constellation_key?.trim() || row.id;
    const fb =
      (row.constellation_key ? fallbackByKey.get(row.constellation_key) : undefined) ??
      fallbackByName.get(row.name.trim().toLowerCase());

    let x: number;
    let y: number;
    if (row.node_x !== null && row.node_x !== undefined && row.node_y !== null && row.node_y !== undefined) {
      x = Number(row.node_x);
      y = Number(row.node_y);
    } else if (fb) {
      x = fb.x;
      y = fb.y;
      placed.push({ x, y });
    } else {
      const auto = computeAutoNodePosition(idx, placed);
      x = auto.x;
      y = auto.y;
      placed.push(auto);
    }

    const uploadedUrl = mediaUrl(row.photo_path) || row.photo_url?.trim() || fb?.photoUrl || null;
    const rawConnections = Array.isArray(row.connect_to) ? row.connect_to : [];
    const resolvedConnections = rawConnections
      .map((target) => aliasToCanonical.get(String(target)) ?? null)
      .filter((target): target is string => Boolean(target) && target !== canonicalId);

    const group: MemberGroup = row.group_name || 'Member';
    const baseRadius =
      row.constellation_key === 'akash' ? 7 : (fb?.radius ?? GROUP_RADIUS[group] ?? 4.5);

    return {
      id: canonicalId,
      memberId: row.id,
      name: row.name,
      role: row.role || 'Member',
      group,
      department: row.department || '',
      year: row.year || '',
      bio: row.bio || fb?.bio || '',
      email: row.email?.trim() || null,
      phone: row.phone?.trim() || null,
      githubUrl: normalizeUrl(row.github_url),
      linkedinUrl: normalizeUrl(row.linkedin_url),
      instagramUrl: normalizeUrl(row.instagram_url),
      photoUrl: uploadedUrl,
      x,
      y,
      radius: baseRadius,
      connectTo: Array.from(new Set(resolvedConnections)),
      showInConstellation: row.show_in_constellation !== false,
    };
  });

  // Ensure new constellation nodes without explicit connections link cleanly to primary Leadership hub
  const hubNode = mapped.find((n) => n.showInConstellation && n.group === 'Leadership') ?? mapped[0];
  for (const node of mapped) {
    if (!node.showInConstellation) continue;
    if (node.connectTo.length === 0 && hubNode && hubNode.id !== node.id) {
      node.connectTo.push(hubNode.id);
    }
  }

  // Symmetrize connections across visible constellation nodes so hovering either side shows the link
  const byId = new Map(mapped.map((n) => [n.id, n]));
  for (const node of mapped) {
    if (!node.showInConstellation) continue;
    for (const targetId of node.connectTo) {
      const target = byId.get(targetId);
      if (target && target.showInConstellation && !target.connectTo.includes(node.id)) {
        target.connectTo.push(node.id);
      }
    }
  }

  return mapped;
}

export interface PublicMembersState {
  allMembers: PublicConstellationNode[];
  constellationNodes: PublicConstellationNode[];
  leadership: PublicConstellationNode[];
  domainLeads: PublicConstellationNode[];
  facultyMentors: PublicConstellationNode[];
  coreMembers: PublicConstellationNode[];
  divisions: PublicConstellationNode[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function usePublicMembers(): PublicMembersState {
  const [rows, setRows] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(isSupabaseConfigured ? null : 'Team roster is not configured.');
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase
      .from('public_members')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(data)) {
      setRows(data as Member[]);
      setError(null);
    } else {
      setRows([]);
      setError(error?.message ?? 'Could not load members.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();

    const onFocus = () => {
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const allMembers = useMemo(() => mapLiveMembers(rows), [rows]);

  const constellationNodes = useMemo(
    () => allMembers.filter((m) => m.showInConstellation),
    [allMembers]
  );

  const leadership = useMemo(
    () => allMembers.filter((m) => m.group === 'Leadership'),
    [allMembers]
  );

  const domainLeads = useMemo(
    () => allMembers.filter((m) => m.group === 'Domain leads'),
    [allMembers]
  );

  const facultyMentors = useMemo(
    () => allMembers.filter((m) => m.group === 'Faculty & mentors'),
    [allMembers]
  );

  const coreMembers = useMemo(
    () => allMembers.filter((m) => m.group === 'Core team' || m.group === 'Member'),
    [allMembers]
  );

  const divisions = useMemo(
    () => allMembers.filter((m) => m.group === 'Divisions'),
    [allMembers]
  );

  return {
    allMembers,
    constellationNodes,
    leadership,
    domainLeads,
    facultyMentors,
    coreMembers,
    divisions,
    loading,
    error,
    reload: load,
  };
}
