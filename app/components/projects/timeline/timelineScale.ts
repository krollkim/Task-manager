import { addDaysToKey, daysBetween } from '@/lib/projectRules';
import { timeRunsRightToLeft } from '@/components/charts/timeAxis';
import type React from 'react';
import type { MilestoneInput } from '@/types/project';

// Stage 4 — the milestones timeline's geometry (PT). Pure: days ↔ pixels, the visible range, header ticks,
// grid lines, bar geometry and the drag math. Days are 'YYYY-MM-DD' keys stepped in UTC (lib/projectRules),
// so a daylight-saving change can never add or lose a day. No React — shared by the component and the tests.
//
// Direction of time: one switch for the whole app — charts/timeAxis.timeRunsRightToLeft (LTR today). Every
// horizontal position (edgeStyle), pointer delta, arrow key and scroll target below goes through it.

export type TimelineZoom = 'weeks' | 'months' | 'quarters';

/** Weeks → one tick a day · Months → one a week · Quarters → one a month */
export const TIMELINE_ZOOMS: ReadonlyArray<{ id: TimelineZoom; label: string; pxPerDay: number }> = [
  { id: 'weeks', label: 'Weeks', pxPerDay: 32 },
  { id: 'months', label: 'Months', pxPerDay: 8 },
  { id: 'quarters', label: 'Quarters', pxPerDay: 2.5 },
];

export const DEFAULT_ZOOM: TimelineZoom = 'months';

export const pxPerDayOf = (zoom: TimelineZoom): number =>
  (TIMELINE_ZOOMS.find((z) => z.id === zoom) ?? TIMELINE_ZOOMS[1]).pxPerDay;

export const isTimelineZoom = (value: unknown): value is TimelineZoom =>
  typeof value === 'string' && TIMELINE_ZOOMS.some((z) => z.id === value);

// ---------------------------------------------------------------------------------------------------------
// Calendar units (UTC arithmetic on day keys)

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const partsOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
};
const keyOfUtc = (y: number, monthIndex: number, d: number) => new Date(Date.UTC(y, monthIndex, d)).toISOString().slice(0, 10);

/** 0 = Sunday … 6 = Saturday */
export const weekdayOf = (key: string): number => {
  const { y, m, d } = partsOf(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** Weeks start on Monday, like the agenda's and Charts' weeks */
export const startOfWeek = (key: string): string => addDaysToKey(key, -((weekdayOf(key) + 6) % 7));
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

/** "Dec 1" · with the year: "Dec 1, 2027" */
export function formatDayKey(key: string, withYear = false): string {
  const { y, m, d } = partsOf(key);
  return `${MONTH_SHORT[m - 1]} ${d}${withYear ? `, ${y}` : ''}`;
}

/**
 * A span as people read it, the year only when it isn't this year's: "Dec 1 – Dec 14" · "Mar 1 – Mar 14, 2028" ·
 * "Dec 28, 2026 – Jan 4, 2027" · one day: "Dec 1".
 */
export function formatSpan(span: { start: string; end: string }, todayKey: string): string {
  const startYear = span.start.slice(0, 4);
  const endYear = span.end.slice(0, 4);
  const thisYear = todayKey.slice(0, 4);
  if (span.start === span.end) return formatDayKey(span.start, startYear !== thisYear);
  if (startYear !== endYear) return `${formatDayKey(span.start, true)} – ${formatDayKey(span.end, true)}`;
  return `${formatDayKey(span.start)} – ${formatDayKey(span.end)}${startYear !== thisYear ? `, ${startYear}` : ''}`;
}

export const daysLabel = (days: number): string => `${days} ${days === 1 ? 'day' : 'days'}`;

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

function alignStart(key: string, zoom: TimelineZoom) {
  return zoom === 'weeks' ? startOfWeek(key) : startOfMonth(key);
}
function alignEnd(key: string, zoom: TimelineZoom) {
  return zoom === 'weeks' ? addDaysToKey(startOfWeek(key), 6) : endOfMonth(key);
}

/**
 * The days the grid covers: every given day and today, a little room before, room for the last label after,
 * aligned to whole weeks (Weeks zoom) or whole months (Months / Quarters), and at least `minWidthPx` wide so
 * the grid fills the card.
 */
export function timelineRange(keys: readonly string[], todayKey: string, zoom: TimelineZoom, minWidthPx = 0): TimelineRange {
  const ppd = pxPerDayOf(zoom);
  let first = todayKey;
  let last = todayKey;
  for (const key of keys) {
    if (key < first) first = key;
    if (key > last) last = key;
  }
  const lead = LEAD_DAYS[zoom];
  const trail = Math.max(lead, Math.ceil(LABEL_ROOM_PX / ppd));
  const start = alignStart(addDaysToKey(first, -lead), zoom);
  let end = alignEnd(addDaysToKey(last, trail), zoom);
  const minDays = Math.ceil(minWidthPx / ppd);
  if (daysBetween(start, end) + 1 < minDays) end = alignEnd(addDaysToKey(start, minDays - 1), zoom);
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
  /** Saturday + Sunday bands (Weeks zoom only) */
  weekends: Array<{ key: string; offset: number; days: number }>;
}

function clipped(range: TimelineRange, first: string, last: string) {
  const from = first < range.start ? range.start : first;
  const to = last > range.end ? range.end : last;
  return { offset: daysBetween(range.start, from), days: daysBetween(from, to) + 1 };
}

function monthSegments(range: TimelineRange, long: boolean): TimelineSegment[] {
  const list: TimelineSegment[] = [];
  for (let month = startOfMonth(range.start); month <= range.end; month = addMonths(month, 1)) {
    const { y, m } = partsOf(month);
    list.push({ key: month, label: `${(long ? MONTH_LONG : MONTH_SHORT)[m - 1]} ${y}`, ...clipped(range, month, endOfMonth(month)) });
  }
  return list;
}

/** Ticks, grid lines and weekend bands for a range at a zoom */
export function timelineTicks(range: TimelineRange, zoom: TimelineZoom): TimelineTicks {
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
      lower.push({ key, label: String(partsOf(key).d), sub: WEEKDAY_SHORT[weekday], offset: i, days: 1, weekend: weekday === 0 || weekday === 6 });
      if (weekday === 1 || firstOfMonth) line(key, firstOfMonth);
      if (weekday === 6) weekends.push({ key, offset: i, days: Math.min(2, range.days - i) });
      else if (weekday === 0 && i === 0) weekends.push({ key, offset: 0, days: 1 });
    }
    return { upper: monthSegments(range, true), lower, lines, weekends };
  }

  if (zoom === 'months') {
    for (let monday = startOfWeek(range.start); monday <= range.end; monday = addDaysToKey(monday, 7)) {
      const span = clipped(range, monday, addDaysToKey(monday, 6));
      // The partial week before the first Monday keeps its column but no label
      lower.push({ key: monday, label: monday >= range.start ? formatDayKey(monday) : '', ...span });
      line(monday, false);
    }
    for (let month = startOfMonth(range.start); month <= range.end; month = addMonths(month, 1)) line(month, true);
    // A month start that is also a Monday: one strong line, not two
    const strong = new Set(lines.filter((l) => l.strong).map((l) => l.offset));
    return { upper: monthSegments(range, true), lower, lines: lines.filter((l) => l.strong || !strong.has(l.offset)), weekends };
  }

  // Quarters
  const upper: TimelineSegment[] = [];
  for (let quarter = startOfQuarter(range.start); quarter <= range.end; quarter = addMonths(quarter, 3)) {
    upper.push({ key: quarter, label: `Q${quarterOf(quarter)} ${quarter.slice(0, 4)}`, ...clipped(range, quarter, addDaysToKey(addMonths(quarter, 3), -1)) });
  }
  for (let month = startOfMonth(range.start); month <= range.end; month = addMonths(month, 1)) {
    lower.push({ key: month, label: MONTH_SHORT[partsOf(month).m - 1], ...clipped(range, month, endOfMonth(month)) });
    line(month, quarterOf(month) !== quarterOf(addMonths(month, -1)));
  }
  return { upper, lower, lines, weekends };
}

/**
 * A span for a row, where room is short: years left out while both days are within half a year of today (the
 * month names can't be mistaken then) — "Dec 20 – Jan 3"; otherwise as formatSpan.
 */
export function formatSpanCompact(span: { start: string; end: string }, todayKey: string): string {
  const near = (key: string) => Math.abs(daysBetween(todayKey, key)) <= 183;
  if (!near(span.start) || !near(span.end)) return formatSpan(span, todayKey);
  return span.start === span.end ? formatDayKey(span.start) : `${formatDayKey(span.start)} – ${formatDayKey(span.end)}`;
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
// Positions (measured from the edge where time starts: the left in LTR)

/** A one-day bar at Quarters zoom would be 2.5 px wide; it's drawn at least this wide, centered on its day */
export const MIN_BAR_PX = 10;

export function barGeometry(span: { start: string; end: string }, range: Pick<TimelineRange, 'start'>, ppd: number): { x: number; width: number } {
  const x = dayOffset(range, span.start) * ppd;
  const width = (daysBetween(span.start, span.end) + 1) * ppd;
  return width >= MIN_BAR_PX ? { x, width } : { x: x + width / 2 - MIN_BAR_PX / 2, width: MIN_BAR_PX };
}

/** CSS for a position `px` from the time-end edge (the right in LTR) */
export const farEdgeStyle = (px: number): { left: number } | { right: number } => (timeRunsRightToLeft() ? { left: px } : { right: px });

/** CSS that centers an element on time-x `px` */
export const centeredOn = (px: number): React.CSSProperties =>
  timeRunsRightToLeft() ? { right: px, transform: 'translateX(50%)' } : { left: px, transform: 'translateX(-50%)' };

/** The middle of today's column */
export const todayX = (range: Pick<TimelineRange, 'start'>, todayKey: string, ppd: number): number => (dayOffset(range, todayKey) + 0.5) * ppd;

/** CSS for a position `px` from the time-start edge */
export const edgeStyle = (px: number): { left: number } | { right: number } => (timeRunsRightToLeft() ? { right: px } : { left: px });

/** The scroll position that puts time-x `px` at `fraction` of a viewport `viewportPx` wide (a third by default) */
export function scrollLeftFor(px: number, viewportPx: number, fraction = 1 / 3): number {
  const target = Math.max(0, Math.round(px - viewportPx * fraction));
  // An RTL scroller counts scrollLeft from 0 down to negative values
  return timeRunsRightToLeft() ? -target : target;
}

/** The day under time-x `px` */
export const dayAtPx = (range: Pick<TimelineRange, 'start'>, px: number, ppd: number): string =>
  addDaysToKey(range.start, Math.floor(Math.max(0, px) / ppd));

/** How far a scroller is from its time-start edge, in px (≥ 0 either way) */
export const scrolledFromStart = (scrollLeft: number): number => Math.abs(scrollLeft);

/** A scroll adjustment of `px` toward later time, as a scrollLeft delta */
export const scrollDelta = (px: number): number => (timeRunsRightToLeft() ? -px : px);

/** Arrow keys move along time as drawn: → is later in LTR. 0 = not ← / →. */
export function dayStepForKey(key: string): -1 | 0 | 1 {
  const later = timeRunsRightToLeft() ? 'ArrowLeft' : 'ArrowRight';
  const earlier = timeRunsRightToLeft() ? 'ArrowRight' : 'ArrowLeft';
  return key === later ? 1 : key === earlier ? -1 : 0;
}

// ---------------------------------------------------------------------------------------------------------
// Dragging a bar

/** Pointer travel (px) before a press becomes a drag — less is a click and opens the sheet */
export const DRAG_THRESHOLD_PX = 4;

export const passedThreshold = (dx: number, dy: number): boolean => Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;

/** Whole days for a horizontal pointer travel of `dxPx` (screen px, + = rightward), later = positive */
export function daysForPointer(dxPx: number, ppd: number): number {
  const raw = (timeRunsRightToLeft() ? -dxPx : dxPx) / ppd;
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
export function zoneAt(xFromLeftPx: number, barWidthPx: number): DragMode {
  const handle = handleWidth(barWidthPx);
  if (handle === 0) return 'move';
  const leftEdge: DragMode = timeRunsRightToLeft() ? 'end' : 'start';
  const rightEdge: DragMode = timeRunsRightToLeft() ? 'start' : 'end';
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
