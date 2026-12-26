/** Number and day formatting shared by the Charts page. Day keys are local YYYY-MM-DD from the server. */
import { formatDate } from '@/utils/format';
import type { Locale } from '@/i18n/locale';

// A key is a calendar day, not an instant: format it in UTC so the browser's zone can't move it
const keyDate = (key: string) => new Date(`${key}T00:00:00Z`);

/** "Nov 27" / "27 בנוב׳" */
export const shortDay = (key: string, locale: Locale) =>
  formatDate(keyDate(key), locale, { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** "Thu" / "יום ה׳" */
export const weekdayShort = (key: string, locale: Locale) =>
  formatDate(keyDate(key), locale, { timeZone: 'UTC', weekday: 'short' });

/** "Thu, Nov 27" / "יום ה׳, 27 בנוב׳" */
export const longDay = (key: string, locale: Locale) =>
  formatDate(keyDate(key), locale, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

/**
 * A share as a whole percent that never overstates: 199 of 200 is 99%, not 100%, and 1 of 300
 * is 1%, not 0% — "100%" and "0%" are kept for exactly all and exactly none.
 */
export function formatPercent(share: number): string {
  let pct = Math.round(share * 100);
  if (pct === 100 && share < 1) pct = 99;
  if (pct === 0 && share > 0) pct = 1;
  return `${pct}%`;
}

/** Top of a count axis: the max itself while small, else a round 1 / 2 / 5 × 10ⁿ at or above it */
export function niceCeiling(max: number): number {
  if (max <= 5) return Math.max(1, Math.ceil(max));
  const magnitude = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 5, 10]) {
    if (step * magnitude >= max) return step * magnitude;
  }
  return 10 * magnitude;
}

/** Axis ticks for a count axis topping at `top`: 0, the middle when it's a whole number, top */
export const countTicks = (top: number) => (top % 2 === 0 ?[0, top / 2, top] : [0, top]);
