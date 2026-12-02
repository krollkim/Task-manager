'use client';

import React from 'react';
import Link from 'next/link';
import { ApiError } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useAuth } from '@/hooks/useAuth';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { useLiveResource } from '@/components/people/useLiveResource';
import { FriendshipActions, PRIMARY_BTN, SECONDARY_BTN } from '@/components/people/FriendshipActions';
import { monthYear } from '@/components/people/time';
import type { ProfileResponse, SharedTeam } from '@/types/social';

const CARD = 'rounded-tm-lg border border-line bg-surface';

/** "Your team", "Dana’s team", or — the shared workspace from before per-user teams — "Shared workspace" */
const teamLabel = (team: SharedTeam, myId: string | undefined) => {
  if (!team.owner) return 'Shared workspace';
  return team.owner.id === myId ? 'Your team' : `${team.owner.name}’s team`;
};

function StateCard({ title, message, children }: { title: string; message: string; children?: React.ReactNode }) {
  return (
    <section className={`${CARD} mx-auto mt-4 flex max-w-[520px] flex-col items-center gap-3 px-6 py-10 text-center`}>
      <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-faint">
        <Icon name="user" className="h-5 w-5" />
      </span>
      <h1 className="font-display text-xl font-bold text-ink">{title}</h1>
      <p className="max-w-[40ch] text-sm text-ink-muted">{message}</p>
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </section>
  );
}

function ProfileSkeleton() {
  return (
    <section className={`${CARD} mt-4 p-5 md:p-7`} aria-busy="true" aria-label="Loading profile">
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <span className="h-24 w-24 flex-none rounded-full bg-surface-3 motion-safe:animate-pulse" />
        <div className="flex w-full flex-col items-center gap-2.5 sm:items-start">
          <span className="h-7 w-48 rounded bg-surface-3 motion-safe:animate-pulse" />
          <span className="h-4 w-32 rounded bg-surface-2 motion-safe:animate-pulse" />
        </div>
      </div>
    </section>
  );
}

/**
 * A person's profile (/u/[id]): avatar, name, bio, member since, friendship actions, shared teams.
 * Missing and not-visible profiles look the same ("Profile not found"). Refetches on the pulse, so an
 * answer from the other side (accepted, cancelled…) shows up by itself.
 */
export function ProfileView({ userId }: { userId: string }) {
  const { user: me } = useAuth();
  const profile = useLiveResource<ProfileResponse>(
    userId ? `/api/users/${encodeURIComponent(userId)}` : null,
    'Could not load the profile'
  );

  if (profile.loading) return <ProfileSkeleton />;

  if (!profile.data) {
    if (profile.error instanceof ApiError && profile.error.status === 404) {
      return (
        <StateCard title="Profile not found" message="This profile doesn’t exist, or it isn’t shared with you.">
          <Link href="/dashboard" className={SECONDARY_BTN}>
            Back to dashboard
          </Link>
        </StateCard>
      );
    }
    return (
      <StateCard title="Couldn’t load the profile" message={errorMessage(profile.error, 'Something went wrong.')}>
        <button type="button" onClick={profile.reload} className={PRIMARY_BTN}>
          Try again
        </button>
      </StateCard>
    );
  }

  const { user, isSelf, online, memberSince, friendship, sharedTeams } = profile.data;
  const meta = [online ? 'Online now' : null, memberSince ? `Member since ${monthYear(memberSince)}` : null].filter(Boolean);

  return (
    <div className="mt-4 flex flex-col gap-4">
      <section className={`${CARD} bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] p-5 md:p-7`}>
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
          <Avatar user={user} size={96} online={online} label={`${user.name}${online ? ', online' : ''}`} />
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-ink md:text-[30px]">
              {user.name}
              {isSelf && <span className="ml-2 align-middle text-sm font-semibold text-ink-faint">(you)</span>}
            </h1>
            {meta.length > 0 && (
              <p className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 text-sm text-ink-muted sm:justify-start">
                {online && <i aria-hidden="true" className="h-2 w-2 rounded-full bg-tone-green" />}
                {meta.join(' · ')}
              </p>
            )}
            {user.bio ? (
              <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink">{user.bio}</p>
            ) : (
              isSelf && <p className="mt-3 text-sm text-ink-faint">No bio yet — add one in Settings.</p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
          {isSelf ? (
            <Link href="/settings" className={PRIMARY_BTN}>
              <Icon name="pencil" className="h-4 w-4" />
              Edit profile
            </Link>
          ) : (
            <>
              <FriendshipActions
                userId={user.id}
                name={user.name}
                status={friendship}
                onChange={(next) => profile.mutate((current) => ({ ...current, friendship: next }))}
              />
              {/* Messaging arrives in wave 2 — aria-disabled keeps it focusable so "Coming soon" is announced */}
              <button
                type="button"
                aria-disabled="true"
                onClick={(e) => e.preventDefault()}
                title="Coming soon"
                className={`${SECONDARY_BTN} cursor-not-allowed opacity-60 hover:bg-transparent`}
              >
                <Icon name="chat" className="h-4 w-4" />
                Message
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs font-medium text-ink-muted">Coming soon</span>
              </button>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="profile-teams" className={`${CARD} p-5`}>
        <h2
          id="profile-teams"
          className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted"
        >
          <Icon name="users" className="h-[15px] w-[15px]" />
          {isSelf ? 'Your teams' : 'Shared teams'}
        </h2>
        {sharedTeams.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {isSelf ? 'You’re not in a team yet — invite someone from the Team panel on your dashboard.' : 'You don’t share a team.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {sharedTeams.map((team) => (
              <li key={team.workspaceId} className="flex items-center gap-3 rounded-tm-sm px-1 py-1.5">
                {team.owner ? (
                  <Avatar user={team.owner} size={32} />
                ) : (
                  <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-surface-3 text-ink-faint">
                    <Icon name="users" className="h-4 w-4" />
                  </span>
                )}
                <span className="min-w-0 truncate text-sm font-medium text-ink">{teamLabel(team, me?.id)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default ProfileView;
