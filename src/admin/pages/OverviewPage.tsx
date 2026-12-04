import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  CalendarDays,
  Clock,
  Mail,
  Plus,
  SquareTerminal,
  UserRound,
  Users,
} from 'lucide-react';
import { statusTone } from '../lib/status';
import { supabase, errorMessage } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { formatDateTime } from '../lib/useCollection';
import type { ClubEvent, ContactMessage, Registration } from '../lib/types';
import { Badge, EmptyState, LoadingRows, PageHeader } from '../components/ui';
import { parseGoogleFormInput } from '../../lib/googleForms';

interface Snapshot {
  projectCount: number;
  liveProjectCount: number;
  eventCount: number;
  upcomingCount: number;
  registrationCount: number;
  pendingCount: number;
  unreadCount: number;
  events: ClubEvent[];
  registrations: Registration[];
  members: { count: number };
  messages: ContactMessage[];
  error: string | null;
}

const EMPTY_SNAPSHOT: Snapshot = {
  projectCount: 0, liveProjectCount: 0, eventCount: 0, upcomingCount: 0,
  registrationCount: 0, pendingCount: 0, unreadCount: 0,
  events: [],
  registrations: [],
  members: { count: 0 },
  messages: [],
  error: null,
};

export function OverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Snapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const now = new Date().toISOString();
      const [projects, liveProjects, eventCount, upcomingCount, regCount, pendingCount, unreadCount, events, registrations, members, messages] = await Promise.all([
        supabase.from('projects').select('id', { count: 'exact', head: true }),
        supabase.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'Live'),
        supabase.from('events').select('id', { count: 'exact', head: true }),
        supabase.from('events').select('id', { count: 'exact', head: true }).gte('starts_at', now),
        supabase.from('event_registrations').select('id', { count: 'exact', head: true }),
        supabase.from('event_registrations').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
        supabase.from('events').select('*').gte('starts_at', now).order('starts_at', { ascending: true }).limit(5),
        supabase
          .from('event_registrations')
          .select('*, events(title)')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase.from('members').select('id', { count: 'exact', head: true }),
        supabase
          .from('contact_messages')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(4),
      ]);

      if (cancelled) return;
      const firstError =
        projects.error || liveProjects.error || eventCount.error || upcomingCount.error || regCount.error || pendingCount.error || unreadCount.error || events.error || registrations.error || members.error || messages.error;

      setData({
        projectCount: projects.count ?? 0,
        liveProjectCount: liveProjects.count ?? 0,
        eventCount: eventCount.count ?? 0,
        upcomingCount: upcomingCount.count ?? 0,
        registrationCount: regCount.count ?? 0,
        pendingCount: pendingCount.count ?? 0,
        unreadCount: unreadCount.count ?? 0,
        events: (events.data ?? []) as ClubEvent[],
        registrations: (registrations.data ?? []) as unknown as Registration[],
        members: { count: members.count ?? 0 },
        messages: (messages.data ?? []) as ContactMessage[],
        error: firstError ? errorMessage(firstError) : null,
      });
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const upcoming = data.events;

  const stats = [
    {
      label: 'Projects',
      value: data.projectCount,
      helper: 'in the public inventory',
      icon: SquareTerminal,
      to: '/admin/projects',
      tone: 'text-violet-soft',
    },
    {
      label: 'Upcoming events',
      value: data.upcomingCount,
      helper: `${data.eventCount} total`,
      icon: CalendarDays,
      to: '/admin/events',
      tone: 'text-[#9db4ff]',
    },
    {
      label: 'Registrations',
      value: data.registrationCount,
      helper: `${data.pendingCount} awaiting review`,
      icon: Users,
      to: '/admin/registrations',
      tone: 'text-[#7ce8b4]',
    },
    {
      label: 'Unread messages',
      value: data.unreadCount,
      helper: `${data.messages.length} recent`,
      icon: Mail,
      to: '/admin/messages',
      tone: 'text-amber-200',
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Club control center"
        description={`Signed in as ${user?.email ?? 'administrator'}. Everything below is read through RLS-protected queries.`}
        actions={
          <Link
            to="/admin/events"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-violet/50 bg-gradient-to-b from-violet to-[#7a4de0] px-4 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_24px_-8px_rgba(155,109,255,0.7)] transition-all hover:from-violet-soft"
          >
            <Plus className="size-3.5" /> New event
          </Link>
        }
      />

      {data.error && (
        <p className="mt-4 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11.5px] text-[#ff9a9a]">
          {data.error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
          >
            <Link
              to={stat.to}
              className="group flex flex-col rounded-xl border border-white/10 bg-white/[0.025] p-4 transition-colors hover:border-violet/30 hover:bg-white/[0.04]"
            >
              <div className="flex items-center justify-between">
                <stat.icon className={`size-4 ${stat.tone}`} />
                <ArrowUpRight className="size-3.5 text-white/20 transition-colors group-hover:text-white/60" />
              </div>
              <p className="mt-3 font-display text-[26px] leading-none font-semibold text-white">
                {loading ? '—' : stat.value}
              </p>
              <p className="mt-1.5 font-mono-tech text-[9.5px] tracking-[0.16em] text-white/40 uppercase">
                {stat.label}
              </p>
              <p className="mt-0.5 text-[10.5px] text-white/25">{stat.helper}</p>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-5">
        <section className="lg:col-span-3">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <h2 className="font-display text-[13.5px] font-semibold text-white">Latest registrations</h2>
              <Link
                to="/admin/registrations"
                className="font-mono-tech text-[9.5px] tracking-[0.14em] text-white/35 uppercase hover:text-violet-soft"
              >
                View all
              </Link>
            </div>
            {loading ? (
              <LoadingRows cols={4} rows={4} />
            ) : data.registrations.length === 0 ? (
              <EmptyState
                icon={<Users className="size-5" />}
                title="No registrations yet"
                description="Event sign-ups will appear here as soon as students register."
              />
            ) : (
              <div className="divide-y divide-white/5">
                {data.registrations.map((reg) => (
                  <div key={reg.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] font-mono-tech text-[10px] text-white/50">
                      {reg.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium text-white">{reg.name}</p>
                      <p className="truncate text-[10.5px] text-white/35">
                        {reg.events?.title ?? 'Event removed'}
                      </p>
                    </div>
                    <Badge tone={statusTone(reg.status)}>{reg.status}</Badge>
                    <span className="hidden font-mono-tech text-[9.5px] text-white/25 sm:block">
                      {formatDateTime(reg.created_at).split(',')[0]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-3 lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <h2 className="font-display text-[13.5px] font-semibold text-white">Next up</h2>
              <Link
                to="/admin/events"
                className="font-mono-tech text-[9.5px] tracking-[0.14em] text-white/35 uppercase hover:text-violet-soft"
              >
                Manage
              </Link>
            </div>
            {loading ? (
              <LoadingRows cols={2} rows={3} />
            ) : upcoming.length === 0 ? (
              <div className="px-4 py-6 text-center">
                <p className="text-[11.5px] text-white/35">
                  No upcoming events scheduled — the next gathering is TBA.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {upcoming.slice(0, 3).map((event) => {
                  const formUrl = parseGoogleFormInput(event.google_form_url).externalUrl;
                  return (
                    <div key={event.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="line-clamp-1 text-[12px] font-medium text-white">{event.title}</p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-white/35">
                          <Clock className="size-2.5" /> {formatDateTime(event.starts_at)}
                        </p>
                      </div>
                      {formUrl && (
                        <a
                          href={formUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0"
                        >
                          <Badge tone="green">Form ↗</Badge>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
              <h2 className="font-display text-[13.5px] font-semibold text-white">Inbox</h2>
              <Link
                to="/admin/messages"
                className="font-mono-tech text-[9.5px] tracking-[0.14em] text-white/35 uppercase hover:text-violet-soft"
              >
                Open
              </Link>
            </div>
            {loading ? (
              <LoadingRows cols={2} rows={3} />
            ) : data.messages.length === 0 ? (
              <div className="px-4 py-6 text-center text-[11.5px] text-white/35">Inbox is empty.</div>
            ) : (
              <div className="divide-y divide-white/5">
                {data.messages.map((msg) => (
                  <Link
                    key={msg.id}
                    to="/admin/messages"
                    className="block px-4 py-2.5 transition-colors hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[12px] font-medium text-white">
                        {msg.name || 'Anonymous'}
                      </p>
                      {msg.status === 'new' && (
                        <span className="size-1.5 shrink-0 rounded-full bg-violet-soft" />
                      )}
                    </div>
                    <p className="line-clamp-1 text-[10.5px] text-white/35">{msg.message}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
          <UserRound className="size-4 text-violet-soft" />
          <div>
            <p className="text-[12px] font-medium text-white">{loading ? '—' : data.members.count} members</p>
            <p className="text-[10.5px] text-white/35">listed in the team roster</p>
          </div>
          <Link
            to="/admin/members"
            className="ml-auto font-mono-tech text-[9.5px] tracking-[0.14em] text-white/35 uppercase hover:text-violet-soft"
          >
            Manage
          </Link>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
          <SquareTerminal className="size-4 text-violet-soft" />
          <div>
            <p className="text-[12px] font-medium text-white">
              {loading ? '—' : data.liveProjectCount} live projects
            </p>
            <p className="text-[10.5px] text-white/35">published and running</p>
          </div>
          <Link
            to="/admin/projects"
            className="ml-auto font-mono-tech text-[9.5px] tracking-[0.14em] text-white/35 uppercase hover:text-violet-soft"
          >
            Manage
          </Link>
        </div>
      </div>
    </>
  );
}
