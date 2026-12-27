import { isLocale, type Locale } from '../locale';
import type { Messages } from './index';

// The dictionaries this page has. Only the page's own language is fetched with it; the other one the first
// time the user switches (Stage 5 L2: each is ~25 kB gzip, so shipping both cost every page ~50 kB).
// Keyed by language — never "the current one" — so the server, rendering requests in both languages at
// once, shares it safely.

const loaded: Partial<Record<Locale, Messages>> = {};
const pending: Partial<Record<Locale, Promise<Messages>>> = {};

// One import() per language → webpack makes each dictionary its own chunk
const importers: Record<Locale, () => Promise<{ default: Messages }>> = {
  en: () => import('./en'),
  he: () => import('./he'),
};

if (typeof window === 'undefined') {
  // Server (and Node scripts): both dictionaries at once, so a render never waits and fallback sentences
  // keep working. Next compiles `typeof window` to a constant per bundle, so this require doesn't exist
  // in browser code (checked against the production build).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const all = (require('./index') as typeof import('./index')).MESSAGES;
  for (const locale of Object.keys(all) as Locale[]) {
    loaded[locale] = all[locale];
    pending[locale] = Promise.resolve(all[locale]);
  }
} else {
  // Browser: start fetching the page's language as soon as this module runs (before React hydrates)
  const page = document.documentElement.lang;
  if (isLocale(page)) void loadMessages(page).catch(() => undefined);
}

/** A language's dictionary, fetched once — every caller gets the same promise (React's use() needs that) */
export function loadMessages(locale: Locale): Promise<Messages> {
  let promise = pending[locale];
  if (!promise) {
    const started = importers[locale]().then((module) => (loaded[locale] = module.default));
    pending[locale] = started;
    // A failed fetch (offline) may be tried again on the next switch
    started.catch(() => {
      if (pending[locale] === started) delete pending[locale];
    });
    promise = started;
  }
  return promise;
}

/** The dictionary of a language if it's already here */
export const messagesIfLoaded = (locale: Locale): Messages | undefined => loaded[locale];

/**
 * A dictionary already in the page, for text made outside React (fallback sentences): the asked
 * language's, else the page's (<html lang>), else whichever is here. The page's own language is always
 * here once the app has rendered (LocaleProvider waits for it).
 */
export function loadedMessages(locale?: Locale | null): Messages {
  const page = typeof document === 'undefined' ? null : document.documentElement.lang;
  const found = (locale && loaded[locale]) || (isLocale(page) ? loaded[page] : undefined) || loaded.en || loaded.he;
  if (!found) throw new Error('No dictionary loaded yet');
  return found;
}
