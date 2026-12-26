'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import PageContainer from '@/components/layout/PageContainer';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useAuth } from '@/hooks/useAuth';
import { useLiveResource } from '@/components/people/useLiveResource';
import { ApiError } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { canManageTeam } from '@/lib/teamPermissions';
import { useLocale } from '@/i18n/LocaleContext';
import { teamName } from '@/i18n/teamName';
import { AvatarStack, RoleBadge, TeamStateCard } from '@/components/spaces/TeamBits';
import TeamBoardTab from '@/components/spaces/TeamBoardTab';
import ProjectsTab from '@/components/projects/ProjectsTab';
import TeamMembersTab from '@/components/spaces/TeamMembersTab';
import TeamSettingsTab from '@/components/spaces/TeamSettingsTab';
import Whiteboard from '@/components/whiteboard/Whiteboard';
import {
  PRIMARY_BTN,
  SECONDARY_BTN,
  TEAM_TABS,
  parseTeamTab,
  sortMembers,
  tabForKey,
  type TeamTab,
} from '@/components/spaces/spacesUi';
import type { TeamResponse, TeamView } from '@/types/social';

const TAB_ICON: Record<TeamTab, IconName> = {
  projects: 'folder',
  board: 'columns',
  members: 'users',
  settings: 'settings',
  whiteboard: 'pen-tool',
};

function TeamSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-4">
      <span className="h-4 w-24 rounded bg-surface-2 motion-safe:animate-pulse" />
      <span className="h-9 w-64 max-w-full rounded bg-surface-3 motion-safe:animate-pulse" />
      <span className="h-10 w-full max-w-[460px] rounded-xl bg-surface-2 motion-safe:animate-pulse" />
      <span className="h-[220px] w-full rounded-tm-lg border border-line bg-surface motion-safe:animate-pulse" />
    </div>
  );
}

/**
 * /spaces/[teamId] — one team: header (name, my role, members, Open chat, Invite for admins) and five tabs —
 * Projects (the default, Stage 4), Board (the shared board in team mode), Members, Settings, Whiteboard. The open tab lives in the URL
 * (?tab=members) so a link can open it; switching tabs replaces the URL without a server round trip.
 * Not a member / unknown team → "Team not found" (the server answers 404 for both). Refetches on the pulse.
 */
export default function TeamSpace() {
  const params = useParams<{ teamId: string }>();
  const teamId = typeof params?.teamId === 'string' ? params.teamId : '';
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const myId = user?.id;
  const { t, dir } = useLocale();

  const resource = useLiveResource<TeamResponse>(
    teamId ? `/api/teams/${encodeURIComponent(teamId)}` : null,
    t.spaces.team.loadFailed
  );

  // The tab: the URL's, followed when it changes (a link to ?tab=members while the page is open), and set
  // locally on a click (the URL is replaced to match)
  const urlTab = parseTeamTab(searchParams?.get('tab'));
  const [tab, setTab] = useState<TeamTab>(urlTab);
  const [seenUrlTab, setSeenUrlTab] = useState<TeamTab>(urlTab);
  if (urlTab !== seenUrlTab) {
    setSeenUrlTab(urlTab);
    setTab(urlTab);
  }

  const selectTab = useCallback((next: TeamTab) => {
    setTab(next);
    const query = new URLSearchParams(window.location.search);
    query.set('tab', next);
    // Next 14.1+ keeps useSearchParams in step with history.replaceState — no navigation, no refetch
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${query.toString()}`);
  }, []);

  const [focusInviteKey, setFocusInviteKey] = useState(0);

  const { mutate, reload } = resource;
  // A settings save answers with the team → shown at once, then confirmed by a fresh load
  const applyTeam = useCallback(
    (team: TeamView) => {
      mutate((current) => ({ ...current, team }));
      reload();
    },
    [mutate, reload]
  );

  if (resource.loading) {
    return (
      <PageContainer>
        <TeamSkeleton label={t.spaces.team.loading} />
      </PageContainer>
    );
  }

  if (!resource.data) {
    const notFound = resource.error instanceof ApiError && (resource.error.status === 404 || resource.error.status === 403);
    return (
      <PageContainer>
        {notFound ? (
          <TeamStateCard title={t.spaces.team.notFoundTitle} message={t.spaces.team.notFoundBody}>
            <Link href="/spaces" className={SECONDARY_BTN}>
              {t.spaces.team.backToSpaces}
            </Link>
          </TeamStateCard>
        ) : (
          <TeamStateCard title={t.spaces.team.loadFailedTitle} message={errorMessage(resource.error, t.common.somethingWentWrong)}>
            <button type="button" onClick={reload} className={PRIMARY_BTN}>
              {t.common.tryAgain}
            </button>
          </TeamStateCard>
        )}
      </PageContainer>
    );
  }

  const { team, pendingInvites = [] } = resource.data;
  const name = teamName(team, t);
  const isAdmin = canManageTeam(team.role);
  const members = sortMembers(team.members);
  const online = members.filter((m) => m.online).length;

  const handleTabKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = tabForKey(tab, e.key, dir === 'rtl');
    if (!next) return;
    e.preventDefault();
    selectTab(next);
    document.getElementById(`team-tab-${next}`)?.focus();
  };

  const openInvite = () => {
    selectTab('members');
    setFocusInviteKey((n) => n + 1);
  };

  let panel: React.ReactNode;
  if (tab === 'members') {
    panel = (
      <TeamMembersTab
        team={team}
        myId={myId}
        pendingInvites={pendingInvites}
        onChanged={reload}
        focusInviteKey={focusInviteKey}
      />
    );
  } else if (tab === 'settings') {
    panel = <TeamSettingsTab team={team} onSaved={applyTeam} />;
  } else if (tab === 'whiteboard') {
    // Wave 4: the team's shared whiteboard (links to the full-screen route /spaces/<id>/whiteboard)
    panel = <Whiteboard teamId={team.workspaceId} variant="tab" />;
  } else if (tab === 'board') {
    panel = <TeamBoardTab team={team} myId={myId} />;
  } else {
    // Stage 4: the team's projects (cards, New project, Show archived)
    panel = <ProjectsTab team={team} myId={myId} />;
  }

  return (
    <PageContainer>
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4 md:mb-5">
        <div className="min-w-0">
          <nav aria-label={t.spaces.team.breadcrumb} className="mb-1 text-xs uppercase tracking-[0.08em] text-ink-faint rtl:tracking-normal">
            <Link href="/spaces" className="focus-ring rounded hover:text-ink">
              {t.shell.nav.spaces}
            </Link>
            <span aria-hidden="true"> / </span>
          </nav>
          <h1
            dir="auto"
            className="break-words font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-ink md:text-[30px]"
          >
            {name}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <RoleBadge role={team.role} you />
            <AvatarStack members={members} max={6} size={28} linked label={t.spaces.team.membersOf(name)} />
            <span className="text-[13px] text-ink-muted">
              {t.spaces.memberCount(members.length)}
              {online > 0 && <> · {t.spaces.online(online)}</>}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/chat?team=${encodeURIComponent(team.workspaceId)}`} className={SECONDARY_BTN}>
            <Icon name="chat" className="h-4 w-4" />
            {t.spaces.team.openChat}
          </Link>
          {isAdmin && (
            <button type="button" onClick={openInvite} className={PRIMARY_BTN}>
              <Icon name="user-plus" className="h-4 w-4" />
              {t.spaces.team.invite}
            </button>
          )}
        </div>
      </div>

      {/* Tabs (WAI-ARIA tabs: ← → Home End move and open; only the open tab is in the Tab order) */}
      <div
        role="tablist"
        aria-label={t.spaces.team.sections(name)}
        onKeyDown={handleTabKeys}
        className="-mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 scrollbar-hide md:mx-0 md:px-0"
      >
        {TEAM_TABS.map((key) => {
          const selected = tab === key;
          return (
            <button
              key={key}
              id={`team-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="team-tabpanel"
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(key)}
              className={`focus-ring relative -mb-px inline-flex h-11 flex-none items-center gap-2 rounded-t-tm-sm border-b-2 px-3.5 text-sm font-semibold transition-colors motion-reduce:transition-none ${
                selected ? 'border-tone-lav text-ink' : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Icon name={TAB_ICON[key]} className="h-4 w-4" />
              {t.spaces.tabs[key]}
              {key === 'members' && (
                <span className="rounded-full bg-white/[0.08] px-1.5 py-px text-xs tabular-nums text-ink-muted">
                  {members.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div id="team-tabpanel" role="tabpanel" aria-labelledby={`team-tab-${tab}`} tabIndex={-1} className="outline-none">
        {panel}
      </div>
    </PageContainer>
  );
}
