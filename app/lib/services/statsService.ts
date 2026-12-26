import Task from '@/models/mongoDB/Task';
// (The charts components import only types from this file — this server import never reaches the browser)
import { myWorkTaskFilter } from '@/models/TaskAccessDataService';
import { daysIntoWeek, type WeekStart } from '@/lib/weekStart';

/**
 * Task statistics for the Charts page (GET /api/stats).
 *
 * Days are the USER's local calendar days: the browser sends its IANA time zone and every
 * timestamp (createdAt, completedAt) is turned into a local YYYY-MM-DD with Intl in that zone.
 * Due dates are calendar days already (stored at UTC midnight, like the agenda reads them), so
 * their day is the UTC date part — never shifted by the zone.
 *
 * Done tasks saved before `completedAt` existed have no completion time. They count in the
 * status totals and the completion rate, and are reported as `undatedCompleted`; they are left
 * out of everything that needs a day (series, streak, on time / late) — a date is never invented.
 */

export const DAILY_DAYS = 30;
export const WEEKLY_WEEKS = 12;

export type StatsPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface StatsBucket {
  /** First local day of the bucket, YYYY-MM-DD: the day itself, or a week's first day (Monday, or Sunday with weekStart=0) */
  start: string;
  created: number;
  completed: number;
}

export interface TaskStats {
  /** The zone the days were counted in (canonical IANA name) */
  timeZone: string;
  /** Today in that zone, YYYY-MM-DD — the last daily bucket */
  today: string;
  totals: {
    all: number;
    open: number;
    completed: number;
    /** completed / all (0..1); null without tasks */
    completionRate: number | null;
    /** Done tasks without a completion time (finished before it was recorded) */
    undatedCompleted: number;
  };
  status: { todo: number; inProgress: number; done: number };
  openByPriority: Record<StatsPriority, number>;
  /** Open tasks whose due day is before today */
  overdue: number;
  /** Open tasks due today */
  dueToday: number;
  /** Dated completions of tasks with a due date: on time = completed on or before the due day */
  timeliness: { onTime: number; late: number };
  streak: {
    /** Consecutive days with at least one completion, ending today or yesterday (0 otherwise) */
    current: number;
    /** false = the run ends yesterday: one completion today keeps it going */
    includesToday: boolean;
    longest: number;
  };
  /** DAILY_DAYS buckets, oldest first; the last one is today */
  daily: StatsBucket[];
  /** WEEKLY_WEEKS weeks (Monday-start, or Sunday-start with weekStart=0), oldest first; the last one is the current (partial) week */
  weekly: StatsBucket[];
}

/** The fields the stats read — the query projects only these */
export interface StatsTaskRow {
  status?: string | null;
  priority?: string | null;
  dueDate?: Date | null;
  createdAt?: Date | null;
  completedAt?: Date | null;
}

/** The canonical name of an IANA time zone, or null when it isn't one Intl knows */
export function canonicalTimeZone(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return null;
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

const DAY_MS = 86_400_000;

// Day keys are compared as strings and stepped with UTC arithmetic on the key itself: pure
// calendar math, so a DST change in the user's zone can't skip or repeat a day.
const addDays = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** First day of the week the day falls in: Monday (weekStart 1, the default) or Sunday (0 — Hebrew), like the calendar's week view */
const weekStartOf = (key: string, weekStart: WeekStart) =>
  addDays(key, -daysIntoWeek(new Date(`${key}T00:00:00Z`).getUTCDay(), weekStart));

/** Local YYYY-MM-DD of an instant in the given zone */
function localDayKey(timeZone: string) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return (date: Date) => {
    const parts = format.formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  };
}

const validDate = (value: Date | null | undefined): Date | null =>
  value instanceof Date && !isNaN(value.getTime()) ? value : null;

// Missing values read as the schema defaults — the board (hydrated documents) shows them the same way
const normalizeStatus = (value: string | null | undefined) =>
  value === 'in-progress' || value === 'done' ? value : 'todo';
const normalizePriority = (value: string | null | undefined): StatsPriority =>
  value === 'urgent' || value === 'high' || value === 'low' ? value : 'medium';

function buckets(first: string, count: number, step: number) {
  const list: StatsBucket[] = [];
  const index = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const start = addDays(first, i * step);
    index.set(start, i);
    list.push({ start, created: 0, completed: 0 });
  }
  return { list, index };
}

/** The whole computation, without the database (exported for tests) */
export function computeTaskStats(
  rows: StatsTaskRow[],
  timeZone: string,
  now: Date = new Date(),
  weekStart: WeekStart = 1
): TaskStats {
  const dayOf = localDayKey(timeZone);
  const today = dayOf(now);
  const daily = buckets(addDays(today, -(DAILY_DAYS - 1)), DAILY_DAYS, 1);
  const weekly = buckets(addDays(weekStartOf(today, weekStart), -7 * (WEEKLY_WEEKS - 1)), WEEKLY_WEEKS, 7);
  const count = (day: string, field: 'created' | 'completed') => {
    const d = daily.index.get(day);
    if (d !== undefined) daily.list[d][field]++;
    const w = weekly.index.get(weekStartOf(day, weekStart));
    if (w !== undefined) weekly.list[w][field]++;
  };

  const status = { todo: 0, inProgress: 0, done: 0 };
  const openByPriority: Record<StatsPriority, number> = { urgent: 0, high: 0, medium: 0, low: 0 };
  const timeliness = { onTime: 0, late: 0 };
  const completionDays = new Set<string>();
  let undatedCompleted = 0;
  let overdue = 0;
  let dueToday = 0;

  for (const row of rows) {
    const created = validDate(row.createdAt);
    if (created) count(dayOf(created), 'created');
    const due = validDate(row.dueDate);
    const dueDay = due ? due.toISOString().slice(0, 10) : null;
    const taskStatus = normalizeStatus(row.status);

    if (taskStatus !== 'done') {
      if (taskStatus === 'todo') status.todo++;
      else status.inProgress++;
      openByPriority[normalizePriority(row.priority)]++;
      if (dueDay && dueDay < today) overdue++;
      else if (dueDay === today) dueToday++;
      continue;
    }

    status.done++;
    const completed = validDate(row.completedAt);
    if (!completed) {
      undatedCompleted++;
      continue;
    }
    const completedDay = dayOf(completed);
    completionDays.add(completedDay);
    count(completedDay, 'completed');
    // Compared as calendar days: finishing any time on the due day is on time
    if (dueDay) timeliness[completedDay <= dueDay ? 'onTime' : 'late']++;
  }

  // Streak: a run counts while it ends today or yesterday — today isn't over yet
  const yesterday = addDays(today, -1);
  const anchor = completionDays.has(today) ? today : completionDays.has(yesterday) ? yesterday : null;
  let current = 0;
  for (let day = anchor; day && completionDays.has(day); day = addDays(day, -1)) current++;
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of Array.from(completionDays).sort()) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }

  const all = rows.length;
  return {
    timeZone,
    today,
    totals: {
      all,
      open: status.todo + status.inProgress,
      completed: status.done,
      completionRate: all > 0 ? status.done / all : null,
      undatedCompleted,
    },
    status,
    openByPriority,
    overdue,
    dueToday,
    timeliness,
    streak: { current, includesToday: anchor === today, longest },
    daily: daily.list,
    weekly: weekly.list,
  };
}

/**
 * Stats for one user's work: personal tasks + team tasks assigned to them (wave 2 — a team task they created
 * but assigned to someone else counts for that person). `timeZone` must be valid (canonicalTimeZone).
 */
export async function getTaskStats(
  userId: string,
  timeZone: string,
  now: Date = new Date(),
  weekStart: WeekStart = 1
): Promise<TaskStats> {
  const rows = await Task.find(await myWorkTaskFilter(userId))
    .select({ _id: 0, status: 1, priority: 1, dueDate: 1, createdAt: 1, completedAt: 1 })
    .lean<StatsTaskRow[]>();
  return computeTaskStats(rows, timeZone, now, weekStart);
}
