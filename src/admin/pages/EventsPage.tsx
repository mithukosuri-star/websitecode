import { useMemo, useState } from 'react';
import { CalendarDays, MapPin, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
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
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ClubEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      poster_path: event.poster_path,
      poster_url: event.poster_url,
    });
    setFormError(null);
    setOpen(true);
  }

  async function save() {
    setFormError(null);
    if (!draft.title.trim()) {
      setFormError('An event title is required.');
      return;
    }
    if (!draft.starts_at.trim()) {
      setFormError(
        'A start date is required — the public site sorts and dates events by it, so an undated event cannot be placed.'
      );
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      kind: draft.kind,
      mode: draft.mode.trim() || 'Offline',
      description: draft.description.trim(),
      starts_at: fromLocalInput(draft.starts_at),
      ends_at: fromLocalInput(draft.ends_at),
      location: draft.location.trim(),
      capacity: draft.capacity.trim() === '' ? null : Number(draft.capacity),
      registration_open: draft.registration_open,
      poster_path: draft.poster_path,
      poster_url: draft.poster_url,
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
    toast.success(editing ? 'Event updated' : 'Event created', payload.title);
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
        description="Schedule classes, seminars and hackathons. Posters and registration toggles are live on the site."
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
                ? 'Create the first event to start collecting registrations.'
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
            const poster = event.poster_url || mediaUrl(event.poster_path);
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
                  <div className="absolute top-2 left-2 flex gap-1.5">
                    <Badge tone="violet">{event.kind}</Badge>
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
                  <div className="mt-3 flex items-center justify-between border-t border-white/8 pt-3">
                    <Link
                      to={`/admin/registrations?event=${event.id}`}
                      className="font-mono-tech text-[10px] tracking-[0.12em] text-violet-soft/80 uppercase hover:text-violet-soft"
                    >
                      View registrations →
                    </Link>
                    <div className="flex items-center gap-1">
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
        description="Poster, schedule and registration availability."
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
            <Field label="Starts at" required hint="The public site dates and sorts by this.">
              <Input
                type="datetime-local"
                required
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
              description="When off, the public registration form rejects submissions for this event."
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
