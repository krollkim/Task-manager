'use client';

import { useCallback } from 'react';
import { useAuth } from '@/components/auth/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { apiFetch } from '@/services/http';
import { useLocale } from './LocaleContext';
import type { Locale } from './locale';

/** Saves the language to the signed-in account; rejects when the server didn't take it */
export const saveAccountLocale = (locale: Locale) =>
  apiFetch('/api/users/me', { method: 'PATCH', body: { locale } }, 'Could not save the language');

/**
 * What a language switch calls: changes the app at once, then — when signed in — saves the choice to the
 * account, so it follows the user to other devices. A failed save keeps the new language on this device
 * (the cookie) and says so.
 */
export function useSwitchLocale(): (next: Locale) => void {
  const { locale, t, setLocale } = useLocale();
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const userId = user?.id;

  return useCallback(
    (next: Locale) => {
      if (next === locale) return;
      // The first switch to a language fetches its dictionary; nothing changes until it's here
      setLocale(next).then(
        (m) => {
          if (!userId) return;
          updateUser({ locale: next });
          saveAccountLocale(next).catch(() => toast.error(m.common.language.saveFailed));
        },
        () => toast.error(t.common.language.loadFailed)
      );
    },
    [locale, t, setLocale, userId, updateUser, toast]
  );
}
