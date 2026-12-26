'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AUTH_UNAUTHORIZED_EVENT, ApiError, apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import type { ChatMessageView, MessagesResponse } from '@/types/chat';
import type { PublicUser } from '@/types/user';
import { useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import {
  firstServerId,
  lastServerId,
  mergeMessages,
  newClientId,
  oneLine,
  type ThreadMessage,
} from './chatFormat';

/** An open thread asks for newer messages this often while the tab is visible (CLAUDE.md wave 3) */
export const THREAD_POLL_MS = 3_000;
export const PAGE_SIZE = 50;

export interface ThreadCallbacks {
  /** The server confirmed one of my messages (the list's preview moves to it) */
  onSent?: (message: ChatMessageView) => void;
  /** The conversation was marked read (the list's badge goes to this number, normally 0) */
  onRead?: (unreadCount: number) => void;
}

export interface ThreadState {
  messages: ThreadMessage[];
  /** First page not here yet */
  loading: boolean;
  /** First page failed (nothing to show) — or a poll was refused (403) and the thread stopped */
  loadError: unknown;
  /** The conversation is gone or I'm no longer in it (a poll answered 404) */
  gone: boolean;
  /** Older messages exist on the server */
  hasMore: boolean;
  loadingOlder: boolean;
  olderError: string | null;
  /** Screen-reader text for the latest messages that came in while the thread was open */
  announcement: string;
  reload: () => void;
  loadOlder: () => void;
  send: (text: string) => void;
  retry: (localId: string) => void;
  discard: (localId: string) => void;
}

const SNIPPET = 140;
const clip = (text: string) => {
  const line = oneLine(text);
  return line.length > SNIPPET ? `${line.slice(0, SNIPPET)}…` : line;
};

/** "Dana: hi" — or "3 new messages. Latest from Dana: hi" */
export function announce(fresh: ChatMessageView[], t: Messages): string {
  const last = fresh[fresh.length - 1];
  if (!last) return '';
  const line = `${last.sender.name}: ${clip(last.text)}`;
  return fresh.length === 1 ? line : t.chat.thread.announceMany(fresh.length, line);
}

/**
 * The live region only speaks when its text changes, so a second "Ron: ok" right after the first would be
 * silent. A repeat gets a trailing no-break space (and the next repeat loses it again): a real change for
 * the DOM, nothing a screen reader voices — the same trick as GOV.UK's accessible-autocomplete status.
 */
export const REPEAT_MARK = '\u00A0';
export const nextAnnouncement = (previous: string, text: string) => (previous === text ? text + REPEAT_MARK : text);

/** The `{ error }` / `{ message }` text of a refused poll (same order as apiFetch), else the fallback; never throws */
async function refusalMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown; message?: unknown } | null;
    const text = [body?.error, body?.message].find((m): m is string => typeof m === 'string' && m !== '');
    return text ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Messages of one conversation (the thread is keyed by conversation id, so a new id = a new hook):
 *
 * - the newest page on open; "load older" pages with `?before=<oldest id>`
 * - while the tab is visible: `?after=<newest id>` every 3 s — one request at a time, none while hidden
 *   (becoming visible asks at once), answers that arrive after the thread closed / the tab hid are dropped.
 *   Raw fetch (a network / 5xx error just waits for the next period), but unlike the pulse the poll stops
 *   for good when the server says no: 401 → the app's session-expiry flow (toast + /login — someone is
 *   looking at this thread), 403 → the server's reason in place of the thread, 404 → "gone"
 * - sending is optimistic: the message shows at once with a clientId, the POST answer (or a poll that
 *   brings it first) replaces it; a failure keeps it as "failed" with Retry / Discard
 * - marks the conversation read on open and whenever new messages from others arrive while visible
 *   (opened in a hidden tab → when the tab becomes visible)
 *
 * The thread lives in a ref (the poll loop reads the newest cursor from it) mirrored into state.
 */
export function useThreadMessages(
  conversationId: string,
  me: PublicUser | null,
  callbacks: ThreadCallbacks = {}
): ThreadState {
  const listRef = useRef<ThreadMessage[]>([]);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [first, setFirst] = useState<{ attempt: number; error: unknown } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [gone, setGone] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const callbacksRef = useRef(callbacks);
  // The dictionary, read by the poll loop and the request callbacks (a language switch doesn't restart them)
  const t = useT();
  const tRef = useRef(t);
  useEffect(() => {
    callbacksRef.current = callbacks;
    tRef.current = t;
  });
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  // Set while this conversation's effect is alive; send / older answers after that are dropped
  const aliveRef = useRef(false);
  const olderInFlightRef = useRef(false);

  const base = `/api/chat/conversations/${encodeURIComponent(conversationId)}`;

  const commit = useCallback((next: ThreadMessage[]) => {
    listRef.current = next;
    setMessages(next);
  }, []);

  useEffect(() => {
    let stopped = false;
    let loaded = false;
    let timer: number | undefined;
    let inFlight: AbortController | null = null;
    // Mark-read: one request at a time; a request asked for meanwhile runs once the current one ends
    let readInFlight = false;
    let readAgain = false;
    let readPending = false;

    aliveRef.current = true;
    listRef.current = [];
    const visible = () => document.visibilityState === 'visible';

    const markRead = () => {
      if (stopped) return;
      if (!visible()) {
        readPending = true; // opened / updated in a hidden tab → mark once it's seen
        return;
      }
      readPending = false;
      if (readInFlight) {
        readAgain = true;
        return;
      }
      readInFlight = true;
      apiFetch<{ unreadCount: number }>(`${base}/read`, { method: 'POST' }, tRef.current.chat.thread.markReadFailed)
        .then(
          (body) => {
            if (!stopped) callbacksRef.current.onRead?.(typeof body?.unreadCount === 'number' ? body.unreadCount : 0);
          },
          () => {} // the badge stays until the next successful mark — nothing to tell the user
        )
        .finally(() => {
          readInFlight = false;
          if (readAgain && !stopped) {
            readAgain = false;
            markRead();
          }
        });
    };

    const schedule = () => {
      window.clearTimeout(timer);
      if (!stopped && loaded && visible()) timer = window.setTimeout(poll, THREAD_POLL_MS);
    };

    async function poll() {
      window.clearTimeout(timer);
      if (stopped || !loaded || !visible() || inFlight) return;
      const mine = new AbortController();
      inFlight = mine;
      const after = lastServerId(listRef.current);
      const url = `${base}/messages?${after ? `after=${encodeURIComponent(after)}&` : ''}limit=${PAGE_SIZE}`;
      try {
        const response = await fetch(url, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          signal: mine.signal,
        });
        if (inFlight !== mine || stopped) return; // closed, hidden or replaced meanwhile → stale
        if (response.status === 404) {
          stopped = true;
          setGone(true);
          return;
        }
        if (response.status === 401) {
          // The session expired: asking every 3 s would go on forever with no word to the user. Stop and
          // raise the same signal apiFetch does (AuthContext → "Your session expired" toast + /login)
          stopped = true;
          window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
          return;
        }
        if (response.status === 403) {
          const reason = await refusalMessage(response, tRef.current.chat.thread.forbidden);
          if (inFlight !== mine || stopped) return;
          // Not allowed to read it any more: stop, and show the server's reason where the thread was —
          // the first-page error state (message + Try again), the closest one that can carry a message
          stopped = true;
          setFirst({ attempt, error: new ApiError(reason, 403) });
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as MessagesResponse;
        if (inFlight !== mine || stopped) return;
        const known = new Set(listRef.current.map((m) => m.id));
        const fresh = (body?.messages ?? []).filter((m) => !known.has(m.id));
        if (fresh.length > 0) {
          commit(mergeMessages(listRef.current, fresh));
          const myId = meRef.current?.id;
          const fromOthers = fresh.filter((m) => m.sender.id !== myId);
          if (fromOthers.length > 0) {
            const text = announce(fromOthers, tRef.current);
            setAnnouncement((previous) => nextAnnouncement(previous, text));
            markRead();
          }
        }
      } catch {
        if (mine.signal.aborted) return; // whoever aborted decides what happens next
        // Network / server error: keep what's on screen, try again next period
      }
      if (inFlight === mine) {
        inFlight = null;
        schedule();
      }
    }

    const handleVisibility = () => {
      if (visible()) {
        if (readPending) markRead();
        poll();
        return;
      }
      window.clearTimeout(timer);
      inFlight?.abort();
      inFlight = null;
    };

    apiFetch<MessagesResponse>(`${base}/messages?limit=${PAGE_SIZE}`, {}, tRef.current.chat.thread.messagesFailed).then(
      (body) => {
        if (stopped) return;
        loaded = true;
        commit(mergeMessages([], body?.messages ?? []));
        setHasMore(!!body?.hasMore);
        setFirst({ attempt, error: null });
        markRead();
        schedule();
      },
      (error: unknown) => {
        if (stopped) return;
        if (error instanceof ApiError && error.status === 404) setGone(true);
        setFirst({ attempt, error });
      }
    );

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stopped = true;
      aliveRef.current = false;
      window.clearTimeout(timer);
      inFlight?.abort();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [base, attempt, commit]);

  const post = useCallback(
    (message: ThreadMessage) => {
      apiFetch<{ message: ChatMessageView }>(
        `${base}/messages`,
        { method: 'POST', body: { text: message.text, clientId: message.clientId } },
        tRef.current.chat.thread.sendFailed
      ).then(
        (body) => {
          if (!aliveRef.current || !body?.message) return;
          // The server may not echo clientId — it's ours, so attach it before merging
          const confirmed = { ...body.message, clientId: body.message.clientId ?? message.clientId };
          commit(mergeMessages(listRef.current, [confirmed]));
          callbacksRef.current.onSent?.(confirmed);
        },
        (error: unknown) => {
          if (!aliveRef.current) return;
          commit(
            listRef.current.map((m) =>
              m.id === message.id ? { ...m, local: 'failed', sendError: errorMessage(error, tRef.current.chat.thread.notSent) } : m
            )
          );
        }
      );
    },
    [base, commit]
  );

  const send = useCallback(
    (text: string) => {
      const sender = meRef.current;
      if (!sender) return;
      const clientId = newClientId();
      const message: ThreadMessage = {
        id: `local:${clientId}`,
        conversationId,
        sender,
        text,
        createdAt: new Date().toISOString(),
        clientId,
        local: 'sending',
      };
      commit([...listRef.current, message]);
      post(message);
    },
    [conversationId, commit, post]
  );

  const retry = useCallback(
    (localId: string) => {
      const message = listRef.current.find((m) => m.id === localId && m.local === 'failed');
      if (!message) return;
      // Same clientId: if the first attempt did reach the server, its answer replaces this one
      const again: ThreadMessage = { ...message, local: 'sending', sendError: undefined };
      commit(listRef.current.map((m) => (m.id === localId ? again : m)));
      post(again);
    },
    [commit, post]
  );

  const discard = useCallback(
    (localId: string) => commit(listRef.current.filter((m) => !(m.id === localId && m.local === 'failed'))),
    [commit]
  );

  const loadOlder = useCallback(() => {
    const before = firstServerId(listRef.current);
    if (!before || olderInFlightRef.current) return;
    olderInFlightRef.current = true;
    setLoadingOlder(true);
    setOlderError(null);
    apiFetch<MessagesResponse>(
      `${base}/messages?before=${encodeURIComponent(before)}&limit=${PAGE_SIZE}`,
      {},
      tRef.current.chat.thread.olderFailed
    ).then(
      (body) => {
        olderInFlightRef.current = false;
        if (!aliveRef.current) return;
        commit(mergeMessages(listRef.current, body?.messages ?? []));
        setHasMore(!!body?.hasMore);
        setLoadingOlder(false);
      },
      (error: unknown) => {
        olderInFlightRef.current = false;
        if (!aliveRef.current) return;
        setLoadingOlder(false);
        setOlderError(errorMessage(error, tRef.current.chat.thread.olderFailed));
      }
    );
  }, [base, commit]);

  const reload = useCallback(() => {
    setFirst(null);
    setGone(false);
    setAttempt((n) => n + 1);
  }, []);

  // The first page of the current attempt (a Retry shows the loading state again)
  const current = first && first.attempt === attempt ? first : null;

  return {
    messages,
    loading: !current && !gone,
    loadError: current?.error ?? null,
    gone,
    hasMore,
    loadingOlder,
    olderError,
    announcement,
    reload,
    loadOlder,
    send,
    retry,
    discard,
  };
}
