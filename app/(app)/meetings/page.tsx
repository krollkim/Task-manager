import type { Metadata } from 'next';
import { Suspense } from 'react';
import MeetingsView from '@/components/meetings/MeetingsView';

export const metadata: Metadata = {
  title: 'Meetings · Task Manager',
};

// MeetingsView reads ?view= / ?range= with useSearchParams, which needs a Suspense boundary in Next 14.
// The (app) layout renders pages only after the session check (client side), so the fallback is never seen.
export default function MeetingsPage() {
  return (
    <Suspense fallback={null}>
      <MeetingsView />
    </Suspense>
  );
}
