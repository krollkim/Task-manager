'use client';

import React, { useId } from 'react';
import { Icon } from '@/components/ui/Icon';
import { LanguageButton } from '@/components/common/LanguageSwitch';
import { useT } from '@/i18n/LocaleContext';

/**
 * Layout pieces for the sign-in / sign-up pages (docs/design/Task Manager Sign In.html).
 * The centering column itself lives in app/(auth)/layout.tsx.
 */

interface AuthShellProps {
  title: string;
  subtitle: string;
  /** Line under the card, e.g. "Don't have an account? <Link>Create one</Link>". */
  footer: React.ReactNode;
  children: React.ReactNode;
}

/** 400px column: brand mark + "Task Manager", the card (H1 + subtitle + content), footer line. */
export function AuthShell({ title, subtitle, footer, children }: AuthShellProps) {
  const titleId = useId();

  return (
    <main className="w-full max-w-[400px]">
      {/* The language switch, in the end corner above the brand (signed out: it saves to this device only) */}
      <div className="mb-3 flex justify-end">
        <LanguageButton variant="card" />
      </div>
      <div className="mb-7 flex items-center justify-center gap-2.5 font-display text-[19px] font-extrabold tracking-[-0.01em]">
        <div className="grid h-9 w-9 place-items-center rounded-[11px] bg-grad shadow-[0_8px_22px_-8px_rgba(150,42,234,0.8)]">
          <Icon name="tasks" className="h-[19px] w-[19px] text-white" strokeWidth={1.8} />
        </div>
        <span>Task Manager</span>
      </div>

      <section
        aria-labelledby={titleId}
        className="rounded-tm-lg border border-line bg-surface bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] px-7 pb-7 pt-8 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)] max-[480px]:rounded-[18px] max-[480px]:px-5 max-[480px]:pb-[22px] max-[480px]:pt-[26px]"
      >
        <h1
          id={titleId}
          className="mb-1.5 font-display text-2xl font-bold leading-[1.2] tracking-[-0.02em] max-[480px]:text-[22px]"
        >
          {title}
        </h1>
        <p className="mb-6 text-ink-muted">{subtitle}</p>
        {children}
      </section>

      <p className="mt-[22px] text-center text-ink-muted">{footer}</p>
    </main>
  );
}

/** Footer link style: bold, underline on hover, 36px tap area without moving the text. */
export const authFooterLinkClass = 'focus-ring touch-hit rounded font-semibold text-ink hover:underline';

/** Full-width button / link in the card that isn't a form's submit (AuthSubmitButton): the main one… */
export const authPrimaryButtonClass =
  'focus-ring mt-2 flex h-[46px] w-full items-center justify-center rounded-xl bg-grad text-[15px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-[1.08] motion-reduce:transition-none';
/** …and the second choice. */
export const authSecondaryButtonClass =
  'focus-ring mt-3 flex h-[46px] w-full items-center justify-center rounded-xl border border-line-strong text-[15px] font-semibold text-ink transition-colors hover:bg-white/[0.04] motion-reduce:transition-none';

/** "──── or ────" between the form and the Google button. */
export function AuthDivider() {
  const t = useT();
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-ink-faint">
      <span aria-hidden="true" className="h-px flex-1 bg-line-strong" />
      {t.common.or}
      <span aria-hidden="true" className="h-px flex-1 bg-line-strong" />
    </div>
  );
}

interface AuthSubmitButtonProps {
  loading: boolean;
  label: string;
  loadingLabel: string;
}

/** Full-width gradient submit; spinner + loading label while the request is in flight. */
export function AuthSubmitButton({ loading, label, loadingLabel }: AuthSubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="focus-ring mt-2 flex h-[46px] w-full items-center justify-center gap-2.5 rounded-xl bg-grad text-[15px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-[1.08] disabled:cursor-progress disabled:opacity-75 motion-reduce:transition-none"
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white [animation-duration:0.7s] motion-reduce:[animation-duration:1.5s]"
        />
      )}
      <span>{loading ? loadingLabel : label}</span>
    </button>
  );
}

/**
 * Server error inside the card (e.g. "Invalid credentials"). The role="alert" container is
 * always mounted so screen readers announce the message when it appears.
 */
export function AuthFormError({ message }: { message: string }) {
  return (
    <div role="alert">
      {message && (
        <p className="mt-1 flex items-start gap-2 rounded-xl border border-tone-rose/30 bg-tone-rose/10 px-3 py-2.5 text-[13px] text-rose-300">
          <Icon name="alert" className="mt-px h-4 w-4" />
          <span>{message}</span>
        </p>
      )}
    </div>
  );
}

/** Shown while the session check runs (or while redirecting a signed-in user) — never the form. */
export function AuthPending() {
  const t = useT();
  return (
    <div role="status" className="grid place-items-center py-16">
      <span
        aria-hidden="true"
        className="h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-tone-purple [animation-duration:0.7s] motion-reduce:[animation-duration:1.5s]"
      />
      <span className="sr-only">{t.common.loading}</span>
    </div>
  );
}
