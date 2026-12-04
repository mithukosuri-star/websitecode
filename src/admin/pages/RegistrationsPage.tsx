import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, ExternalLink, FileSpreadsheet, Search, Trash2, Users } from 'lucide-react';
import { statusTone } from '../lib/status';
import { supabase, errorMessage } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery, formatDateTime } from '../lib/useCollection';
import { parseGoogleFormInput } from '../../lib/googleForms';
import {
  REGISTRATION_STATUSES,
  type ClubEvent,
  type Registration,
  type RegistrationStatus,
} from '../lib/types';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  LoadingRows,
  PageHeader,
  Select,
  ToastHost,
} from '../components/ui';

export function RegistrationsPage() {
  const toast = useToasts();
  const [params, setParams] = useSearchParams();
  const eventFilter = params.get('event') ?? 'all';
  const { rows, loading, error, reload } = useCollection<Registration>('event_registrations', {
    select: '*, events(title)',
    order: 'created_at',
  });
  const { rows: events } = useCollection<ClubEvent>('events', { order: 'starts_at' });

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Registration | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesQuery(row as unknown as Record<string, unknown>, query, [
            'name',
            'email',
            'roll_number',
            'department',
          ]) &&
          (status === 'all' || row.status === status) &&
          (eventFilter === 'all' || row.event_id === eventFilter)
      ),
    [rows, query, status, eventFilter]
  );

  const counts = useMemo(() => {
    const base = { total: rows.length, pending: 0, confirmed: 0, attended: 0 };
    for (const row of rows) {
      if (row.status === 'pending') base.pending += 1;
      if (row.status === 'confirmed') base.confirmed += 1;
      if (row.status === 'attended') base.attended += 1;
    }
    return base;
  }, [rows]);

  const googleFormEvents = useMemo(
    () =>
      events.filter((ev) => {
        if (eventFilter !== 'all' && ev.id !== eventFilter) return false;
        const parsed = parseGoogleFormInput(ev.google_form_url);
        return !parsed.empty && parsed.valid;
      }),
    [events, eventFilter]
  );

  async function updateStatus(registration: Registration, next: RegistrationStatus) {
    setBusyId(registration.id);
    const { error: err } = await supabase
      .from('event_registrations')
      .update({ status: next })
      .eq('id', registration.id);
    setBusyId(null);
    if (err) {
      toast.error('Update failed', errorMessage(err));
      return;
    }
    toast.success('Registration updated', `${registration.name} → ${next}`);
    await reload();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase
      .from('event_registrations')
      .delete()
      .eq('id', pendingDelete.id);
    setDeleting(false);
    if (err) {
      toast.error('Delete failed', errorMessage(err));
      return;
    }
    toast.success('Registration deleted', pendingDelete.name);
    setPendingDelete(null);
    await reload();
  }

  function exportCsv() {
    const header = ['Name', 'Email', 'Phone', 'Roll', 'Department', 'Year', 'Status', 'Event', 'Registered'];
    const lines = filtered.map((row) =>
      [
        row.name,
        row.email,
        row.phone,
        row.roll_number,
        row.department,
        row.year,
        row.status,
        row.events?.title ?? '',
        row.created_at,
      ]
        .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `coderclub-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Export ready', `${filtered.length} rows downloaded.`);
  }

  return (
    <>
      <PageHeader
        eyebrow="Programming"
        title="Registrations"
        description="Review, confirm and check in attendees for every club event."
        actions={
          <Button
            variant="secondary"
            icon={<Download className="size-3.5" />}
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            Export CSV
          </Button>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: 'Total', value: counts.total, tone: 'text-white' },
          { label: 'Pending', value: counts.pending, tone: 'text-amber-200' },
          { label: 'Confirmed', value: counts.confirmed, tone: 'text-[#7ce8b4]' },
          { label: 'Attended', value: counts.attended, tone: 'text-[#9db4ff]' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3">
            <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase">
              {stat.label}
            </p>
            <p className={`mt-1 font-display text-[20px] font-semibold ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {googleFormEvents.length > 0 && (
        <div className="mt-4 rounded-xl border border-[#3ecf8e]/25 bg-[#3ecf8e]/[0.05] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="size-4 text-[#7ce8b4]" />
              <h2 className="font-display text-[13px] font-semibold text-white">
                Google Form responses ({googleFormEvents.length} event
                {googleFormEvents.length === 1 ? '' : 's'})
              </h2>
            </div>
            <span className="font-mono-tech text-[9.5px] tracking-[0.14em] text-white/45 uppercase">
              Collected directly in Google Forms / Sheets
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-white/50">
            Events with an attached Google Form collect visitor submissions straight into your Google
            Form&apos;s Responses tab and linked Google Sheet.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {googleFormEvents.map((ev) => {
              const info = parseGoogleFormInput(ev.google_form_url);
              const href = info.adminResponsesUrl ?? ev.google_form_url ?? '#';
              return (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/30 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-white">{ev.title}</p>
                    <p className="mt-0.5 text-[10.5px] text-white/40">
                      {ev.kind} · {ev.registration_open ? 'Accepting responses' : 'Closed'}
                    </p>
                  </div>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#3ecf8e]/35 bg-[#3ecf8e]/12 px-2.5 py-1.5 font-mono-tech text-[10px] tracking-[0.12em] text-[#7ce8b4] uppercase transition-colors hover:bg-[#3ecf8e]/20 hover:text-white"
                  >
                    <span>Open responses</span>
                    <ExternalLink className="size-3" />
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, roll number…"
            className="pl-9"
            aria-label="Search registrations"
          />
        </div>
        <Select
          value={eventFilter}
          onChange={(e) => {
            const next = e.target.value;
            if (next === 'all') setParams({});
            else setParams({ event: next });
          }}
          aria-label="Filter by event"
          className="lg:w-64"
        >
          <option value="all">All events</option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.title.slice(0, 48)}
            </option>
          ))}
        </Select>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="lg:w-44"
        >
          <option value="all">All statuses</option>
          {REGISTRATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
        {loading ? (
          <LoadingRows cols={5} rows={6} />
        ) : error ? (
          <EmptyState
            icon={<Users className="size-5" />}
            title="Could not load registrations"
            description={error}
            action={
              <Button variant="secondary" onClick={() => void reload()}>
                Retry
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" />}
            title={rows.length === 0 ? 'No registrations yet' : 'No matching registrations'}
            description={
              rows.length === 0
                ? 'Registrations submitted through an event form will appear here.'
                : 'Try clearing the event or status filter.'
            }
            action={
              rows.length > 0 ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setStatus('all');
                    setParams({});
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02]">
                  {['Attendee', 'Event', 'Details', 'Registered', 'Status', ''].map((h, i) => (
                    <th
                      key={h || i}
                      className="px-4 py-2.5 font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((row) => (
                  <tr key={row.id} className="group transition-colors hover:bg-white/[0.025]">
                    <td className="px-4 py-3">
                      <p className="text-[12.5px] font-medium text-white">{row.name}</p>
                      <p className="mt-0.5 text-[11px] text-white/40">{row.email}</p>
                    </td>
                    <td className="max-w-[220px] px-4 py-3">
                      <p className="truncate text-[11.5px] text-white/60">
                        {row.events?.title ?? 'Event removed'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-white/40">
                      {row.roll_number || '—'}
                      {row.department ? ` · ${row.department}` : ''}
                      {row.year ? ` · ${row.year}` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-[10.5px] whitespace-nowrap text-white/35">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Select
                          value={row.status}
                          disabled={busyId === row.id}
                          onChange={(e) => void updateStatus(row, e.target.value as RegistrationStatus)}
                          aria-label={`Change status for ${row.name}`}
                          className="h-8 w-[118px] py-0 text-[11px]"
                        >
                          {REGISTRATION_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s[0].toUpperCase() + s.slice(1)}
                            </option>
                          ))}
                        </Select>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(row)}
                          aria-label={`Delete registration for ${row.name}`}
                          className="rounded-md p-1.5 text-white/35 hover:bg-[#ef4444]/15 hover:text-[#ff9a9a]"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-3 font-mono-tech text-[10px] tracking-[0.14em] text-white/25 uppercase">
        {filtered.length} of {rows.length} registration{rows.length === 1 ? '' : 's'}
      </p>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete registration?"
        body={`The registration for “${pendingDelete?.name ?? ''}” will be permanently removed.`}
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
