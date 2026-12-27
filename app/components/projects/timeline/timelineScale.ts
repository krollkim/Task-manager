import { addDaysToKey, daysBetween } from '@/lib/projectRules';
import { timeRunsRightToLeft, weekStartOf, type Locale } from '@/i18n/locale';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';
import { formatDate } from '@/utils/format';
import type React from 'react';
import type { MilestoneInput } from '@/types/project';

// Stage 4 — the milestones timeline's geometry (PT). Pure: days ↔ pixels, the visible range, header ticks,
// grid lines, bar geometry and the drag math. Days are 'YYYY-MM-DD' keys stepped in UTC (lib/projectRules),
// so a daylight-saving change can never add or lose a day. No React — shared by the component and the tests.
//
// Direction of time follows the language (i18n/locale.timeRunsRightToLeft: Hebrew runs right → left). Every
// horizontal position (edgeStyle), pointer delta, arrow key and scroll target below takes the locale. The
// first day of a week follows it too (weekStartOf: Sunday in Hebrew, Monday in English).

export type TimelineZoom = 'weeks' | 'months' | 'quarters';

/** Weeks → one tick a day · Months → one a week · Quarters → one a month (the words: projects.timeline.zoom) */
export const TIMELINE_ZOOMS: ReadonlyArray<{ id: TimelineZoom; pxPerDay: number }> = [
  { id: 'weeks', pxPerDay: 32 },
  { id: 'months', pxPerDay: 8 },
  { id: 'quarters', pxPerDay: 2.5 },
];

export const DEFAULT_ZOOM: TimelineZoom = 'months';

export const pxPerDayOf = (zoom: TimelineZoom): number =>
  (TIMELINE_ZOOMS.find((z) => z.id === zoom) ?? TIMELINE_ZOOMS[1]).pxPerDay;

export const isTimelineZoom = (value: unknown): value is TimelineZoom =>
  typeof value === 'string' && TIMELINE_ZOOMS.some((z) => z.id === value);

// ---------------------------------------------------------------------------------------------------------
// Calendar units (UTC arithmetic on day keys)

const partsOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
};
const keyOfUtc = (y: number, monthIndex: number, d: number) => new Date(Date.UTC(y, monthIndex, d)).toISOString().slice(0, 10);
/** The key's day at UTC midnight (format it with timeZone UTC — the same day in every zone) */
const dateOfKey = (key: string) => {
  const { y, m, d } = partsOf(key);
  return new Date(Date.UTC(y, m - 1, d));
};

/** 0 = Sunday … 6 = Saturday */
export const weekdayOf = (key: string): number => {
  const { y, m, d } = partsOf(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** The first day of the week holding `key`; weeks start on `weekStart` (0 = Sunday, 1 = Monday — i18n weekStartOf) */
export const startOfWeek = (key: string, weekStart = 1): string => addDaysToKey(key, -((weekdayOf(key) - weekStart + 7) % 7));
export const startOfMonth = (key: string): string => `${key.slice(0, 8)}01`;
export const endOfMonth = (key: string): string => {
  const { y, m } = partsOf(key);
  return keyOfUtc(y, m, 0); // day 0 of the next month = the last day of this one
};
/** The first day of the month `months` after the month of `key` */
export const addMonths = (key: string, months: number): string => {
  const { y, m } = partsOf(key);
  return keyOfUtc(y, m - 1 + months, 1);
};
export const startOfQuarter = (key: string): string => {
  const { y, m } = partsOf(key);
  return keyOfUtc(y, Math.floor((m - 1) / 3) * 3, 1);
};
export const quarterOf = (key: string): number => Math.floor((partsOf(key).m - 1) / 3) + 1;

// ---------------------------------------------------------------------------------------------------------
// Words

/** "Dec 1" · with the year: "Dec 1, 2027" (Hebrew: "1 בדצמ׳" · "1 בדצמ׳ 2027") */
export function formatDayKey(key: string, withYear = false, locale: Locale = 'en'): string {
  return formatDate(dateOfKey(key), locale, { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
}

/**
 * A span as people read it, the year only when it isn't this year's: "Dec 1 – Dec 14" · "Mar 1 – Mar 14, 2028" ·
 * "Dec 28, 2026 – Jan 4, 2027" · one day: "Dec 1".
 */
export function formatSpan(span: { start: string; end: string }, todayKey: string, locale: Locale = 'en'): string {
  const startYear = span.start.slice(0, 4);
  const endYear = span.end.slice(0, 4);
  const thisYear = todayKey.slice(0, 4);
  if (span.start === span.end) return formatDayKey(span.start, startYear !== thisYear, locale);
  if (startYear !== endYear) return `${formatDayKey(span.start, true, locale)} – ${formatDayKey(span.end, true, locale)}`;
  return `${formatDayKey(span.start, false, locale)} – ${formatDayKey(span.end, startYear !== thisYear, locale)}`;
}

/** "14 days" (Hebrew: "יום אחד" · "יומיים" · "14 ימים") */
export const daysLabel = (days: number, m: Messages = loadedMessages()): string => m.projects.timeline.days(days);

// ---------------------------------------------------------------------------------------------------------
// The range the grid shows

export interface TimelineRange {
  /** First and last day shown (both included) */
  start: string;
  end: string;
  days: number;
}

/** Room after the latest bar for its "71% · In progress" label */
export const LABEL_ROOM_PX = 184;

const LEAD_DAYS: Record<TimelineZoom, number> = { weeks: 7, months: 14, quarters: 31 };

function alignStart(key: string, zoom: TimelineZoom, weekStart: number) {
  return zoom === 'weeks' ? startOfWeek(key, weekStart) : startOfMonth(key);
}
function alignEnd(key: string, zoom: TimelineZoom, weekStart: number) {
  return zoom === 'weeks' ? addDaysToKey(startOfWeek(key, weekStart), 6) : endOfMonth(key);
}

/**
 * The days the grid covers: every given day and today, a little room before, room for the last label after,
 * aligned to whole weeks (Weeks zoom) or whole months (Months / Quarters), and at least `minWidthPx` wide so
 * the grid fills the card.
 */
export function timelineRange(
  keys: readonly string[],
  todayKey: string,
  zoom: TimelineZoom,
  minWidthPx = 0,
  locale: Locale = 'en'
): TimelineRange {
  const ppd = pxPerDayOf(zoom);
  const weekStart = weekStartOf(locale);
  let first = todayKey;
  let last = todayKey;
  for (const key of keys) {
    if (key < first) first = key;
    if (key > last) last = key;
  }
  const lead = LEAD_DAYS[zoom];
  const trail = Math.max(lead, Math.ceil(LABEL_ROOM_PX / ppd));
  const start = alignStart(addDaysToKey(first, -lead), zoom, weekStart);
  let end = alignEnd(addDaysToKey(last, trail), zoom, weekStart);
  const minDays = Math.ceil(minWidthPx / ppd);
  if (daysBetween(start, end) + 1 < minDays) end = alignEnd(addDaysToKey(start, minDays - 1), zoom, weekStart);
  return { start, end, days: daysBetween(start, end) + 1 };
}

/** Days from the range's first day (may be negative / past the end for days outside it) */
export const dayOffset = (range: Pick<TimelineRange, 'start'>, key: string): number => daysBetween(range.start, key);

// ---------------------------------------------------------------------------------------------------------
// Header ticks and grid lines

/** A stretch of the upper header row (a month, or a quarter) clipped to the range */
export interface TimelineSegment {
  key: string;
  label: string;
  /** Days from the range start */
  offset: number;
  days: number;
}

/** One label of the lower header row (a day, a week, a month) */
export interface TimelineTick {
  key: string;
  label: string;
  /** Second line (Weeks zoom: the weekday) */
  sub?: string;
  offset: number;
  days: number;
  weekend?: boolean;
}

/** A vertical line in the grid, at the start of day `offset` */
export interface TimelineLine {
  key: string;
  offset: number;
  strong: boolean;
}

export interface TimelineTicks {
  upper: TimelineSegment[];
  lower: TimelineTick[];
  lines: TimelineLine[];
  /** Weekend bands — the last two days of the week: Sat + Sun (English), Fri + Sat (Hebrew); Weeks zoom only */
  weekends: Array<{ key: string; offset: number; days: number }>;
}

function clipped(range: TimelineRange, first: string, last: string) {
  const from = first < range.start ? range.start : first;
  const to = last > range.end ? range.end : last;
  return { offset: daysBetween(range.start, from), days: daysBetween(from, to) + 1 };
}

function monthSegments(range: TimelineRange, locale: Locale): TimelineSegment[] {
  const list: TimelineSegment[] = [];
  for (let month = startOfMonth(range.start); month <= range.end; month = addMonths(month, 1)) {
    const label = formatDate(dateOfKey(month), locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    list.push({ key: month, label, ...clipped(range, month, endOfMonth(month)) });
  }
  return list;
}

/** Ticks, grid lines and weekend bands for a range at a zoom, in a language (words, week start) */
export function timelineTicks(range: TimelineRange, zoom: TimelineZoom, locale: Locale = 'en', m: Messages = loadedMessages()): TimelineTicks {
  const weekStart = weekStartOf(locale);
  const weekendFirst = (weekStart + 5) % 7;
  const weekendLast = (weekStart + 6) % 7;
  const lower: TimelineTick[] = [];
  const lines: TimelineLine[] = [];
  const weekends: TimelineTicks['weekends'] = [];
  const line = (key: string, strong: boolean) => {
    const offset = daysBetween(range.start, key);
    if (offset > 0 && offset < range.days) lines.push({ key, offset, strong });
  };

  if (zoom === 'weeks') {
    for (let i = 0; i < range.days; i++) {
      const key = addDaysToKey(range.start, i);
      const weekday = weekdayOf(key);
      const firstOfMonth = key.endsWith('-01');
      const weekend = weekday === weekendFirst || weekday === weekendLast;
      lower.push({ key, label: String(partsOf(key).d), sub: m.projects.timeline.weekdays[weekday], offset: i, days: 1, weekend });
      if (weekday === weekStart || firstOfMonth) line(key, firstOfMonth);
      if (weekday === weekendFirst) weekends.push({ key, offset: i, days: Math.min(2, range.days - i) });
      else if (weekday === weekendLast && i === 0) weekends.push({ key, offset: 0, days: 1 });
    }
    return { upper: monthSegments(range, locale), lower, lines, weekends };
  }

  if (zoom === 'months') {
    for (let week = startOfWeek(range.start, weekStart); week <= range.end; week = addDaysToKey(week, 7)) {
      const span = clipped(range, week, addDaysToKey(week, 6));
      // The partial week before the first week start keeps its column but no label
      lower.push({ key: week, label: week >= range.start ? weekTickLabel(week, locale) : '', ...span });
      line(week, false);
    }
    for (let month = startOfMonth(range.start); month <= range.end; month = addMonths(month, 1)) line(month, true);
    // A month start that is also a week start: one strong line, not two
    const strong = new Set(lines.filter((l) => l.strong).map((l) => l.offset));
    return { upper: monthSegments(range, locale), lower, lines: lines.filter((l) => l.strong || !strong.has(l.offset)), weekends };
  }

  // Quarters
  const upper: TimelineSegment[] = [];
  for (let quarter = startOfQuarter(range.start); quarter <= range.end; quarter = addMonths(quarter, 3)) {
    upper.push({
      key: quarter,
      label: m.projects.timeline.quarter(quarterOf(quarter), quarter.slice(0, 4)),
      ...clipped(range, quarter, addDaysToKey(addMonths(quarter, 3), -1)),
    });
  }
  for (let month = startOfMonth(range.start); month <= range.end; month = addMonths(month, 1)) {
    const label = formatDate(dateOfKey(month), locale, { month: 'short', timeZone: 'UTC' });
    lower.push({ key: month, label, ...clipped(range, month, endOfMonth(month)) });
    line(month, quarterOf(month) !== quarterOf(addMonths(month, -1)));
  }
  return { upper, lower, lines, weekends };
}

/**
 * A Months-zoom week label: "Dec 14" — or, where the language's short form is too wide for a week's column
 * (Hebrew "14 בדצמ׳"), the day and month as numbers ("14.12"); the month name is in the row above anyway
 */
function weekTickLabel(key: string, locale: Locale): string {
  const short = formatDayKey(key, false, locale);
  return labelFits(short, 7 * pxPerDayOf('months'))
    ? short
    : formatDate(dateOfKey(key), locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
}

/**
 * A span for a row, where room is short: years left out while both days are within half a year of today (the
 * month names can't be mistaken then) — "Dec 20 – Jan 3"; otherwise as formatSpan.
 */
export function formatSpanCompact(span: { start: string; end: string }, todayKey: string, locale: Locale = 'en'): string {
  const near = (key: string) => Math.abs(daysBetween(todayKey, key)) <= 183;
  if (!near(span.start) || !near(span.end)) return formatSpan(span, todayKey, locale);
  return span.start === span.end
    ? formatDayKey(span.start, false, locale)
    : `${formatDayKey(span.start, false, locale)} – ${formatDayKey(span.end, false, locale)}`;
}

/**
 * Weeks zoom has a labelled column per day, so today's own column says "Today" (in place of its weekday); a pill
 * on top would cover the neighbours' labels. Months / Quarters draw the pill over the ticks instead.
 */
export const todayPillShown = (zoom: TimelineZoom): boolean => zoom !== 'weeks';
export const isTodayTick = (tick: TimelineTick, zoom: TimelineZoom, todayKey: string): boolean => zoom === 'weeks' && tick.key === todayKey;

/** Half the width of the "Today" pill in the header (px; measured 50 px wide, plus 1 px of room) */
export const TODAY_PILL_HALF_PX = 26;

/** Where a Months / Quarters tick's text sits (px from the time-start edge): 6 px in, ≈ 7 px a character */
export function tickTextBox(tick: TimelineTick, ppd: number): { from: number; to: number } {
  const from = tick.offset * ppd + 6;
  return { from, to: from + tick.label.length * 7 };
}

/** A tick whose text the "Today" pill would cover (its label is left out) */
export function hiddenByToday(tick: TimelineTick, ppd: number, zoom: TimelineZoom, todayPx: number): boolean {
  if (!todayPillShown(zoom)) return false;
  const box = tickTextBox(tick, ppd);
  return box.to > todayPx - TODAY_PILL_HALF_PX && box.from < todayPx + TODAY_PILL_HALF_PX;
}

/** A label fits its box (≈ 7 px a character at 12 px, plus padding) — a clipped first segment may be too narrow */
export const labelFits = (label: string, widthPx: number): boolean => label.length * 7 + 10 <= widthPx;

/** Items overlapping the pixel window [fromPx, toPx] (only those are rendered — large ranges stay light) */
export function inWindow<T extends { offset: number; days?: number }>(items: readonly T[], ppd: number, fromPx: number, toPx: number): T[] {
  return items.filter((item) => (item.offset + (item.days ?? 0)) * ppd >= fromPx && item.offset * ppd <= toPx);
}

/** The rendered window, in whole chunks around what's visible, so scrolling re-renders only now and then */
export const WINDOW_CHUNK_PX = 1024;
export function renderWindow(scrolledPx: number, viewportPx: number): { from: number; to: number } {
  const from = Math.max(0, (Math.floor(scrolledPx / WINDOW_CHUNK_PX) - 1) * WINDOW_CHUNK_PX);
  const to = (Math.ceil((scrolledPx + viewportPx) / WINDOW_CHUNK_PX) + 1) * WINDOW_CHUNK_PX;
  return { from, to };
}

// ---------------------------------------------------------------------------------------------------------
// Positions (measured from the edge where time starts: the left in English, the right in Hebrew)

/** A one-day bar at Quarters zoom would be 2.5 px wide; it's drawn at least this wide, centered on its day */
export const MIN_BAR_PX = 10;

export function barGeometry(span: { start: string; end: string }, range: Pick<TimelineRange, 'start'>, ppd: number): { x: number; width: number } {
  const x = dayOffset(range, span.start) * ppd;
  const width = (daysBetween(span.start, span.end) + 1) * ppd;
  return width >= MIN_BAR_PX ? { x, width } : { x: x + width / 2 - MIN_BAR_PX / 2, width: MIN_BAR_PX };
}

/** CSS for a position `px` from the time-end edge (the right in LTR) */
export const farEdgeStyle = (px: number, locale: Locale = 'en'): { left: number } | { right: number } =>
  timeRunsRightToLeft(locale) ? { left: px } : { right: px };

/** CSS that centers an element on time-x `px` */
export const centeredOn = (px: number, locale: Locale = 'en'): React.CSSProperties =>
  timeRunsRightToLeft(locale) ? { right: px, transform: 'translateX(50%)' } : { left: px, transform: 'translateX(-50%)' };

/** The middle of today's column */
export const todayX = (range: Pick<TimelineRange, 'start'>, todayKey: string, ppd: number): number => (dayOffset(range, todayKey) + 0.5) * ppd;

/** CSS for a position `px` from the time-start edge */
export const edgeStyle = (px: number, locale: Locale = 'en'): { left: number } | { right: number } =>
  timeRunsRightToLeft(locale) ? { right: px } : { left: px };

/** The scroll position that puts time-x `px` at `fraction` of a viewport `viewportPx` wide (a third by default) */
export function scrollLeftFor(px: number, viewportPx: number, fraction = 1 / 3, locale: Locale = 'en'): number {
  const target = Math.max(0, Math.round(px - viewportPx * fraction));
  // An RTL scroller counts scrollLeft from 0 down to negative values
  return timeRunsRightToLeft(locale) ? -target : target;
}

/** The day under time-x `px` */
export const dayAtPx = (range: Pick<TimelineRange, 'start'>, px: number, ppd: number): string =>
  addDaysToKey(range.start, Math.floor(Math.max(0, px) / ppd));

/** How far a scroller is from its time-start edge, in px (≥ 0 either way) */
export const scrolledFromStart = (scrollLeft: number): number => Math.abs(scrollLeft);

/** A scroll adjustment of `px` toward later time, as a scrollLeft delta */
export const scrollDelta = (px: number, locale: Locale = 'en'): number => (timeRunsRightToLeft(locale) ? -px : px);

/** Arrow keys move along time as drawn: → is later in English, ← in Hebrew. 0 = not ← / →. */
export function dayStepForKey(key: string, locale: Locale = 'en'): -1 | 0 | 1 {
  const rtl = timeRunsRightToLeft(locale);
  const later = rtl ? 'ArrowLeft' : 'ArrowRight';
  const earlier = rtl ? 'ArrowRight' : 'ArrowLeft';
  return key === later ? 1 : key === earlier ? -1 : 0;
}

// ---------------------------------------------------------------------------------------------------------
// Dragging a bar

/** Pointer travel (px) before a press becomes a drag — less is a click and opens the sheet */
export const DRAG_THRESHOLD_PX = 4;

export const passedThreshold = (dx: number, dy: number): boolean => Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;

/** Whole days for a horizontal pointer travel of `dxPx` (screen px, + = rightward), later = positive */
export function daysForPointer(dxPx: number, ppd: number, locale: Locale = 'en'): number {
  const raw = (timeRunsRightToLeft(locale) ? -dxPx : dxPx) / ppd;
  // Half a day snaps away from the start point either way (Math.round alone rounds -0.5 up to -0)
  const days = Math.sign(raw) * Math.round(Math.abs(raw));
  return days === 0 ? 0 : days; // never -0
}

/** move = both dates · start / end = that edge (the earlier / later date), never past the other one */
export type DragMode = 'move' | 'start' | 'end';

export interface DaySpan {
  start: string;
  end: string;
}

export function dragSpan(span: DaySpan, mode: DragMode, days: number): DaySpan {
  if (days === 0) return span;
  if (mode === 'move') return { start: addDaysToKey(span.start, days), end: addDaysToKey(span.end, days) };
  if (mode === 'start') {
    const start = addDaysToKey(span.start, days);
    return { start: start <= span.end ? start : span.end, end: span.end };
  }
  const end = addDaysToKey(span.end, days);
  return { start: span.start, end: end >= span.start ? end : span.start };
}

export const sameSpan = (a: DaySpan | null | undefined, b: DaySpan | null | undefined): boolean =>
  !!a && !!b && a.start === b.start && a.end === b.end;

/** The edge zones of a bar (px each side); a narrow bar is all "move" — resize it in the sheet */
export const handleWidth = (barWidthPx: number): number => (barWidthPx >= 24 ? 8 : 0);

/** Which part of a bar a press at `xFromLeftPx` (from the bar's left edge) is on */
export function zoneAt(xFromLeftPx: number, barWidthPx: number, locale: Locale = 'en'): DragMode {
  const handle = handleWidth(barWidthPx);
  if (handle === 0) return 'move';
  const rtl = timeRunsRightToLeft(locale);
  const leftEdge: DragMode = rtl ? 'end' : 'start';
  const rightEdge: DragMode = rtl ? 'start' : 'end';
  if (xFromLeftPx < handle) return leftEdge;
  if (xFromLeftPx > barWidthPx - handle) return rightEdge;
  return 'move';
}

/**
 * The PATCH for a new span, keeping the milestone's shape: a start–end milestone sends both; a one-date
 * milestone (only a start, or only an end) moved as one day keeps its one date; stretched to several days
 * it gets both.
 */
export function spanPatch(milestone: { startDate: string | null; endDate: string | null }, span: DaySpan): MilestoneInput {
  if ((milestone.startDate && milestone.endDate) || span.start !== span.end) return { startDate: span.start, endDate: span.end };
  return milestone.endDate && !milestone.startDate ? { endDate: span.end } : { startDate: span.start };
}

/** The milestone's dates after a PATCH from spanPatch */
export function applySpanPatch(
  milestone: { startDate: string | null; endDate: string | null },
  patch: MilestoneInput
): { startDate: string | null; endDate: string | null } {
  return {
    startDate: patch.startDate !== undefined ? patch.startDate : milestone.startDate,
    endDate: patch.endDate !== undefined ? patch.endDate : milestone.endDate,
  };
}
