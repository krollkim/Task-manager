// Calendar-day helpers. A "day" is a local YYYY-MM-DD string — never derive it
// from toISOString() (UTC), which shifts local midnight to the previous day in UTC+ zones.

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of `date` as YYYY-MM-DD. */
export const formatLocalDate = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** 'YYYY-MM-DD' (or an ISO string starting with it) → local midnight of that day. */
export const parseLocalDate = (value: string): Date => {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** New Date `days` calendar days after `date` (local, DST-safe). */
export const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * Day key of a date coming from the API. Date-only fields are stored at UTC midnight
 * ("2026-11-27T00:00:00.000Z"), so the day is the first 10 chars, not the local reading.
 */
export const toDateKey = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  if (value instanceof Date) return formatLocalDate(value);
  return value.slice(0, 10);
};
