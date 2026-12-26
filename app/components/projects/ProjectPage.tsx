'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PageContainer from '@/components/layout/PageContainer';
import { useAppShell } from '@/components/layout/AppShell';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/ToastProvider';
import { useProject } from '@/hooks/useProject';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import { teamName as teamNameOf } from '@/i18n/teamName';
import { ProjectWorkspaceContext, useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { PROJECT_COLOR_HEX } from '@/components/projects/projectVisuals';
import { projectHref } from '@/components/projects/projectUi';
import DetailsCard from '@/components/projects/overview/DetailsCard';
import SummaryCard from '@/components/projects/overview/SummaryCard';
import ProgressCard from '@/components/projects/overview/ProgressCard';
import ProjectSettingsDrawer from '@/components/projects/settings/ProjectSettingsDrawer';
import ProjectTimeline from '@/components/projects/timeline/ProjectTimeline';
import ProjectLiveBoard from '@/components/projects/board/ProjectLiveBoard';
import TicketDrawer from '@/components/projects/ticket/TicketDrawer';
import { TeamStateCard } from '@/components/spaces/TeamBits';
import { CARD, PRIMARY_BTN, SECONDARY_BTN } from '@/components/spaces/spacesUi';

function ProjectSkeleton() {
  const t = useT();
  return (
    <Skeleton label={t.projects.page.loading} className="flex flex-col gap-4">
      <SkeletonBlock className="h-4 w-56 max-w-full rounded" />
      <SkeletonBlock className="h-9 w-72 max-w-full rounded" />
      <SkeletonBlock className="h-4 w-96 max-w-full rounded" />
      <span className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`${CARD} block h-[300px] p-5 ${i === 2 ? 'md:col-span-2 xl:col-span-1' : ''}`}>
            <SkeletonBlock className="h-4 w-24 rounded" />
          </span>
        ))}
      </span>
    </Skeleton>
  );
}

/** Header, archived banner, the three cards, then the timeline, the live board and the ticket drawer */
function ProjectView() {
  const t = useT();
  const w = t.projects.page;
  const toast = useToast();
  const { project, team, can, tasksError, openNewTicket, updateProject, reload } = useProjectWorkspace();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const teamName = teamNameOf(team, t);
  const archived = !!project.archivedAt;
  const color = PROJECT_COLOR_HEX[project.color] ?? PROJECT_COLOR_HEX.violet;
  const canOpenSettings = can.editProject || can.manageProject;

  // The sidebar's "New task" adds a task to this project while the page is open
  const { registerNewTask } = useAppShell();
  const { createTask: canCreate } = can;
  useEffect(() => (canCreate ? registerNewTask(() => openNewTicket()) : undefined), [canCreate, registerNewTask, openNewTicket]);

  const restore = async () => {
    setRestoring(true);
    try {
      await updateProject({ archived: false });
      toast.success(w.restored);
    } catch (error) {
      toast.error(errorMessage(error, w.restoreFailed));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <PageContainer>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        {/* basis 18rem: on a phone the buttons wrap below the title instead of squeezing it to a sliver */}
        <div className="min-w-0 flex-[1_1_18rem]">
          <nav aria-label={w.breadcrumb} className="mb-1.5 text-xs uppercase tracking-[0.08em] text-ink-faint rtl:tracking-normal">
            <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
              <li>
                <Link href="/spaces" className="focus-ring rounded hover:text-ink">
                  {t.shell.nav.spaces}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              {/* dir on the truncating item: a long Hebrew name loses its end to the ellipsis, not its start */}
              <li dir="auto" className="min-w-0 max-w-[40vw] truncate">
                <Link href={`/spaces/${encodeURIComponent(team.workspaceId)}?tab=projects`} dir="auto" className="focus-ring rounded hover:text-ink">
                  {teamName}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li dir="auto" className="min-w-0 max-w-[40vw] truncate">
                <span aria-current="page" dir="auto" className="text-ink-muted">
                  {project.name}
                </span>
              </li>
            </ol>
          </nav>
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="h-8 w-8 flex-none rounded-tm-sm shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]" style={{ backgroundColor: color }} />
            <h1 dir="auto" className="min-w-0 break-words font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-ink md:text-[30px]">
              {project.name}
            </h1>
            {archived && (
              <span className="inline-flex h-6 flex-none items-center gap-1 rounded-full border border-line bg-white/[0.04] px-2 text-xs font-semibold text-ink-muted">
                <Icon name="archive" className="h-3.5 w-3.5" />
                {t.projects.archived}
              </span>
            )}
          </div>
          {project.description && (
            // w-fit: a Hebrew description hugs its text under the title (a full-width box aligned it to the far right)
            <p dir="auto" className="mt-2 w-fit max-w-[75ch] whitespace-pre-line text-sm text-ink-muted">
              {project.description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {canOpenSettings && (
            <button type="button" onClick={() => setSettingsOpen(true)} className={SECONDARY_BTN}>
              <Icon name="settings" className="h-4 w-4" />
              {w.settings}
            </button>
          )}
          {can.createTask && (
            <button type="button" onClick={() => openNewTicket()} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
              {t.projects.newTask}
            </button>
          )}
        </div>
      </header>

      {archived && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-tm border border-tone-yellow/30 bg-tone-yellow/[0.06] px-4 py-3">
          <p className="flex min-w-0 flex-1 items-start gap-2 text-sm text-ink">
            <Icon name="archive" className="mt-0.5 h-4 w-4 flex-none text-tone-yellow" />
            {w.archivedBanner}
          </p>
          {can.manageProject && (
            <button type="button" onClick={restore} disabled={restoring} className={SECONDARY_BTN}>
              <Icon name="rotate-ccw" className="h-4 w-4" />
              {restoring ? w.restoring : w.restore}
            </button>
          )}
        </div>
      )}

      {tasksError && (
        <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-tm border border-rose-400/30 bg-rose-500/[0.06] px-4 py-3">
          <p className="flex min-w-0 flex-1 items-start gap-2 text-sm text-ink">
            <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none text-rose-300" />
            {w.tasksFailed(tasksError)}
          </p>
          <button type="button" onClick={reload} className={SECONDARY_BTN}>
            {t.common.tryAgain}
          </button>
        </div>
      )}

      {/* Phone: stacked · tablet: Details + Summary, Progress below across both · desktop: three columns */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <DetailsCard onEdit={() => setSettingsOpen(true)} />
        <SummaryCard />
        <ProgressCard className="md:col-span-2 xl:col-span-1" />
      </div>

      <div className="mt-6 flex min-w-0 flex-col gap-6">
        <ProjectTimeline />
        <ProjectLiveBoard />
      </div>

      <TicketDrawer />
      {canOpenSettings && <ProjectSettingsDrawer isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />}
    </PageContainer>
  );
}

/**
 * /spaces/[teamId]/projects/[projectId] — one project (Stage 4). Loads the team, the project with its
 * milestones and its tasks (hooks/useProject), provides them to the page's parts (ProjectWorkspaceContext)
 * and shows the states around it: loading, team / project not found, couldn't load.
 */
export default function ProjectPage({ teamId, projectId }: { teamId: string; projectId: string }) {
  const t = useT();
  const w = t.projects.page;
  const router = useRouter();
  const result = useProject(teamId, projectId);
  const { state, workspace, wrongTeamId, error, retry } = result;

  // A link with another team's id (the project moved, or a hand-edited URL) → the project's own team
  useEffect(() => {
    if (!wrongTeamId) return;
    router.replace(`${projectHref(wrongTeamId, projectId)}${window.location.search}`);
  }, [wrongTeamId, projectId, router]);

  if (state === 'loading' || wrongTeamId) {
    return (
      <PageContainer>
        <ProjectSkeleton />
      </PageContainer>
    );
  }

  if (state === 'team-missing') {
    return (
      <PageContainer>
        <TeamStateCard title={w.teamMissingTitle} message={w.teamMissingBody}>
          <Link href="/spaces" className={SECONDARY_BTN}>
            {w.backToSpaces}
          </Link>
        </TeamStateCard>
      </PageContainer>
    );
  }

  if (state === 'project-missing') {
    return (
      <PageContainer>
        <TeamStateCard icon="folder" title={w.projectMissingTitle} message={w.projectMissingBody}>
          <Link href={`/spaces/${encodeURIComponent(teamId)}?tab=projects`} className={SECONDARY_BTN}>
            {w.backToProjects}
          </Link>
        </TeamStateCard>
      </PageContainer>
    );
  }

  if (state === 'error' || !workspace) {
    return (
      <PageContainer>
        <TeamStateCard icon="folder" title={w.loadFailed} message={errorMessage(error, t.common.somethingWentWrong)}>
          <button type="button" onClick={retry} className={PRIMARY_BTN}>
            {t.common.tryAgain}
          </button>
        </TeamStateCard>
      </PageContainer>
    );
  }

  return (
    <ProjectWorkspaceContext.Provider value={workspace}>
      <ProjectView />
    </ProjectWorkspaceContext.Provider>
  );
}
