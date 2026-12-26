'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, apiFetch } from '@/services/http';
import { useAuth } from '@/hooks/useAuth';
import { useMediaQuery } from '@/hooks/useBrowser';
import { refreshChatUnread } from '@/hooks/useChatUnread';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useLiveResource } from '@/components/people/useLiveResource';
import { errorMessage } from '@/utils/error';
import { useLocale, useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import type {
  ChatMessageView,
  ConversationDetailResponse,
  ConversationSummary,
  ConvertMessageRequest,
  ConvertMessageResponse,
} from '@/types/chat';
import type { PublicUser } from '@/types/user';
import { useChat } from './ChatContext';
import ConversationAvatar from './ConversationAvatar';
import { Composer, type ComposerHandle } from './Composer';
import { MessageList, type ConvertTarget } from './MessageList';
import { ThreadMenu, type ThreadMenuItem } from './ThreadMenu';
import { AddPeopleDialog, MembersDialog, RenameDialog } from './GroupDialogs';
import { groupMessages, lastServerId, type ThreadMessage } from './chatFormat';
import { useThreadMessages } from './useThreadMessages';
import { CHAT_SECONDARY_BTN } from './ConversationList';

/** Within this distance from the end counts as "at the bottom" (new messages keep it stuck there) */
const BOTTOM_SLACK = 72;
/** Within this distance from the top, older messages load */
const TOP_SLACK = 48;

const BACK_LINK =
  'focus-ring grid h-10 w-10 flex-none place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink lg:hidden';

type Dialog = 'members' | 'rename' | 'add' | null;

function subtitleOf(conversation: ConversationSummary, t: Messages): string {
  if (conversation.type === 'team') return t.chat.thread.subtitleTeam(conversation.memberCount);
  if (conversation.type === 'group') return t.chat.thread.subtitleGroup(conversation.memberCount);
  return t.chat.thread.subtitleDm;
}

/** Missing, not mine, or I was removed — the same screen (the server answers 404 for all of them) */
function GoneState() {
  const t = useT();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-faint">
        <Icon name="chat" className="h-5 w-5" />
      </span>
      <h2 className="font-display text-xl font-bold text-ink">{t.chat.thread.goneTitle}</h2>
      <p className="max-w-[40ch] text-sm text-ink-muted">{t.chat.thread.goneBody}</p>
      <Link href="/chat" className={`${CHAT_SECONDARY_BTN} mt-1`}>
        {t.chat.backToChat}
      </Link>
    </div>
  );
}

/**
 * One conversation (/chat/<id>): header (back on small screens, title, member count, ⋮ menu), messages
 * (grouped by day and sender, older ones load at the top keeping your place, stuck to the bottom while you
 * are there — otherwise a "New messages" button), the composer, and a polite live region that reads out
 * messages arriving while it's open (never the history).
 */
export default function ChatThread({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { user } = useAuth();
  const { t, locale } = useLocale();
  const { list, patchConversation, removeConversation } = useChat();
  const finePointer = useMediaQuery('(pointer: fine)');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [leaving, setLeaving] = useState(false);

  const detail = useLiveResource<ConversationDetailResponse>(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}`,
    t.chat.thread.loadFailed
  );
  const fromList = list.data?.conversations.find((c) => c.id === conversationId) ?? null;
  // The list row shows the header at once; the detail (members, admins) replaces it when it arrives
  const conversation = detail.data?.conversation ?? fromList;
  const detailGone = detail.error instanceof ApiError && detail.error.status === 404;

  const me = useMemo<PublicUser | null>(
    () =>
      user
        ? { id: user.id, name: user.name, avatar: user.avatar ?? null, avatarColor: user.avatarColor ?? null, bio: null }
        : null,
    [user]
  );

  const onSent = useCallback(
    (message: ChatMessageView) =>
      patchConversation(conversationId, (c) => ({
        ...c,
        lastMessage: { text: message.text, senderId: message.sender.id, senderName: message.sender.name, createdAt: message.createdAt },
        activityAt: message.createdAt,
      })),
    [conversationId, patchConversation]
  );
  // Called only after the server confirmed the mark-read
  const onRead = useCallback(
    (unreadCount: number) => {
      patchConversation(conversationId, (c) => ({ ...c, unreadCount }));
      // The sidebar / bottom-nav Chat badge is a separate shared store: update it now, not at the next pulse
      refreshChatUnread();
    },
    [conversationId, patchConversation]
  );
  const thread = useThreadMessages(conversationId, me, { onSent, onRead });
  const { messages } = thread;

  // ---- Scrolling ----
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<ComposerHandle>(null);
  const atBottomRef = useRef(true);
  const forceBottomRef = useRef(false);
  // Before an older page is added: where we were, so the same messages stay under the reader
  const anchorRef = useRef<{ height: number; top: number; firstId: string | null } | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  // Newest message id that was on screen while at the bottom — what came after it from others is "new"
  const [seenUpTo, setSeenUpTo] = useState<string | null>(null);

  const sections = useMemo(() => groupMessages(messages, user?.id, t, locale), [messages, user?.id, t, locale]);
  const lastId = lastServerId(messages);
  const firstId = messages[0]?.id ?? null;

  const unseen = useMemo(() => {
    if (seenUpTo === null) return 0;
    const index = messages.findIndex((m) => m.id === seenUpTo);
    if (index < 0) return 0;
    return messages.slice(index + 1).filter((m) => !m.local && m.sender.id !== user?.id).length;
  }, [messages, seenUpTo, user?.id]);

  const requestOlder = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !thread.hasMore || thread.loadingOlder) return;
    anchorRef.current = { height: el.scrollHeight, top: el.scrollTop, firstId };
    thread.loadOlder();
  }, [thread, firstId]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK;
    atBottomRef.current = bottom;
    if (bottom !== atBottom) setAtBottom(bottom);
    if ((bottom || seenUpTo === null) && lastId && lastId !== seenUpTo) setSeenUpTo(lastId);
    if (el.scrollTop <= TOP_SLACK && thread.hasMore && !thread.loadingOlder && !thread.olderError) requestOlder();
  };

  // After every change to the messages: keep the reader's place when an older page came in on top,
  // otherwise follow the newest message if they were at the bottom (or just sent one)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const anchor = anchorRef.current;
    if (anchor && anchor.firstId !== firstId) {
      el.scrollTop = el.scrollHeight - anchor.height + anchor.top;
      anchorRef.current = null;
      return;
    }
    if (forceBottomRef.current || atBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      forceBottomRef.current = false;
    }
  }, [messages, firstId]);

  // The area shrinks when the composer grows (or the phone keyboard opens): stay at the bottom if there
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (atBottomRef.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keyboard / mouse: straight into the composer once it's usable — unless focus is somewhere else on
  // purpose (only from the page itself or the conversation row that opened it). Touch: never — it would
  // pop the keyboard over the thread.
  useEffect(() => {
    if (!finePointer || thread.loading) return;
    const active = document.activeElement;
    if (!active || active === document.body || active.closest('[data-chat-list]')) composerRef.current?.focus();
  }, [finePointer, thread.loading]);

  const jumpToNewest = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const send = (text: string) => {
    forceBottomRef.current = true;
    thread.send(text);
  };

  // ---- Message actions ----
  // One request per message + target at a time (a double click doesn't make two tasks)
  const convertingRef = useRef(new Set<string>());
  const convert = useCallback(
    async (message: ThreadMessage, to: ConvertTarget) => {
      const key = `${message.id}:${to}`;
      if (convertingRef.current.has(key)) return;
      convertingRef.current.add(key);
      const fallback = to === 'task' ? t.chat.message.taskFailed : t.chat.message.noteFailed;
      try {
        // tz: the "— from Dana, <date>" line in the new item uses the reader's day
        const body: ConvertMessageRequest = { to, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
        await apiFetch<ConvertMessageResponse>(
          `/api/chat/messages/${encodeURIComponent(message.id)}/convert`,
          { method: 'POST', body },
          fallback
        );
        toast.success(to === 'task' ? t.chat.message.taskCreated : t.chat.message.noteSaved);
      } catch (error) {
        toast.error(errorMessage(error, fallback));
      } finally {
        convertingRef.current.delete(key);
      }
    },
    [toast, t]
  );
  const copy = useCallback(
    async (message: ThreadMessage) => {
      try {
        await navigator.clipboard.writeText(message.text);
        toast.success(t.chat.message.copied);
      } catch {
        toast.error(t.chat.message.copyFailed);
      }
    },
    [toast, t]
  );

  // ---- Group actions ----
  const applyDetail = (next: ConversationDetailResponse) => {
    detail.mutate(() => next);
    patchConversation(conversationId, (c) => ({ ...c, ...next.conversation, unreadCount: c.unreadCount, lastMessage: c.lastMessage }));
  };

  const leave = async () => {
    if (!conversation || leaving) return;
    const ok = await confirm({
      title: t.chat.leave.title(conversation.title),
      message: t.chat.leave.message,
      confirmLabel: t.chat.leave.confirm,
      danger: true,
    });
    if (!ok) return;
    setLeaving(true);
    try {
      await apiFetch(`/api/chat/conversations/${encodeURIComponent(conversationId)}/leave`, { method: 'POST' }, t.chat.leave.failed);
      removeConversation(conversationId);
      toast.success(t.chat.leave.done(conversation.title));
      router.replace('/chat');
    } catch (error) {
      toast.error(errorMessage(error, t.chat.leave.failed));
      setLeaving(false);
    }
  };

  const menuItems: ThreadMenuItem[] = [];
  if (conversation?.type === 'dm' && conversation.people[0]) {
    menuItems.push({ kind: 'link', id: 'profile', label: t.chat.viewProfile, icon: 'user', href: `/u/${encodeURIComponent(conversation.people[0].id)}` });
  }
  if (conversation && conversation.type !== 'dm' && detail.data) {
    menuItems.push({ kind: 'action', id: 'members', label: t.chat.menu.members, icon: 'users', run: () => setDialog('members') });
  }
  if (conversation?.type === 'group' && conversation.canManage && detail.data) {
    menuItems.push({ kind: 'action', id: 'add', label: t.chat.menu.addPeople, icon: 'user-plus', run: () => setDialog('add') });
    menuItems.push({ kind: 'action', id: 'rename', label: t.chat.menu.rename, icon: 'pencil', run: () => setDialog('rename') });
  }
  if (conversation?.type === 'team' && conversation.teamId) {
    menuItems.push({ kind: 'link', id: 'space', label: t.chat.menu.openSpace, icon: 'spaces', href: `/spaces/${encodeURIComponent(conversation.teamId)}` });
  }
  if (conversation?.type === 'group') {
    menuItems.push({ kind: 'action', id: 'leave', label: t.chat.menu.leave, icon: 'logout', danger: true, run: leave });
  }

  const gone = detailGone || thread.gone;
  const dmPerson = conversation?.type === 'dm' ? conversation.people[0] : null;
  const showIntro = !thread.loading && !thread.loadError && !thread.hasMore;

  // Phones: a fixed screen between the top edge and the bottom navigation (the app's top bar is hidden).
  // Tablets: a card filling the frame under the top bar. From 1024px: the right column of the chat panel.
  const frame =
    'fixed inset-x-0 top-0 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom,0px))] z-[25] flex flex-col bg-canvas md:static md:inset-auto md:z-auto md:h-full md:min-h-0 md:flex-1 md:rounded-tm-lg md:border md:border-line md:bg-surface/50 lg:rounded-none lg:border-0 lg:bg-transparent';

  if (gone) {
    return (
      <div className={frame}>
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5 lg:hidden">
          <Link href="/chat" aria-label={t.chat.thread.back} className={BACK_LINK}>
            <Icon name="chevron-left" className="h-5 w-5 rtl:-scale-x-100" />
          </Link>
        </div>
        <GoneState />
      </div>
    );
  }

  return (
    <div className={frame}>
      <header className="flex items-center gap-2.5 border-b border-line px-2 py-2 md:px-4 md:py-3">
        <Link href="/chat" aria-label={t.chat.thread.back} className={BACK_LINK}>
          <Icon name="chevron-left" className="h-5 w-5 rtl:-scale-x-100" />
        </Link>
        {conversation ? (
          <>
            <ConversationAvatar conversation={conversation} size={40} />
            <div className="min-w-0 flex-1">
              <h2 dir="auto" className="truncate font-display text-[17px] font-bold leading-tight text-ink ltr:text-left rtl:text-right">
                {dmPerson ? (
                  <Link href={`/u/${encodeURIComponent(dmPerson.id)}`} className="focus-ring rounded-sm hover:underline">
                    {conversation.title}
                  </Link>
                ) : (
                  conversation.title
                )}
              </h2>
              <p className="mt-0.5 truncate text-xs text-ink-muted">{subtitleOf(conversation, t)}</p>
            </div>
            <ThreadMenu label={t.chat.thread.options} items={menuItems} />
          </>
        ) : detail.loading ? (
          <div className="flex flex-1 items-center gap-2.5" aria-hidden="true">
            <span className="h-10 w-10 rounded-full bg-surface-3 motion-safe:animate-pulse" />
            <span className="h-4 w-40 rounded bg-surface-3 motion-safe:animate-pulse" />
          </div>
        ) : (
          <p className="flex-1 text-sm text-ink-muted">{errorMessage(detail.error, t.chat.thread.loadFailed)}</p>
        )}
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          // Focusable so the history can be scrolled with the keyboard
          tabIndex={0}
          role="region"
          aria-label={conversation ? t.chat.thread.messagesWith(conversation.title) : t.chat.thread.messages}
          aria-busy={thread.loading || undefined}
          data-chat-scroll=""
          className="focus-ring min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 md:px-5"
        >
          {thread.loading ? (
            // Shaped like the thread (theirs on the start side with an avatar, mine on the end side) so nothing jumps
            // when the messages arrive; one status for assistive tech, the region above stays aria-busy
            <Skeleton label={t.chat.thread.loadingMessages} className="flex flex-col gap-3 py-4">
              {([['w-2/5', 'start'], ['w-1/2', 'end'], ['w-1/3', 'start'], ['w-3/5', 'end']] as const).map(([w, side]) => (
                <span key={w + side} className={`flex items-end gap-2 ${side === 'end' ? 'justify-end' : ''}`}>
                  {side === 'start' && <SkeletonBlock className="h-7 w-7 flex-none rounded-full" />}
                  <SkeletonBlock className={`h-10 ${w} rounded-2xl`} />
                </span>
              ))}
            </Skeleton>
          ) : thread.loadError ? (
            <div role="alert" className="mx-auto mt-8 max-w-sm rounded-tm border border-tone-red/30 bg-tone-red/10 p-4 text-sm text-ink">
              <p>{errorMessage(thread.loadError, t.chat.thread.messagesFailed)}</p>
              <button type="button" onClick={thread.reload} className={`${CHAT_SECONDARY_BTN} mt-3`}>
                {t.common.tryAgain}
              </button>
            </div>
          ) : (
            <>
              {thread.hasMore && (
                <div className="flex justify-center pt-3">
                  {thread.olderError ? (
                    <p role="alert" className="flex flex-wrap items-center justify-center gap-2 text-xs text-tone-rose">
                      {thread.olderError}
                      <button type="button" onClick={requestOlder} className="focus-ring touch-hit rounded-sm font-semibold text-ink underline">
                        {t.common.tryAgain}
                      </button>
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={requestOlder}
                      disabled={thread.loadingOlder}
                      className="focus-ring inline-flex h-8 items-center gap-2 rounded-full border border-line px-3 text-xs font-semibold text-ink-muted transition-colors hover:text-ink disabled:cursor-progress"
                    >
                      {thread.loadingOlder ? t.chat.thread.loadingOlder : t.chat.thread.loadOlder}
                    </button>
                  )}
                </div>
              )}
              {showIntro && conversation && (
                <div className="flex flex-col items-center gap-2 px-4 pb-2 pt-8 text-center">
                  <ConversationAvatar conversation={conversation} size={56} />
                  <p dir="auto" className="font-display text-base font-bold text-ink">
                    {conversation.title}
                  </p>
                  <p className="max-w-[38ch] text-sm text-ink-muted">
                    {messages.length === 0
                      ? t.chat.thread.sayHello
                      : conversation.type === 'dm'
                      ? t.chat.thread.beginningDm(conversation.title)
                      : t.chat.thread.beginningGroup(conversation.title)}
                  </p>
                </div>
              )}
              <MessageList
                sections={sections}
                onRetry={thread.retry}
                onDiscard={thread.discard}
                onConvert={convert}
                onCopy={copy}
              />
            </>
          )}
        </div>

        {!atBottom && unseen > 0 && (
          <button
            type="button"
            onClick={jumpToNewest}
            className="focus-ring absolute bottom-3 left-1/2 inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-grad px-4 text-sm font-semibold text-white shadow-[0_12px_28px_-10px_rgba(0,0,0,0.7)]" // i18n-ok: left-1/2 + -translate-x-1/2 centres it, the same in both directions
          >
            {t.chat.thread.newMessages(unseen)}
            <span aria-hidden="true">↓</span>
          </button>
        )}
      </div>

      <Composer
        ref={composerRef}
        label={conversation ? t.chat.composer.label(conversation.title) : t.chat.composer.labelPlain}
        onSend={send}
        disabled={thread.loading || !!thread.loadError || !me}
      />

      {/* Messages that arrive while the thread is open — not the history, not your own */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {thread.announcement}
      </div>

      {dialog === 'members' && detail.data && (
        <MembersDialog
          detail={detail.data}
          onClose={() => setDialog(null)}
          onChange={applyDetail}
          onAddPeople={detail.data.conversation.canManage && detail.data.conversation.type === 'group' ? () => setDialog('add') : undefined}
        />
      )}
      {dialog === 'rename' && detail.data && <RenameDialog detail={detail.data} onClose={() => setDialog(null)} onChange={applyDetail} />}
      {dialog === 'add' && detail.data && <AddPeopleDialog detail={detail.data} onClose={() => setDialog(null)} onChange={applyDetail} />}
    </div>
  );
}

