'use client';

import React from 'react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/Avatar';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { TeamMemberView } from '@/types/social';
import type { TeamRole } from '@/types/team';
import { useT } from '@/i18n/LocaleContext';

// Small pieces shared by the Spaces pages (the list, the team header, the members tab).

const ROLE_STYLE: Record<TeamRole, { icon: IconName; className: string }> = {
  owner: { icon: 'crown', className: 'bg-tone-yellow/10 border-tone-yellow/35 text-tone-yellow' },
  admin: { icon: 'shield', className: 'bg-tone-lav/10 border-tone-lav/35 text-tone-lav' },
  member: { icon: 'user', className: 'bg-white/[0.04] border-line text-ink-muted' },
};

/** Owner / Admin / Member pill. `you` → "Your role: Admin" for screen readers (the header's badge) */
export function RoleBadge({ role, you = false, className = '' }: { role: TeamRole; you?: boolean; className?: string }) {
  const t = useT();
  const known = role in ROLE_STYLE;
  const style = known ? ROLE_STYLE[role] : ROLE_STYLE.member;
  return (
    <span
      className={`inline-flex h-6 flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-[9px] text-xs font-semibold ${style.className} ${className}`}
    >
      <Icon name={style.icon} className="h-[13px] w-[13px]" />
      {you && <span className="sr-only">{t.spaces.yourRole}</span>}
      {t.spaces.roles[known ? role : 'member']}
    </span>
  );
}

/**
 * Overlapping member avatars, +N for the rest. `linked` → each avatar opens the person's profile. Not linked
 * (inside another link — the Spaces list cards are links themselves) → decorative: the text next to it
 * ("4 members · 1 online") says it, and a link's name shouldn't read out every member.
 */
export function AvatarStack({
  members,
  max = 5,
  size = 28,
  linked = false,
  label,
}: {
  members: TeamMemberView[];
  max?: number;
  size?: number;
  linked?: boolean;
  label?: string;
}) {
  const t = useT();
  const visible = members.slice(0, max);
  const rest = members.length - visible.length;
  return (
    <ul
      className="flex flex-none items-center"
      aria-label={linked ? label ?? t.spaces.members : undefined}
      aria-hidden={linked ? undefined : true}
    >
      {visible.map((member, i) => {
        const name = member.online ? t.spaces.personOnline(member.user.name) : member.user.name;
        return (
          <li key={member.user.id} className={i > 0 ? '-ms-2' : ''}>
            {linked ? (
              <Link
                href={`/u/${member.user.id}`}
                aria-label={name}
                className="focus-ring relative block rounded-full ring-2 ring-surface transition-transform hover:z-10 hover:-translate-y-0.5 focus-visible:z-10 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <Avatar user={member.user} size={size} online={member.online} />
              </Link>
            ) : (
              <span className="block rounded-full ring-2 ring-surface">
                <Avatar user={member.user} size={size} online={member.online} />
              </span>
            )}
          </li>
        );
      })}
      {rest > 0 && (
        <li className="-ms-2">
          <span
            role="img"
            aria-label={t.spaces.andMore(rest)}
            style={{ height: size, minWidth: size }}
            className="grid place-items-center rounded-full bg-surface-3 px-1 text-xs font-semibold text-ink-muted ring-2 ring-surface"
          >
            +{rest}
          </span>
        </li>
      )}
    </ul>
  );
}

/** Centered message card: Team not found, couldn't load, coming soon */
export function TeamStateCard({
  icon = 'spaces',
  title,
  message,
  children,
  headingLevel = 1,
}: {
  icon?: IconName;
  title: string;
  message: string;
  children?: React.ReactNode;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <section className="mx-auto mt-4 flex max-w-[520px] flex-col items-center gap-3 rounded-tm-lg border border-line bg-surface px-6 py-10 text-center">
      <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-faint">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <Heading className="font-display text-xl font-bold text-ink">{title}</Heading>
      <p className="max-w-[44ch] text-sm text-ink-muted">{message}</p>
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </section>
  );
}
