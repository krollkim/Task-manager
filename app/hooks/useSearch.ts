import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useAppStore } from '@/store/useAppStore';
import type { SearchResults } from '@/types/types';
import { attachUnauthorizedInterceptor } from '@/services/http';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api',
  withCredentials: true,
});
// axios.create() instances don't inherit the global interceptor — attach the 401 → session-expired signal
attachUnauthorizedInterceptor(api);

const DEBOUNCE_MS = 300;
export const SEARCH_MIN_CHARS = 2;

function toErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) return 'Could not reach the server. Check your connection.';
    if (err.response.status === 401) return 'Your session has ended. Sign in again to search.';
    const serverMessage = (err.response.data as { error?: unknown } | undefined)?.error;
    if (typeof serverMessage === 'string' && serverMessage) return serverMessage;
    return `Search failed (HTTP ${err.response.status}).`;
  }
  return 'Search failed.';
}

/**
 * Debounced search driven by the store's `searchQuery`; writes `searchResults` / `searchLoading`.
 * Only the latest query may write results: every run gets a request id, older responses are
 * dropped and their requests aborted, so a slow early query can't overwrite a newer one.
 */
export function useSearch() {
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchResults = useAppStore((s) => s.setSearchResults);
  const setSearchLoading = useAppStore((s) => s.setSearchLoading);
  // The error belongs to the query that failed: a new query hides it right away (adjusted during
  // render, not reset by the effect); Retry clears it in its handler.
  const [failure, setFailure] = useState<{ query: string; message: string } | null>(null);
  if (failure && failure.query !== searchQuery) setFailure(null);
  const [retryCount, setRetryCount] = useState(0);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    const isLatest = () => requestId === requestIdRef.current;
    const q = searchQuery.trim();

    if (q.length < SEARCH_MIN_CHARS) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/search', {
          params: { q, types: 'tasks,notes,meetings,messages', limit: 20 },
          signal: controller.signal,
        });
        if (!isLatest()) return;
        const results: SearchResults = {
          tasks: data?.tasks ?? [],
          notes: data?.notes ?? [],
          meetings: data?.meetings ?? [],
          messages: data?.messages ?? [],
          total: data?.total ?? 0,
        };
        setSearchResults(results);
      } catch (err) {
        if (!isLatest() || axios.isCancel(err)) return;
        setSearchResults(null);
        setFailure({ query: searchQuery, message: toErrorMessage(err) });
      } finally {
        if (isLatest()) setSearchLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, retryCount, setSearchResults, setSearchLoading]);

  const retry = useCallback(() => {
    setFailure(null);
    setRetryCount((n) => n + 1);
  }, []);

  // Read against the current query too, so even the render that clears it never returns the old text
  return { error: failure && failure.query === searchQuery ? failure.message : null, retry };
}
