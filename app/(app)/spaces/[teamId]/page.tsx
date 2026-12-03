import { Suspense } from 'react';
import TeamSpace from '@/components/spaces/TeamSpace';

/**
 * /spaces/[teamId][?tab=board|members|settings|whiteboard] — one team. The view reads the tab with
 * useSearchParams, which wants a Suspense boundary above it.
 */
export default function TeamSpacePage() {
  return (
    <Suspense fallback={null}>
      <TeamSpace />
    </Suspense>
  );
}
