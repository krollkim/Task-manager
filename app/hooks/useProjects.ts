'use client';

import { useCallback, useMemo } from 'react';
import { useLiveResource } from '@/components/people/useLiveResource';
import { useT } from '@/i18n/LocaleContext';
import type { ProjectListItem, ProjectListResponse } from '@/types/project';

// Stage 4 — a team's projects for the Projects tab (PO). GET /api/projects?teamId=<id> (active ones), and with
// "Show archived" also ?archived=1; both refresh on the pulse. The two answers are merged by id, so the tab
// shows the same thing whether ?archived=1 answers the archived projects alone or every project.

export interface TeamProjects {
  /** Active projects, the server's order (newest first) */
  active: ProjectListItem[];
  /** Archived ones — only while `includeArchived` (empty otherwise) */
  archived: ProjectListItem[];
  /** Nothing to show yet (first load of the active list) */
  loading: boolean;
  /** The archived list is still on its first load */
  archivedLoading: boolean;
  /** The active list failed and there's nothing on screen */
  error: unknown;
  archivedError: unknown;
  reload: () => void;
}

const listUrl = (teamId: string, archived: boolean) =>
  `/api/projects?teamId=${encodeURIComponent(teamId)}${archived ? '&archived=1' : ''}`;

export function useProjects(teamId: string | null | undefined, includeArchived: boolean): TeamProjects {
  const t = useT();
  const activeRes = useLiveResource<ProjectListResponse>(teamId ? listUrl(teamId, false) : null, t.projects.errors.loadProjects);
  const archivedRes = useLiveResource<ProjectListResponse>(
    teamId && includeArchived ? listUrl(teamId, true) : null,
    t.projects.errors.loadArchived
  );

  const { active, archived } = useMemo(() => {
    const activeList = (activeRes.data?.projects ?? []).filter((p) => !p.archivedAt);
    const seen = new Set(activeList.map((p) => p._id));
    const archivedList = includeArchived
      ? [...(activeRes.data?.projects ?? []), ...(archivedRes.data?.projects ?? [])].filter((p) => {
          if (!p.archivedAt || seen.has(p._id)) return false;
          seen.add(p._id);
          return true;
        })
      : [];
    return { active: activeList, archived: archivedList };
  }, [activeRes.data, archivedRes.data, includeArchived]);

  const { reload: reloadActive } = activeRes;
  const { reload: reloadArchived } = archivedRes;
  const reload = useCallback(() => {
    reloadActive();
    reloadArchived();
  }, [reloadActive, reloadArchived]);

  return {
    active,
    archived,
    loading: activeRes.loading,
    archivedLoading: archivedRes.loading,
    error: activeRes.data ? null : activeRes.error,
    archivedError: archivedRes.data ? null : archivedRes.error,
    reload,
  };
}
