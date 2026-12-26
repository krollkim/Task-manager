'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import { Icon } from '@/components/ui/Icon';
import { errorMessage } from '@/utils/error';
import { useLocale } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import type { Locale } from '@/i18n/locale';
import type { ConversationSummary } from '@/types/chat';
import { useChat } from './ChatContext';
import ConversationAvatar from './ConversationAvatar';
import { fullDateTime, matchesFilter, previewText, relativeTime, unreadBadge } from './chatFormat';

export const CHAT_PRIMARY_BTN =
  'focus-ring inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-tm-sm bg-grad px-3 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-[1.08] disabled:cursor-progress disabled:opacity-70 motion-reduce:transition-none';
export const CHAT_SECONDARY_BTN =
  'focus-ring inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-tm-sm border border-line-strong px-3 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-progress disabled:opacity-70 motion-reduce:transition-none';

/** Re-render once a minute so "5m ago" keeps moving while the page stays open */
function useNow(periodMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), periodMs);
    return () => window.clearInterval(id);
  }, [periodMs]);
  return now;
}

/** What a screen reader hears for a row: title, unread count, last message, time */
export function rowLabel(conversation: ConversationSummary, preview: string, when: string, t: Messages) {
  return [
    conversation.title,
    conversation.unreadCount > 0 ? t.chat.list.unreadMessages(conversation.unreadCount) : null,
    preview,
    when,
  ]
    .filter(Boolean)
    .join(', ');
}

function ConversationRow({
  conversation,
  active,
  myId,
  now,
  t,
  locale,
}: {
  conversation: ConversationSummary;
  active: boolean;
  myId: string | undefined;
  now: number;
  t: Messages;
  locale: Locale;
}) {
  const unread = conversation.unreadCount > 0;
  const preview = previewText(conversation, myId, t);
  const at = conversation.lastMessage?.createdAt ?? conversation.activityAt;
  const when = at ? relativeTime(at, t, locale, now) : '';

  return (
    <li>
      <Link
        href={`/chat/${encodeURIComponent(conversation.id)}`}
        aria-current={active ? 'page' : undefined}
        aria-label={rowLabel(conversation, preview, when, t)}
        className={`focus-ring group flex items-center gap-3 rounded-tm px-2.5 py-2.5 transition-colors motion-reduce:transition-none ${
          active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
        }`}
      >
        <ConversationAvatar conversation={conversation} size={44} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span
              dir="auto"
              className={`min-w-0 flex-1 truncate text-[15px] ltr:text-left rtl:text-right ${unread ? 'font-bold text-ink' : 'font-semibold text-ink'}`}
            >
              {conversation.title}
            </span>
            {when && (
              <time
                dateTime={at}
                title={fullDateTime(at, locale)}
                className={`flex-none text-xs ${unread ? 'font-semibold text-tone-blue' : 'text-ink-faint'}`}
              >
                {when}
              </time>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span
              dir="auto"
              className={`min-w-0 flex-1 truncate text-sm ltr:text-left rtl:text-right ${unread ? 'font-semibold text-ink' : 'text-ink-muted'} ${
                conversation.lastMessage ? '' : 'italic'
              }`}
            >
              {preview}
            </span>
            {unread && (
              <span className="grid h-5 min-w-5 flex-none place-items-center rounded-full bg-grad px-1.5 text-xs font-bold leading-none text-white">
                {unreadBadge(conversation.unreadCount)}
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-1 px-2.5">
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} aria-hidden="true" className="flex items-center gap-3 py-2.5">
          <span className="h-11 w-11 flex-none rounded-full bg-surface-3 motion-safe:animate-pulse" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-4 w-2/5 rounded bg-surface-3 motion-safe:animate-pulse" />
            <span className="h-3.5 w-4/5 rounded bg-surface-2 motion-safe:animate-pulse" />
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * The conversation list: title + "New message" / "New group", a filter box, one row per conversation
 * (newest activity first) with avatar, title, last message ("You: …" for yours), time and unread badge.
 * The data comes from the layout (refetched on the pulse), so it survives moving between threads.
 */
export default function ConversationList() {
  const { user } = useAuth();
  const { t, locale } = useLocale();
  const { list, activeId, openNew } = useChat();
  const [query, setQuery] = useState('');
  const filterId = useId();
  const now = useNow();

  const conversations = useMemo(() => list.data?.conversations ?? [], [list.data]);
  const shown = useMemo(() => conversations.filter((c) => matchesFilter(c, query)), [conversations, query]);
  const unreadTotal = conversations.filter((c) => c.unreadCount > 0).length;
  const empty = !list.loading && !!list.data && conversations.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-3 lg:px-4 lg:pb-3 lg:pt-4">
        <h1 className="font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-ink md:text-[28px] lg:text-2xl">
          {t.shell.nav.chat}
          {unreadTotal > 0 && <span className="sr-only"> — {t.chat.list.unreadConversations(unreadTotal)}</span>}
        </h1>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => openNew('dm')} className={CHAT_PRIMARY_BTN}>
            <Icon name="pencil" className="h-4 w-4" />
            {t.chat.newMessage}
          </button>
          <button type="button" onClick={() => openNew('group')} className={CHAT_SECONDARY_BTN}>
            <Icon name="users" className="h-4 w-4" />
            {t.chat.newGroup.title}
          </button>
        </div>
      </div>

      {!empty && (
        <div className="pb-2 lg:px-4">
          <label
            htmlFor={filterId}
            className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-white/[0.04] px-3.5 text-ink-faint transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25"
          >
            <Icon name="search" className="h-[18px] w-[18px]" />
            <span className="sr-only">{t.chat.list.filter}</span>
            <input
              id={filterId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.chat.list.search}
              autoComplete="off"
              className="h-full min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-faint md:text-sm"
            />
          </label>
        </div>
      )}

      <div className="min-h-0 flex-1 lg:overflow-y-auto lg:px-1.5 lg:pb-3">
        {list.loading ? (
          <ListSkeleton label={t.chat.list.loading} />
        ) : !list.data ? (
          <div role="alert" className="mx-1 rounded-tm border border-tone-red/30 bg-tone-red/10 p-4 text-sm text-ink">
            <p>{errorMessage(list.error, t.chat.list.loadFailed)}</p>
            <button type="button" onClick={list.reload} className={`${CHAT_SECONDARY_BTN} mt-3`}>
              {t.common.tryAgain}
            </button>
          </div>
        ) : empty ? (
          <div className="mx-1 mt-2 rounded-tm-lg border border-dashed border-line-strong px-5 py-10 text-center">
            <span
              aria-hidden="true"
              className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-faint"
            >
              <Icon name="chat" className="h-5 w-5" />
            </span>
            <p className="mb-1 text-[15px] font-semibold text-ink">{t.chat.list.emptyTitle}</p>
            <p className="mx-auto max-w-[32ch] text-sm text-ink-muted">{t.chat.list.emptyBody}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openNew('dm')} className={CHAT_PRIMARY_BTN}>
                {t.chat.newMessage}
              </button>
              <button type="button" onClick={() => openNew('group')} className={CHAT_SECONDARY_BTN}>
                {t.chat.newGroup.title}
              </button>
            </div>
          </div>
        ) : shown.length === 0 ? (
          <p role="status" className="px-3 py-6 text-center text-sm text-ink-muted">
            {t.chat.list.noMatch(query.trim())}
          </p>
        ) : (
          <ul aria-label={t.chat.conversations} data-chat-list="" className="-mx-2.5 flex flex-col gap-0.5 lg:mx-0">
            {shown.map((conversation) => (
              <ConversationRow
                key={conversation.id}
                conversation={conversation}
                active={conversation.id === activeId}
                myId={user?.id}
                now={now}
                t={t}
                locale={locale}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
