/**
 * The app's languages and everything that follows from the choice: text direction, the Intl locale, the
 * first day of the week, which way time runs. Pure — the server (root layout, API routes) and the client
 * share it.
 */

export const LOCALES = ['en', 'he'] as const;
export type Locale = (typeof LOCALES)[number];
export type Direction = 'ltr' | 'rtl';

export const DEFAULT_LOCALE: Locale = 'en';

/** Cookie with the choice: the root layout reads it so <html lang dir> is right on the first paint */
export const LOCALE_COOKIE = 'tm_locale';
/** One year, in seconds */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (LOCALES as readonly string[]).includes(value);

export const dirOf = (locale: Locale): Direction => (locale === 'he' ? 'rtl' : 'ltr');

/** Each language's name in its own language — what the switch shows */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', he: 'עברית' };

/** The other language (the switch offers it) */
export const otherLocale = (locale: Locale): Locale => (locale === 'he' ? 'en' : 'he');

/** The tag given to Intl (dates, numbers, plurals). Digits stay Western in both (he-IL's default). */
export const intlLocale = (locale: Locale): string => (locale === 'he' ? 'he-IL' : 'en-US');

/** First day of the week, 0 = Sunday: Hebrew follows Israel (Sunday), English stays on Monday */
export const weekStartOf = (locale: Locale): 0 | 1 => (locale === 'he' ? 0 : 1);

/** Hebrew timelines and charts run right → left: the names sit on the right, time moves away from them */
export const timeRunsRightToLeft = (locale: Locale): boolean => dirOf(locale) === 'rtl';

/**
 * The best supported language in an Accept-Language header, by weight, then by order ('iw' is the old
 * code for Hebrew). null when none of them is supported.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
      const weight = q === undefined ? 1 : Number(q.slice(2));
      return { lang: tag.trim().toLowerCase().split('-')[0], weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((entry) => entry.lang && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  for (const { lang } of ranked) {
    const code = lang === 'iw' ? 'he' : lang;
    if (isLocale(code)) return code;
  }
  return null;
}

/** The locale cookie's value in a raw Cookie header */
export function localeFromCookieHeader(header: string | null | undefined): Locale | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === LOCALE_COOKIE) {
      const value = rest.join('=').trim();
      return isLocale(value) ? value : null;
    }
  }
  return null;
}

/** The saved choice (cookie) → else the browser's languages → else English */
export function resolveLocale(
  cookieValue: string | null | undefined,
  acceptLanguage: string | null | undefined
): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  return localeFromAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE;
}
