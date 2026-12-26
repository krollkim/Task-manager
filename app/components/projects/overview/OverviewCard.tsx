'use client';

import React, { useId } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

/** Frame of one overview card (Details, Summary, Progress) — the Charts cards' look: eyebrow title + body */
export function OverviewCard({
  icon,
  title,
  badge,
  actions,
  footer,
  className = '',
  children,
}: {
  icon: IconName;
  title: string;
  /** Next to the title ("Live") */
  badge?: React.ReactNode;
  /** Right side of the header (a picker, an Edit button) */
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const ids = useId();
  return (
    <section
      aria-labelledby={`${ids}-title`}
      className={`flex min-w-0 flex-col rounded-tm-lg border border-line bg-surface p-4 shadow-card md:p-5 ${className}`}
    >
      <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id={`${ids}-title`} className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal">
          <Icon name={icon} className="h-[15px] w-[15px] shrink-0" />
          {title}
          {badge}
        </h2>
        {actions && <div className="ms-auto flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
      {footer && <div className="mt-4 border-t border-line pt-3">{footer}</div>}
    </section>
  );
}

/** "Live" next to a title: a dot + the word (the word carries it, the dot only decorates) */
export function LiveBadge() {
  const t = useT();
  return (
    <span className="ms-1 inline-flex items-center gap-1.5 rounded-full border border-tone-green/30 bg-tone-green/10 px-2 py-px text-xs font-semibold normal-case tracking-normal text-tone-green">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tone-green motion-safe:animate-pulse" />
      {t.projects.overview.live}
    </span>
  );
}
