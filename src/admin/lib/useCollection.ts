import { useCallback, useEffect, useState } from 'react';
import { supabase, errorMessage } from './supabase';

interface CollectionOptions {
  select?: string;
  order?: string;
  ascending?: boolean;
  limit?: number;
}

/**
 * Read a table through the browser client. RLS decides what comes back:
 * administrators see everything, anonymous visitors only public rows.
 */
export function useCollection<T>(table: string, options: CollectionOptions = {}) {
  const { select = '*', order = 'created_at', ascending = false, limit } = options;
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    let query = supabase.from(table).select(select).order(order, { ascending });
    if (limit) query = query.limit(limit);
    const { data, error: err } = await query;
    if (err) {
      setError(errorMessage(err, `Could not load ${table}.`));
      setRows([]);
    } else {
      setError(null);
      setRows((data ?? []) as unknown as T[]);
    }
    setLoading(false);
  }, [table, select, order, ascending, limit]);

  // Initial fetch. `reload` after mutations is called explicitly by pages.
  useEffect(() => {
    // State is only written after the awaited network call resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload(true);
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

/** Inverse of toLocalInput — returns null for an empty field. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
