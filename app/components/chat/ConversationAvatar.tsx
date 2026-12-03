'use client';

import React from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import type { ConversationSummary } from '@/types/chat';

/**
 * A conversation's picture (decorative — the title is always next to it): a DM shows the other person,
 * a group two stacked members, a team a team badge.
 */
export function ConversationAvatar({
  conversation,
  size = 44,
}: {
  conversation: Pick<ConversationSummary, 'type' | 'people'>;
  size?: number;
}) {
  const [first, second] = conversation.people;

  if (conversation.type === 'team') {
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size }}
        className="grid flex-none place-items-center rounded-tm-sm bg-[linear-gradient(135deg,rgba(105,163,249,0.28),rgba(150,42,234,0.28))] text-tone-lav ring-1 ring-inset ring-white/10"
      >
        <Icon name="users" size={Math.round(size * 0.45)} />
      </span>
    );
  }

  if (conversation.type === 'dm' || !second) {
    if (!first) {
      return (
        <span
          aria-hidden="true"
          style={{ width: size, height: size }}
          className="grid flex-none place-items-center rounded-full bg-surface-3 text-ink-faint"
        >
          <Icon name={conversation.type === 'dm' ? 'user' : 'users'} size={Math.round(size * 0.45)} />
        </span>
      );
    }
    return <Avatar user={first} size={size} />;
  }

  // Group: two members, the second in front with a ring in the panel's color so the two read apart
  const small = Math.round(size * 0.64);
  return (
    // Wrapped: Avatar's own `relative` would beat an `absolute` class on it
    <span aria-hidden="true" className="relative block flex-none" style={{ width: size, height: size }}>
      <span className="absolute left-0 top-0 flex">
        <Avatar user={first} size={small} />
      </span>
      <span className="absolute bottom-0 right-0 flex rounded-full shadow-[0_0_0_2px_rgb(var(--c-bg))]">
        <Avatar user={second} size={small} />
      </span>
    </span>
  );
}

export default ConversationAvatar;
