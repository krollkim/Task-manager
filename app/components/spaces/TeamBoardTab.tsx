'use client';

import React, { useEffect, useMemo } from 'react';
import TaskBoard from '@/components/dashboard/TaskBoard';
import { useTasks } from '@/hooks/useTasks';
import { useViewPreference } from '@/hooks/useViewPreference';
import { useMediaQuery } from '@/hooks/useBrowser';
import { useAppShell } from '@/components/layout/AppShell';
import { Icon } from '@/components/ui/Icon';
import { canCreateIn, type TaskScope } from '@/components/dashboard/taskScope';
import { useT } from '@/i18n/LocaleContext';
import { teamName } from '@/i18n/teamName';
import type { TeamView } from '@/types/social';
import { useProjectLabels } from '@/hooks/useProjectLabels';

/**
 * Board tab: the shared board in team mode — every task of the team, who has each one, and what the user
 * may do with it (the team's permissions + their role). New tasks go to the team; the sidebar's "New task"
 * opens the same sheet while this tab is open (when the user may add tasks here).
 */
export default function TeamBoardTab({ team, myId }: { team: TeamView; myId: string | undefined }) {
  const isMobile = useMediaQuery('(max-width: 767.98px)');
  const scope = useMemo<TaskScope>(() => ({ kind: 'team', teamId: team.workspaceId }), [team.workspaceId]);
  const board = useTasks(scope);
  const view = useViewPreference();
  const teamsById = useMemo(() => new Map([[team.workspaceId, team]]), [team]);
  // Stage 4: project badge on each card + the project picker
  const teamIds = useMemo(() => [team.workspaceId], [team.workspaceId]);
  const projectsById = useProjectLabels(teamIds);
  const canCreate = canCreateIn(team);
  const { openModal } = board;
  const openNewTask = () => openModal(null, 'edit');

  const { registerNewTask } = useAppShell();
  useEffect(() => (canCreate ? registerNewTask(() => openModal(null, 'edit')) : undefined), [canCreate, registerNewTask, openModal]);

  const t = useT();
  const name = teamName(team, t);

  return (
    <TaskBoard
      board={board}
      view={view}
      isMobile={isMobile}
      showViewToggle
      toolbarStart={
        <p className="text-sm text-ink-muted">
          {canCreate ? t.spaces.board.everyoneSees : t.spaces.board.everyoneSeesReadOnly}
        </p>
      }
      toolbarEnd={
        canCreate && (
          <button
            type="button"
            onClick={openNewTask}
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-xl bg-grad px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-110"
          >
            <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
            {t.shell.newTask}
          </button>
        )
      }
      teamsById={teamsById}
      myId={myId}
      newTaskTeam={canCreate ? team : null}
      onNewTask={canCreate ? openNewTask : undefined}
      showAssignee
      projectsById={projectsById}
      showProjectFilter
      emptyTitle={t.spaces.board.emptyTitle(name)}
      emptyBody={canCreate ? t.spaces.board.emptyBody : t.spaces.board.emptyBodyReadOnly}
    />
  );
}
