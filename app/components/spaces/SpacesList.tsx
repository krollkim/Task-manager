'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import PageContainer from '@/components/layout/PageContainer';
import PageHeader from '@/components/dashboard/PageHeader';
import { Icon } from '@/components/ui/Icon';
import { useAuth } from '@/hooks/useAuth';
import { useLiveResource } from '@/components/people/useLiveResource';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import { teamName } from '@/i18n/teamName';
import type { Messages } from '@/i18n/messages';
import { fillTemplate } from '@/components/ui/fillTemplate';
import { AvatarStack, RoleBadge, TeamStateCard } from '@/components/spaces/TeamBits';
import { CARD, PRIMARY_BTN } from '@/components/spaces/spacesUi';
import type { TeamView, TeamsResponse } from '@/types/social';

function SpacesSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1].map((i) => (
        <span key={i} className={`${CARD} block h-[188px] motion-safe:animate-pulse`} />
      ))}
    </div>
  );
}

function TeamCard({ team, myId, t }: { team: TeamView; myId: string | undefined; t: Messages }) {
  const name = teamName(team, t);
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
            <h2 dir="auto" className="truncate font-display text-lg font-bold leading-tight text-ink ltr:text-left rtl:text-right">
              {name}
            </h2>
            <p className="mt-0.5 truncate text-[13px] text-ink-muted">
              {ownedByMe ? t.spaces.card.yours : team.owner ? t.spaces.card.ownedBy(team.owner.name) : t.spaces.card.shared}
            </p>
          </div>
          <RoleBadge role={team.role} you />
        </div>

        <div className="flex items-center gap-3">
          <AvatarStack members={team.members} max={5} size={28} />
          <p className="min-w-0 text-[13px] text-ink-muted">
            {t.spaces.memberCount(team.members.length)}
            {online > 0 && <> · {t.spaces.online(online)}</>}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <span className="text-ink-muted">
            {openTasks === null
              ? t.spaces.card.sharedTasks
              : openTasks === 0
                ? t.spaces.card.noOpenTasks
                : fillTemplate(t.spaces.card.openTasks(openTasks), {
                    count: <b className="font-semibold text-ink tabular-nums">{openTasks}</b>,
                  })}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-tone-lav">
            {t.spaces.card.open}
            <Icon
              name="chevron-right"
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" // i18n-ok: the nudge has its rtl: twin
            />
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
  const t = useT();
  const teams = useLiveResource<TeamsResponse>('/api/teams', t.spaces.loadTeamsFailed);

  // Your own team first, then the others by name
  const sorted = useMemo(
    () =>
      [...(teams.data?.teams ?? [])].sort(
        (a, b) =>
          Number(b.workspaceId === myId) - Number(a.workspaceId === myId) ||
          teamName(a, t).localeCompare(teamName(b, t))
      ),
    [teams.data, myId, t]
  );

  let body: React.ReactNode;
  if (teams.loading) {
    body = <SpacesSkeleton label={t.spaces.loadingTeams} />;
  } else if (!teams.data) {
    body = (
      <TeamStateCard title={t.spaces.loadTeamsFailedTitle} message={errorMessage(teams.error, t.common.somethingWentWrong)} headingLevel={2}>
        <button type="button" onClick={teams.reload} className={PRIMARY_BTN}>
          {t.common.tryAgain}
        </button>
      </TeamStateCard>
    );
  } else {
    body = (
      <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3" aria-label={t.spaces.yourTeams}>
        {sorted.map((team) => (
          <TeamCard key={team.workspaceId} team={team} myId={myId} t={t} />
        ))}
      </ul>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t.shell.nav.spaces} />
      <p className="-mt-1.5 mb-5 max-w-[60ch] text-sm text-ink-muted md:-mt-2.5">
        {t.spaces.intro}
      </p>
      {body}
    </PageContainer>
  );
}
