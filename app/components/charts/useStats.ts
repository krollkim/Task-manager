'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { usePulse } from '@/components/live/PulseProvider';
import type { TaskStats } from '@/lib/services/statsService';
import { useLocale } from '@/i18n/LocaleContext';
import { weekStartOf } from '@/i18n/locale';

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
 * derived from "the latest key hasn't settled yet". The weeks start on the language's first day of the week
 * (weekStart=0 Sunday in Hebrew, 1 Monday in English), so a language switch asks again.
 */
export function useStats() {
  const { version } = usePulse();
  const [attempt, setAttempt] = useState(0);
  const { t, locale } = useLocale();
  const weekStart = weekStartOf(locale);
  const key = `${version}:${attempt}:${weekStart}`;
  // The error text when the server gives none — read when the request starts
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });

  const [stats, setStats] = useState<TaskStats | null>(null);
  const [settled, setSettled] = useState<{ key: string; error: string | null } | null>(null);

  useEffect(() => {
    let stale = false;
    const fallback = tRef.current.common.somethingWentWrong;
    apiFetch<TaskStats>(
      `/api/stats?tz=${encodeURIComponent(browserTimeZone())}&weekStart=${weekStart}`,
      {},
      fallback
    ).then(
      (data) => {
        if (stale) return;
        setStats(data);
        setSettled({ key, error: null });
      },
      (error) => {
        if (stale) return;
        // A failed refresh keeps the last good numbers on screen; the error says they may be old
        setSettled({ key, error: errorMessage(error, fallback) });
      }
    );
    return () => {
      stale = true;
    };
  }, [key, weekStart]);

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
