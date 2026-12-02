'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthContext';
import { AuthPending } from '@/components/auth/AuthShell';
import Login from '@/components/auth/Login';
import { safeNextPath } from '@/utils/nextPath';

// ?next=<path>: where to go after signing in (e.g. back to an invite) — a path on this site only
export default function LoginPage({ searchParams }: { searchParams: { next?: string | string[] } }) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const next = safeNextPath(searchParams.next);

  // Also runs right after a successful sign-in (the user lands in state) — same destination as Login's
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(next ?? '/dashboard');
    }
  }, [isAuthenticated, isLoading, router, next]);

  // Session check running, or already signed in and redirecting: never flash the form
  if (isLoading || isAuthenticated) {
    return <AuthPending />;
  }

  return <Login next={next} />;
}
