'use client';

import React, { useState } from 'react';
import { AVATAR_COLORS, isAvatarColor, type AvatarColor, type PublicUser } from '@/types/user';

/** Background per color choice — violet is the app's original avatar gradient (--grad-avatar) */
const GRADIENTS: Record<AvatarColor, string> = {
  violet: 'linear-gradient(135deg, #f277d1, #b36be6)',
  blue: 'linear-gradient(135deg, #69a3f9, #435aeb)',
  teal: 'linear-gradient(135deg, #5fe0d4, #2b9fc4)',
  green: 'linear-gradient(135deg, #6ee7a0, #2fbf71)',
  amber: 'linear-gradient(135deg, #f9dc5c, #f0a030)',
  rose: 'linear-gradient(135deg, #f0607a, #c2366f)',
  pink: 'linear-gradient(135deg, #ec4899, #962aea)',
  slate: 'linear-gradient(135deg, #8d98b0, #4a5468)',
};

/** Light backgrounds take a dark letter (white on amber / green / teal is unreadable) */
const DARK_LETTER = new Set<AvatarColor>(['teal', 'green', 'amber']);

/** No color chosen → the same color for the same user everywhere, different users differ */
export const defaultAvatarColor = (id: string | null | undefined): AvatarColor => {
  if (!id) return 'violet';
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
};

/** First character of the name — Array.from keeps a character made of two code units whole */
export const avatarInitial = (name: string | null | undefined): string => {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toLocaleUpperCase() : '?';
};

export type AvatarUser = Pick<PublicUser, 'id' | 'name'> & Partial<Pick<PublicUser, 'avatar' | 'avatarColor'>>;

export interface AvatarProps {
  user: AvatarUser | null | undefined;
  /** Pixels, default 36 */
  size?: number;
  /**
   * Accessible name when the avatar stands on its own (include "online" yourself when `online`).
   * Without it the avatar is decorative — the name is expected next to it or on the surrounding button.
   */
  label?: string;
  /** Green dot in the bottom corner on the end side (right in English, left in Hebrew) */
  online?: boolean;
  className?: string;
}

/**
 * Round avatar: the photo when there is one (falls back to the letter if it fails to load), otherwise the
 * first letter on the user's color. One component for the top bar, sidebar, team panel, profiles and chat.
 */
export function Avatar({ user, size = 36, label, online = false, className = '' }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = user?.avatar && user.avatar !== failedSrc ? user.avatar : null;
  const color = isAvatarColor(user?.avatarColor) ? user.avatarColor : defaultAvatarColor(user?.id);

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={user?.name}
      className={`relative inline-grid flex-none select-none place-items-center rounded-full font-bold ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.4)),
        background: src ? 'rgb(var(--c-surface-3))' : GRADIENTS[color],
        color: DARK_LETTER.has(color) ? '#151b28' : '#ffffff',
      }}
    >
      {src ? (
        // Any origin (Google picture, our upload route) at a few dozen pixels: next/image would need
        // remotePatterns for every host and adds nothing at this size
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        avatarInitial(user?.name)
      )}
      {online && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 end-0 h-[28%] min-h-2 w-[28%] min-w-2 rounded-full bg-tone-green shadow-[0_0_0_2px_rgb(var(--c-bg))]"
        />
      )}
    </span>
  );
}

export default Avatar;
