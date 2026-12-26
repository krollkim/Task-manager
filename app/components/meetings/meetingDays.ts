// Pure date / grouping logic of the Meetings page (no React — unit-tested on its own).
// A "day" is a local YYYY-MM-DD key (utils/date); a "month" is a YYYY-MM key.
import type { Meeting } from '@/types/types';
import { addDays, formatLocalDate, parseLocalDate } from '@/utils/date';
import { formatDate } from '@/utils/format';
import type { Locale } from '@/i18n/locale';
import type { Messages } from '@/i18n/messages';
import type { MeetingFreq } from '@/i18n/messages/en/meetings';

export type MeetingsByDay = Record<string, Meeting[]>;

export interface DayRange {
  /** First day, inclusive */
  start: string;
  /** Last day, inclusive */
  end: string;
}

export interface MeetingDayGroup {
  key: string;
  meetings: Meeting[];
}

/** How far the Upcoming list looks ahead, and the Past list back */
export const RANGE_DAYS = 30;

export const shiftDay = (dayKey: string, days: number) => formatLocalDate(addDays(parseLocalDate(dayKey), days));

/** Today and the next 29 days */
export const upcomingRange = (todayKey: string, days = RANGE_DAYS): DayRange => ({
  start: todayKey,
  end: shiftDay(todayKey, days - 1),
});

/** The 30 days before today (today itself belongs to Upcoming) */
export const pastRange = (todayKey: string, days = RANGE_DAYS): DayRange => ({
  start: shiftDay(todayKey, -days),
  end: shiftDay(todayKey, -1),
});

export const monthKeyOf = (dayKey: string) => dayKey.slice(0, 7);

/** Every YYYY-MM from the month of `start` to the month of `end`, inclusive (the requests a range needs) */
export function monthsBetween(start: string, end: string): string[] {
  const months: string[] = [];
  let [year, month] = start.slice(0, 7).split('-').map(Number);
  const last = monthKeyOf(end);
  for (let guard = 0; guard < 120; guard++) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    months.push(key);
    if (key >= last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

// Meetings without a start time go last — the same order as the dashboard's agenda; ties by end time, then title
export function sortMeetings(meetings: Meeting[]): Meeting[] {
  return [...meetings].sort((a, b) => {
    if (!!a.startTime !== !!b.startTime) return a.startTime ? -1 : 1;
    return (
      (a.startTime || '').localeCompare(b.startTime || '') ||
      (a.endTime || '').localeCompare(b.endTime || '') ||
      a.title.localeCompare(b.title)
    );
  });
}

/** The days of `range` that have meetings, oldest first ('asc', Upcoming) or newest first ('desc', Past) */
export function groupMeetingsByDay(
  byDay: MeetingsByDay,
  range: DayRange,
  order: 'asc' | 'desc' = 'asc'
): MeetingDayGroup[] {
  const keys = Object.keys(byDay)
    .filter((key) => key >= range.start && key <= range.end && byDay[key].length > 0)
    .sort();
  if (order === 'desc') keys.reverse();
  return keys.map((key) => ({ key, meetings: sortMeetings(byDay[key]) }));
}

export const countMeetings = (groups: MeetingDayGroup[]) =>
  groups.reduce((total, group) => total + group.meetings.length, 0);

const shortDate = (dayKey: string, todayKey: string, locale: Locale) =>
  formatDate(parseLocalDate(dayKey), locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    // Late December looking into January (or back): name the other year
    ...(dayKey.slice(0, 4) !== todayKey.slice(0, 4) ? { year: 'numeric' } : {}),
  });

/** "Today", "Tomorrow", "Yesterday", else "Wed, Dec 9" ("Fri, Jan 1, 2027" in another year) — in the UI language */
export function dayLabel(dayKey: string, todayKey: string, t: Messages, locale: Locale): string {
  if (dayKey === todayKey) return t.meetings.day.today;
  if (dayKey === shiftDay(todayKey, 1)) return t.meetings.day.tomorrow;
  if (dayKey === shiftDay(todayKey, -1)) return t.meetings.day.yesterday;
  return shortDate(dayKey, todayKey, locale);
}

/** The date under a relative label ("Today" → "Wed, Dec 2"); null when the label already is the date */
export const dayDate = (dayKey: string, todayKey: string, t: Messages, locale: Locale): string | null =>
  dayLabel(dayKey, todayKey, t, locale) === shortDate(dayKey, todayKey, locale) ? null : shortDate(dayKey, todayKey, locale);

/** "Wednesday, December 9, 2026" — for headings and screen readers */
export const longDayLabel = (dayKey: string, locale: Locale) =>
  formatDate(parseLocalDate(dayKey), locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

/** The two lines of a meeting's time column, and one line for inline use */
export function meetingTime(meeting: Meeting, t: Messages): { primary: string; secondary: string | null; inline: string } {
  const { startTime, endTime } = meeting;
  if (startTime && endTime) return { primary: startTime, secondary: endTime, inline: `${startTime}–${endTime}` };
  if (startTime) return { primary: startTime, secondary: null, inline: startTime };
  if (endTime) return { primary: t.meetings.time.until(endTime), secondary: null, inline: t.meetings.time.until(endTime) };
  return { primary: t.meetings.time.allDay, secondary: null, inline: t.meetings.time.allDay };
}

export const isRecurring = (meeting: Meeting) => !!(meeting.isRecurringBase || meeting.isRecurringInstance);

const NAMED_FREQS: readonly MeetingFreq[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

/**
 * How a series occurrence repeats (it carries the series' rule): DAILY / WEEKLY / MONTHLY / YEARLY, 'other'
 * for a rule we don't name, null for a one-off meeting. The label is t.meetings.repeat[kind].
 */
export function recurrenceKind(meeting: Meeting): MeetingFreq | null {
  if (!isRecurring(meeting)) return null;
  const freq = meeting.rrule?.match(/FREQ=([A-Z]+)/)?.[1] as MeetingFreq | undefined;
  return freq && NAMED_FREQS.includes(freq) ? freq : 'other';
}

const pad = (n: number) => String(n).padStart(2, '0');
export const clockOf = (now: Date) => `${pad(now.getHours())}:${pad(now.getMinutes())}`;

/**
 * Where one of today's meetings stands at `now`: 'ended' (its end time has passed), 'now' (started, not
 * ended) or null. Only a meeting with an end time gets a state — without one we can't know it's over, and
 * the page shouldn't claim it is. Other days never get a state (past days are past by their heading).
 */
export function meetingStatus(meeting: Meeting, dayKey: string, now: Date): 'now' | 'ended' | null {
  const { startTime, endTime } = meeting;
  if (dayKey !== formatLocalDate(now) || !endTime) return null;
  const clock = clockOf(now);
  if (clock >= endTime) return 'ended';
  if (startTime && startTime <= clock) return 'now';
  return null;
}

/** Collapses whitespace and cuts at a word near `max` characters (the row also clamps it visually) */
export function snippet(text: string | undefined, max = 140): string {
  const flat = (text || '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:–-]+$/, '')}…`;
}
