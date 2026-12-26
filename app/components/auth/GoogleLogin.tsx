'use client';

import React, { useEffect, useState } from 'react';
import { withNextPath } from '@/utils/nextPath';
import { useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';

interface GoogleLoginProps {
  /** Where to land after signing in (already checked by safeNextPath); /dashboard when null */
  next?: string | null;
  /** Shows a message in the form's error box (Google sign-in cancelled / failed / not set up) */
  onError?: (error: Error) => void;
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

// Outcome codes from /api/auth/google(/callback) → /login?google=<code> (lib/googleOAuth.ts GoogleResult)
const resultMessage = (code: string, t: Messages): string =>
  code === 'cancelled' ? t.auth.google.cancelled : code === 'unavailable' ? t.auth.google.unavailable : t.auth.google.failed;

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="h-[18px] w-[18px] shrink-0">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/**
 * "Continue with Google": a full-page navigation to /api/auth/google (server-side OAuth flow, see
 * lib/googleOAuth.ts). Success lands on `next` (or /dashboard) with the session cookie set; any other
 * outcome comes back here as ?google=<code> (next kept), shown once in the form's error box and then
 * removed from the URL.
 */
const GoogleLogin: React.FC<GoogleLoginProps> = ({ next = null, onError }) => {
  const [redirecting, setRedirecting] = useState(false);
  const t = useT();

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('google');
    if (!result) return;
    url.searchParams.delete('google');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    onError?.(new Error(resultMessage(result, t)));
    // Mount only: the result belongs to this page load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser Back from Google's page restores this one from the back/forward cache, spinner still on
  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setRedirecting(false);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const handleClick = () => {
    setRedirecting(true);
    window.location.assign(withNextPath(`${apiUrl}/auth/google`, next));
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={redirecting}
      className="focus-ring flex h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-white/[0.04] text-[15px] font-medium text-ink transition-colors hover:bg-white/[0.08] disabled:cursor-progress disabled:opacity-75 motion-reduce:transition-none"
    >
      {redirecting ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white [animation-duration:0.7s] motion-reduce:[animation-duration:1.5s]"
        />
      ) : (
        <GoogleLogo />
      )}
      {redirecting ? t.auth.google.opening : t.auth.google.continue}
    </button>
  );
};

export default GoogleLogin;
