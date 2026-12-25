'use client';

import React, { useId, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useProjects } from '@/hooks/useProjects';
import { canOnProject } from '@/lib/teamPermissions';
import { errorMessage } from '@/utils/error';
import { teamDisplayName } from '@/components/dashboard/taskScope';
import ProjectCard from '@/components/projects/ProjectCard';
import NewProjectDrawer from '@/components/projects/NewProjectDrawer';
import { TeamStateCard } from '@/components/spaces/TeamBits';
import { CARD, PRIMARY_BTN, SECTION_TITLE, plural } from '@/components/spaces/spacesUi';
import type { TeamView } from '@/types/social';

const GRID = 'grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3';

function ProjectsSkeleton({ count = 3, label = 'Loading the projects' }: { count?: number; label?: string }) {
  return (
    <Skeleton label={label} className={GRID}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`${CARD} flex h-[236px] flex-col gap-4 p-5`}>
          <span className="flex gap-3">
            <SkeletonBlock className="h-10 w-10 rounded-tm-sm" />
            <span className="flex flex-1 flex-col gap-2">
              <SkeletonBlock className="h-5 w-2/3 rounded" />
              <SkeletonBlock className="h-4 w-1/3 rounded" />
            </span>
          </span>
          <SkeletonBlock className="h-2 w-full rounded-full" />
          <SkeletonBlock className="h-4 w-1/2 rounded" />
          <SkeletonBlock className="mt-auto h-10 w-full rounded" />
        </span>
      ))}
    </Skeleton>
  );
}

/**
 * Projects tab (the team page's first tab): the team's projects as cards, "New project" for whoever may
 * create one (lib/teamPermissions.canOnProject 'create'), "Show archived" (?archived=1 on the list call).
 * Refreshes on the pulse; a failed first load shows its message with Try again.
 */
export default function ProjectsTab({ team, myId }: { team: TeamView; myId: string | undefined }) {
  const ids = useId();
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const list = useProjects(team.workspaceId, showArchived);
  const canCreate = canOnProject(team.role, team.permissions, 'create');
  const name = teamDisplayName(team);

  let body: React.ReactNode;
  if (list.loading) {
    body = <ProjectsSkeleton />;
  } else if (list.error) {
    body = (
      <TeamStateCard icon="folder" title="Couldn’t load the projects" message={errorMessage(list.error, 'Something went wrong.')} headingLevel={2}>
        <button type="button" onClick={list.reload} className={PRIMARY_BTN}>
          Try again
        </button>
      </TeamStateCard>
    );
  } else if (list.active.length === 0) {
    body = (
      <section className={`${CARD} flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center`}>
        <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-faint">
          <Icon name="folder" className="h-5 w-5" />
        </span>
        <h2 className="font-display text-xl font-bold text-ink">No projects yet</h2>
        <p className="max-w-[48ch] text-sm text-ink-muted">
          {canCreate
            ? 'A project groups the team’s tasks with its own stages, milestones on a timeline and a live board.'
            : 'When an admin starts a project, it shows up here.'}
        </p>
        {canCreate && (
          <button type="button" onClick={() => setCreating(true)} className={`${PRIMARY_BTN} mt-1`}>
            <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
            New project
          </button>
        )}
      </section>
    );
  } else {
    body = (
      <ul className={GRID} aria-label={`Projects in ${name}`}>
        {list.active.map((project) => (
          <ProjectCard key={project._id} project={project} members={team.members} myId={myId} />
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          {list.loading || list.error
            ? 'Everyone in the team sees its projects.'
            : `${plural(list.active.length, 'project', 'projects')} · everyone in the team sees them.`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={`${ids}-archived`} className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink-muted hover:text-ink">
            <input
              id={`${ids}-archived`}
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="focus-ring h-4 w-4 cursor-pointer rounded accent-[rgb(var(--c-primary))]"
            />
            Show archived
          </label>
          {canCreate && (
            <button type="button" onClick={() => setCreating(true)} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
              New project
            </button>
          )}
        </div>
      </div>

      {body}

      {showArchived && !list.loading && !list.error && (
        <section aria-labelledby={`${ids}-archived-title`} className="mt-2 flex flex-col gap-3">
          <h2 id={`${ids}-archived-title`} className={SECTION_TITLE}>
            <Icon name="archive" className="h-[15px] w-[15px]" />
            Archived
          </h2>
          {list.archivedLoading ? (
            <ProjectsSkeleton count={1} label="Loading the archived projects" />
          ) : list.archivedError ? (
            <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rose-300">
              {errorMessage(list.archivedError, 'Couldn’t load the archived projects.')}
              <button type="button" onClick={list.reload} className="focus-ring rounded font-semibold text-ink underline underline-offset-2">
                Try again
              </button>
            </p>
          ) : list.archived.length === 0 ? (
            <p className="text-sm text-ink-muted">No archived projects.</p>
          ) : (
            <ul className={GRID} aria-label={`Archived projects in ${name}`}>
              {list.archived.map((project) => (
                <ProjectCard key={project._id} project={project} members={team.members} myId={myId} />
              ))}
            </ul>
          )}
        </section>
      )}

      {canCreate && <NewProjectDrawer isOpen={creating} onClose={() => setCreating(false)} team={team} myId={myId} />}
    </div>
  );
}
