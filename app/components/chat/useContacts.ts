'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/services/http';
import type { FriendsResponse, TeamsResponse } from '@/types/social';
import type { PublicUser } from '@/types/user';
import { useT } from '@/i18n/LocaleContext';
import { mergeContacts } from './chatFormat';

interface Loaded {
  attempt: number;
  people: PublicUser[] | null;
  error: unknown;
}

/**
 * The people you may message — friends + teammates (the server allows exactly those) — loaded when a
 * picker opens: GET /api/friends and GET /api/teams side by side.
 */
export function useContacts(myId: string | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Read when a load starts — a language switch doesn't reload the list
  const t = useT();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<FriendsResponse>('/api/friends', {}, tRef.current.chat.people.friendsFailed),
      apiFetch<TeamsResponse>('/api/teams', {}, tRef.current.chat.people.teamsFailed),
    ]).then(
      ([friends, teams]) => {
        if (active) setLoaded({ attempt, people: mergeContacts(friends, teams, myId), error: null });
      },
      (error: unknown) => {
        if (active) setLoaded({ attempt, people: null, error });
      }
    );
    return () => {
      active = false;
    };
  }, [attempt, myId]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = loaded && loaded.attempt === attempt ? loaded : null;

  return { people: current?.people ?? null, error: current?.error ?? null, loading: !current, retry };
}
