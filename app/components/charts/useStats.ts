'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { usePulse } from '@/components/live/PulseProvider';
import type { TaskStats } from '@/lib/services/statsService';

const LOAD_FAILED = 'Something went wrong';

/** The browser's IANA zone, so the server splits days at the user's own midnight */
const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

/**
 * GET /api/stats for the Charts page. One request per key: the first load, each Retry, and each
 * pulse (`version` > 0 means the server says something changed). A newer key drops the older
 * request's answer. State changes only in the request's callbacks; loading / refreshing are
 * derived from "the latest key hasn't settled yet".
 */
export function useStats() {
  const { version } = usePulse();
  const [attempt, setAttempt] = useState(0);
  const key = `${version}:${attempt}`;

  const [stats, setStats] = useState<TaskStats | null>(null);
  const [settled, setSettled] = useState<{ key: string; error: string | null } | null>(null);

  useEffect(() => {
    let stale = false;
    apiFetch<TaskStats>(`/api/stats?tz=${encodeURIComponent(browserTimeZone())}`, {}, LOAD_FAILED).then(
      (data) => {
        if (stale) return;
        setStats(data);
        setSettled({ key, error: null });
      },
      (error) => {
        if (stale) return;
        // A failed refresh keeps the last good numbers on screen; the error says they may be old
        setSettled({ key, error: errorMessage(error, LOAD_FAILED) });
      }
    );
    return () => {
      stale = true;
    };
  }, [key]);

  const pending = settled?.key !== key;
  const error = settled?.error ?? null;
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    stats,
    /** The last request's error (kept while a Retry runs, so the message doesn't flicker) */
    error,
    /** Nothing to show yet: first load (skeleton) */
    loading: pending && !stats && !error,
    /** A Retry after an error is running */
    retrying: pending && !!error,
    /** Fresh numbers are on the way; the current ones stay on screen */
    refreshing: pending && !!stats && !error,
    retry,
  };
}
