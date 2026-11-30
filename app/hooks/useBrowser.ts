import { useCallback, useSyncExternalStore } from 'react';

// Browser-only values without "useState(false) + setState in an effect": during SSR and hydration
// React uses the server value (so both sides render the same HTML), then switches to the browser
// value; a client-only mount gets the browser value on its first render.

const noSubscribe = () => () => {};

/** false on the server and during hydration, true afterwards — gate portals into document.body with it */
export function useIsClient(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/** Apple keyboard → show "⌘", everything else → "Ctrl" */
export function useIsMac(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent),
    () => false
  );
}

/** Live `matchMedia` result; false on the server */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
