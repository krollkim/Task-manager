import type { Locale } from '../locale';
import en from './en';
import he from './he';

export type Messages = typeof en;

/** Both dictionaries ship in the bundle (Stage 5 L2 measures it; the inactive one loads on switch only if it grows past ~15 kB gzip) */
export const MESSAGES: Record<Locale, Messages> = { en, he };
