'use client';

import { createContext, useContext } from 'react';
import type { Messages } from './messages';
import type { Direction, Locale } from './locale';

export interface LocaleContextValue {
  locale: Locale;
  dir: Direction;
  /** The whole dictionary of the current language: t.shell.newTask, t.common.status.done… */
  t: Messages;
  /**
   * Switches on this device at once — the context, <html lang dir>, the cookie — with no reload.
   * Saving the choice to the account is useSwitchLocale's job (this provider sits above AuthProvider).
   */
  setLocale: (locale: Locale) => void;
}

export const LocaleContext = createContext<LocaleContextValue | null>(null);

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside LocaleProvider');
  return value;
}

/** The current language's dictionary */
export const useT = (): Messages => useLocale().t;
