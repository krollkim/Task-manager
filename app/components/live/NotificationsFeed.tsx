'use client';

import React, { createContext, useContext } from 'react';
import { useLiveResource, type LiveResource } from '@/components/people/useLiveResource';
import type { NotificationsResponse } from '@/types/social';
import { useT } from '@/i18n/LocaleContext';

/**
 * The bell's data, loaded once for the whole signed-in app (app/(app)/layout.tsx, inside PulseProvider).
 * Every page renders its own top bar, so a feed living in the bell would reload on each navigation and the
 * unread dot would blink out until the new answer arrived.
 */

const noop = () => {};

/** Outside the provider (isolated renders, tests): nothing loaded, nothing to do */
const INERT: LiveResource<NotificationsResponse> = { data: null, error: null, loading: false, reload: noop, mutate: noop };

const NotificationsFeedContext = createContext<LiveResource<NotificationsResponse>>(INERT);

export function NotificationsFeedProvider({ children }: { children: React.ReactNode }) {
  const t = useT();
  const feed = useLiveResource<NotificationsResponse>('/api/notifications', t.notifications.loadFailedRequest);
  return <NotificationsFeedContext.Provider value={feed}>{children}</NotificationsFeedContext.Provider>;
}

export const useNotificationsFeed = () => useContext(NotificationsFeedContext);
