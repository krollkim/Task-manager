'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@/components/auth/AuthContext';
import { useLocale } from './LocaleContext';
import { saveAccountLocale } from './useSwitchLocale';

/**
 * The account's language wins when a user arrives (sign-in, or a page load with a session): a choice made
 * on another device applies here too. An account that has no language yet (created before Stage 5) gets
 * this device's one, quietly. Only once per signed-in user — afterwards the switch is the only thing that
 * changes the language, so a slow profile reload can't flip it back.
 */
export function LocaleAccountSync() {
  const { user } = useAuth();
  const { locale, setLocale } = useLocale();
  const appliedFor = useRef<string | null>(null);
  const userId = user?.id ?? null;
  const accountLocale = user?.locale ?? null;

  useEffect(() => {
    if (!userId) {
      appliedFor.current = null;
      return;
    }
    if (appliedFor.current === userId) return;
    appliedFor.current = userId;
    if (accountLocale) {
      // A dictionary that can't be fetched (offline) leaves this device's language; the next arrival tries again
      if (accountLocale !== locale) setLocale(accountLocale).catch(() => (appliedFor.current = null));
    } else {
      saveAccountLocale(locale).catch(() => {}); // the next arrival tries again
    }
  }, [userId, accountLocale, locale, setLocale]);

  return null;
}
