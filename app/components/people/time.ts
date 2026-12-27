import { intlLocale, type Locale } from '@/i18n/locale';
import { loadedMessages } from '@/i18n/messages/loaded';

// Short relative times for lists (chat conversations, invites). `locale` = useLocale().locale; English when
// left out, so older callers keep their English text until they pass it.

/**
 * Chrome's Hebrew Intl.RelativeTimeFormat appends the number to the one / two forms ("לפני דקה (1)",
 * "לפני יומיים (2)") — the words already say it.
 */
const dropCountEcho = (text: string) => text.replace(/\s*\(\d+\)$/, '');

/**
 * "just now", "5m ago", "3h ago", "2d ago", then a date ("Dec 2", or "Dec 2, 2025" in another year). Hebrew spells
 * the units out ("לפני 5 דקות", "לפני שעתיים" — narrow would give "לפני 5 דק׳", "לפני 3 שע׳").
 */
export function relativeTime(iso: string, now: number = Date.now(), locale: Locale = 'en'): string {
  const then = new Date(iso);
  const seconds = Math.round((now - then.getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return loadedMessages(locale).people.justNow;
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'always', style: locale === 'he' ? 'long' : 'narrow' });
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return dropCountEcho(rtf.format(-minutes, 'minute'));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return dropCountEcho(rtf.format(-hours, 'hour'));
  const days = Math.floor(hours / 24);
  if (days < 7) return dropCountEcho(rtf.format(-days, 'day'));
  const sameYear = then.getFullYear() === new Date(now).getFullYear();
  return then.toLocaleDateString(intlLocale(locale), {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** "December 2026" / "דצמבר 2026" */
export const monthYear = (iso: string, locale: Locale = 'en') =>
  new Date(iso).toLocaleDateString(intlLocale(locale), { month: 'long', year: 'numeric' });
