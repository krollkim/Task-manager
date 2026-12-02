'use client';

import React from 'react';
import Link from 'next/link';
import PageContainer from '@/components/layout/PageContainer';
import PageHeader from '@/components/dashboard/PageHeader';
import { Icon, type IconName } from '@/components/ui/Icon';

/** A sidebar section that isn't built yet — kept visible on purpose (Kim, 2026-11-28) */
export default function ComingSoon({ title, icon }: { title: string; icon: IconName }) {
  return (
    <PageContainer>
      <PageHeader
        title={title}
        actions={
          <span className="h-8 px-3 rounded-full border border-line text-ink-muted text-xs font-medium inline-flex items-center">
            Coming soon
          </span>
        }
      />
      <div className="rounded-tm-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-muted">
        <span
          aria-hidden="true"
          className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-white/[0.05] text-ink-faint"
        >
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <p className="text-ink text-[15px] font-semibold mb-1">{title} is coming soon</p>
        <p className="text-sm">We&apos;re working hard to bring you the best experience.</p>
        <Link
          href="/dashboard"
          className="focus-ring mt-4 inline-flex items-center gap-2 h-9 px-4 rounded-tm-sm border border-line-strong text-ink text-sm font-medium hover:bg-white/[0.05] transition-colors"
        >
          Back to dashboard
        </Link>
      </div>
    </PageContainer>
  );
}
