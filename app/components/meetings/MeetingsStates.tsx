'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

const PULSE = 'motion-safe:animate-pulse';

/** Placeholder rows while meetings load (`groups` day blocks of `rows` rows) */
export function MeetingsSkeleton({ groups = 3, rows = 2, label }: { groups?: number; rows?: number; label?: string }) {
  const t = useT();
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <p role="status" className="sr-only">
        {label ?? t.meetings.loading}
      </p>
      {Array.from({ length: groups }, (_, g) => (
        <div key={g} className="md:grid md:grid-cols-[160px_minmax(0,1fr)] md:gap-6">
          <div className={`mb-2 h-5 w-28 rounded-md bg-white/[0.06] md:mt-3 ${PULSE}`} />
          <div className="flex flex-col gap-2">
            {Array.from({ length: g === 0 ? rows : Math.max(1, rows - 1) }, (_, r) => (
              <div key={r} className={`h-[68px] rounded-tm border border-line bg-white/[0.03] ${PULSE}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Rows only (the calendar's day panel) */
export function MeetingRowsSkeleton({ rows = 2 }: { rows?: number }) {
  const t = useT();
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <p role="status" className="sr-only">
        {t.meetings.loading}
      </p>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className={`h-[64px] rounded-tm border border-line bg-white/[0.03] ${PULSE}`} />
      ))}
    </div>
  );
}

/** A failed load stays on the page (a toast would vanish and leave it empty) */
export function MeetingsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useT();
  return (
    <div
      role="alert"
      className="mb-4 flex items-start justify-between gap-3 rounded-tm border border-tone-red/40 bg-tone-red/10 px-4 py-3 text-ink"
    >
      <span className="flex min-w-0 items-start gap-2">
        <Icon name="alert" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-tone-red" />
        <span>{t.meetings.loadError(message)}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="focus-ring touch-hit shrink-0 rounded font-medium text-ink underline-offset-2 hover:underline"
      >
        {t.meetings.retry}
      </button>
    </div>
  );
}

/** Empty list: an icon, a line, an optional hint and action */
export function MeetingsEmpty({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-tm-lg border border-dashed border-line-strong px-4 py-12 text-center">
      <span
        aria-hidden="true"
        className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-type-meeting/[0.16] text-purple-300"
      >
        <Icon name="meeting" className="h-5 w-5" />
      </span>
      <p className="mb-1 text-[15px] font-semibold text-ink">{title}</p>
      {body && <p className="text-sm text-ink-muted">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
