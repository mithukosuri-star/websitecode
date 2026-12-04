import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, errorMessage } from './supabase';

/** Explicit allowlist of tables readable by the admin console. */
export const ADMIN_TABLES = new Set([
  'projects',
  'events',
  'members',
  'event_registrations',
  'join_applications',
  'contact_messages',
]);

interface CollectionOptions {
  select?: string;
  order?: string;
  ascending?: boolean;
  limit?: number;
}

/** Reject PostgREST select/order strings containing comment or multi-statement tricks. */
const SAFE_SELECT = /^[a-zA-Z0-9_,()\s*:.!"'-]{1,2000}$/;
const SAFE_COLUMN = /^[a-z_][a-z0-9_]{0,60}$/i;

/**
 * Read an admin table through the authenticated browser client.
 * RLS decides what comes back: only rows permitted to `public.is_admin()`.
 */
export function useCollection<T>(table: string, options: CollectionOptions = {}) {
  const { select = '*', order = 'created_at', ascending = false, limit = 1000 } = options;
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);

  const reload = useCallback(
    async (silent = false) => {
      const seq = ++seqRef.current;
      if (!ADMIN_TABLES.has(table)) {
        setError('Unknown collection.');
        setLoading(false);
        return;
      }
      if (!SAFE_SELECT.test(select) || select.includes('--') || !SAFE_COLUMN.test(order)) {
        setError('Invalid query parameters.');
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      const safeLimit = Math.min(2000, Math.max(1, Number(limit) || 1000));
      try {
        const { data, error: err } = await supabase
          .from(table)
          .select(select)
          .order(order, { ascending })
          .limit(safeLimit)
          .abortSignal(AbortSignal.timeout(15_000));
        if (seq !== seqRef.current) return;
        if (err) {
          setError(errorMessage(err, `Could not load ${table}.`));
          setRows([]);
        } else {
          setError(null);
          setRows((data ?? []) as unknown as T[]);
        }
      } catch (err) {
        if (seq !== seqRef.current) return;
        setError(errorMessage(err, `Could not load ${table}.`));
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    },
    [table, select, order, ascending, limit]
  );

  // Initial fetch. `reload` after mutations is called explicitly by pages.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void reload(true);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      // Invalidate in-flight results when unmounted (e.g. on sign-out).
      seqRef.current += 1;
    };
  }, [reload]);

  return { rows, loading, error, reload, setRows };
}

/** Case-insensitive substring match across the given string fields. */
export function matchesQuery<T extends Record<string, unknown>>(
  row: T,
  query: string,
  fields: (keyof T)[]
): boolean {
  if (!query.trim()) return true;
  const needle = query.trim().toLowerCase();
  return fields.some((field) => {
    const value = row[field];
    return typeof value === 'string' && value.toLowerCase().includes(needle);
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Convert an ISO timestamp to the value format required by datetime-local inputs. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

/** Inverse of toLocalInput — returns null for an empty field or unparseable date. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
