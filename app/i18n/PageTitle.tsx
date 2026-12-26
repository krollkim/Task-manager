'use client';

import { useEffect } from 'react';
import { useT } from './LocaleContext';

/** Areas whose page sets its own tab title (`metaTitle` in that area's dictionary) */
export type TitledArea = 'account' | 'charts' | 'chat' | 'meetings';

/**
 * Keeps the tab title in the current language. The page's generateMetadata sets it on the server, in the
 * language of that request; after a switch nothing re-renders the server's <title>, so this does.
 */
export function PageTitle({ area }: { area: TitledArea }) {
  const title = useT()[area].metaTitle;
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}
