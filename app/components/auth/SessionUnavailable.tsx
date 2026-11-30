'use client';

import React, { useState } from 'react';
import { AuthShell, AuthSubmitButton } from '@/components/auth/AuthShell';
import { useAuth } from '@/components/auth/AuthContext';

/**
 * Full page for a failed session check (server down / restarting, offline, 5xx). Whether the user is
 * signed in is unknown, so neither the dashboard nor /login is right. AuthContext retries by itself;
 * "Try again" retries now. As soon as the server answers, the page guard moves on (dashboard or /login).
 */
export default function SessionUnavailable() {
  const { authError, retryAuth } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async (e: React.FormEvent) => {
    e.preventDefault();
    setRetrying(true);
    try {
      await retryAuth();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center pb-8 pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] pt-8 text-[14px] leading-normal max-[480px]:justify-start max-[480px]:pt-[max(40px,env(safe-area-inset-top))]">
      <AuthShell
        title="Can’t reach the server"
        subtitle={authError ?? 'Could not check your session.'}
        footer="Trying again automatically — this page continues by itself once the server answers."
      >
        <form onSubmit={handleRetry}>
          <AuthSubmitButton loading={retrying} label="Try again" loadingLabel="Checking…" />
        </form>
      </AuthShell>
    </div>
  );
}
