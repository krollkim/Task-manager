import type { Meeting, Note } from '@/types/types';
import { parseLocalDate, toDateKey } from '@/utils/date';
import { formatDate } from '@/utils/format';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';
import type { Locale } from '@/i18n/locale';

// Task ↔ note / meeting links (wave 7, personal tasks only). Pure helpers for the task sheet's "Links"
// section — resolving stored ids against the user's notes / meetings, and the pickers' lists.

/** A recurring meeting's occurrence id `<seriesId>_YYYY-MM-DD` → the series id; any other id unchanged */
export const seriesIdOf = (id: string) => /^(.+)_\d{4}-\d{2}-\d{2}$/.exec(id)?.[1] ?? id;

/** A moved occurrence is stored as its own document pointing at its series */
const isException = (meeting: Meeting) => !meeting.isRecurringBase && !!meeting.recurringId;

/**
 * The meeting a stored link points at — the series for an occurrence (virtual or moved), the way the server
 * stores it. null when it's gone (deleted): the sheet then shows nothing for it.
 */
export function resolveMeeting(id: string | null | undefined, meetings: readonly Meeting[]): Meeting | null {
  if (!id) return null;
  const byId = new Map(meetings.map((m) => [m._id, m]));
  const meeting = byId.get(seriesIdOf(id)) ?? null;
  if (meeting && isException(meeting)) return byId.get(meeting.recurringId as string) ?? meeting;
  return meeting;
}

/** The linked notes that still exist, in the task's order */
export function resolveNotes(ids: readonly string[] | null | undefined, notes: readonly Note[]): Note[] {
  const byId = new Map(notes.map((n) => [n._id, n]));
  return (ids ?? []).map((id) => byId.get(id)).filter((n): n is Note => !!n);
}

const contains = (value: string | undefined | null, query: string) => (value ?? '').toLowerCase().includes(query);
const time = (value: string | Date | undefined | null) => {
  const ms = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(ms) ? 0 : ms;
};

/** Note picker: not linked yet, matching the search (title or text); pinned first, then newest */
export function noteChoices(notes: readonly Note[], linkedIds: readonly string[], query: string): Note[] {
  const taken = new Set(linkedIds);
  const q = query.trim().toLowerCase();
  return notes
    .filter((note) => !taken.has(note._id) && (!q || contains(note.title, q) || contains(note.content, q)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || time(b.createdAt) - time(a.createdAt));
}

/** UNTIL=YYYYMMDD… of a series' rule, as a day key — null when the series doesn't end */
export function seriesEndKey(rrule: string | null | undefined): string | null {
  const match = /UNTIL=(\d{4})(\d{2})(\d{2})/.exec(rrule ?? '');
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

export type MeetingGroup = 'upcoming' | 'repeating' | 'past';

export interface MeetingChoice {
  meeting: Meeting;
  group: MeetingGroup;
}


/**
 * Meeting picker: one entry per meeting the user can link — a series appears once (its moved occurrences are
 * part of it, never listed alone). Upcoming one-off meetings first (soonest first), then running series
 * (A→Z), then past meetings and ended series (latest first). The linked one is left out.
 */
export function meetingChoices(
  meetings: readonly Meeting[],
  linkedId: string | null | undefined,
  query: string,
  todayKey: string
): MeetingChoice[] {
  const q = query.trim().toLowerCase();
  const linked = linkedId ? resolveMeeting(linkedId, meetings)?._id ?? seriesIdOf(linkedId) : null;
  const choices: MeetingChoice[] = [];
  for (const meeting of meetings) {
    if (isException(meeting) || meeting._id === linked) continue;
    if (q && !contains(meeting.title, q) && !contains(meeting.description, q)) continue;
    const day = toDateKey(meeting.date);
    let group: MeetingGroup;
    if (meeting.isRecurringBase || meeting.rrule) {
      const end = seriesEndKey(meeting.rrule);
      group = end && end < todayKey ? 'past' : 'repeating';
    } else {
      group = day >= todayKey ? 'upcoming' : 'past';
    }
    choices.push({ meeting, group });
  }
  const order: Record<MeetingGroup, number> = { upcoming: 0, repeating: 1, past: 2 };
  const startOf = (m: Meeting) => `${toDateKey(m.date)}T${m.startTime || '99:99'}`;
  return choices.sort((a, b) => {
    if (a.group !== b.group) return order[a.group] - order[b.group];
    if (a.group === 'upcoming') return startOf(a.meeting).localeCompare(startOf(b.meeting));
    if (a.group === 'repeating') return a.meeting.title.localeCompare(b.meeting.title, undefined, { sensitivity: 'base' });
    return startOf(b.meeting).localeCompare(startOf(a.meeting));
  });
}

const dayLabel = (key: string, locale: Locale, withYear = false) =>
  key
    ? formatDate(parseLocalDate(key), locale, {
        weekday: withYear ? undefined : 'short',
        month: 'short',
        day: 'numeric',
        ...(withYear ? { year: 'numeric' } : {}),
      })
    : '';

/** "Mon, Dec 8 · 10:00–11:00" · a series: "Repeats · since Dec 1, 2026" */
export function meetingWhen(meeting: Meeting, t: Messages = loadedMessages(), locale: Locale = 'en'): string {
  const key = toDateKey(meeting.date);
  const words = t.tasks.links;
  if (meeting.isRecurringBase || meeting.rrule) return key ? words.repeatsSince(dayLabel(key, locale, true)) : words.repeats;
  const times = meeting.startTime ? ` · ${meeting.startTime}${meeting.endTime ? `–${meeting.endTime}` : ''}` : '';
  return `${dayLabel(key, locale)}${times}`;
}

/** A note's second line in the picker: its calendar day if it has one, else the start of its text */
export function noteWhen(note: Note, locale: Locale = 'en'): string {
  const key = toDateKey(note.date);
  if (key) return dayLabel(key, locale);
  const text = (note.content ?? '').replace(/\s+/g, ' ').trim();
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}
