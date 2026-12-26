'use client';

import React, { use, useCallback, useRef, useState } from 'react';
import { loadMessages, messagesIfLoaded } from './messages/loaded';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, dirOf, type Locale } from './locale';
import { LocaleContext, type LocaleContextValue } from './LocaleContext';

/**
 * Holds the language for the whole app (root layout, outermost). The server already rendered
 * <html lang dir> from the same choice (cookie, else Accept-Language), so the first paint is right and
 * nothing flips after hydration.
 *
 * Only the page's language comes with the page; the other one is fetched on the first switch. The server
 * has both, so it never waits; in the browser the first render may wait for the dictionary — the Suspense
 * boundary around this provider (root layout) keeps the server's HTML on screen meanwhile.
 */
export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const latest = useRef<Locale>(initialLocale);

  const setLocale = useCallback(async (next: Locale) => {
    latest.current = next;
    const messages = await loadMessages(next);
    if (latest.current !== next) return messages; // a later switch already took over
    setLocaleState(next);
    // The root layout is a server component that doesn't re-render on the client → set the attributes here
    const root = document.documentElement;
    root.lang = next;
    root.dir = dirOf(next);
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
    return messages;
  }, []);

  // use() must be the last hook here: when the first render waits for the dictionary, React replays the
  // component, and in this React build a hook after a suspended use() fails that replay (error #467). So no
  // useMemo for the value — this provider only re-renders when the language changes anyway.
  const t = messagesIfLoaded(locale) ?? use(loadMessages(locale));
  const value: LocaleContextValue = { locale, dir: dirOf(locale), t, setLocale };

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
