'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Meeting, Note } from '@/types/types';
import { apiFetch, uiMessages } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { usePulse } from '@/components/live/PulseProvider';

export interface LinkTargets {
  notes: Note[];
  meetings: Meeting[];
  /**
   * Some load has succeeded, so there are lists to show and pick from. They may be from an earlier opening
   * of the sheet (refreshed right away) — so never treat "not in the lists" as "deleted".
   */
  ready: boolean;
  /** This opening's request hasn't answered yet */
  loading: boolean;
  error: string | null;
  reload: () => void;
}

interface Loaded {
  notes: Note[];
  meetings: Meeting[];
}

/**
 * The signed-in user's notes and meetings — what a personal task can link to. Loaded while `enabled` (the
 * task sheet is open for a personal task), again on the pulse (meetings are in it) and on `reload()` (the
 * sheet asks after the user came back from a note / meeting sheet). A refresh keeps the lists on screen; a
 * failed one keeps them too and only reports the error.
 */
export function useLinkTargets(enabled: boolean): LinkTargets {
  const { version } = usePulse();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  // Each opening of the sheet is its own request: without it, reopening with the same pulse version reused
  // the last opening's key and read "not loading" while the new request was still out
  const [opening, setOpening] = useState(0);
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled);
    if (enabled) setOpening((n) => n + 1);
  }
  const requestKey = enabled ? `${opening}:${version}:${nonce}` : null;

  useEffect(() => {
    if (!requestKey) return;
    let cancelled = false;
    // Read when the request starts: the page's language at that moment (no reload on a switch)
    const words = uiMessages().tasks.links;
    Promise.all([
      apiFetch<Note[]>('/api/notes', {}, words.loadNotesFailed),
      apiFetch<Meeting[]>('/api/meetings', {}, words.loadMeetingsFailed),
    ]).then(
      ([notes, meetings]) => {
        if (cancelled) return;
        setLoaded({ notes: Array.isArray(notes) ? notes : [], meetings: Array.isArray(meetings) ? meetings : [] });
        setError(null);
        setSettledKey(requestKey);
      },
      (failure: unknown) => {
        if (cancelled) return;
        setError(errorMessage(failure, words.loadTargetsFailed));
        setSettledKey(requestKey);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return {
    notes: loaded?.notes ?? [],
    meetings: loaded?.meetings ?? [],
    ready: loaded !== null,
    loading: requestKey !== null && settledKey !== requestKey,
    error,
    reload,
  };
}
