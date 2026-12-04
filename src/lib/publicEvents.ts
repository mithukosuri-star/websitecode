import { useCallback, useEffect, useMemo, useState } from 'react';
import { EVENTS } from '../data/clubData';
import { isSupabaseConfigured, mediaUrl, supabase } from '../admin/lib/supabase';
import type { ClubEvent } from '../admin/lib/types';
import { parseGoogleFormInput } from './googleForms';

export interface PublicEventItem {
  id: string;
  source: 'live' | 'archive';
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
    posterUrl: row.poster_url || mediaUrl(row.poster_path),
    capacity: row.capacity,
    registrationOpen: Boolean(row.registration_open),
    googleFormUrl: parsedForm.valid ? parsedForm.normalizedUrl : null,
    extras: Array.isArray(row.extras) ? row.extras : [],
  };
}

const ARCHIVE_FALLBACK: PublicEventItem[] = EVENTS.map((ev) => ({
  id: ev.id,
  source: 'archive',
  kind: ev.kind,
  mode: ev.mode,
  title: ev.title,
  description: ev.description,
  date: ev.date,
  time: ev.time,
  startsAt: null,
  endsAt: null,
  location: ev.location,
  posterUrl: null,
  capacity: null,
  registrationOpen: false,
  googleFormUrl: null,
  extras: ev.extras ?? [],
}));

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

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('starts_at', { ascending: false });

    setNow(new Date().getTime());
    if (!error && Array.isArray(data)) {
      setLiveRows(data as ClubEvent[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // State updates happen asynchronously after the Supabase fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();

    const onFocus = () => {
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const events = useMemo(() => {
    const mappedLive = liveRows.map(mapClubEvent);

    // Sort live events so open events appear first (upcoming soonest first, then newest),
    // followed by closed live events (newest first).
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

    const liveTitles = new Set(mappedLive.map((ev) => ev.title.trim().toLowerCase()));
    const dedupedArchive = ARCHIVE_FALLBACK.filter(
      (ev) => !liveTitles.has(ev.title.trim().toLowerCase())
    );

    return [...mappedLive, ...dedupedArchive];
  }, [liveRows, now]);

  const activeEvents = useMemo(
    () => events.filter((ev) => ev.source === 'live' && ev.registrationOpen),
    [events]
  );

  const featuredEvent = useMemo(() => {
    // Prefer an open event that has a Google Form attached; otherwise the first open event.
    return (
      activeEvents.find((ev) => Boolean(ev.googleFormUrl)) ?? activeEvents[0] ?? null
    );
  }, [activeEvents]);

  const archiveCount = events.length - activeEvents.length;

  return {
    events,
    activeEvents,
    featuredEvent,
    archiveCount,
    loading,
    reload: load,
  };
}
