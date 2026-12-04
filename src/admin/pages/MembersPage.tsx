import { useMemo, useState } from 'react';
import {
  Camera,
  Github,
  Globe,
  Linkedin,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react';
import { supabase, errorMessage, mediaUrl } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery } from '../lib/useCollection';
import { MEMBER_GROUPS, type Member, type MemberGroup } from '../lib/types';
import { computeAutoNodePosition } from '../../lib/publicMembers';
import { safeExternalUrl, safeImageUrl, safeMailto } from '../../lib/safeUrl';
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
  phone: string;
  role: string;
  group_name: MemberGroup;
  department: string;
  year: string;
  bio: string;
  github_url: string;
  linkedin_url: string;
  instagram_url: string;
  is_active: boolean;
  show_in_constellation: boolean;
  node_x: number | null;
  node_y: number | null;
  connect_to: string[];
  photo_path: string | null;
  photo_url: string | null;
  sort_order: number;
};

const EMPTY: Draft = {
  name: '',
  email: '',
  phone: '',
  role: 'Member',
  group_name: 'Core team',
  department: 'CSE',
  year: '',
  bio: '',
  github_url: '',
  linkedin_url: '',
  instagram_url: '',
  is_active: true,
  show_in_constellation: true,
  node_x: null,
  node_y: null,
  connect_to: [],
  photo_path: null,
  photo_url: null,
  sort_order: 20,
};

function memberCanonicalKey(m: Pick<Member, 'id' | 'constellation_key'>): string {
  return m.constellation_key?.trim() || m.id;
}

export function MembersPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<Member>('members', {
    order: 'sort_order',
    ascending: true,
  });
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
            'bio',
          ]) && (group === 'all' || row.group_name === group)
      ),
    [rows, query, group]
  );

  const otherConstellationPeers = useMemo(
    () =>
      rows.filter((m) => {
        if (editing && m.id === editing.id) return false;
        return m.show_in_constellation !== false;
      }),
    [rows, editing]
  );

  const previewAutoCoords = useMemo(() => {
    const placed = otherConstellationPeers
      .filter((m) => m.node_x !== null && m.node_y !== null)
      .map((m) => ({ x: Number(m.node_x), y: Number(m.node_y) }));
    return computeAutoNodePosition(otherConstellationPeers.length, placed);
  }, [otherConstellationPeers]);

  function openCreate() {
    setEditing(null);
    setDraft({
      ...EMPTY,
      sort_order: rows.length,
    });
    setFormError(null);
    setOpen(true);
  }

  function openEdit(member: Member) {
    setEditing(member);
    const aliasSet = new Set<string>();
    const rawConnect = Array.isArray(member.connect_to) ? member.connect_to : [];
    for (const ref of rawConnect) {
      const peer = rows.find((r) => r.id === ref || r.constellation_key === ref);
      if (peer) aliasSet.add(memberCanonicalKey(peer));
      else if (typeof ref === 'string' && ref.trim()) aliasSet.add(ref.trim());
    }

    setDraft({
      name: member.name,
      email: member.email ?? '',
      phone: member.phone ?? '',
      role: member.role,
      group_name: member.group_name,
      department: member.department ?? '',
      year: member.year ?? '',
      bio: member.bio ?? '',
      github_url: member.github_url ?? '',
      linkedin_url: member.linkedin_url ?? '',
      instagram_url: member.instagram_url ?? '',
      is_active: member.is_active,
      show_in_constellation: member.show_in_constellation !== false,
      node_x: member.node_x !== null && member.node_x !== undefined ? Number(member.node_x) : null,
      node_y: member.node_y !== null && member.node_y !== undefined ? Number(member.node_y) : null,
      connect_to: Array.from(aliasSet),
      photo_path: member.photo_path,
      photo_url: member.photo_url,
      sort_order: member.sort_order ?? 0,
    });
    setFormError(null);
    setOpen(true);
  }

  function toggleConnection(peerKey: string) {
    setDraft((prev) => {
      const exists = prev.connect_to.includes(peerKey);
      return {
        ...prev,
        connect_to: exists
          ? prev.connect_to.filter((k) => k !== peerKey)
          : [...prev.connect_to, peerKey],
      };
    });
  }

  function handleMapClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const x = Math.min(92, Math.max(8, Number(rawX.toFixed(1))));
    const y = Math.min(90, Math.max(10, Number(rawY.toFixed(1))));
    setDraft((prev) => ({ ...prev, node_x: x, node_y: y }));
  }

  async function save() {
    setFormError(null);
    if (!draft.name.trim()) {
      setFormError('A member name is required.');
      return;
    }
    if (draft.email.trim() && !safeMailto(draft.email)) {
      setFormError('Please enter a valid email address (or leave it empty).');
      return;
    }
    const socialEntries = [
      ['GitHub URL', draft.github_url],
      ['LinkedIn URL', draft.linkedin_url],
      ['Instagram / Portfolio URL', draft.instagram_url],
    ] as const;
    const cleanedSocials: Record<string, string | null> = {};
    for (const [label, value] of socialEntries) {
      if (!value.trim()) {
        cleanedSocials[label] = null;
        continue;
      }
      const parsed = safeExternalUrl(value, { allowBareDomain: true });
      if (!parsed) {
        setFormError(`${label} must be a valid https:// URL.`);
        return;
      }
      cleanedSocials[label] = parsed;
    }
    if (draft.photo_url && !draft.photo_path && !safeImageUrl(draft.photo_url)) {
      setFormError('Image URL must be an https:// URL or a same-origin /path.');
      return;
    }

    setSaving(true);
    const payload = {
      name: draft.name.trim().slice(0, 120),
      email: draft.email.trim().toLowerCase() || null,
      phone: draft.phone.trim().slice(0, 80),
      role: (draft.role.trim() || 'Member').slice(0, 160),
      group_name: draft.group_name,
      department: draft.department.trim().slice(0, 120),
      year: draft.year.trim().slice(0, 60),
      bio: draft.bio.trim().slice(0, 2000),
      github_url: cleanedSocials['GitHub URL'],
      linkedin_url: cleanedSocials['LinkedIn URL'],
      instagram_url: cleanedSocials['Instagram / Portfolio URL'],
      is_active: draft.is_active,
      show_in_constellation: draft.show_in_constellation,
      node_x: draft.show_in_constellation ? draft.node_x : null,
      node_y: draft.show_in_constellation ? draft.node_y : null,
      connect_to: draft.connect_to.slice(0, 40),
      photo_path: draft.photo_path,
      photo_url: draft.photo_path ? null : draft.photo_url ? safeImageUrl(draft.photo_url) : null,
      sort_order: Number.isFinite(draft.sort_order) ? Math.max(-100000, Math.min(100000, Math.trunc(draft.sort_order))) : 0,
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
    toast.success(editing ? 'Constellation profile updated' : 'Member added', payload.name);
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

  const activeDraftX = draft.node_x ?? previewAutoCoords.x;
  const activeDraftY = draft.node_y ?? previewAutoCoords.y;
  const draftPhotoPreview = mediaUrl(draft.photo_path) || safeImageUrl(draft.photo_url);

  return (
    <>
      <PageHeader
        eyebrow="People & Constellation"
        title="Members & Constellation Nodes"
        description="Upload photos and edit personal details for everyone in the interactive constellation and public team roster."
        actions={
          <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={openCreate}>
            Add member / node
          </Button>
        }
      />

      <div className="mt-5 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, role, bio or department…"
            className="pl-9"
            aria-label="Search members"
          />
        </div>
        <Select
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          aria-label="Filter by group"
          className="sm:w-56"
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
          <LoadingRows cols={5} />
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
                ? 'Add leadership, leads, mentors and members to populate the interactive constellation.'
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
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02]">
                  {['Picture & Member', 'Role & Details', 'Group', 'Constellation', 'Visibility', ''].map(
                    (h, i) => (
                      <th
                        key={h || i}
                        className="px-4 py-2.5 font-mono-tech text-[9.5px] tracking-[0.16em] text-white/35 uppercase"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((member) => {
                  const photo = mediaUrl(member.photo_path) || safeImageUrl(member.photo_url);
                  const mailto = safeMailto(member.email);
                  const github = safeExternalUrl(member.github_url, { allowBareDomain: true });
                  const linkedin = safeExternalUrl(member.linkedin_url, { allowBareDomain: true });
                  const instagram = safeExternalUrl(member.instagram_url, { allowBareDomain: true });
                  const inConstellation = member.show_in_constellation !== false;
                  return (
                    <tr key={member.id} className="group transition-colors hover:bg-white/[0.025]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEdit(member)}
                            title={photo ? `Change ${member.name}'s photo` : `Add photo for ${member.name}`}
                            className="group/avatar relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-full border border-white/15 bg-black/50 transition-all hover:border-violet"
                          >
                            {photo ? (
                              <img src={photo} alt={member.name} className="size-full object-cover" />
                            ) : (
                              <div className="flex size-full items-center justify-center bg-violet/15 text-[11px] font-semibold text-violet-soft">
                                {member.name
                                  .split(/\s+/)
                                  .slice(0, 2)
                                  .map((p) => p[0] ?? '')
                                  .join('')
                                  .toUpperCase()}
                              </div>
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-black/65 opacity-0 transition-opacity group-hover/avatar:opacity-100">
                              <Camera className="size-3.5 text-white" />
                            </span>
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-[12.5px] font-medium text-white">{member.name}</p>
                              {!photo && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(member)}
                                  className="cursor-pointer rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-mono-tech text-[9px] tracking-[0.1em] text-amber-200 uppercase hover:border-amber-400/60"
                                >
                                  + Photo
                                </button>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-white/40">
                              {[member.department, member.year, member.email].filter(Boolean).join(' · ') || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[240px] px-4 py-3">
                        <p className="truncate text-[11.5px] text-white/75">{member.role}</p>
                        {member.bio && (
                          <p className="mt-0.5 truncate text-[10.5px] text-white/35">{member.bio}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            member.group_name === 'Leadership'
                              ? 'violet'
                              : member.group_name === 'Faculty & mentors'
                                ? 'green'
                                : 'slate'
                          }
                        >
                          {member.group_name}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {inConstellation ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet/30 bg-violet/12 px-2.5 py-0.5 font-mono-tech text-[9.5px] tracking-[0.12em] text-violet-soft uppercase">
                            <Sparkles className="size-2.5" />
                            Node active
                          </span>
                        ) : (
                          <Badge tone="slate">Roster only</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={member.is_active ? 'green' : 'red'}>
                          {member.is_active ? 'Public' : 'Hidden'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                          {mailto && (
                            <a
                              href={mailto}
                              aria-label="Email member"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <Mail className="size-3.5" />
                            </a>
                          )}
                          {github && (
                            <a
                              href={github}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label="GitHub profile"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <Github className="size-3.5" />
                            </a>
                          )}
                          {linkedin && (
                            <a
                              href={linkedin}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label="LinkedIn profile"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <Linkedin className="size-3.5" />
                            </a>
                          )}
                          {instagram && (
                            <a
                              href={instagram}
                              target="_blank"
                              rel="noreferrer noopener"
                              aria-label="Instagram or portfolio"
                              className="rounded-md p-1.5 text-white/40 hover:bg-white/8 hover:text-white"
                            >
                              <Globe className="size-3.5" />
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
        {filtered.length} of {rows.length} profile{rows.length === 1 ? '' : 's'} ·{' '}
        {rows.filter((r) => r.show_in_constellation !== false && r.is_active).length} active constellation nodes
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add member / constellation node'}
        description="Upload their photo and fill in personal details — visitors see these when hovering across their node in the constellation."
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
        <div className="flex flex-col gap-5">
          {formError && (
            <p className="rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3 py-2 text-[11.5px] text-[#ff9a9a]">
              {formError}
            </p>
          )}

          {/* Photo Upload + Direct URL */}
          <div className="grid gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <ImageUpload
                value={draft.photo_path}
                url={draft.photo_url}
                folder="members"
                label="Constellation & Profile Picture"
                hint="PNG, JPG, WEBP · up to 5 MB"
                aspect="aspect-square"
                onChange={(next) =>
                  setDraft({ ...draft, photo_path: next.path, photo_url: next.url })
                }
                onError={(message) => toast.error('Upload failed', message)}
              />
            </div>
            <div className="flex flex-col justify-between gap-3 sm:col-span-7">
              <div className="flex flex-col gap-3">
                <Field label="Name" required>
                  <Input
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="Akash Kumar"
                    maxLength={120}
                  />
                </Field>
                <Field label="Role / Title">
                  <Input
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                    placeholder="President · Full-Stack Lead"
                  />
                </Field>
                <Field
                  label="Or direct image URL"
                  hint="Optional if you already uploaded a photo on the left."
                >
                  <Input
                    value={draft.photo_path ? '' : draft.photo_url ?? ''}
                    disabled={Boolean(draft.photo_path)}
                    onChange={(e) =>
                      setDraft({ ...draft, photo_path: null, photo_url: e.target.value || null })
                    }
                    placeholder={
                      draft.photo_path
                        ? 'Using uploaded Supabase Storage photo'
                        : 'https://… or /team/photo.jpg'
                    }
                  />
                </Field>
              </div>
            </div>
          </div>

          {/* Personal Details */}
          <div className="grid gap-3 sm:grid-cols-3">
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
            <Field label="Department">
              <Input
                value={draft.department}
                onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                placeholder="CSE / IT / ECE"
              />
            </Field>
            <Field label="Year / Standing">
              <Input
                value={draft.year}
                onChange={(e) => setDraft({ ...draft, year: e.target.value })}
                placeholder="3rd year"
              />
            </Field>
          </div>

          <Field
            label="Personal Bio & Highlights"
            hint="Shown directly in the hover card and profile panel when a visitor hovers their constellation node."
          >
            <Textarea
              rows={3}
              maxLength={2000}
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              placeholder="Domains, achievements, hackathon wins, or what they build at Coders' Club…"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email" hint="Admin-only — never exposed publicly.">
              <Input
                type="email"
                maxLength={160}
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="member@bbit.ac.in"
              />
            </Field>
            <Field label="Phone / Discord Handle (optional)" hint="Admin-only.">
              <Input
                maxLength={80}
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="+91 … or @handle"
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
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
            <Field label="Instagram / Portfolio URL">
              <Input
                value={draft.instagram_url}
                onChange={(e) => setDraft({ ...draft, instagram_url: e.target.value })}
                placeholder="https://…"
              />
            </Field>
          </div>

          {/* Constellation Placement & Connections */}
          <div className="rounded-xl border border-violet/20 bg-violet/[0.04] p-4">
            <Toggle
              checked={draft.show_in_constellation}
              onChange={(show_in_constellation) => setDraft({ ...draft, show_in_constellation })}
              label="Show as a node in the interactive Constellation"
              description="Visitors will see their picture inside the constellation and view their personal details on hover."
            />

            {draft.show_in_constellation && (
              <div className="mt-4 border-t border-white/8 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono-tech text-[10px] tracking-[0.16em] text-violet-soft uppercase">
                      Constellation Position ({activeDraftX.toFixed(0)}%, {activeDraftY.toFixed(0)}%)
                    </span>
                    <p className="mt-0.5 text-[11px] text-white/45">
                      Click anywhere on the star map below to place this node, or leave on auto-place.
                    </p>
                  </div>
                  {draft.node_x !== null && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<RotateCcw className="size-3" />}
                      onClick={() => setDraft({ ...draft, node_x: null, node_y: null })}
                    >
                      Auto-place
                    </Button>
                  )}
                </div>

                <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-[#07060d]">
                  <svg
                    viewBox="0 0 100 100"
                    onClick={handleMapClick}
                    className="h-44 w-full cursor-crosshair select-none"
                    aria-label="Click to position node in constellation"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="20"
                      fill="none"
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="0.3"
                      strokeDasharray="1.2 1.2"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="36"
                      fill="none"
                      stroke="rgba(155,109,255,0.14)"
                      strokeWidth="0.3"
                    />
                    {otherConstellationPeers.map((peer, idx) => {
                      const px = peer.node_x !== null ? Number(peer.node_x) : 20 + ((idx * 17) % 60);
                      const py = peer.node_y !== null ? Number(peer.node_y) : 20 + ((idx * 23) % 60);
                      const key = memberCanonicalKey(peer);
                      const linked = draft.connect_to.includes(key);
                      return (
                        <g key={peer.id}>
                          {linked && (
                            <line
                              x1={activeDraftX}
                              y1={activeDraftY}
                              x2={px}
                              y2={py}
                              stroke="rgba(155,109,255,0.65)"
                              strokeWidth="0.45"
                            />
                          )}
                          <circle
                            cx={px}
                            cy={py}
                            r={linked ? 2.1 : 1.5}
                            fill={linked ? '#c4a8ff' : 'rgba(255,255,255,0.32)'}
                          />
                        </g>
                      );
                    })}

                    {/* Current editing member node */}
                    <defs>
                      <clipPath id="admin-preview-node-clip">
                        <circle cx={activeDraftX} cy={activeDraftY} r="4.2" />
                      </clipPath>
                    </defs>
                    <circle
                      cx={activeDraftX}
                      cy={activeDraftY}
                      r="5.6"
                      fill="none"
                      stroke="#9b6dff"
                      strokeWidth="0.45"
                    />
                    <circle cx={activeDraftX} cy={activeDraftY} r="4.2" fill="#1a1230" />
                    {draftPhotoPreview && (
                      <image
                        href={draftPhotoPreview}
                        x={activeDraftX - 4.2}
                        y={activeDraftY - 4.2}
                        width="8.4"
                        height="8.4"
                        preserveAspectRatio="xMidYMid slice"
                        clipPath="url(#admin-preview-node-clip)"
                      />
                    )}
                    <circle
                      cx={activeDraftX}
                      cy={activeDraftY}
                      r="4.2"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="0.4"
                    />
                  </svg>
                </div>

                {otherConstellationPeers.length > 0 && (
                  <div className="mt-3.5">
                    <span className="font-mono-tech text-[10px] tracking-[0.16em] text-white/50 uppercase">
                      Connected Constellation Nodes ({draft.connect_to.length})
                    </span>
                    <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pr-1">
                      {otherConstellationPeers.map((peer) => {
                        const key = memberCanonicalKey(peer);
                        const active = draft.connect_to.includes(key);
                        return (
                          <button
                            key={peer.id}
                            type="button"
                            onClick={() => toggleConnection(key)}
                            className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                              active
                                ? 'border-violet bg-violet/25 text-white'
                                : 'border-white/10 bg-black/30 text-white/55 hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {peer.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="rounded-xl border border-white/8 bg-black/20 p-3.5 sm:col-span-8">
              <Toggle
                checked={draft.is_active}
                onChange={(is_active) => setDraft({ ...draft, is_active })}
                label="Visible on the public site"
                description="Hidden members are excluded from the curated public view. Email and phone always stay private."
              />
            </div>
            <div className="sm:col-span-4">
              <Field label="Display order">
                <Input
                  type="number"
                  value={String(draft.sort_order)}
                  onChange={(e) =>
                    setDraft({ ...draft, sort_order: Number.parseInt(e.target.value || '0', 10) || 0 })
                  }
                />
              </Field>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Remove member?"
        body={`“${pendingDelete?.name ?? ''}” will be permanently removed from the constellation and team roster.`}
        confirmLabel="Remove"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
