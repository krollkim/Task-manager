'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthContext';
import { AuthPending } from '@/components/auth/AuthShell';
import SessionUnavailable from '@/components/auth/SessionUnavailable';
import AppShell from '@/components/layout/AppShell';
import { PulseProvider } from '@/components/live/PulseProvider';
import { NotificationsFeedProvider } from '@/components/live/NotificationsFeed';

/**
 * Every signed-in page (dashboard, charts, profiles, settings…): one session check, then the shared
 * frame (AppShell), the live-update pulse and the bell's feed around the page.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, isLoading, authError } = useAuth();

  // Only a definite "logged out" (the server said 401) goes to /login — a failed check doesn't
  useEffect(() => {
    if (!isLoading && !isAuthenticated && !authError) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, authError, router]);

  if (isLoading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <AuthPending />
      </div>
    );
  }

  if (!isAuthenticated) {
    return authError ? <SessionUnavailable /> : null;
  }

  return (
    <PulseProvider>
      <NotificationsFeedProvider>
        <AppShell>{children}</AppShell>
      </NotificationsFeedProvider>
    </PulseProvider>
  );
}
