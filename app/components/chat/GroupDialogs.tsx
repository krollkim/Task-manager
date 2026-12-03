'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/services/http';
import { useAuth } from '@/hooks/useAuth';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { errorMessage } from '@/utils/error';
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
      title: `Remove ${person.name}?`,
      message: `${person.name} will leave “${conversation.title}” and stop getting its messages.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    setBusyId(person.id);
    setError('');
    try {
      onChange(await patchConversation(conversation.id, { removeMemberIds: [person.id] }, 'Could not remove them'));
      toast.success(`${person.name} was removed`);
    } catch (err) {
      setError(errorMessage(err, 'Could not remove them'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ChatDialog
      title="Members"
      description={`${members.length} ${members.length === 1 ? 'person' : 'people'} in “${conversation.title}”`}
      onClose={onClose}
      footer={
        canManage && onAddPeople ? (
          <button type="button" onClick={onAddPeople} className={CHAT_PRIMARY_BTN}>
            Add people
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
        <p className="mb-3 text-sm text-ink-muted">Everyone in the team is in its chat — members are managed in the team.</p>
      )}
      <ul aria-label="Members" className="-mx-2 flex flex-col">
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
                  {self && <span className="ml-1 text-sm font-normal text-ink-faint">(you)</span>}
                </Link>
                {admin && <span className="text-xs text-ink-muted">Group admin</span>}
              </span>
              {canManage && !self && (
                <button
                  type="button"
                  onClick={() => remove(person)}
                  disabled={!!busyId}
                  aria-label={`Remove ${person.name}`}
                  className="focus-ring inline-flex h-9 flex-none items-center rounded-tm-sm border border-line-strong px-3 text-sm font-medium text-ink-muted transition-colors hover:border-tone-rose/50 hover:text-tone-rose disabled:cursor-progress disabled:opacity-60"
                >
                  {busyId === person.id ? 'Removing…' : 'Remove'}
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
      setError('Give the group a name.');
      return;
    }
    if (trimmed === detail.conversation.title) {
      onClose();
      return;
    }
    setSaving(true);
    setError('');
    try {
      onChange(await patchConversation(detail.conversation.id, { name: trimmed }, 'Could not rename the group'));
      toast.success('Group renamed');
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not rename the group'));
      setSaving(false);
    }
  };

  return (
    <ChatDialog
      title="Rename group"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={CHAT_SECONDARY_BTN}>
            Cancel
          </button>
          <button type="submit" form={formId} disabled={saving} className={CHAT_PRIMARY_BTN}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={save} noValidate>
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold text-ink">
          Group name
        </label>
        <input
          id={inputId}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={GROUP_NAME_MAX}
          autoComplete="off"
          data-autofocus=""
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
      setError('Pick at least one person.');
      return;
    }
    if (memberIds.length + selected.size > GROUP_MEMBERS_MAX) {
      setError(`A group can have up to ${GROUP_MEMBERS_MAX} people — pick ${GROUP_MEMBERS_MAX - memberIds.length} or fewer.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      onChange(await patchConversation(detail.conversation.id, { addMemberIds: Array.from(selected) }, 'Could not add them'));
      toast.success(selected.size === 1 ? 'Added 1 person' : `Added ${selected.size} people`);
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not add them'));
      setSaving(false);
    }
  };

  return (
    <ChatDialog
      title="Add people"
      description={`To “${detail.conversation.title}”`}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={CHAT_SECONDARY_BTN}>
            Cancel
          </button>
          <button type="button" onClick={add} disabled={saving} className={CHAT_PRIMARY_BTN}>
            {saving ? 'Adding…' : selected.size > 1 ? `Add ${selected.size} people` : 'Add'}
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
        emptyText="Everyone you can add is already here."
      />
    </ChatDialog>
  );
}
