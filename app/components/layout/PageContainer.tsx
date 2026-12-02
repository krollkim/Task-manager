'use client';

import React from 'react';
import Navbar from '@/components/common/Navbar';

/**
 * Standard page frame inside the app shell (app/(app)/layout.tsx): the top bar, then the page's content,
 * with the shell's paddings. Every page under app/(app)/ except the dashboard (which lays out its own
 * board + planning rail) renders:
 *
 *   <PageContainer>
 *     <PageHeader title="Charts" />
 *     …
 *   </PageContainer>
 */
export default function PageContainer({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <main className={`min-w-0 px-4 pt-3 pb-6 md:px-7 md:pt-[22px] md:pb-10 ${className}`}>
      <Navbar />
      {children}
    </main>
  );
}
