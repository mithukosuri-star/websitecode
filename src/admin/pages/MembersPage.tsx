import { useMemo, useState } from 'react';
import { Github, Linkedin, Pencil, Plus, Search, Trash2, UserRound } from 'lucide-react';
import { supabase, errorMessage, mediaUrl } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery } from '../lib/useCollection';
import { MEMBER_GROUPS, type Member, type MemberGroup } from '../lib/types';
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
  name: string;
  email: string;
  role: string;
  group_name: MemberGroup;
  department: string;
  year: string;
  bio: string;
  github_url: string;
  linkedin_url: string;
  is_active: boolean;
  photo_path: string | null;
  photo_url: string | null;
};

const EMPTY: Draft = {
  name: '',
  email: '',
  role: 'Member',
  group_name: 'Member',
  department: 'CSE',
  year: '',
  bio: '',
  github_url: '',
  linkedin_url: '',
  is_active: true,
  photo_path: null,
  photo_url: null,
};

export function MembersPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<Member>('members', { order: 'name', ascending: true });
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesQuery(row as unknown as Record<string, unknown>, query, [
            'name',
            'role',
            'department',
            'email',
          ]) && (group === 'all' || row.group_name === group)
      ),
    [rows, query, group]
  );

  function openCreate() {
    setEditing(null);
    setDraft(EMPTY);
    setFormError(null);
    setOpen(true);
  }

  function openEdit(member: Member) {
    setEditing(member);
    setDraft({
      name: member.name,
      email: member.email ?? '',
      role: member.role,
      group_name: member.group_name,
      department: member.department,
      year: member.year,
      bio: member.bio,
      github_url: member.github_url ?? '',
      linkedin_url: member.linkedin_url ?? '',
      is_active: member.is_active,
      photo_path: member.photo_path,
      photo_url: member.photo_url,
    });
    setFormError(null);
    setOpen(true);
  }

  async function save() {
    setFormError(null);
    if (!draft.name.trim()) {
      setFormError('A member name is required.');
      return;
    }
    setSaving(true);
    const payload = {
      name: draft.name.trim(),
      email: draft.email.trim() || null,
      role: draft.role.trim() || 'Member',
      group_name: draft.group_name,
      department: draft.department.trim(),
      year: draft.year.trim(),
      bio: draft.bio.trim(),
      github_url: draft.github_url.trim() || null,
      linkedin_url: draft.linkedin_url.trim() || null,
      is_active: draft.is_active,
      photo_path: draft.photo_path,
      photo_url: draft.photo_url,
    };

    const { error: err } = editing
      ? await supabase.from('members').update(payload).eq('id', editing.id)
      : await supabase.from('members').insert(payload);

    setSaving(false);
    if (err) {
      setFormError(errorMessage(err, 'Could not save the member.'));
      return;
    }
    setOpen(false);
    toast.success(editing ? 'Member updated' : 'Member added', payload.name);
    await reload();
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase.from('members').delete().eq('id', pendingDelete.id);
    setDeleting(false);
    if (err) {
      toast.error('Delete failed', errorMessage(err));
      return;
    }
    toast.success('Member removed', pendingDelete.name);
    setPendingDelete(null);
    await reload();
  }

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Members"
        description="Leadership, domain leads and core team profiles rendered on the public team section."
        actions={
          <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={openCreate}>
            Add member
          </Button>
        }
      />

      <div className="mt-5 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search members by name, role or department…"
            className="pl-9"
            aria-label="Search members"
          />
        </div>
        <Select
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          aria-label="Filter by group"
          className="sm:w-52"
        >
          <option value="all">All groups</option>
          {MEMBER_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
        {loading ? (
          <LoadingRows cols={4} />
        ) : error ? (
          <EmptyState
            icon={<UserRound className="size-5" />}
            title="Could not load members"
            description={error}
            action={
              <Button variant="secondary" onClick={() => void reload()}>
                Retry
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<UserRound className="size-5" />}
            title={rows.length === 0 ? 'No members yet' : 'No matching members'}
            description={
              rows.length === 0
                ? 'Add leadership and domain leads to build the public team roster.'
                : 'Try a different search or clear the group filter.'
            }
            action={
              rows.length === 0 ? (
                <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={openCreate}>
                  Add member
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('');
                    setGroup('all');
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02]">
                  {['Member', 'Role', 'Group', 'Visibility', ''].map((h, i) => (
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
                {filtered.map((member) => {
                  const photo = member.photo_url || mediaUrl(member.photo_path);
                  return (
                    <tr key={member.id} className="group transition-colors hover:bg-white/[0.025]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="size-9 shrink-0 overflow-hidden rounded-full border border-white/10 bg-black/40">
                            {photo ? (
                              <img src={photo} alt="" className="size-full object-cover" />
                            ) : (
                              <div className="flex size-full items-center justify-center text-[11px] font-medium text-white/40">
                                {member.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-medium text-white">{member.name}</p>
                            <p className="mt-0.5 truncate text-[11px] text-white/35">
                              {member.email || member.department || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11.5px] text-white/60">{member.role}</td>
                      <td className="px-4 py-3">
                        <Badge tone={member.group_name === 'Leadership' ? 'violet' : 'slate'}>
                          {member.group_name}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={member.is_active ? 'green' : 'red'}>
                          {member.is_active ? 'Public' : 'Hidden'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                          {member.github_url && (
                            <a
                              href={member.github_url}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label="GitHub profile"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <Github className="size-3.5" />
                            </a>
                          )}
                          {member.linkedin_url && (
                            <a
                              href={member.linkedin_url}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label="LinkedIn profile"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <Linkedin className="size-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(member)}
                            aria-label={`Edit ${member.name}`}
                            className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(member)}
                            aria-label={`Delete ${member.name}`}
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
        {filtered.length} of {rows.length} member{rows.length === 1 ? '' : 's'}
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit member' : 'Add member'}
        description="Public profiles appear in the team section of the website."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={saving}>
              {editing ? 'Save changes' : 'Add member'}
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required>
              <Input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Akash Kumar"
                maxLength={120}
              />
            </Field>
            <Field label="Role / title">
              <Input
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                placeholder="President"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Group">
              <Select
                value={draft.group_name}
                onChange={(e) => setDraft({ ...draft, group_name: e.target.value as MemberGroup })}
              >
                {MEMBER_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="member@bbit.ac.in"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Department">
              <Input
                value={draft.department}
                onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                placeholder="CSE"
              />
            </Field>
            <Field label="Year">
              <Input
                value={draft.year}
                onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                placeholder="3rd year"
              />
            </Field>
          </div>
          <Field label="Bio">
            <Textarea
              rows={3}
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              placeholder="A short introduction shown on the profile card."
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="GitHub URL">
              <Input
                value={draft.github_url}
                onChange={(e) => setDraft({ ...draft, github_url: e.target.value })}
                placeholder="https://github.com/…"
              />
            </Field>
            <Field label="LinkedIn URL">
              <Input
                value={draft.linkedin_url}
                onChange={(e) => setDraft({ ...draft, linkedin_url: e.target.value })}
                placeholder="https://linkedin.com/in/…"
              />
            </Field>
          </div>
          <ImageUpload
            value={draft.photo_path}
            url={draft.photo_url}
            folder="members"
            label="Photo"
            aspect="aspect-square"
            onChange={(next) =>
              setDraft({ ...draft, photo_path: next.path, photo_url: next.url })
            }
            onError={(message) => toast.error('Upload failed', message)}
          />
          <div className="rounded-xl border border-white/8 bg-black/20 p-3.5">
            <Toggle
              checked={draft.is_active}
              onChange={(is_active) => setDraft({ ...draft, is_active })}
              label="Visible on the public site"
              description="Hidden members stay in the database but are excluded by RLS from public reads."
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Remove member?"
        body={`“${pendingDelete?.name ?? ''}” will be permanently removed from the team roster.`}
        confirmLabel="Remove"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
