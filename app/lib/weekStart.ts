// Which day a week starts on (CLAUDE.md Stage 5, decision 8): Sunday in Hebrew, Monday in English. The client
// sends it with the week-based requests (GET /api/agenda/week, GET /api/stats) as ?weekStart=0|1.

/** 0 = Sunday, 1 = Monday (Date#getUTCDay numbering) */
export type WeekStart = 0 | 1;

/** ?weekStart= → 0 or 1; missing / anything else → 1 (Monday, the behaviour before Stage 5) */
export const weekStartParam = (value: string | null | undefined): WeekStart => (value === '0' ? 0 : 1);

/** How many days a weekday (0 = Sunday … 6) is after the first day of its week */
export const daysIntoWeek = (weekday: number, weekStart: WeekStart): number => (weekday - weekStart + 7) % 7;
