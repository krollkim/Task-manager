'use client';

import React, { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/services/http';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import { GROUP_MEMBERS_MAX, GROUP_NAME_MAX, type ConversationResponse } from '@/types/chat';
import type { PublicUser } from '@/types/user';
import { useChat, type NewConversationMode } from './ChatContext';
import ChatDialog from './ChatDialog';
import PeoplePicker from './PeoplePicker';
import { useContacts } from './useContacts';
import { CHAT_PRIMARY_BTN, CHAT_SECONDARY_BTN } from './ConversationList';

/**
 * "New message" (pick one person → their DM, an existing one is reused by the server) and "New group"
 * (a name + one or more people). Both open the conversation when the server answers.
 */
export default function NewConversationDialog({ mode, onClose }: { mode: NewConversationMode; onClose: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const { upsertConversation } = useChat();
  const contacts = useContacts(user?.id);
  const t = useT();
  const nameId = useId();
  const nameErrorId = useId();
  const peopleErrorId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  // Opening the conversation is a navigation: the thread places focus, not the dialog's opener
  const returnFocusRef = useRef(true);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [creating, setCreating] = useState(false);
  const [tried, setTried] = useState(false);

  const open = (response: ConversationResponse) => {
    upsertConversation(response.conversation);
    returnFocusRef.current = false;
    onClose();
    router.push(`/chat/${encodeURIComponent(response.conversation.id)}`);
  };

  const startDm = async (person: PublicUser) => {
    setBusyId(person.id);
    setError('');
    try {
      open(
        await apiFetch<ConversationResponse>(
          '/api/chat/conversations',
          { method: 'POST', body: { type: 'dm', userId: person.id } },
          t.chat.start.openFailed
        )
      );
    } catch (err) {
      setError(errorMessage(err, t.chat.start.openFailed));
      setBusyId(null);
    }
  };

  const toggle = (person: PublicUser) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(person.id)) next.delete(person.id);
      else next.add(person.id);
      return next;
    });

  const trimmedName = name.trim();
  const nameError = !trimmedName ? t.chat.newGroup.nameRequired : '';
  // The creator counts toward the limit too
  const peopleError =
    selected.size === 0
      ? t.chat.newGroup.pickOne
      : selected.size + 1 > GROUP_MEMBERS_MAX
      ? t.chat.newGroup.tooMany(GROUP_MEMBERS_MAX)
      : '';

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setTried(true);
    if (nameError) {
      nameRef.current?.focus();
      return;
    }
    if (peopleError) return;
    setCreating(true);
    setError('');
    try {
      open(
        await apiFetch<ConversationResponse>(
          '/api/chat/conversations',
          { method: 'POST', body: { type: 'group', name: trimmedName, memberIds: Array.from(selected) } },
          t.chat.newGroup.failed
        )
      );
    } catch (err) {
      setError(errorMessage(err, t.chat.newGroup.failed));
      setCreating(false);
    }
  };

  const errorBox = error && (
    <p role="alert" className="mb-3 rounded-tm-sm border border-tone-red/30 bg-tone-red/10 px-3 py-2 text-sm text-ink">
      {error}
    </p>
  );

  if (mode === 'dm') {
    return (
      <ChatDialog
        title={t.chat.newDm.title}
        description={t.chat.newDm.description}
        onClose={onClose}
        shouldReturnFocus={() => returnFocusRef.current}
      >
        {errorBox}
        <PeoplePicker
          mode="single"
          autoFocus
          people={contacts.people}
          loading={contacts.loading}
          error={contacts.error}
          onRetry={contacts.retry}
          onPick={startDm}
          busyId={busyId}
        />
      </ChatDialog>
    );
  }

  const formId = `${nameId}-form`;
  return (
    <ChatDialog
      title={t.chat.newGroup.title}
      description={t.chat.newGroup.description}
      onClose={onClose}
      shouldReturnFocus={() => returnFocusRef.current}
      footer={
        <>
          <button type="button" onClick={onClose} className={CHAT_SECONDARY_BTN}>
            {t.common.cancel}
          </button>
          <button type="submit" form={formId} disabled={creating} className={CHAT_PRIMARY_BTN}>
            {creating ? t.chat.newGroup.creating : t.chat.newGroup.create}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={createGroup} noValidate className="flex flex-col gap-4">
        {errorBox}
        <div>
          <label htmlFor={nameId} className="mb-1.5 block text-sm font-semibold text-ink">
            {t.chat.newGroup.name}
          </label>
          <input
            ref={nameRef}
            id={nameId}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={GROUP_NAME_MAX}
            autoComplete="off"
            data-autofocus=""
            // The group's name keeps its own direction once typed; empty, the page's (placeholder on the start side)
            dir={name ? 'auto' : undefined}
            aria-invalid={tried && !!nameError}
            aria-describedby={tried && nameError ? nameErrorId : undefined}
            placeholder={t.chat.newGroup.namePlaceholder}
            className="focus-ring h-11 w-full rounded-tm-sm border border-line-strong bg-white/[0.04] px-3.5 text-base text-ink placeholder:text-ink-faint aria-[invalid=true]:border-tone-red/70 sm:text-sm"
          />
          {tried && nameError && (
            <p id={nameErrorId} className="mt-1.5 text-sm text-tone-rose">
              {nameError}
            </p>
          )}
        </div>

        <fieldset aria-describedby={tried && peopleError ? peopleErrorId : undefined}>
          <legend className="mb-1.5 flex w-full items-center justify-between text-sm font-semibold text-ink">
            {t.chat.newGroup.people}
            {selected.size > 0 && <span className="text-xs font-medium text-ink-muted">{t.chat.newGroup.selected(selected.size)}</span>}
          </legend>
          {tried && peopleError && (
            <p id={peopleErrorId} className="mb-2 text-sm text-tone-rose">
              {peopleError}
            </p>
          )}
          <PeoplePicker
            mode="multi"
            people={contacts.people}
            loading={contacts.loading}
            error={contacts.error}
            onRetry={contacts.retry}
            selected={selected}
            onToggle={toggle}
          />
        </fieldset>
      </form>
    </ChatDialog>
  );
}
