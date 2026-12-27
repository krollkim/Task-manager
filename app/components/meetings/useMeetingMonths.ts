'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AgendaData, Meeting } from '@/types/types';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { toDateKey } from '@/utils/date';
import { usePulse } from '@/components/live/PulseProvider';
import { useT } from '@/i18n/LocaleContext';
import { loadedMessages } from '@/i18n/messages/loaded';
import { monthKeyOf, type MeetingsByDay } from './meetingDays';

/** /api/agenda/month answers the days that have items — as an array, or wrapped in { data } */
type AgendaDays = { date: string; agenda: Partial<AgendaData> }[];

/**
 * One month's meetings by local day key. Series occurrences come expanded from the route. `fallback` = the
 * error text when the server gives none (the UI language's; English by default).
 */
export async function fetchMonthMeetings(
  monthKey: string,
  fallback: string = loadedMessages().meetings.loadFailed
): Promise<MeetingsByDay> {
  const [year, month] = monthKey.split('-').map(Number);
  const body = await apiFetch<AgendaDays | { data?: AgendaDays }>(
    `/api/agenda/month?year=${year}&month=${month}`,
    {},
    fallback
  );
  const days: AgendaDays = Array.isArray(body) ? body : (body?.data ?? []);
  const byDay: MeetingsByDay = {};
  for (const day of days) {
    const meetings: Meeting[] = day.agenda?.meetings ?? [];
    if (meetings.length > 0) byDay[toDateKey(day.date)] = meetings;
  }
  return byDay;
}

interface MonthState {
  /** null = never loaded (the first request failed) */
  byDay: MeetingsByDay | null;
  error: string | null;
}

export interface MeetingMonths {
  /** The loaded months' meetings, merged */
  byDay: MeetingsByDay;
  /** A requested month has nothing to show yet */
  loading: boolean;
  /** A requested month couldn't be loaded at all (a failed refresh keeps the last data and stays quiet) */
  error: string | null;
  /** Fetch again (after an edit, or Retry) — data on screen stays until the answer arrives */
  reload: () => void;
}

/**
 * The meetings of the given months (YYYY-MM): fetched on mount, when the months change, after reload()
 * and whenever the pulse says something changed. Months already loaded stay on screen while they refresh;
 * answers for an older request are dropped (effect cleanup).
 */
export function useMeetingMonths(monthKeys: string[]): MeetingMonths {
  const { version } = usePulse();
  const [attempt, setAttempt] = useState(0);
  const [months, setMonths] = useState<Record<string, MonthState>>({});
  // Read when a request starts — a language switch doesn't refetch
  const t = useT();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });
  // A string dependency: a new array with the same months doesn't refetch
  const wanted = monthKeys.join('|');

  useEffect(() => {
    let active = true;
    const fallback = tRef.current.meetings.loadFailed;
    for (const key of wanted.split('|').filter(Boolean)) {
      fetchMonthMeetings(key, fallback).then(
        (byDay) => {
          if (active) setMonths((prev) => ({ ...prev, [key]: { byDay, error: null } }));
        },
        (error: unknown) => {
          if (!active) return;
          setMonths((prev) => ({
            ...prev,
            [key]: { byDay: prev[key]?.byDay ?? null, error: errorMessage(error, fallback) },
          }));
        }
      );
    }
    return () => {
      active = false;
    };
  }, [wanted, version, attempt]);

  const reload = useCallback(() => {
    // Months that never loaded show the skeleton again while they retry
    setMonths((prev) => {
      const next: Record<string, MonthState> = {};
      for (const [key, state] of Object.entries(prev)) if (state.byDay) next[key] = state;
      return next;
    });
    setAttempt((n) => n + 1);
  }, []);

  return useMemo(() => {
    const keys = wanted.split('|').filter(Boolean);
    const byDay: MeetingsByDay = {};
    let loading = false;
    let error: string | null = null;
    for (const key of keys) {
      const state = months[key];
      if (!state) loading = true;
      else if (state.byDay) {
        for (const [day, meetings] of Object.entries(state.byDay)) {
          if (monthKeyOf(day) === key) byDay[day] = meetings;
        }
      } else error = error ?? state.error;
    }
    return { byDay, loading, error, reload };
  }, [wanted, months, reload]);
}
