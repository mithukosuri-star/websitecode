import { useEffect, useState } from 'react';
import { publicClient, isSupabaseConfigured } from './supabasePublic';

/**
 * Read published content for the public site.
 *
 * RLS limits anonymous reads to published rows (projects, events, and members
 * where `is_active = true`), so this hook can never surface draft data.
 *
 * The static data in `clubData.ts` is used as the fallback whenever Supabase is
 * unconfigured, the request fails, or the table has no rows yet — the page keeps
 * rendering exactly as before rather than showing an empty section.
 */
export function usePublicContent<T>(
  table: 'projects' | 'events' | 'members',
  fallback: T[],
  options: {
    select?: string;
    order?: string;
    ascending?: boolean;
    limit?: number;
    /** Map a database row into the component's view model. */
    map: (row: Record<string, unknown>) => T;
  }
): { data: T[]; loading: boolean; source: 'live' | 'static' } {
  const { select = '*', order, ascending = false, limit, map } = options;
  const [data, setData] = useState<T[]>(fallback);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [source, setSource] = useState<'live' | 'static'>('static');

  useEffect(() => {
    // Unconfigured builds simply never load; data stays on the static fallback.
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    async function fetchRows() {
      let query = publicClient.from(table).select(select);
      if (order) query = query.order(order, { ascending });
      if (limit) query = query.limit(limit);
      return query;
    }

    async function load() {
      let result = await fetchRows();

      // A single retry absorbs transient mobile/edge network blips, which
      // would otherwise silently leave the static fallback on screen.
      if (result.error && !cancelled) {
        await new Promise((resolve) => window.setTimeout(resolve, 600));
        if (cancelled) return;
        result = await fetchRows();
      }

      const { data: rows, error } = result;
      if (cancelled) return;

      if (error || !rows || rows.length === 0) {
        setData(fallback);
        setSource('static');
      } else {
        setData(rows.map((row) => map(row as unknown as Record<string, unknown>)));
        setSource('live');
      }
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
    // `fallback` and `map` are module-level constants at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, select, order, ascending, limit]);

  return { data, loading, source };
}

/** Format a timestamptz as the editorial date style used across the site. */
export function formatEventDate(value: unknown): string {
  if (typeof value !== 'string' || !value) return 'TBA';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBA';
  return date.toLocaleDateString('en-IN', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

/** Format a timestamptz as a 12-hour clock time. */
export function formatEventTime(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date
    .toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    .toUpperCase();
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function asArray<T>(value: unknown, fallback: T[] = []): T[] {
  return Array.isArray(value) ? (value as T[]) : fallback;
}
