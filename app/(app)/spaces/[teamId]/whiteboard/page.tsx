'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import PageContainer from '@/components/layout/PageContainer';
import Whiteboard from '@/components/whiteboard/Whiteboard';

/**
 * /spaces/<teamId>/whiteboard — the team's whiteboard on its own page (the team page's Whiteboard tab links
 * here). The shell's sidebar / top bar stay; the board takes the rest of the viewport:
 * - phones: a fixed frame between the sticky top bar and the bottom navigation (the page doesn't scroll, so a
 *   drag on the board never scrolls the page instead);
 * - from 768px: the height left under the top bar (22px padding + 44px bar + 26px gap above, 24px below).
 */
export default function TeamWhiteboardPage() {
  const params = useParams<{ teamId: string }>();
  const teamId = typeof params?.teamId === 'string' ? params.teamId : '';

  return (
    <PageContainer className="md:!pb-6">
      <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom,0px))] top-[53px] z-[15] p-2 md:static md:z-auto md:h-[calc(100dvh-116px)] md:min-h-[420px] md:p-0">
        {teamId && <Whiteboard teamId={teamId} variant="fullscreen" />}
      </div>
    </PageContainer>
  );
}
