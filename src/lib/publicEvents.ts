import { useCallback, useEffect, useMemo, useState } from 'react';
// NOTE: only the *config* module is imported eagerly here. `./publicApi` pulls
// in @supabase/supabase-js (~59 kB gzip), so it is imported lazily on mount —
// the homepage must never wait for the Supabase client to paint.
import { isSupabaseConfigured, mediaUrl } from './supabaseConfig';
import type { ClubEvent } from '../admin/lib/types';
import { parseGoogleFormInput } from './googleForms';
import { safeImageUrl } from './safeUrl';

export interface PublicEventItem {
  id: string;
  source: 'live';
  kind: string;
  mode: string;
  title: string;
  description: string;
  date: string;
  time: string;
  startsAt: string | null;
  endsAt: string | null;
  location: string;
  posterUrl: string | null;
  capacity: number | null;
  registrationOpen: boolean;
  googleFormUrl: string | null;
  extras: string[];
}

function formatPublicDate(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: 'Date TBA', time: 'Schedule TBA' };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { date: 'Date TBA', time: 'Schedule TBA' };
  return {
    date: new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(parsed),
    time: new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed),
  };
}

function mapClubEvent(row: ClubEvent): PublicEventItem {
  const { date, time } = formatPublicDate(row.starts_at);
  const parsedForm = parseGoogleFormInput(row.google_form_url);
  return {
    id: row.id,
    source: 'live',
    kind: row.kind,
    mode: row.mode || 'Offline',
    title: row.title,
    description: row.description || '',
    date,
    time,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    location: row.location || 'BBIT',
    posterUrl: safeImageUrl(row.poster_url) || mediaUrl(row.poster_path),
    capacity: row.capacity,
    registrationOpen: Boolean(row.registration_open),
    googleFormUrl: parsedForm.valid ? parsedForm.normalizedUrl : null,
    extras: Array.isArray(row.extras)
      ? row.extras.filter((x): x is string => typeof x === 'string').slice(0, 12)
      : [],
  };
}

let latestPublicEventsSnapshot: PublicEventItem[] = [];

export function getLatestPublicEvents(): PublicEventItem[] {
  return latestPublicEventsSnapshot;
}

export interface PublicEventsState {
  events: PublicEventItem[];
  activeEvents: PublicEventItem[];
  featuredEvent: PublicEventItem | null;
  archiveCount: number;
  loading: boolean;
  reload: () => Promise<void>;
}

export function usePublicEvents(): PublicEventsState {
  const [liveRows, setLiveRows] = useState<ClubEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [now, setNow] = useState<number>(() => new Date().getTime());

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    const load = async () => {
      try {
        const { fetchPublicEvents } = await import('./publicApi');
        const { data, error } = await fetchPublicEvents();
        if (cancelled) return;
        setNow(Date.now());
        if (!error) setLiveRows(data);
      } catch {
        // Keep last known events on transient network/timeout failures.
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    const onFocus = () => {
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { fetchPublicEvents } = await import('./publicApi');
      const { data, error } = await fetchPublicEvents();
      setNow(Date.now());
      if (!error) setLiveRows(data);
    } finally {
      setLoading(false);
    }
  }, []);

  const events = useMemo(() => {
    // Only display events actually created/managed in the Admin console (`public.events`).
    const mappedLive = liveRows.map(mapClubEvent);

    // Sort so open events appear first (upcoming soonest first, then newest),
    // followed by closed events (newest first).
    mappedLive.sort((a, b) => {
      if (a.registrationOpen !== b.registrationOpen) {
        return a.registrationOpen ? -1 : 1;
      }
      const aTime = a.startsAt ? new Date(a.startsAt).getTime() : null;
      const bTime = b.startsAt ? new Date(b.startsAt).getTime() : null;

      if (a.registrationOpen) {
        const aFuture = aTime !== null && aTime >= now;
        const bFuture = bTime !== null && bTime >= now;
        if (aFuture && bFuture) return aTime - bTime;
        if (aFuture !== bFuture) return aFuture ? -1 : 1;
      }
      return (bTime ?? 0) - (aTime ?? 0);
    });

    return mappedLive;
  }, [liveRows, now]);

  useEffect(() => {
    latestPublicEventsSnapshot = events;
  }, [events]);

  const activeEvents = useMemo(
    () => events.filter((ev) => ev.registrationOpen),
    [events]
  );

  const featuredEvent = useMemo(() => {
    // Prefer an open event that has a Google Form attached; otherwise the first open event.
    return (
      activeEvents.find((ev) => Boolean(ev.googleFormUrl)) ?? activeEvents[0] ?? null
    );
  }, [activeEvents]);

  const archiveCount = events.length - activeEvents.length;

  return useMemo(
    () => ({
      events,
      activeEvents,
      featuredEvent,
      archiveCount,
      loading,
      reload: load,
    }),
    [events, activeEvents, featuredEvent, archiveCount, loading, load]
  );
}
