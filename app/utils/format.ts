import { intlLocale, weekStartOf, type Locale } from '@/i18n/locale';

// Dates, times and numbers in the chosen language, all through Intl — no component hard-codes 'en-US'.
// In a component: const { locale } = useLocale(); formatDate(date, locale). Digits stay Western in Hebrew.
// A date-only key ('2026-12-26') must become a local Date first (utils/date.ts): new Date('2026-12-26') is
// UTC midnight, the day before west of Greenwich.

type DateInput = Date | number;

export function formatDate(
  value: DateInput,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), options).format(value);
}

export function formatTime(
  value: DateInput,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
): string {
  return new Intl.DateTimeFormat(intlLocale(locale), options).format(value);
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(locale), options).format(value);
}

/**
 * Hebrew relative-time data repeats the number after its one / two forms ("לפני דקה (1)", "לפני שעתיים (2)",
 * Chrome and Node alike) — the word already says it, so the bracket goes.
 */
const dropCountEcho = (text: string) => text.replace(/\s*\(\d+\)$/, '');

/** Days from today as words: "today", "tomorrow", "in 3 days", "2 days ago" (and the Hebrew forms) */
export function formatRelativeDays(days: number, locale: Locale): string {
  return dropCountEcho(new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' }).format(days, 'day'));
}

/** "now", "5 minutes ago", "in 2 hours", "3 days ago"… — the largest unit that fits, up to weeks */
export function formatTimeAgo(value: DateInput, locale: Locale, now: number = Date.now()): string {
  const seconds = Math.round((Number(value) - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });
  const abs = Math.abs(seconds);
  if (abs < 45) return rtf.format(0, 'second');
  if (abs < 45 * 60) return dropCountEcho(rtf.format(Math.round(seconds / 60), 'minute'));
  if (abs < 22 * 3600) return dropCountEcho(rtf.format(Math.round(seconds / 3600), 'hour'));
  if (abs < 6 * 86400) return dropCountEcho(rtf.format(Math.round(seconds / 86400), 'day'));
  return dropCountEcho(rtf.format(Math.round(seconds / (7 * 86400)), 'week'));
}

/**
 * The seven weekday names in the language's week order (Hebrew from Sunday, English from Monday).
 * 2023-01-01 was a Sunday, so day d of that week is January 1 + d.
 */
export function weekdayNames(locale: Locale, style: 'narrow' | 'short' | 'long' = 'short'): string[] {
  const format = new Intl.DateTimeFormat(intlLocale(locale), { weekday: style });
  const start = weekStartOf(locale);
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(2023, 0, 1 + ((start + i) % 7))));
}

/** A month's name, month0 = 0 for January */
export function monthName(month0: number, locale: Locale, style: 'short' | 'long' = 'long'): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { month: style }).format(new Date(2023, month0, 1));
}
