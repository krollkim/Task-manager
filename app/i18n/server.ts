import { MESSAGES, type Messages } from './messages';
import { localeFromCookieHeader, resolveLocale, type Locale } from './locale';

/** The language a request asks for: the tm_locale cookie, else its Accept-Language, else English */
export function localeFromRequest(request: Request): Locale {
  return resolveLocale(localeFromCookieHeader(request.headers.get('cookie')), request.headers.get('accept-language'));
}

/** The dictionary for server-made text (API error sentences, emails): getT(localeFromRequest(request)).server… */
export const getT = (locale: Locale): Messages => MESSAGES[locale];
