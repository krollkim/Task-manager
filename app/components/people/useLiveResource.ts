'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/services/http';
import { usePulse } from '@/components/live/PulseProvider';

interface Loaded<T> {
  url: string;
  data: T | null;
  error: unknown;
}

export interface LiveResource<T> {
  data: T | null;
  error: unknown;
  /** Nothing to show yet for this url (first load, a new url, or Retry after an error) */
  loading: boolean;
  /** Fetch again now (Retry shows the spinner again; a refresh with data on screen doesn't) */
  reload: () => void;
  /** Local change after an action (optimistic update) — the next fetch replaces it */
  mutate: (update: (current: T) => T) => void;
}

/** 404 means "gone / not yours" — always shown, even over data already on screen */
const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/**
 * GET `url` on mount, again whenever the pulse says something changed, and on reload(). A refresh keeps
 * what's on screen (no spinner) and a failed refresh keeps it too — only a first load shows its error.
 * Answers for an old url or an older request are dropped (effect cleanup). `url` null → nothing fetched.
 */
export function useLiveResource<T>(url: string | null, fallbackMessage: string): LiveResource<T> {
  const { version } = usePulse();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    if (!url) return;
    let active = true;
    apiFetch<T>(url, {}, fallbackMessage).then(
      (data) => {
        if (active) setLoaded({ url, data, error: null });
      },
      (error: unknown) => {
        if (!active) return;
        setLoaded((prev) =>
          prev?.url === url && prev.data !== null && !isNotFound(error) ? prev : { url, data: null, error }
        );
      }
    );
    return () => {
      active = false;
    };
  }, [url, fallbackMessage, version, attempt]);

  const current = loaded && loaded.url === url ? loaded : null;

  const reload = useCallback(() => {
    // After an error, clear it so the spinner shows while trying again
    setLoaded((prev) => (prev && prev.data === null ? null : prev));
    setAttempt((n) => n + 1);
  }, []);

  const mutate = useCallback((update: (current: T) => T) => {
    setLoaded((prev) => (prev && prev.data !== null ? { ...prev, data: update(prev.data) } : prev));
  }, []);

  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: !!url && !current,
    reload,
    mutate,
  };
}
