'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import { formatDate } from '@/utils/format';

interface PageHeaderProps {
  /** Full name of the signed-in user; the greeting uses the first word */
  userName?: string;
  /** Section title that replaces the greeting (non-board sections) */
  title?: string;
  /** End side: the Cards/List control, a status pill… */
  actions?: React.ReactNode;
}

const greetingFor = (date: Date, t: Messages) => {
  const hour = date.getHours();
  if (hour < 12) return t.dashboard.greeting.morning;
  if (hour < 18) return t.dashboard.greeting.afternoon;
  return t.dashboard.greeting.evening;
};

/** Eyebrow with today's date + greeting (or a section title) + optional actions. */
const PageHeader: React.FC<PageHeaderProps> = ({ userName, title, actions }) => {
  const { t, locale } = useLocale();
  // Re-read the clock every minute so the date/greeting roll over while the tab stays open
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const firstName = userName?.trim().split(/\s+/)[0];
  const dateLabel = formatDate(now, locale, { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="flex items-end justify-between gap-4 flex-wrap mb-3.5 md:mb-5">
      <div className="min-w-0">
        {/* Local time differs between server and browser — the client value wins */}
        <p
          className="text-xs tracking-[0.08em] rtl:tracking-normal uppercase text-ink-faint mb-1"
          suppressHydrationWarning
        >
          {dateLabel}
        </p>
        <h1
          className="font-display font-bold text-2xl md:text-[30px] leading-[1.15] tracking-[-0.02em] rtl:tracking-normal text-ink text-balance"
          suppressHydrationWarning
        >
          {title ? (
            title
          ) : (
            <>
              {greetingFor(now, t)}
              {firstName && (
                <>
                  ,{' '}
                  <span dir="auto" className="bg-grad bg-clip-text text-transparent">{firstName}</span>
                </>
              )}
            </>
          )}
        </h1>
      </div>
      {actions}
    </div>
  );
};

export default PageHeader;
