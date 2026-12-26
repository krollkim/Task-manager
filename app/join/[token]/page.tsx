'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AuthPending,
  AuthShell,
  authPrimaryButtonClass as primaryClass,
  authSecondaryButtonClass as secondaryClass,
} from '@/components/auth/AuthShell';
import { withNextPath } from '@/utils/nextPath';
import { useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';

// Public page behind an invite link: accepts the invite for the signed-in user.
// Raw fetch on purpose: a 401 here means "not signed in yet", not "session expired" (services/http.ts).

/** Why it failed when the server said nothing itself: checking the invite / accepting it (HTTP status), or no answer */
type FailReason = { step: 'check' | 'accept'; status: number } | { step: 'network' };

// `message` = the server's own sentence (already in the request's language); null → the page words it
type JoinResult =
  | { kind: 'joined' }
  | { kind: 'already-member' }
  | { kind: 'signed-out'; email: string | null }
  | { kind: 'invalid'; message: string | null }
  | { kind: 'failed'; message: string | null; reason: FailReason };

const errorText = async (response: Response): Promise<string | null> => {
  const body = await response.json().catch(() => null);
  return typeof body?.error === 'string' && body.error ? body.error : null;
};

const failText = (reason: FailReason, t: Messages): string =>
  reason.step === 'network'
    ? t.auth.join.unreachable
    : reason.step === 'check'
      ? t.auth.join.checkFailed(reason.status)
      : t.auth.join.acceptFailed(reason.status);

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
        return { kind: 'invalid', message: await errorText(check) };
      }
      return { kind: 'failed', message: await errorText(check), reason: { step: 'check', status: check.status } };
    }

    if (accept.status === 404 || accept.status === 410) {
      return { kind: 'invalid', message: await errorText(accept) };
    }
    return { kind: 'failed', message: await errorText(accept), reason: { step: 'accept', status: accept.status } };
  } catch {
    return { kind: 'failed', message: null, reason: { step: 'network' } };
  }
}

const REDIRECT_MS = 1500;

export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const t = useT();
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
      <AuthShell title={t.auth.join.joiningTitle} subtitle={t.auth.join.joiningSubtitle} footer={null}>
        <AuthPending />
      </AuthShell>
    );
  } else if (current.kind === 'joined') {
    page = (
      <AuthShell title={t.auth.join.joinedTitle} subtitle={t.auth.join.joinedSubtitle} footer={null}>
        <Link href="/dashboard" replace className={primaryClass}>
          {t.auth.join.goToDashboard}
        </Link>
      </AuthShell>
    );
  } else if (current.kind === 'already-member') {
    page = (
      <AuthShell
        title={t.auth.join.alreadyTitle}
        subtitle={t.auth.join.alreadySubtitle}
        footer={null}
      >
        <Link href="/dashboard" replace className={primaryClass}>
          {t.auth.join.goToDashboard}
        </Link>
      </AuthShell>
    );
  } else if (current.kind === 'signed-out') {
    // Sign-in / sign-up (and Google) come back here afterwards, and this page accepts the invite
    const invitePath = `/join/${encodeURIComponent(token)}`;
    page = (
      <AuthShell
        title={t.auth.join.signInTitle}
        subtitle={current.email ? t.auth.join.signInSentTo(current.email) : t.auth.join.signInAnyone}
        footer={null}
      >
        <Link href={withNextPath('/login', invitePath)} className={primaryClass}>
          {t.auth.join.signIn}
        </Link>
        <Link href={withNextPath('/register', invitePath)} className={secondaryClass}>
          {t.auth.join.createAccount}
        </Link>
      </AuthShell>
    );
  } else if (current.kind === 'invalid') {
    page = (
      <AuthShell
        title={t.auth.join.invalidTitle}
        subtitle={current.message ?? t.auth.join.invalid}
        footer={t.auth.join.askForNewLink}
      >
        <Link href="/" className={primaryClass}>
          {t.auth.join.goToApp}
        </Link>
      </AuthShell>
    );
  } else {
    page = (
      <AuthShell
        title={t.auth.join.failedTitle}
        subtitle={current.message ?? failText(current.reason, t)}
        footer={null}
      >
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={primaryClass}>
          {t.common.tryAgain}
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
