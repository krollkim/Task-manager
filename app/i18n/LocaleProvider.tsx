'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { MESSAGES } from './messages';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, dirOf, type Locale } from './locale';
import { LocaleContext, type LocaleContextValue } from './LocaleContext';

/**
 * Holds the language for the whole app (root layout, outermost). The server already rendered
 * <html lang dir> from the same choice (cookie, else Accept-Language), so the first paint is right and
 * nothing flips after hydration.
 */
export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    // The root layout is a server component that doesn't re-render on the client → set the attributes here
    const root = document.documentElement;
    root.lang = next;
    root.dir = dirOf(next);
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, dir: dirOf(locale), t: MESSAGES[locale], setLocale }),
    [locale, setLocale]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
