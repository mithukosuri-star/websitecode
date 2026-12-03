import { useMemo, useState } from 'react';
import { Download, Search, Trash2, UserPlus } from 'lucide-react';
import { statusTone } from '../lib/status';
import { supabase, errorMessage } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery, formatDateTime } from '../lib/useCollection';
import { APPLICATION_STATUSES, type ApplicationStatus, type JoinApplication } from '../lib/types';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  LoadingRows,
  Modal,
  PageHeader,
  Select,
  Textarea,
  ToastHost,
} from '../components/ui';

export function ApplicationsPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<JoinApplication>('join_applications', {
    order: 'created_at',
  });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState<JoinApplication | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<JoinApplication | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesQuery(row as unknown as Record<string, unknown>, query, [
            'name',
            'email',
            'department',
            'domain',
            'roll_number',
          ]) && (status === 'all' || row.status === status)
      ),
    [rows, query, status]
  );

  const counts = useMemo(() => {
    const base = { total: rows.length, new: 0, shortlisted: 0, accepted: 0 };
    for (const row of rows) {
      if (row.status === 'new') base.new += 1;
      if (row.status === 'shortlisted') base.shortlisted += 1;
      if (row.status === 'accepted') base.accepted += 1;
    }
    return base;
  }, [rows]);

  async function updateStatus(application: JoinApplication, next: ApplicationStatus) {
    setBusy(true);
    const { error: err } = await supabase
      .from('join_applications')
      .update({ status: next })
      .eq('id', application.id);
    setBusy(false);
    if (err) {
      toast.error('Update failed', errorMessage(err));
      return;
    }
    setActive((prev) => (prev && prev.id === application.id ? { ...prev, status: next } : prev));
    toast.success('Application updated', `${application.name} → ${next}`);
    await reload();
  }

  async function saveNotes() {
    if (!active) return;
    setBusy(true);
    const { error: err } = await supabase
      .from('join_applications')
      .update({ notes: notes.trim() })
      .eq('id', active.id);
    setBusy(false);
    if (err) {
      toast.error('Could not save notes', errorMessage(err));
      return;
    }
    toast.success('Notes saved', active.name);
    await reload();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase.from('join_applications').delete().eq('id', pendingDelete.id);
    setDeleting(false);
    if (err) {
      toast.error('Delete failed', errorMessage(err));
      return;
    }
    toast.success('Application deleted', pendingDelete.name);
    setPendingDelete(null);
    setActive(null);
    await reload();
  }

  function openApplication(application: JoinApplication) {
    setActive(application);
    setNotes(application.notes);
  }

  function exportCsv() {
    const header = [
      'Name',
      'Email',
      'Phone',
      'Roll',
      'Department',
      'Year',
      'Domain',
      'Archetype',
      'Status',
      'Motivation',
      'Applied',
    ];
    const lines = filtered.map((row) =>
      [
        row.name,
        row.email,
        row.phone,
        row.roll_number,
        row.department,
        row.year,
        row.domain,
        row.archetype,
        row.status,
        row.motivation,
        row.created_at,
      ]
        .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `coderclub-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Export ready', `${filtered.length} rows downloaded.`);
  }

  return (
    <>
      <PageHeader
        eyebrow="Growth"
        title="Join applications"
        description="Membership applications submitted through the on-site Join form."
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
          { label: 'New', value: counts.new, tone: 'text-amber-200' },
          { label: 'Shortlisted', value: counts.shortlisted, tone: 'text-violet-soft' },
          { label: 'Accepted', value: counts.accepted, tone: 'text-[#7ce8b4]' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3">
            <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase">
              {stat.label}
            </p>
            <p className={`mt-1 font-display text-[20px] font-semibold ${stat.tone}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, department or domain…"
            className="pl-9"
            aria-label="Search applications"
          />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="sm:w-44"
        >
          <option value="all">All statuses</option>
          {APPLICATION_STATUSES.map((s) => (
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
            icon={<UserPlus className="size-5" />}
            title="Could not load applications"
            description={error}
            action={
              <Button variant="secondary" onClick={() => void reload()}>
                Retry
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="size-5" />}
            title={rows.length === 0 ? 'No applications yet' : 'No matching applications'}
            description={
              rows.length === 0
                ? 'Applications from the public Join form will appear here.'
                : 'Try a different search or clear the status filter.'
            }
            action={
              rows.length > 0 ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setStatus('all');
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02]">
                  {['Applicant', 'Domain', 'Year', 'Applied', 'Status', ''].map((h, i) => (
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
                  <tr
                    key={row.id}
                    className="group cursor-pointer transition-colors hover:bg-white/[0.025]"
                    onClick={() => openApplication(row)}
                  >
                    <td className="px-4 py-3">
                      <p className="text-[12.5px] font-medium text-white">{row.name}</p>
                      <p className="mt-0.5 text-[11px] text-white/40">{row.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[11.5px] text-white/60">{row.domain}</p>
                      {row.archetype && (
                        <p className="mt-0.5 font-mono-tech text-[9.5px] text-violet-soft/70">
                          {row.archetype}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11.5px] text-white/45">
                      {row.year || '—'}
                      {row.department ? ` · ${row.department}` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-[10.5px] whitespace-nowrap text-white/35">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <Select
                          value={row.status}
                          disabled={busy}
                          onChange={(e) =>
                            void updateStatus(row, e.target.value as ApplicationStatus)
                          }
                          aria-label={`Change status for ${row.name}`}
                          className="h-8 w-[118px] py-0 text-[11px]"
                        >
                          {APPLICATION_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s[0].toUpperCase() + s.slice(1)}
                            </option>
                          ))}
                        </Select>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(row)}
                          aria-label={`Delete application from ${row.name}`}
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
        {filtered.length} of {rows.length} application{rows.length === 1 ? '' : 's'}
      </p>

      <Modal
        open={!!active}
        onClose={() => setActive(null)}
        title={active?.name ?? 'Application'}
        description={active ? `${active.email} · ${formatDateTime(active.created_at)}` : ''}
        footer={
          <>
            <Button variant="danger" onClick={() => active && setPendingDelete(active)}>
              Delete
            </Button>
            <Button variant="secondary" onClick={() => active && void updateStatus(active, 'shortlisted')} loading={busy}>
              Shortlist
            </Button>
            <Button variant="primary" onClick={() => active && void updateStatus(active, 'accepted')} loading={busy}>
              Accept
            </Button>
          </>
        }
      >
        {active && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(active.status)}>{active.status}</Badge>
              <Badge tone="violet">{active.domain}</Badge>
              {active.archetype && <Badge tone="slate">{active.archetype}</Badge>}
            </div>

            <div className="grid gap-2 rounded-xl border border-white/8 bg-black/25 p-3.5 text-[11.5px] sm:grid-cols-2">
              {[
                ['Email', active.email],
                ['Phone', active.phone || '—'],
                ['Roll number', active.roll_number || '—'],
                ['Department', active.department || '—'],
                ['Year', active.year || '—'],
                ['Source', active.source],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="font-mono-tech text-[9px] tracking-[0.14em] text-white/30 uppercase">
                    {label}
                  </p>
                  <p className="mt-0.5 break-words text-white/65">{value}</p>
                </div>
              ))}
            </div>

            <div>
              <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase">
                Motivation
              </p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed whitespace-pre-wrap text-white/65">
                {active.motivation || 'No motivation provided.'}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase">
                Internal notes
              </span>
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Review notes — only visible to administrators."
              />
              <Button variant="subtle" size="sm" className="self-start" onClick={() => void saveNotes()} loading={busy}>
                Save notes
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete application?"
        body={`The application from “${pendingDelete?.name ?? ''}” will be permanently removed.`}
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
