'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthContext';
import { AuthPending } from '@/components/auth/AuthShell';
import SessionUnavailable from '@/components/auth/SessionUnavailable';
import Dashboard from '@/components/dashboard/Dashboard';

export default function DashboardPage() {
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

  return <Dashboard />;
}
