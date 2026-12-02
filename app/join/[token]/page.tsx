'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AuthPending, AuthShell } from '@/components/auth/AuthShell';
import { withNextPath } from '@/utils/nextPath';

// Public page behind an invite link: accepts the invite for the signed-in user.
// Raw fetch on purpose: a 401 here means "not signed in yet", not "session expired" (services/http.ts).

type JoinResult =
  | { kind: 'joined' }
  | { kind: 'already-member' }
  | { kind: 'signed-out'; email: string | null }
  | { kind: 'invalid'; message: string }
  | { kind: 'failed'; message: string };

const errorText = async (response: Response, fallback: string): Promise<string> => {
  const body = await response.json().catch(() => null);
  return typeof body?.error === 'string' && body.error ? body.error : fallback;
};

async function joinTeam(token: string): Promise<JoinResult> {
  const path = `/api/teams/invite/${encodeURIComponent(token)}`;
  try {
    const accept = await fetch(`${path}/accept`, { method: 'POST', credentials: 'include' });
    if (accept.ok) return { kind: 'joined' };
    // Already in this team (its owner included): nothing to do, and the invite stays unused for whoever it was for
    if (accept.status === 409) return { kind: 'already-member' };

    if (accept.status === 401) {
      // Not signed in: check the invite first, so a dead link doesn't send anyone to sign in for nothing
      const check = await fetch(path, { credentials: 'include' });
      if (check.ok) {
        const invite = await check.json().catch(() => null);
        return { kind: 'signed-out', email: typeof invite?.email === 'string' ? invite.email : null };
      }
      if (check.status === 404) {
        return { kind: 'invalid', message: await errorText(check, 'This invite link is invalid or has expired.') };
      }
      return { kind: 'failed', message: await errorText(check, `Could not check the invite (HTTP ${check.status}).`) };
    }

    if (accept.status === 404 || accept.status === 410) {
      return { kind: 'invalid', message: await errorText(accept, 'This invite link is invalid or has expired.') };
    }
    return { kind: 'failed', message: await errorText(accept, `Could not accept the invite (HTTP ${accept.status}).`) };
  } catch {
    return { kind: 'failed', message: 'Could not reach the server. Check your connection and try again.' };
  }
}

const REDIRECT_MS = 1500;
const primaryClass =
  'focus-ring mt-2 flex h-[46px] w-full items-center justify-center rounded-xl bg-grad text-[15px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-[1.08] motion-reduce:transition-none';
const secondaryClass =
  'focus-ring mt-3 flex h-[46px] w-full items-center justify-center rounded-xl border border-line-strong text-[15px] font-semibold text-ink transition-colors hover:bg-white/[0.04] motion-reduce:transition-none';

export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; value: JoinResult } | null>(null);
  const key = `${token}:${attempt}`;

  // One request per token + attempt. StrictMode (dev) runs effects twice — a second accept would fail
  // as "already used", so the second run waits for the same request instead of sending another.
  const request = useRef<{ key: string; promise: Promise<JoinResult> } | null>(null);
  useEffect(() => {
    let active = true;
    if (request.current?.key !== key) request.current = { key, promise: joinTeam(token) };
    request.current.promise.then((value) => {
      if (active) setResult({ key, value });
    });
    return () => {
      active = false;
    };
  }, [key, token]);

  const current = result?.key === key ? result.value : null; // "Try again" shows the spinner again

  // Joined → dashboard. replace, not push: Back must not land here and try to accept again.
  useEffect(() => {
    if (current?.kind !== 'joined') return;
    const timer = window.setTimeout(() => router.replace('/dashboard'), REDIRECT_MS);
    return () => window.clearTimeout(timer);
  }, [current, router]);

  let page: React.ReactNode;
  if (!current) {
    page = (
      <AuthShell title="Joining the team…" subtitle="Accepting your invite." footer={null}>
        <AuthPending />
      </AuthShell>
    );
  } else if (current.kind === 'joined') {
    page = (
      <AuthShell title="You’re in" subtitle="Invite accepted — taking you to your dashboard…" footer={null}>
        <Link href="/dashboard" replace className={primaryClass}>
          Go to dashboard
        </Link>
      </AuthShell>
    );
  } else if (current.kind === 'already-member') {
    page = (
      <AuthShell
        title="You’re already in this team"
        subtitle="You’re a member of this team already, so there’s nothing to accept."
        footer={null}
      >
        <Link href="/dashboard" replace className={primaryClass}>
          Go to dashboard
        </Link>
      </AuthShell>
    );
  } else if (current.kind === 'signed-out') {
    // Sign-in / sign-up (and Google) come back here afterwards, and this page accepts the invite
    const invitePath = `/join/${encodeURIComponent(token)}`;
    page = (
      <AuthShell
        title="Sign in to join the team"
        subtitle={
          current.email
            ? `This invite was sent to ${current.email}. Sign in with that account (or create it) — you’ll come right back here to join.`
            : 'Sign in (or create an account) — you’ll come right back here to join.'
        }
        footer={null}
      >
        <Link href={withNextPath('/login', invitePath)} className={primaryClass}>
          Sign in
        </Link>
        <Link href={withNextPath('/register', invitePath)} className={secondaryClass}>
          Create an account
        </Link>
      </AuthShell>
    );
  } else if (current.kind === 'invalid') {
    page = (
      <AuthShell
        title="This invite can’t be used"
        subtitle={current.message}
        footer="Ask the person who invited you for a new link."
      >
        <Link href="/" className={primaryClass}>
          Go to Task Manager
        </Link>
      </AuthShell>
    );
  } else {
    page = (
      <AuthShell title="Couldn’t accept the invite" subtitle={current.message} footer={null}>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={primaryClass}>
          Try again
        </button>
      </AuthShell>
    );
  }

  // Same centred column as /login and /register ((auth)/layout.tsx)
  return (
    <div className="flex min-h-screen flex-col items-center justify-center pb-8 pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] pt-8 text-[14px] leading-normal max-[480px]:justify-start max-[480px]:pt-[max(40px,env(safe-area-inset-top))]">
      {page}
    </div>
  );
}
