import { useMemo, useState } from 'react';
import { Archive, Check, Mail, MailOpen, Search, Trash2 } from 'lucide-react';
import { statusTone } from '../lib/status';
import { supabase, errorMessage } from '../lib/supabase';
import { useToasts } from '../lib/hooks';
import { useCollection, matchesQuery, formatDateTime } from '../lib/useCollection';
import { MESSAGE_STATUSES, type ContactMessage, type MessageStatus } from '../lib/types';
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
  ToastHost,
} from '../components/ui';

export function MessagesPage() {
  const toast = useToasts();
  const { rows, loading, error, reload } = useCollection<ContactMessage>('contact_messages', {
    order: 'created_at',
  });
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState<ContactMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ContactMessage | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          matchesQuery(row as unknown as Record<string, unknown>, query, [
            'name',
            'handle',
            'message',
          ]) && (status === 'all' || row.status === status)
      ),
    [rows, query, status]
  );

  const unread = rows.filter((row) => row.status === 'new').length;

  async function setMessageStatus(message: ContactMessage, next: MessageStatus) {
    setBusy(true);
    const { error: err } = await supabase
      .from('contact_messages')
      .update({ status: next })
      .eq('id', message.id);
    setBusy(false);
    if (err) {
      toast.error('Update failed', errorMessage(err));
      return;
    }
    setActive((prev) => (prev && prev.id === message.id ? { ...prev, status: next } : prev));
    toast.success('Message updated', `Marked as ${next}.`);
    await reload();
  }

  async function openMessage(message: ContactMessage) {
    setActive(message);
    if (message.status === 'new') await setMessageStatus(message, 'read');
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    const { error: err } = await supabase.from('contact_messages').delete().eq('id', pendingDelete.id);
    setDeleting(false);
    if (err) {
      toast.error('Delete failed', errorMessage(err));
      return;
    }
    toast.success('Message deleted');
    setPendingDelete(null);
    setActive(null);
    await reload();
  }

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Contact messages"
        description="Every submission from the public contact terminal lands here."
        actions={
          unread > 0 ? (
            <Badge tone="amber">{unread} unread</Badge>
          ) : (
            <Badge tone="green">All caught up</Badge>
          )
        }
      />

      <div className="mt-5 mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/30" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages by sender, handle or content…"
            className="pl-9"
            aria-label="Search messages"
          />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
          className="sm:w-44"
        >
          <option value="all">All messages</option>
          {MESSAGE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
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
            icon={<Mail className="size-5" />}
            title="Could not load messages"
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
            icon={<MailOpen className="size-5" />}
            title={rows.length === 0 ? 'Inbox is empty' : 'No matching messages'}
            description={
              rows.length === 0
                ? 'Messages sent through the website contact form will show up here.'
                : 'Try a different search term or clear the status filter.'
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
        </div>
      ) : (
        <div className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
          {filtered.map((message) => (
            <button
              key={message.id}
              type="button"
              onClick={() => void openMessage(message)}
              className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03]"
            >
              <div
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border ${
                  message.status === 'new'
                    ? 'border-violet/30 bg-violet/12 text-violet-soft'
                    : 'border-white/10 bg-white/[0.03] text-white/30'
                }`}
              >
                {message.status === 'new' ? (
                  <Mail className="size-3.5" />
                ) : (
                  <MailOpen className="size-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[12.5px] font-medium text-white">
                    {message.name || 'Anonymous'}
                  </p>
                  {message.handle && (
                    <span className="font-mono-tech text-[10.5px] text-white/35">{message.handle}</span>
                  )}
                  <Badge tone={statusTone(message.status)}>{message.status}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-white/45">
                  {message.message}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="font-mono-tech text-[10px] whitespace-nowrap text-white/30">
                  {formatDateTime(message.created_at)}
                </span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void setMessageStatus(message, message.status === 'archived' ? 'read' : 'archived');
                    }}
                    aria-label="Toggle archive"
                    className="rounded p-1 text-white/30 hover:bg-white/8 hover:text-white"
                  >
                    <Archive className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingDelete(message);
                    }}
                    aria-label="Delete message"
                    className="rounded p-1 text-white/30 hover:bg-[#ef4444]/15 hover:text-[#ff9a9a]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <p className="mt-3 font-mono-tech text-[10px] tracking-[0.14em] text-white/25 uppercase">
        {filtered.length} of {rows.length} message{rows.length === 1 ? '' : 's'}
      </p>

      <Modal
        open={!!active}
        onClose={() => setActive(null)}
        title={active?.name || 'Anonymous message'}
        description={active ? `${active.handle || 'No contact handle'} · ${formatDateTime(active.created_at)}` : ''}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => active && void setMessageStatus(active, 'archived')}
              disabled={busy || active?.status === 'archived'}
              icon={<Archive className="size-3.5" />}
            >
              Archive
            </Button>
            <Button
              variant="secondary"
              onClick={() => active && void setMessageStatus(active, 'read')}
              disabled={busy || active?.status === 'read'}
              icon={<Check className="size-3.5" />}
            >
              Mark read
            </Button>
            <Button
              variant="danger"
              onClick={() => active && setPendingDelete(active)}
              icon={<Trash2 className="size-3.5" />}
            >
              Delete
            </Button>
          </>
        }
      >
        {active && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Badge tone={statusTone(active.status)}>{active.status}</Badge>
              <Badge tone="slate">via {active.source}</Badge>
            </div>
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-white/75">
              {active.message}
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete message?"
        body="This message will be permanently removed from the inbox."
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ToastHost toasts={toast.toasts} dismiss={toast.dismiss} />
    </>
  );
}
