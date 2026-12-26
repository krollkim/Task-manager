'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/auth/AuthContext';
import SessionUnavailable from '@/components/auth/SessionUnavailable';
import { useT } from '@/i18n/LocaleContext';

export default function Home() {
  const router = useRouter();
  const { isAuthenticated, isLoading, authError } = useAuth();
  const t = useT();

  // A failed session check (server down / restarting) is not "logged out" → no /login redirect
  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated) {
      router.replace('/dashboard');
    } else if (!authError) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, authError, router]);

  if (!isLoading && !isAuthenticated && authError) {
    return <SessionUnavailable />;
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500 mx-auto mb-4"></div>
          <h1 className="text-4xl font-bold text-white mb-2">Task Manager</h1>
          <p className="text-white/60">{t.auth.session.redirecting}</p>
        </div>
      </div>
    </main>
  );
}
