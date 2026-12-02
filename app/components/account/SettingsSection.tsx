'use client';

import React, { useId } from 'react';

/** Primary action (gradient) — sized for a settings card, not the full-width auth button */
export const primaryButtonClass =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:brightness-100 motion-reduce:transition-none';

/** Secondary action (outlined) */
export const secondaryButtonClass =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm border border-line-strong px-4 text-sm font-medium text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent motion-reduce:transition-none';

/** Small text button (e.g. "Use default") */
export const textButtonClass =
  'focus-ring touch-hit rounded-md text-[13px] font-medium text-tone-blue hover:underline disabled:cursor-default disabled:text-ink-faint disabled:no-underline';

/** Spinner for buttons that wait on the server */
export function ButtonSpinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white [animation-duration:0.7s] motion-reduce:[animation-duration:1.5s]"
    />
  );
}

interface SettingsSectionProps {
  title: string;
  description?: string;
  children: React.ReactNode;
}

/** One card on the Settings page: heading + short description + content, labelled by its heading */
export function SettingsSection({ title, description, children }: SettingsSectionProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-tm-lg border border-line bg-surface bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(255,255,255,0.01))] p-5 md:p-6"
    >
      <h2 id={titleId} className="font-display text-[17px] font-semibold text-ink">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
