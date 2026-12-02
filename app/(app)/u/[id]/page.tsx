'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import PageContainer from '@/components/layout/PageContainer';
import { ProfileView } from '@/components/people/ProfileView';

/** /u/<user id> — someone's profile (a teammate's avatar, a notification and the top bar lead here) */
export default function ProfilePage() {
  // Next 14: route params on the client come from useParams (never React.use(params))
  const { id } = useParams<{ id: string }>();

  return (
    <PageContainer>
      {/* key: another profile starts from its own loading state instead of showing the previous person */}
      <ProfileView key={id} userId={id} />
    </PageContainer>
  );
}
