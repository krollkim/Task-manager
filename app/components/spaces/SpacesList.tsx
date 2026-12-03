'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import PageContainer from '@/components/layout/PageContainer';
import PageHeader from '@/components/dashboard/PageHeader';
import { Icon } from '@/components/ui/Icon';
import { useAuth } from '@/hooks/useAuth';
import { useLiveResource } from '@/components/people/useLiveResource';
import { errorMessage } from '@/utils/error';
import { teamDisplayName } from '@/components/dashboard/taskScope';
import { AvatarStack, RoleBadge, TeamStateCard } from '@/components/spaces/TeamBits';
import { CARD, PRIMARY_BTN, plural } from '@/components/spaces/spacesUi';
import type { TeamView, TeamsResponse } from '@/types/social';

function SpacesSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading your teams" className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1].map((i) => (
        <span key={i} className={`${CARD} block h-[188px] motion-safe:animate-pulse`} />
      ))}
    </div>
  );
}

function TeamCard({ team, myId }: { team: TeamView; myId: string | undefined }) {
  const name = teamDisplayName(team);
  const online = team.members.filter((m) => m.online).length;
  const ownedByMe = !!myId && team.owner?.id === myId;
  // Present since wave 2's server; older answers simply don't show the line
  const openTasks = typeof team.openTaskCount === 'number' ? team.openTaskCount : null;
  return (
    <li>
      <Link
        href={`/spaces/${encodeURIComponent(team.workspaceId)}`}
        className={`${CARD} focus-ring group flex h-full flex-col gap-4 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] p-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-line-strong motion-reduce:transition-none motion-reduce:hover:translate-y-0`}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid h-11 w-11 flex-none place-items-center rounded-tm-sm bg-grad-nav text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)]"
          >
            <Icon name="users" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 dir="auto" className="truncate font-display text-lg font-bold leading-tight text-ink">
              {name}
            </h2>
            <p className="mt-0.5 truncate text-[13px] text-ink-muted">
              {ownedByMe ? 'Your team' : team.owner ? `Owned by ${team.owner.name}` : 'Shared team'}
            </p>
          </div>
          <RoleBadge role={team.role} you />
        </div>

        <div className="flex items-center gap-3">
          <AvatarStack members={team.members} max={5} size={28} />
          <p className="min-w-0 text-[13px] text-ink-muted">
            {plural(team.members.length, 'member', 'members')}
            {online > 0 && <> · {online} online</>}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <span className="text-ink-muted">
            {openTasks === null ? (
              'Shared tasks'
            ) : openTasks === 0 ? (
              'No open tasks'
            ) : (
              <>
                <b className="font-semibold text-ink tabular-nums">{openTasks}</b> open {openTasks === 1 ? 'task' : 'tasks'}
              </>
            )}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-tone-lav">
            Open
            <Icon name="chevron-right" className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </span>
        </div>
      </Link>
    </li>
  );
}

/**
 * /spaces — the teams I'm in (every user has at least their own). Each card opens the team's page.
 * Refetches on the pulse (someone joined, a team was renamed, tasks changed).
 */
export default function SpacesList() {
  const { user } = useAuth();
  const myId = user?.id;
  const teams = useLiveResource<TeamsResponse>('/api/teams', 'Could not load your teams');

  // Your own team first, then the others by name
  const sorted = useMemo(
    () =>
      [...(teams.data?.teams ?? [])].sort(
        (a, b) =>
          Number(b.workspaceId === myId) - Number(a.workspaceId === myId) ||
          teamDisplayName(a).localeCompare(teamDisplayName(b))
      ),
    [teams.data, myId]
  );

  let body: React.ReactNode;
  if (teams.loading) {
    body = <SpacesSkeleton />;
  } else if (!teams.data) {
    body = (
      <TeamStateCard title="Couldn’t load your teams" message={errorMessage(teams.error, 'Something went wrong.')} headingLevel={2}>
        <button type="button" onClick={teams.reload} className={PRIMARY_BTN}>
          Try again
        </button>
      </TeamStateCard>
    );
  } else {
    body = (
      <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3" aria-label="Your teams">
        {sorted.map((team) => (
          <TeamCard key={team.workspaceId} team={team} myId={myId} />
        ))}
      </ul>
    );
  }

  return (
    <PageContainer>
      <PageHeader title="Spaces" />
      <p className="-mt-1.5 mb-5 max-w-[60ch] text-sm text-ink-muted md:-mt-2.5">
        Your teams — a shared board, members and settings for each.
      </p>
      {body}
    </PageContainer>
  );
}
