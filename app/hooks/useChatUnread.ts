'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { apiFetch } from '@/services/http';
import { usePulse } from '@/components/live/PulseProvider';
import type { UnreadResponse } from '@/types/chat';

// The Chat badge in the sidebar (rail + phone drawer) and the bottom nav: conversations with unread
// messages, from GET /api/chat/unread. One shared value for every badge on the page — each pulse version
// is fetched once, however many badges are mounted; refreshChatUnread() asks again outside the pulse.
// A failure (or no route yet) hides the badge.

let count: number | null = null;
let fetchedVersion = -1;
let mounted = 0;
// Every request gets the next number; only the newest one may publish (a pulse and a refresh can overlap)
let requestSeq = 0;
const listeners = new Set<() => void>();

const publish = (next: number | null) => {
  if (next === count) return;
  count = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  mounted += 1;
  return () => {
    listeners.delete(listener);
    mounted -= 1;
    // Nothing shows the badge any more (signed out: the app shell is gone) → forget it, so the next
    // account starts from nothing instead of the last one's count
    if (mounted === 0) {
      count = null;
      fetchedVersion = -1;
      requestSeq += 1; // an answer still on its way belongs to the old page / account
    }
  };
};

function load() {
  const seq = ++requestSeq;
  apiFetch<UnreadResponse>('/api/chat/unread').then(
    (data) => {
      if (seq !== requestSeq) return; // a newer request (pulse or refresh) is on its way
      const n = Number(data?.conversations);
      publish(Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
    },
    () => {
      if (seq === requestSeq) publish(null);
    }
  );
}

function refreshForVersion(version: number) {
  if (version === fetchedVersion) return;
  fetchedVersion = version;
  load();
}

/**
 * Ask the server again now instead of at the next pulse (~5 s): call it after this page changed the count
 * itself — e.g. the open thread was just marked read. Nothing happens while no badge is mounted (the next
 * one to mount fetches anyway).
 */
export function refreshChatUnread() {
  if (mounted === 0) return;
  load();
}

/** Conversations with unread messages; null = unknown (loading, failed) → show no badge */
export function useChatUnread(): number | null {
  const { version } = usePulse();
  const value = useSyncExternalStore(
    subscribe,
    () => count,
    () => null
  );
  useEffect(() => {
    refreshForVersion(version);
  }, [version]);
  return value;
}

/** Tests only: start from nothing */
export function resetChatUnreadForTests() {
  count = null;
  fetchedVersion = -1;
  mounted = 0;
  requestSeq += 1;
  listeners.clear();
}
