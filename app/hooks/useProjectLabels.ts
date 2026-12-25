'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/services/http';
import { usePulse } from '@/components/live/PulseProvider';
import type { ProjectColor, ProjectListResponse } from '@/types/project';

// Stage 4 (P2) — project names for boards that show tasks of several projects (the team board, "My tasks"):
// one GET /api/projects?teamId=<id>&archived=1 per team (live + archived — a task may sit in an archived
// project), again whenever the pulse moves. A team whose request fails keeps what it had; a team that's no
// longer asked for drops out.

/** What a task card needs to show its project */
export interface ProjectLabel {
  id: string;
  name: string;
  color: ProjectColor;
  teamId: string;
  archived: boolean;
}

export type ProjectLabels = ReadonlyMap<string, ProjectLabel>;

const EMPTY: ProjectLabels = new Map();

const labelsUrl = (teamId: string) => `/api/projects?teamId=${encodeURIComponent(teamId)}&archived=1`;

/** projectId → label, for the projects of these teams (empty until the first answers arrive) */
export function useProjectLabels(teamIds: readonly string[]): ProjectLabels {
  const { version } = usePulse();
  // One stable key per set of teams (order and repeats don't matter)
  const key = useMemo(() => Array.from(new Set(teamIds.filter(Boolean))).sort().join('|'), [teamIds]);
  const [byTeam, setByTeam] = useState<ReadonlyMap<string, ProjectLabel[]>>(new Map());

  useEffect(() => {
    if (!key) return;
    let active = true;
    const ids = key.split('|');
    Promise.allSettled(ids.map((teamId) => apiFetch<ProjectListResponse>(labelsUrl(teamId), {}, 'Could not load the projects'))).then(
      (results) => {
        if (!active) return;
        setByTeam((prev) => {
          const next = new Map<string, ProjectLabel[]>();
          results.forEach((result, index) => {
            const teamId = ids[index];
            if (result.status === 'fulfilled') {
              next.set(
                teamId,
                (result.value.projects ?? []).map((project) => ({
                  id: project._id,
                  name: project.name,
                  color: project.color,
                  teamId: project.teamId,
                  archived: !!project.archivedAt,
                }))
              );
            } else {
              const kept = prev.get(teamId);
              if (kept) next.set(teamId, kept);
            }
          });
          return next;
        });
      }
    );
    return () => {
      active = false;
    };
  }, [key, version]);

  return useMemo(() => {
    if (!key) return EMPTY;
    const wanted = new Set(key.split('|'));
    const map = new Map<string, ProjectLabel>();
    byTeam.forEach((labels, teamId) => {
      if (!wanted.has(teamId)) return;
      labels.forEach((label) => map.set(label.id, label));
    });
    return map;
  }, [byTeam, key]);
}
