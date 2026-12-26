'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/services/http';
import { useAuth } from '@/hooks/useAuth';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import { GROUP_MEMBERS_MAX, GROUP_NAME_MAX, type ConversationDetailResponse } from '@/types/chat';
import type { PublicUser } from '@/types/user';
import ChatDialog from './ChatDialog';
import PeoplePicker from './PeoplePicker';
import { useContacts } from './useContacts';
import { CHAT_PRIMARY_BTN, CHAT_SECONDARY_BTN } from './ConversationList';

/** PATCH /api/chat/conversations/[id] — group admins only (the server checks) */
export function patchConversation(
  conversationId: string,
  body: { name?: string; addMemberIds?: string[]; removeMemberIds?: string[] },
  fallback: string
) {
  return apiFetch<ConversationDetailResponse>(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}`,
    { method: 'PATCH', body },
    fallback
  );
}

const ERROR_BOX = 'mb-3 rounded-tm-sm border border-tone-red/30 bg-tone-red/10 px-3 py-2 text-sm text-ink';

/** Everyone in the conversation; group admins can remove people (asks first) and open "Add people" */
export function MembersDialog({
  detail,
  onClose,
  onChange,
  onAddPeople,
}: {
  detail: ConversationDetailResponse;
  onClose: () => void;
  onChange: (next: ConversationDetailResponse) => void;
  onAddPeople?: () => void;
}) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const t = useT();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { conversation, members, adminIds } = detail;
  const canManage = conversation.canManage;

  const sorted = [...members].sort(
    (a, b) =>
      Number(b.id === user?.id) - Number(a.id === user?.id) ||
      Number(adminIds.includes(b.id)) - Number(adminIds.includes(a.id)) ||
      a.name.localeCompare(b.name)
  );

  const remove = async (person: PublicUser) => {
    const ok = await confirm({
      title: t.chat.members.removeTitle(person.name),
      message: t.chat.members.removeMessage(person.name, conversation.title),
      confirmLabel: t.chat.members.remove,
      danger: true,
    });
    if (!ok) return;
    setBusyId(person.id);
    setError('');
    try {
      onChange(await patchConversation(conversation.id, { removeMemberIds: [person.id] }, t.chat.members.removeFailed));
      toast.success(t.chat.members.removed(person.name));
    } catch (err) {
      setError(errorMessage(err, t.chat.members.removeFailed));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ChatDialog
      title={t.chat.members.title}
      description={t.chat.members.description(members.length, conversation.title)}
      onClose={onClose}
      footer={
        canManage && onAddPeople ? (
          <button type="button" onClick={onAddPeople} className={CHAT_PRIMARY_BTN}>
            {t.chat.addPeople.title}
          </button>
        ) : undefined
      }
    >
      {error && (
        <p role="alert" className={ERROR_BOX}>
          {error}
        </p>
      )}
      {conversation.type === 'team' && (
        <p className="mb-3 text-sm text-ink-muted">{t.chat.members.teamNote}</p>
      )}
      <ul aria-label={t.chat.members.title} className="-mx-2 flex flex-col">
        {sorted.map((person) => {
          const self = person.id === user?.id;
          const admin = adminIds.includes(person.id);
          return (
            <li key={person.id} className="flex items-center gap-3 rounded-tm-sm px-2 py-2">
              <Avatar user={person} size={36} />
              <span className="min-w-0 flex-1">
                <Link
                  href={`/u/${encodeURIComponent(person.id)}`}
                  dir="auto"
                  className="focus-ring block truncate rounded-sm text-[15px] font-medium text-ink hover:underline"
                >
                  {person.name}
                  {self && <span className="ms-1 text-sm font-normal text-ink-faint">{t.chat.members.you}</span>}
                </Link>
                {admin && <span className="text-xs text-ink-muted">{t.chat.members.admin}</span>}
              </span>
              {canManage && !self && (
                <button
                  type="button"
                  onClick={() => remove(person)}
                  disabled={!!busyId}
                  aria-label={t.chat.members.removeLabel(person.name)}
                  className="focus-ring inline-flex h-9 flex-none items-center rounded-tm-sm border border-line-strong px-3 text-sm font-medium text-ink-muted transition-colors hover:border-tone-rose/50 hover:text-tone-rose disabled:cursor-progress disabled:opacity-60"
                >
                  {busyId === person.id ? t.chat.members.removing : t.chat.members.remove}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </ChatDialog>
  );
}

/** Rename a group (admins) */
export function RenameDialog({
  detail,
  onClose,
  onChange,
}: {
  detail: ConversationDetailResponse;
  onClose: () => void;
  onChange: (next: ConversationDetailResponse) => void;
}) {
  const toast = useToast();
  const t = useT();
  const inputId = useId();
  const errorId = useId();
  const formId = `${inputId}-form`;
  const [name, setName] = useState(detail.conversation.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const trimmed = name.trim();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!trimmed) {
      setError(t.chat.newGroup.nameRequired);
      return;
    }
    if (trimmed === detail.conversation.title) {
      onClose();
      return;
    }
    setSaving(true);
    setError('');
    try {
      onChange(await patchConversation(detail.conversation.id, { name: trimmed }, t.chat.rename.failed));
      toast.success(t.chat.rename.done);
      onClose();
    } catch (err) {
      setError(errorMessage(err, t.chat.rename.failed));
      setSaving(false);
    }
  };

  return (
    <ChatDialog
      title={t.chat.rename.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={CHAT_SECONDARY_BTN}>
            {t.common.cancel}
          </button>
          <button type="submit" form={formId} disabled={saving} className={CHAT_PRIMARY_BTN}>
            {saving ? t.chat.rename.saving : t.common.save}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={save} noValidate>
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold text-ink">
          {t.chat.newGroup.name}
        </label>
        <input
          id={inputId}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={GROUP_NAME_MAX}
          autoComplete="off"
          data-autofocus=""
          // Its own direction once typed; empty, the page's (caret on the UI's start side)
          dir={name ? 'auto' : undefined}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? errorId : undefined}
          className="focus-ring h-11 w-full rounded-tm-sm border border-line-strong bg-white/[0.04] px-3.5 text-base text-ink aria-[invalid=true]:border-tone-red/70 sm:text-sm"
        />
        {error && (
          <p id={errorId} role="alert" className="mt-1.5 text-sm text-tone-rose">
            {error}
          </p>
        )}
      </form>
    </ChatDialog>
  );
}

/** Add friends / teammates who aren't in the group yet (admins) */
export function AddPeopleDialog({
  detail,
  onClose,
  onChange,
}: {
  detail: ConversationDetailResponse;
  onClose: () => void;
  onChange: (next: ConversationDetailResponse) => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const t = useT();
  const contacts = useContacts(user?.id);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const memberIds = detail.members.map((m) => m.id);

  const toggle = (person: PublicUser) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(person.id)) next.delete(person.id);
      else next.add(person.id);
      return next;
    });

  const add = async () => {
    if (saving) return;
    if (selected.size === 0) {
      setError(t.chat.newGroup.pickOne);
      return;
    }
    if (memberIds.length + selected.size > GROUP_MEMBERS_MAX) {
      setError(t.chat.addPeople.tooMany(GROUP_MEMBERS_MAX, GROUP_MEMBERS_MAX - memberIds.length));
      return;
    }
    setSaving(true);
    setError('');
    try {
      onChange(await patchConversation(detail.conversation.id, { addMemberIds: Array.from(selected) }, t.chat.addPeople.failed));
      toast.success(t.chat.addPeople.done(selected.size));
      onClose();
    } catch (err) {
      setError(errorMessage(err, t.chat.addPeople.failed));
      setSaving(false);
    }
  };

  return (
    <ChatDialog
      title={t.chat.addPeople.title}
      description={t.chat.addPeople.description(detail.conversation.title)}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={CHAT_SECONDARY_BTN}>
            {t.common.cancel}
          </button>
          <button type="button" onClick={add} disabled={saving} className={CHAT_PRIMARY_BTN}>
            {saving ? t.chat.addPeople.adding : selected.size > 1 ? t.chat.addPeople.addMany(selected.size) : t.chat.addPeople.add}
          </button>
        </>
      }
    >
      {error && (
        <p role="alert" className={ERROR_BOX}>
          {error}
        </p>
      )}
      <PeoplePicker
        mode="multi"
        autoFocus
        people={contacts.people}
        loading={contacts.loading}
        error={contacts.error}
        onRetry={contacts.retry}
        excludeIds={memberIds}
        selected={selected}
        onToggle={toggle}
        emptyText={t.chat.addPeople.empty}
      />
    </ChatDialog>
  );
}
