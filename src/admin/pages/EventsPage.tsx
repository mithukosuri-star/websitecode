import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Link2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase, errorMessage, mediaUrl } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import {
  useCollection,
  matchesQuery,
  formatDateTime,
  toLocalInput,
  fromLocalInput,
} from '../lib/useCollection';
import { EVENT_KINDS, type ClubEvent, type EventKind } from '../lib/types';
import { parseGoogleFormInput } from '../../lib/googleForms';
import { safeImageUrl } from '../../lib/safeUrl';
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
  Toggle,
} from '../components/ui';
import { ImageUpload } from '../components/ImageUpload';

type Draft = {
  title: string;
  kind: EventKind;
  mode: string;
  description: string;
  starts_at: string;
  ends_at: string;
  location: string;
  capacity: string;
  registration_open: boolean;
  google_form_url: string;
  poster_path: string | null;
  poster_url: string | null;
};

const EMPTY: Draft = {
  title: '',
  kind: 'Weekly class',
  mode: 'Offline',
  description: '',
  starts_at: '',
  ends_at: '',
  location: 'BBIT',
  capacity: '',
  registration_open: true,
  google_form_url: '',
  poster_path: null,
  poster_url: null,
};

export function EventsPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<ClubEvent>('events', {
    order: 'starts_at',
  });
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ClubEvent | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [previewForm, setPreviewForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ClubEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const formInfo = useMemo(
    () => parseGoogleFormInput(draft.google_form_url),
    [draft.google_form_url]
  );

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesQuery(row as unknown as Record<string, unknown>, query, [
            'title',
            'description',
            'location',
          ]) && (kind === 'all' || row.kind === kind)
      ),
    [rows, query, kind]
  );

  function openCreate() {
    setEditing(null);
    setDraft(EMPTY);
    setPreviewForm(false);
    setFormError(null);
    setOpen(true);
  }

  function openEdit(event: ClubEvent) {
    setEditing(event);
    setDraft({
      title: event.title,
      kind: event.kind,
      mode: event.mode,
      description: event.description,
      starts_at: toLocalInput(event.starts_at),
      ends_at: toLocalInput(event.ends_at),
      location: event.location,
      capacity: event.capacity === null ? '' : String(event.capacity),
      registration_open: event.registration_open,
      google_form_url: event.google_form_url ?? '',
      poster_path: event.poster_path,
      poster_url: event.poster_url,
    });
    setPreviewForm(false);
    setFormError(null);
    setOpen(true);
  }

  async function save() {
    setFormError(null);
    if (!draft.title.trim()) {
      setFormError('An event title is required.');
      return;
    }
    if (!formInfo.valid) {
      setFormError(formInfo.error ?? 'Please enter a valid Google Form link.');
      return;
    }
    if (draft.starts_at && !fromLocalInput(draft.starts_at)) {
      setFormError('Start date/time is invalid.');
      return;
    }
    if (draft.ends_at && !fromLocalInput(draft.ends_at)) {
      setFormError('End date/time is invalid.');
      return;
    }
    const startMs = draft.starts_at ? new Date(draft.starts_at).getTime() : null;
    const endMs = draft.ends_at ? new Date(draft.ends_at).getTime() : null;
    if (startMs !== null && endMs !== null && endMs < startMs) {
      setFormError('End date/time cannot be earlier than the start date/time.');
      return;
    }
    const capacity = draft.capacity.trim() === '' ? null : Number(draft.capacity);
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 0 || capacity > 100000)) {
      setFormError('Capacity must be a whole number between 0 and 100000 (or empty for unlimited).');
      return;
    }
    if (draft.poster_url && !draft.poster_path && !safeImageUrl(draft.poster_url)) {
      setFormError('Poster URL must be an https:// URL or a same-origin /path.');
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim().slice(0, 200),
      kind: draft.kind,
      mode: (draft.mode.trim() || 'Offline').slice(0, 40),
      description: draft.description.trim().slice(0, 5000),
      starts_at: fromLocalInput(draft.starts_at),
      ends_at: fromLocalInput(draft.ends_at),
      location: draft.location.trim().slice(0, 300),
      capacity,
      registration_open: draft.registration_open,
      google_form_url: formInfo.normalizedUrl,
      poster_path: draft.poster_path,
      poster_url: draft.poster_path ? null : draft.poster_url ? safeImageUrl(draft.poster_url) : null,
    };

    const { error: err } = editing
      ? await supabase.from('events').update(payload).eq('id', editing.id)
      : await supabase.from('events').insert(payload);

    setSaving(false);
    if (err) {
      setFormError(errorMessage(err, 'Could not save the event.'));
      return;
    }
    setOpen(false);
    toast.success(
      editing ? 'Event updated' : 'Event created',
      payload.google_form_url
        ? `${payload.title} · Google Form live on public site`
        : payload.title
    );
    await reload();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase.from('events').delete().eq('id', pendingDelete.id);
    setDeleting(false);
    if (err) {
      toast.error('Delete failed', errorMessage(err));
      return;
    }
    toast.success('Event deleted', pendingDelete.title);
    setPendingDelete(null);
    await reload();
  }

  return (
    <>
      <PageHeader
        eyebrow="Programming"
        title="Events"
        description="Schedule classes, seminars, workshops and hackathons. Attach a Google Form so visitors can fill it out on the public site and responses land directly in your Google Form."
        actions={
          <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={openCreate}>
            New event
          </Button>
        }
      />

      <div className="mt-5 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events by title, description or venue…"
            className="pl-9"
            aria-label="Search events"
          />
        </div>
        <Select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          aria-label="Filter by type"
          className="sm:w-48"
        >
          <option value="all">All types</option>
          {EVENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      </div>

      {loading ? (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
          <LoadingRows cols={4} />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.02]">
          <EmptyState
            icon={<CalendarDays className="size-5" />}
            title="Could not load events"
            description={error}
            action={
              <Button variant="secondary" onClick={() => void reload()}>
                Retry
              </Button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.02]">
          <EmptyState
            icon={<CalendarDays className="size-5" />}
            title={rows.length === 0 ? 'No events scheduled' : 'No matching events'}
            description={
              rows.length === 0
                ? 'Create an event and attach a Google Form to start collecting responses.'
                : 'Adjust your search or clear the type filter.'
            }
            action={
              rows.length === 0 ? (
                <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={openCreate}>
                  New event
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setKind('all');
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((event) => {
            const poster = safeImageUrl(event.poster_url) || mediaUrl(event.poster_path);
            const parsedCardForm = parseGoogleFormInput(event.google_form_url);
            const hasGoogleForm = !parsedCardForm.empty && parsedCardForm.valid;
            return (
              <article
                key={event.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.02] transition-colors hover:border-white/18"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-black/40">
                  {poster ? (
                    <img
                      src={poster}
                      alt=""
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="bg-dots flex size-full items-center justify-center">
                      <CalendarDays className="size-6 text-white/15" />
                    </div>
                  )}
                  <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
                    <Badge tone="violet">{event.kind}</Badge>
                    {hasGoogleForm && <Badge tone="green">Google Form</Badge>}
                    {!event.registration_open && <Badge tone="red">Closed</Badge>}
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="line-clamp-2 font-display text-[13.5px] leading-snug font-semibold text-white">
                    {event.title}
                  </h3>
                  <div className="mt-2 flex flex-col gap-1 text-[11px] text-white/40">
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="size-3" /> {formatDateTime(event.starts_at)}
                    </span>
                    {event.location && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="size-3" /> {event.location}
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <Users className="size-3" />
                      {event.capacity
                        ? `Capacity ${event.capacity}`
                        : 'Unlimited seats'}{' '}
                      · {event.mode}
                    </span>
                  </div>
                  <div className="mt-auto pt-3">
                    <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                        {hasGoogleForm && parsedCardForm.adminResponsesUrl ? (
                          <a
                            href={parsedCardForm.adminResponsesUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono-tech text-[10px] tracking-[0.12em] text-[#7ce8b4] uppercase hover:text-white"
                          >
                            <FileSpreadsheet className="size-3" />
                            <span>Google Form / Responses</span>
                            <ExternalLink className="size-2.5" />
                          </a>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(event)}
                              className="inline-flex items-center gap-1 font-mono-tech text-[10px] tracking-[0.12em] text-violet-soft/85 uppercase hover:text-white"
                            >
                              <Link2 className="size-3" />
                              <span>Attach Google Form</span>
                            </button>
                            <Link
                              to={`/admin/registrations?event=${event.id}`}
                              className="font-mono-tech text-[10px] tracking-[0.12em] text-white/40 uppercase hover:text-violet-soft"
                            >
                              Registrations →
                            </Link>
                          </>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(event)}
                          aria-label={`Edit ${event.title}`}
                          className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(event)}
                          aria-label={`Delete ${event.title}`}
                          className="rounded-md p-1.5 text-white/40 hover:bg-[#ef4444]/15 hover:text-[#ff9a9a]"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-3 font-mono-tech text-[10px] tracking-[0.14em] text-white/25 uppercase">
        {filtered.length} of {rows.length} event{rows.length === 1 ? '' : 's'}
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit event' : 'New event'}
        description="Poster, schedule, Google Form attachment and registration availability."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving}>
              {editing ? 'Save changes' : 'Create event'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {formError && (
            <p className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11.5px] text-[#ff9a9a]">
              {formError}
            </p>
          )}
          <Field label="Title" required>
            <Input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Introduction to Data Structures"
              maxLength={200}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <Select
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as EventKind })}
              >
                {EVENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Mode" hint="e.g. Offline, Online, Hybrid">
              <Input
                value={draft.mode}
                onChange={(e) => setDraft({ ...draft, mode: e.target.value })}
                placeholder="Offline"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Starts at">
              <Input
                type="datetime-local"
                value={draft.starts_at}
                onChange={(e) => setDraft({ ...draft, starts_at: e.target.value })}
              />
            </Field>
            <Field label="Ends at">
              <Input
                type="datetime-local"
                value={draft.ends_at}
                onChange={(e) => setDraft({ ...draft, ends_at: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Venue">
              <Input
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                placeholder="BBIT — Admin Block"
              />
            </Field>
            <Field label="Capacity" hint="Leave empty for unlimited seats.">
              <Input
                type="number"
                min={0}
                value={draft.capacity}
                onChange={(e) => setDraft({ ...draft, capacity: e.target.value })}
                placeholder="120"
              />
            </Field>
          </div>
          <Field label="Description">
            <Textarea
              rows={4}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="What will be covered in this session?"
            />
          </Field>

          {/* Google Form attachment */}
          <div className="rounded-xl border border-violet/25 bg-violet/[0.04] p-4">
            <Field
              label="Google Form (link or <iframe> embed code)"
              error={!formInfo.empty && !formInfo.valid ? formInfo.error : undefined}
              hint={
                formInfo.empty
                  ? 'Paste a Google Form link (docs.google.com/forms/… or forms.gle/…) or <iframe> embed code. Visitors see and fill it on the public page, and responses go straight to your Google Form Responses tab.'
                  : undefined
              }
            >
              <div className="relative">
                <Link2 className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-violet-soft/70" />
                <Input
                  value={draft.google_form_url}
                  onChange={(e) => setDraft({ ...draft, google_form_url: e.target.value })}
                  placeholder="https://docs.google.com/forms/d/e/…/viewform or https://forms.gle/…"
                  className="pr-9 pl-9 font-mono-tech text-[11.5px]"
                />
                {draft.google_form_url && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft({ ...draft, google_form_url: '' });
                      setPreviewForm(false);
                    }}
                    aria-label="Clear Google Form link"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-white/35 hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </Field>

            {!formInfo.empty && formInfo.valid && (
              <div className="mt-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#7ce8b4]">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    {formInfo.embedUrl
                      ? 'Ready — Embedded directly on the public website'
                      : 'Ready — Opens Google Form for visitors in a new tab'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {formInfo.embedUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewForm((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono-tech text-[10px] tracking-[0.12em] text-white/75 uppercase hover:border-violet/45 hover:text-white"
                      >
                        {previewForm ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                        {previewForm ? 'Hide preview' : 'Preview form'}
                      </button>
                    )}
                    {formInfo.externalUrl && (
                      <a
                        href={formInfo.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono-tech text-[10px] tracking-[0.12em] text-violet-soft uppercase hover:border-violet/45 hover:text-white"
                      >
                        <span>Open form</span>
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>

                {formInfo.convertedFromEdit && (
                  <p className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                    Editor link converted to public <span className="font-mono-tech">/viewform</span> URL.
                    Make sure your Google Form is published and accepting responses so visitors can submit it.
                  </p>
                )}

                {formInfo.isShortLink && (
                  <p className="text-[11px] leading-relaxed text-white/45">
                    Tip: <span className="font-mono-tech">forms.gle</span> short links open Google Forms in a
                    new tab. Paste the full <span className="font-mono-tech">docs.google.com/forms/…</span>{' '}
                    link or <span className="font-mono-tech">&lt;iframe&gt;</span> embed code if you prefer
                    embedding the form directly inside your website.
                  </p>
                )}

                {previewForm && formInfo.embedUrl && (
                  <div className="overflow-hidden rounded-xl border border-white/12 bg-white">
                    <iframe
                      src={formInfo.embedUrl}
                      title="Google Form preview"
                      sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="h-[380px] w-full border-0"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <ImageUpload
            value={draft.poster_path}
            url={draft.poster_url}
            folder="events"
            label="Poster"
            onChange={(next) =>
              setDraft({ ...draft, poster_path: next.path, poster_url: next.url })
            }
            onError={(message) => toast.error('Upload failed', message)}
          />
          <div className="rounded-xl border border-white/8 bg-black/20 p-3.5">
            <Toggle
              checked={draft.registration_open}
              onChange={(registration_open) => setDraft({ ...draft, registration_open })}
              label="Registration open"
              description="When on, visitors on the public page can open and submit the attached Google Form (or built-in sign-up). Turn off to hide the form and close registration."
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete event?"
        body={`“${pendingDelete?.title ?? ''}” and all of its registrations will be permanently deleted.`}
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
