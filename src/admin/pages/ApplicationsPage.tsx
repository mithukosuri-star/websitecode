import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { supabase, errorMessage } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery, formatDateTime } from '../lib/useCollection';
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type JoinApplication,
} from '../lib/types';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  LoadingRows,
  Modal,
  PageHeader,
  Select,
  Textarea,
  ToastHost,
} from '../components/ui';

function appTone(status: ApplicationStatus): 'violet' | 'amber' | 'green' | 'red' | 'slate' {
  switch (status) {
    case 'new':
      return 'violet';
    case 'shortlisted':
      return 'amber';
    case 'accepted':
      return 'green';
    case 'rejected':
      return 'red';
    default:
      return 'slate';
  }
}

export function ApplicationsPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<JoinApplication>('join_applications', {
    order: 'created_at',
  });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState<JoinApplication | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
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
            'roll_number',
            'department',
            'domain',
            'motivation',
          ]) && (status === 'all' || row.status === status)
      ),
    [rows, query, status]
  );

  function openApplication(app: JoinApplication) {
    setActive(app);
    setNotesDraft(app.notes ?? '');
  }

  async function updateApplication(
    app: JoinApplication,
    patch: Partial<Pick<JoinApplication, 'status' | 'notes'>>
  ) {
    setBusy(true);
    const { error: err } = await supabase
      .from('join_applications')
      .update(patch)
      .eq('id', app.id);
    setBusy(false);
    if (err) {
      toast.error('Update failed', errorMessage(err));
      return;
    }
    setActive((prev) => (prev && prev.id === app.id ? { ...prev, ...patch } : prev));
    toast.success('Application updated', app.name);
    await reload();
  }

  async function promoteToMember(app: JoinApplication) {
    setBusy(true);
    const { error: statusErr } = await supabase
      .from('join_applications')
      .update({ status: 'accepted', notes: notesDraft.trim() })
      .eq('id', app.id);

    if (statusErr) {
      setBusy(false);
      toast.error('Update failed', errorMessage(statusErr));
      return;
    }

    const { error: memErr } = await supabase.from('members').insert({
      name: app.name,
      email: app.email,
      phone: app.phone ?? '',
      role: app.domain ? `${app.domain} Builder` : 'Member',
      group_name: 'Member',
      department: app.department ?? '',
      year: app.year ?? '',
      bio: app.motivation || (app.archetype ? `${app.archetype} · ${app.domain}` : ''),
      is_active: true,
      show_in_constellation: true,
    });

    setBusy(false);
    if (memErr) {
      toast.error('Accepted, but could not add to Members', errorMessage(memErr));
      await reload();
      return;
    }

    setActive((prev) =>
      prev && prev.id === app.id ? { ...prev, status: 'accepted', notes: notesDraft.trim() } : prev
    );
    toast.success('Accepted & added to Constellation/Members', app.name);
    await reload();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase
      .from('join_applications')
      .delete()
      .eq('id', pendingDelete.id);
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

  function exportCsv() {
    const headers = [
      'Name',
      'Email',
      'Phone',
      'Roll Number',
      'Department',
      'Year',
      'Domain',
      'Archetype',
      'Status',
      'Motivation',
      'Submitted At',
    ];
    const escape = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...filtered.map((r) =>
        [
          r.name,
          r.email,
          r.phone,
          r.roll_number,
          r.department,
          r.year,
          r.domain,
          r.archetype,
          r.status,
          r.motivation,
          r.created_at,
        ]
          .map(escape)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `club-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const newCount = rows.filter((r) => r.status === 'new').length;

  return (
    <>
      <PageHeader
        eyebrow="Membership"
        title="Join Applications"
        description="Submissions from 'Join now' and 'Build with us' across the website."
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

      <div className="mt-5 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, roll number or domain…"
            className="pl-9"
            aria-label="Search applications"
          />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="sm:w-48"
        >
          <option value="all">All statuses ({rows.length})</option>
          {APPLICATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
        {loading ? (
          <LoadingRows cols={5} />
        ) : error ? (
          <EmptyState
            icon={<Sparkles className="size-5" />}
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
            icon={<Sparkles className="size-5" />}
            title={rows.length === 0 ? 'No applications yet' : 'No matching applications'}
            description={
              rows.length === 0
                ? 'When students submit the Join Now or Build With Us form on the website, their applications land here.'
                : 'Try clearing the search query or status filter.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02]">
                  {['Applicant', 'Academic', 'Interest', 'Status', 'Submitted', ''].map((h, i) => (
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
                {filtered.map((app) => (
                  <tr key={app.id} className="group transition-colors hover:bg-white/[0.025]">
                    <td className="px-4 py-3">
                      <p className="text-[12.5px] font-medium text-white">{app.name}</p>
                      <p className="mt-0.5 text-[11px] text-white/40">
                        {[app.email, app.phone].filter(Boolean).join(' · ')}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[11.5px] text-white/65">
                      {[app.department, app.year, app.roll_number].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[11.5px] text-white/75">{app.domain}</p>
                      {app.archetype && (
                        <p className="mt-0.5 text-[10px] text-violet-soft">{app.archetype}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={appTone(app.status)}>{app.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-white/40">
                      {formatDateTime(app.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => openApplication(app)}
                          aria-label={`Review ${app.name}`}
                          className="rounded-md p-1.5 text-white/45 hover:bg-white/8 hover:text-white"
                        >
                          <Eye className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(app)}
                          aria-label={`Delete ${app.name}`}
                          className="rounded-md p-1.5 text-white/45 hover:bg-[#ef4444]/15 hover:text-[#ff9a9a]"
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
        {newCount > 0 ? ` · ${newCount} new` : ''}
      </p>

      <Modal
        open={Boolean(active)}
        onClose={() => setActive(null)}
        title={active?.name ?? 'Application'}
        description={active ? `${active.email} · Submitted ${formatDateTime(active.created_at)}` : ''}
        size="lg"
        footer={
          active && (
            <>
              <Button
                variant="secondary"
                icon={<UserPlus className="size-3.5" />}
                loading={busy}
                onClick={() => void promoteToMember(active)}
              >
                Accept &amp; Add to Members
              </Button>
              <Button
                variant="primary"
                icon={<CheckCircle2 className="size-3.5" />}
                loading={busy}
                onClick={() => void updateApplication(active, { notes: notesDraft.trim() })}
              >
                Save notes
              </Button>
            </>
          )
        }
      >
        {active && (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-4 sm:grid-cols-3">
              <div>
                <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/40 uppercase">
                  Department &amp; Year
                </p>
                <p className="mt-1 text-xs text-white">
                  {[active.department, active.year].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
              <div>
                <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/40 uppercase">
                  Roll &amp; Phone
                </p>
                <p className="mt-1 text-xs text-white">
                  {[active.roll_number, active.phone].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
              <div>
                <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/40 uppercase">
                  Domain &amp; Archetype
                </p>
                <p className="mt-1 text-xs text-white">
                  {[active.domain, active.archetype].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
            </div>

            {active.motivation && (
              <div className="rounded-xl border border-white/8 bg-black/30 p-4">
                <p className="font-mono-tech text-[9.5px] tracking-[0.16em] text-white/40 uppercase">
                  Motivation / Build Note
                </p>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-white/85">
                  {active.motivation}
                </p>
              </div>
            )}

            <Field label="Status">
              <div className="flex flex-wrap gap-2">
                {APPLICATION_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={busy}
                    onClick={() => void updateApplication(active, { status: s })}
                    className={`cursor-pointer rounded-full border px-3 py-1 font-mono-tech text-[10px] tracking-[0.14em] uppercase transition-colors ${
                      active.status === s
                        ? 'border-violet bg-violet/25 text-white'
                        : 'border-white/10 bg-black/30 text-white/50 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Admin Notes">
              <Textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Internal review notes…"
              />
            </Field>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete application?"
        body={`“${pendingDelete?.name ?? ''}” will be permanently deleted.`}
        confirmLabel="Delete"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
