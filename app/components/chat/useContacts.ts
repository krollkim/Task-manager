'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/services/http';
import type { FriendsResponse, TeamsResponse } from '@/types/social';
import type { PublicUser } from '@/types/user';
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

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<FriendsResponse>('/api/friends', {}, 'Could not load your friends'),
      apiFetch<TeamsResponse>('/api/teams', {}, 'Could not load your teams'),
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
