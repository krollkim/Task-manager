'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useToast } from '@/components/ui/ToastProvider';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { Skeleton, SkeletonBlock, SkeletonLine } from '@/components/ui/Skeleton';
import { useNotificationsFeed } from '@/components/live/NotificationsFeed';
import type { NotificationView } from '@/types/social';
import { describeNotification } from '@/components/common/notificationText';
import { useLocale } from '@/i18n/LocaleContext';
import type { Locale } from '@/i18n/locale';
import { formatTimeAgo } from '@/utils/format';

/**
 * formatTimeAgo, minus the "(1)" / "(2)" Chrome's Hebrew Intl.RelativeTimeFormat appends to the one / two
 * forms ("לפני דקה (1)") — the words already say it. Drop the wrapper once format.ts does this itself.
 */
const timeAgo = (iso: string, locale: Locale) => formatTimeAgo(new Date(iso), locale).replace(/\s*\(\d+\)$/, '');

const ICON_BTN =
  'focus-ring w-9 h-9 rounded-tm-sm grid place-items-center flex-none text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors';
const SMALL_BTN =
  'focus-ring touch-hit inline-flex h-8 items-center justify-center gap-1.5 rounded-tm-sm px-3 text-xs font-semibold transition-colors disabled:cursor-progress disabled:opacity-60';

/**
 * Bell + notifications popover (non-modal). Loads on mount and whenever the pulse reports a change; the
 * unread dot comes from the data. An item marks itself read and opens what it's about (describeNotification:
 * the actor's profile, or the team's page for team items); a friend request
 * that still waits gets inline Accept / Decline. Escape → closes, focus back on the bell; a click outside or
 * Tab out of it → closes. Phones: the panel spans the sticky top bar (16px margins); from 768px it hangs
 * under the bell, its end edge on the bell's (so it opens into the page in both directions).
 */
export default function NotificationsButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const { locale, t } = useLocale();
  const n = t.notifications;
  // Shared by every page's top bar (the shell loads it once), so the dot survives navigation
  const feed = useNotificationsFeed();
  const unread = feed.data?.unreadCount ?? 0;
  const items = feed.data?.notifications ?? [];

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  /** Shown as read at once; the server catches up (a failure only means it stays unread next time) */
  const markRead = (target: { ids: string[] } | { all: true }) => {
    const readAt = new Date().toISOString();
    const hits = (n: NotificationView) => !n.readAt && ('all' in target || target.ids.includes(n.id));
    feed.mutate((current) => ({
      notifications: current.notifications.map((n) => (hits(n) ? { ...n, readAt } : n)),
      unreadCount: Math.max(0, current.unreadCount - current.notifications.filter(hits).length),
    }));
    // Fetch again once the server has it either way: a load that started before the POST landed could
    // otherwise bring the old "unread" back (reloading drops that older answer)
    apiFetch('/api/notifications/read', { method: 'POST', body: target }).then(feed.reload, feed.reload);
  };

  const answerRequest = async (item: NotificationView, accept: boolean) => {
    setBusy(item.id);
    try {
      if (accept) {
        await apiFetch(
          `/api/friends/${encodeURIComponent(item.actor.id)}/accept`,
          { method: 'POST' },
          t.people.friendship.acceptFailed
        );
        toast.success(t.people.friendship.nowFriends(item.actor.name));
      } else {
        await apiFetch(
          `/api/friends/${encodeURIComponent(item.actor.id)}`,
          { method: 'DELETE' },
          t.people.friendship.declineFailed
        );
        toast.info(t.people.friendship.declined(item.actor.name));
      }
      feed.mutate((current) => ({
        notifications: current.notifications.map((n) =>
          n.id === item.id ? { ...n, readAt: n.readAt ?? new Date().toISOString(), request: accept ? 'accepted' : 'closed' } : n
        ),
        unreadCount: Math.max(0, current.unreadCount - (item.readAt ? 0 : 1)),
      }));
      feed.reload();
    } catch (error) {
      toast.error(errorMessage(error, t.common.somethingWentWrong));
    } finally {
      setBusy(null);
    }
  };

  let body: React.ReactNode;
  if (feed.loading) {
    // Three rows shaped like a notification (avatar + text + time), in the list's own box
    body = (
      <Skeleton label={n.loading} className="-mx-2 mt-2 flex flex-col gap-0.5">
        {['w-[85%]', 'w-[70%]', 'w-[78%]'].map((width) => (
          <span key={width} className="flex items-start gap-3 px-2 py-2.5">
            <SkeletonBlock className="h-9 w-9 flex-none rounded-full" />
            <span className="min-w-0 flex-1">
              <SkeletonLine lineClassName="h-[1.375em] text-sm" className={`h-3 ${width}`} />
              <SkeletonLine lineClassName="mt-0.5 h-4" className="h-2.5 w-14" />
            </span>
          </span>
        ))}
      </Skeleton>
    );
  } else if (feed.error && !feed.data) {
    body = (
      <div className="flex flex-col items-center gap-2 pt-5 pb-3 text-center">
        <p className="text-sm text-ink-muted">{n.loadFailed}</p>
        <button type="button" onClick={feed.reload} className={`${SMALL_BTN} border border-line-strong text-ink hover:bg-white/[0.04]`}>
          {t.common.tryAgain}
        </button>
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 pt-5 pb-3 text-center">
        <span aria-hidden="true" className="w-10 h-10 rounded-full bg-white/[0.05] grid place-items-center text-ink-faint">
          <Icon name="bell" className="w-[18px] h-[18px]" />
        </span>
        <p className="text-sm text-ink-muted">{n.empty}</p>
      </div>
    );
  } else {
    body = (
      <ul className="-mx-2 mt-2 flex max-h-[min(65vh,440px)] flex-col gap-0.5 overflow-y-auto overscroll-contain">
        {items.map((item) => {
          const isUnread = !item.readAt;
          const { text, href } = describeNotification(item, t);
          return (
            <li key={item.id} className={`rounded-tm-sm ${isUnread ? 'bg-white/[0.045]' : ''}`}>
              <Link
                href={href}
                onClick={() => {
                  if (isUnread) markRead({ ids: [item.id] });
                  setOpen(false);
                }}
                className="focus-ring flex items-start gap-3 rounded-tm-sm px-2 py-2.5 transition-colors hover:bg-white/[0.05]"
              >
                <Avatar user={item.actor} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-snug text-ink-muted">{text}</span>
                  <span className="mt-0.5 block text-xs text-ink-faint">
                    <time dateTime={item.createdAt}>{timeAgo(item.createdAt, locale)}</time>
                    {item.request === 'accepted' && ` · ${n.friendsNow}`}
                    {item.request === 'closed' && ` · ${n.noLongerPending}`}
                  </span>
                </span>
                {isUnread && (
                  <>
                    <span aria-hidden="true" className="mt-1.5 h-2 w-2 flex-none rounded-full bg-tone-pink" />
                    <span className="sr-only">{n.unread}</span>
                  </>
                )}
              </Link>
              {item.type === 'friend_request' && item.request === 'pending' && (
                <div className="flex gap-2 px-2 pb-2.5 ps-[56px]">
                  <button
                    type="button"
                    disabled={busy === item.id}
                    onClick={() => answerRequest(item, true)}
                    aria-label={n.acceptLabel(item.actor.name)}
                    className={`${SMALL_BTN} bg-grad text-white hover:brightness-110`}
                  >
                    <Icon name="user-check" className="h-3.5 w-3.5" />
                    {n.accept}
                  </button>
                  <button
                    type="button"
                    disabled={busy === item.id}
                    onClick={() => answerRequest(item, false)}
                    aria-label={n.declineLabel(item.actor.name)}
                    className={`${SMALL_BTN} border border-line-strong text-ink hover:bg-white/[0.04]`}
                  >
                    {n.decline}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="md:relative"
      onBlur={(e) => {
        // Focus left the bell + panel (Tab out) → close. null = focus went nowhere (e.g. a click on text)
        const next = e.relatedTarget as Node | null;
        if (open && next && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`${ICON_BTN} relative ${open ? 'bg-white/[0.06] text-ink' : ''}`}
        aria-label={n.button(unread)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? 'notifications-panel' : undefined}
        title={n.title}
      >
        <Icon name="bell" className="w-[18px] h-[18px]" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-2 end-[9px] w-[7px] h-[7px] rounded-full bg-tone-pink shadow-[0_0_0_2px_rgb(var(--c-bg))]"
          />
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          id="notifications-panel"
          role="dialog"
          aria-labelledby="notifications-title"
          tabIndex={-1}
          className="absolute z-40 start-4 end-4 top-[calc(100%+6px)] md:start-auto md:end-0 md:top-[calc(100%+8px)] md:w-[360px] p-4 rounded-tm border border-line-strong bg-surface-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)] outline-none motion-safe:animate-[fadeIn_0.15s_ease-out]"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="notifications-title" className="font-display font-semibold text-[15px] text-ink">
              {n.title}
            </h2>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markRead({ all: true })}
                className="focus-ring touch-hit rounded text-xs font-semibold text-tone-lav hover:underline"
              >
                {n.markAllRead}
              </button>
            )}
          </div>
          {body}
        </div>
      )}
    </div>
  );
}
