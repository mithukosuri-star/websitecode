import { useMemo, useState } from 'react';
import { BurnConfirm } from '../../components/ui/burn-confirm';
import { ExternalLink, Pencil, Plus, Search, SquareTerminal, Trash2 } from 'lucide-react';
import { statusTone } from '../lib/status';
import { supabase, errorMessage, mediaUrl } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery, formatDate } from '../lib/useCollection';
import {
  PROJECT_STATUSES,
  DOMAINS,
  type Project,
  type ProjectStatus,
  type StackItem,
  type LinkItem,
} from '../lib/types';
import {
  Badge,
  Button,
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
import { safeExternalUrl, safeImageUrl } from '../../lib/safeUrl';

type Draft = {
  title: string;
  status: ProjectStatus;
  year: string;
  domain: string;
  summary: string;
  contributors: string;
  clone_cmd: string;
  featured: boolean;
  image_path: string | null;
  image_url: string | null;
  stack: StackItem[];
  links: LinkItem[];
};

const EMPTY: Draft = {
  title: '',
  status: 'In progress',
  year: String(new Date().getFullYear()),
  domain: 'Web Development',
  summary: '',
  contributors: '1',
  clone_cmd: '',
  featured: false,
  image_path: null,
  image_url: null,
  stack: [],
  links: [],
};

function toDraft(project: Project): Draft {
  return {
    title: project.title,
    status: project.status,
    year: project.year,
    domain: project.domain,
    summary: project.summary,
    contributors: String(project.contributors),
    clone_cmd: project.clone_cmd,
    featured: project.featured,
    image_path: project.image_path,
    image_url: project.image_url,
    stack: Array.isArray(project.stack) ? project.stack : [],
    links: Array.isArray(project.links) ? project.links : [],
  };
}

export function ProjectsPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<Project>('projects', {
    order: 'updated_at',
  });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesQuery(row as unknown as Record<string, unknown>, query, ['title', 'domain', 'summary']) &&
          (status === 'all' || row.status === status)
      ),
    [rows, query, status]
  );

  function openCreate() {
    setEditing(null);
    setDraft(EMPTY);
    setFormError(null);
    setEditorOpen(true);
  }

  function openEdit(project: Project) {
    setEditing(project);
    setDraft(toDraft(project));
    setFormError(null);
    setEditorOpen(true);
  }

  async function save() {
    setFormError(null);
    if (!draft.title.trim()) {
      setFormError('A project title is required.');
      return;
    }
    if (!draft.year.trim()) {
      setFormError('A year is required.');
      return;
    }
    if (draft.image_url && !safeImageUrl(draft.image_url)) {
      setFormError('Cover image URL must be an https:// URL or a same-origin /path.');
      return;
    }
    const cleanedLinks: LinkItem[] = [];
    for (const link of draft.links.filter((l) => l.label.trim() || l.href.trim())) {
      const href = safeExternalUrl(link.href);
      if (!href || !link.label.trim()) {
        setFormError(`Project links need a label and a valid https:// URL (check "${link.label || link.href}").`);
        return;
      }
      cleanedLinks.push({ label: link.label.trim().slice(0, 80), href });
    }
    const contributors = Math.min(10000, Math.max(0, Math.trunc(Number(draft.contributors) || 0)));

    setSaving(true);
    const payload = {
      title: draft.title.trim().slice(0, 160),
      status: draft.status,
      year: draft.year.trim().slice(0, 9),
      domain: draft.domain,
      summary: draft.summary.trim().slice(0, 2000),
      contributors,
      clone_cmd: draft.clone_cmd.trim().slice(0, 300),
      featured: draft.featured,
      image_path: draft.image_path,
      image_url: draft.image_url ? safeImageUrl(draft.image_url) : null,
      stack: draft.stack
        .filter((s) => s.name.trim())
        .slice(0, 30)
        .map((s) => ({ name: s.name.trim().slice(0, 60), share: Math.min(100, Math.max(0, Number(s.share) || 0)) })),
      links: cleanedLinks.slice(0, 12),
    };

    const { error: err } = editing
      ? await supabase.from('projects').update(payload).eq('id', editing.id)
      : await supabase.from('projects').insert(payload);

    setSaving(false);
    if (err) {
      setFormError(errorMessage(err, 'Could not save the project.'));
      return;
    }
    setEditorOpen(false);
    toast.success(editing ? 'Project updated' : 'Project created', payload.title);
    await reload();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase.from('projects').delete().eq('id', pendingDelete.id);
    setDeleting(false);
    if (err) {
      toast.error('Delete failed', errorMessage(err));
      return;
    }
    toast.success('Project deleted', pendingDelete.title);
    setPendingDelete(null);
    await reload();
  }

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Projects"
        description="Curate the club project inventory shown on the public site — stack, links, media and release status."
        actions={
          <Button variant="primary" size="md" icon={<Plus className="size-3.5" />} onClick={openCreate}>
            New project
          </Button>
        }
      />

      <div className="mt-5 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects by title, domain or summary…"
            className="pl-9"
            aria-label="Search projects"
          />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="sm:w-48"
        >
          <option value="all">All statuses</option>
          {PROJECT_STATUSES.map((s) => (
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
            icon={<SquareTerminal className="size-5" />}
            title="Could not load projects"
            description={error}
            action={
              <Button variant="secondary" onClick={() => void reload()}>
                Retry
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<SquareTerminal className="size-5" />}
            title={rows.length === 0 ? 'No projects yet' : 'No matching projects'}
            description={
              rows.length === 0
                ? 'Add the first project to populate the public inventory.'
                : 'Try a different search term or clear the status filter.'
            }
            action={
              rows.length === 0 ? (
                <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={openCreate}>
                  New project
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setStatus('all');
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02]">
                  {['Project', 'Status', 'Domain', 'Updated', ''].map((heading, i) => (
                    <th
                      key={heading || i}
                      className="px-4 py-2.5 font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((project) => {
                  const thumb = safeImageUrl(project.image_url) || mediaUrl(project.image_path);
                  const firstLink = safeExternalUrl(project.links?.[0]?.href);
                  return (
                    <tr key={project.id} className="group transition-colors hover:bg-white/[0.025]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="size-9 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/40">
                            {thumb ? (
                              <img src={thumb} alt="" className="size-full object-cover" />
                            ) : (
                              <div className="flex size-full items-center justify-center text-white/20">
                                <SquareTerminal className="size-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-medium text-white">
                              {project.title}
                              {project.featured && (
                                <span className="ml-1.5 text-[10px] text-violet-soft">★</span>
                              )}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-white/35">
                              {project.year} · {project.contributors} contributor
                              {project.contributors === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(project.status)}>{project.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-white/50">{project.domain}</td>
                      <td className="px-4 py-3 font-mono-tech text-[10.5px] text-white/35">
                        {formatDate(project.updated_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                          {firstLink && (
                            <a
                              href={firstLink}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label="Open project link"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <ExternalLink className="size-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(project)}
                            aria-label={`Edit ${project.title}`}
                            className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(project)}
                            aria-label={`Delete ${project.title}`}
                            className="rounded-md p-1.5 text-white/40 hover:bg-[#ef4444]/15 hover:text-[#ff9a9a]"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-3 font-mono-tech text-[10px] tracking-[0.14em] text-white/25 uppercase">
        {filtered.length} of {rows.length} record{rows.length === 1 ? '' : 's'}
      </p>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? 'Edit project' : 'New project'}
        description="Changes publish to the public site immediately."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditorOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving}>
              {editing ? 'Save changes' : 'Create project'}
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
              placeholder="IGI2 MEF Viewer"
              maxLength={160}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Status">
              <Select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as ProjectStatus })}
              >
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Year" required>
              <Input
                value={draft.year}
                onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                placeholder="2026"
                maxLength={9}
              />
            </Field>
            <Field label="Contributors">
              <Input
                type="number"
                min={0}
                value={draft.contributors}
                onChange={(e) => setDraft({ ...draft, contributors: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Domain">
              <Select
                value={draft.domain}
                onChange={(e) => setDraft({ ...draft, domain: e.target.value })}
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Clone command" hint="Shown in the terminal-style project card.">
              <Input
                maxLength={300}
                value={draft.clone_cmd}
                onChange={(e) => setDraft({ ...draft, clone_cmd: e.target.value })}
                placeholder="git clone https://github.com/…"
                className="font-mono-tech text-[11.5px]"
              />
            </Field>
          </div>

          <Field label="Summary">
            <Textarea
              rows={3}
              maxLength={2000}
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="One or two sentences describing what the project does."
            />
          </Field>

          <ImageUpload
            value={draft.image_path}
            url={draft.image_url}
            folder="projects"
            label="Cover image"
            hint="PNG, JPG, WEBP or GIF · up to 5 MB"
            onChange={(next) => setDraft({ ...draft, image_path: next.path, image_url: next.url })}
            onError={(message) => toast.error('Upload failed', message)}
          />

          <StackEditor
            stack={draft.stack}
            onChange={(stack) => setDraft({ ...draft, stack })}
          />

          <LinksEditor links={draft.links} onChange={(links) => setDraft({ ...draft, links })} />

          <div className="rounded-xl border border-white/8 bg-black/20 p-3.5">
            <Toggle
              checked={draft.featured}
              onChange={(featured) => setDraft({ ...draft, featured })}
              label="Featured project"
              description="Pin this project to the top of the public inventory."
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!pendingDelete}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Delete project"
        size="md"
      >
        <div className="h-[360px] w-full overflow-hidden rounded-xl">
          <BurnConfirm
            key={pendingDelete?.id ?? 'none'}
            label="Hold to delete"
            disabled={deleting}
            onConfirm={() => void confirmDelete()}
            after={
              <div className="flex flex-col items-center text-center">
                <div className="text-lg font-semibold text-white">Project deleted</div>
                <p className="mt-1.5 text-xs text-white/60">
                  “{pendingDelete?.title ?? ''}” has been removed.
                </p>
              </div>
            }
          >
            <div className="text-[11px] tracking-wide text-[#6f6f76]">
              Project · {pendingDelete?.domain ?? 'Inventory'}
            </div>
            <div className="mt-1.5 text-xl font-semibold tracking-tight text-[#111113]">
              Delete “{pendingDelete?.title ?? ''}”?
            </div>
            <div className="mt-1.5 max-w-xs text-xs text-[#6f6f76]">
              It will be permanently removed from the public inventory. This cannot be undone.
            </div>
          </BurnConfirm>
        </div>
      </Modal>

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}

function StackEditor({ stack, onChange }: { stack: StackItem[]; onChange: (v: StackItem[]) => void }) {
  return (
    <Field label="Tech stack" hint="Name and relative share (%) used for the stack bars.">
      <div className="flex flex-col gap-2">
        {stack.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              value={item.name}
              placeholder="React"
              onChange={(e) => {
                const next = [...stack];
                next[index] = { ...next[index], name: e.target.value };
                onChange(next);
              }}
            />
            <Input
              type="number"
              min={0}
              max={100}
              value={item.share}
              onChange={(e) => {
                const next = [...stack];
                next[index] = { ...next[index], share: Number(e.target.value) || 0 };
                onChange(next);
              }}
              className="w-20"
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label="Remove stack item"
              onClick={() => onChange(stack.filter((_, i) => i !== index))}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
        <Button
          variant="subtle"
          size="sm"
          className="self-start"
          icon={<Plus className="size-3" />}
          onClick={() => onChange([...stack, { name: '', share: 50 }])}
        >
          Add technology
        </Button>
      </div>
    </Field>
  );
}

function LinksEditor({ links, onChange }: { links: LinkItem[]; onChange: (v: LinkItem[]) => void }) {
  return (
    <Field label="Links" hint="Source code, releases, live demo — any public URL.">
      <div className="flex flex-col gap-2">
        {links.map((link, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              value={link.label}
              placeholder="Source code"
              onChange={(e) => {
                const next = [...links];
                next[index] = { ...next[index], label: e.target.value };
                onChange(next);
              }}
              className="w-40"
            />
            <Input
              value={link.href}
              placeholder="https://github.com/…"
              onChange={(e) => {
                const next = [...links];
                next[index] = { ...next[index], href: e.target.value };
                onChange(next);
              }}
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label="Remove link"
              onClick={() => onChange(links.filter((_, i) => i !== index))}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
        <Button
          variant="subtle"
          size="sm"
          className="self-start"
          icon={<Plus className="size-3" />}
          onClick={() => onChange([...links, { label: '', href: '' }])}
        >
          Add link
        </Button>
      </div>
    </Field>
  );
}
