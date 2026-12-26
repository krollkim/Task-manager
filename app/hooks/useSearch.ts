import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import type { SearchResults } from '@/types/types';
import { attachUnauthorizedInterceptor, uiMessages } from '@/services/http';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api',
  withCredentials: true,
});
// axios.create() instances don't inherit the global interceptor — attach the 401 → session-expired signal
attachUnauthorizedInterceptor(api);

const DEBOUNCE_MS = 300;
export const SEARCH_MIN_CHARS = 2;

/** The failure in the UI language (read when it happens; the server's own sentence is already translated) */
function toErrorMessage(err: unknown): string {
  const words = uiMessages().palette.errors;
  if (axios.isAxiosError(err)) {
    if (!err.response) return words.network;
    if (err.response.status === 401) return words.session;
    const serverMessage = (err.response.data as { error?: unknown } | undefined)?.error;
    if (typeof serverMessage === 'string' && serverMessage) return serverMessage;
    return words.http(err.response.status);
  }
  return words.unknown;
}

/** One run of the search: the typed text (as typed — a trailing space starts a new run, as before) + the retry count */
const runKey = (query: string, retryCount: number) => `${retryCount}\u0000${query}`;

/** The answer of the latest run that finished: its results, or null when it failed */
interface Settled {
  key: string;
  results: SearchResults | null;
}

/**
 * The command palette's search: the query it types into, debounced results, loading and error.
 * Local state (it was a global store that only the palette used). Only the latest run may answer: the
 * previous request is aborted and a late answer is dropped (the effect's cleanup), so a slow early query
 * can't overwrite a newer one.
 *
 * - `loading` is derived (the current run hasn't answered yet), so the render that changes the query already
 *   shows it — no effect turns it on.
 * - `results` stay on screen while a longer query loads (no flicker), and are cleared below the minimum, so
 *   a later query never shows the answer to an older one.
 * - The error belongs to the query that failed: a new query hides it at once; Retry clears it in its handler.
 */
export function useSearch() {
  const [query, setQuery] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [failure, setFailure] = useState<{ query: string; message: string } | null>(null);

  const canSearch = query.trim().length >= SEARCH_MIN_CHARS;
  // Adjusted during render (React's pattern for state that follows other state)
  if (!canSearch && settled) setSettled(null);
  if (failure && failure.query !== query) {
    setFailure(null);
    // The failed run goes too: typing "alp" then back to "al" would otherwise find the old failed "al" run
    // under the same key → loading false, no error, "0 results" while the new request is still out
    if (settled && settled.results === null) setSettled(null);
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < SEARCH_MIN_CHARS) return;

    const key = runKey(query, retryCount);
    let latest = true;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/search', {
          params: { q, types: 'tasks,notes,meetings,messages', limit: 20 },
          signal: controller.signal,
        });
        if (!latest) return;
        setSettled({
          key,
          results: {
            tasks: data?.tasks ?? [],
            notes: data?.notes ?? [],
            meetings: data?.meetings ?? [],
            messages: data?.messages ?? [],
            total: data?.total ?? 0,
          },
        });
      } catch (err) {
        if (!latest || axios.isCancel(err)) return;
        setSettled({ key, results: null });
        setFailure({ query, message: toErrorMessage(err) });
      }
    }, DEBOUNCE_MS);

    return () => {
      latest = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, retryCount]);

  const retry = useCallback(() => {
    setFailure(null);
    setRetryCount((n) => n + 1);
  }, []);

  return {
    query,
    setQuery,
    results: canSearch ? settled?.results ?? null : null,
    loading: canSearch && settled?.key !== runKey(query, retryCount),
    // Read against the current query too, so even the render that clears it never returns the old text
    error: failure && failure.query === query ? failure.message : null,
    retry,
  };
}
