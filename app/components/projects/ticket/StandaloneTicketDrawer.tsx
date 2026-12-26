'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Task } from '@/types/types';
import type { TeamResponse, TeamView } from '@/types/social';
import type { Milestone, Project, ProjectResponse } from '@/types/project';
import { sortMilestones } from '@/lib/projectRules';
import { ApiError, apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useAuth } from '@/components/auth/AuthContext';
import { usePulse } from '@/components/live/PulseProvider';
import { taskAccess as teamTaskAccess } from '@/components/dashboard/taskScope';
import TicketDrawerView from './TicketDrawerView';
import type { TicketSource, TicketSourceStatus } from './ticketSource';
import { projectTaskPath } from './ticketFormat';
import { useT } from '@/i18n/LocaleContext';

// Stage 4, wave P2 — the ticket drawer for a project task opened outside its project page (the dashboard, a
// team board, the palette). Loads the task (GET /api/tasks/[id]), its project + milestones
// (GET /api/projects/[projectId]) and its team (GET /api/teams/[teamId]), then shows the same drawer as the
// project page. Keep it mounted and pass taskId = null to close it (the drawer then fades out with the task
// still shown); mounting it per task works too, without the closing animation. Live: refetches on the pulse.

export interface StandaloneTicketDrawerProps {
  /** The project task to show; null = closed */
  taskId: string | null;
  onClose: () => void;
  /** A change was saved — the caller's list can show it at once (the pulse brings it within seconds anyway) */
  onTaskChange?: (task: Task) => void;
  /** The task was deleted from the drawer */
  onTaskDelete?: (taskId: string) => void;
}

interface Loaded {
  taskId: string;
  task: Task;
  project: Project;
  milestones: Milestone[];
  team: TeamView;
}

type LoadState = { taskId: string; status: 'ready'; data: Loaded } | { taskId: string; status: 'missing' } | { taskId: string; status: 'error'; message: string };

const NO_ACCESS = Object.freeze({ edit: false, status: false, delete: false });

async function loadAll(taskId: string): Promise<Loaded | null> {
  const task = await apiFetch<Task>(`/api/tasks/${encodeURIComponent(taskId)}`);
  if (!task.projectId || !task.teamId) return null; // not a project task: nothing for this drawer to show
  const [projectAnswer, teamAnswer] = await Promise.all([
    apiFetch<ProjectResponse>(`/api/projects/${encodeURIComponent(task.projectId)}`),
    apiFetch<TeamResponse>(`/api/teams/${encodeURIComponent(task.teamId)}`),
  ]);
  return {
    taskId,
    task,
    project: projectAnswer.project,
    milestones: sortMilestones(projectAnswer.milestones ?? []),
    team: teamAnswer.team,
  };
}

const isGone = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 403);

export default function StandaloneTicketDrawer({ taskId, onClose, onTaskChange, onTaskDelete }: StandaloneTicketDrawerProps) {
  const { user } = useAuth();
  const myId = user?.id;
  const { version } = usePulse();
  const [state, setState] = useState<LoadState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const stateRef = useRef<LoadState | null>(null);
  const requestRef = useRef(0);
  const savingRef = useRef(0);

  const apply = useCallback((next: LoadState | null) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const callbacks = useRef({ onTaskChange, onTaskDelete });
  useEffect(() => {
    callbacks.current = { onTaskChange, onTaskDelete };
  });
  // The messages, read when a request ends (switching the language doesn't reload the task)
  const t = useT();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });

  // Load (again on a new task, a retry, or a pulse while nothing is being saved)
  useEffect(() => {
    if (!taskId) return;
    const current = stateRef.current;
    const quiet = current?.taskId === taskId && current.status === 'ready';
    if (quiet && savingRef.current > 0) return;
    const request = ++requestRef.current;
    loadAll(taskId).then(
      (data) => {
        if (request !== requestRef.current) return;
        apply(data ? { taskId, status: 'ready', data } : { taskId, status: 'missing' });
      },
      (error: unknown) => {
        if (request !== requestRef.current) return;
        // A failed background refresh keeps what's shown
        if (quiet && !isGone(error)) return;
        apply(
          isGone(error)
            ? { taskId, status: 'missing' }
            : { taskId, status: 'error', message: errorMessage(error, tRef.current.projects.ticket.loadFailed) }
        );
      }
    );
  }, [apply, attempt, taskId, version]);

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>) => {
      const before = stateRef.current;
      if (!before || before.status !== 'ready' || before.data.task._id !== id) throw new Error(tRef.current.projects.ticket.notOpen);
      const previous = before.data.task;
      apply({ ...before, data: { ...before.data, task: { ...previous, ...patch } } });
      savingRef.current++;
      // A load already on its way started before this change: its answer would show the old values
      requestRef.current++;
      try {
        const answer = await apiFetch<Task>(
          `/api/tasks/${encodeURIComponent(id)}`,
          { method: 'PATCH', body: patch },
          tRef.current.projects.ticket.saveFailed
        );
        const now = stateRef.current;
        if (now?.status === 'ready' && now.data.task._id === id) {
          apply({ ...now, data: { ...now.data, task: answer.content === undefined ? { ...answer, content: now.data.task.content } : answer } });
        }
        callbacks.current.onTaskChange?.(answer);
        return answer;
      } catch (error) {
        const now = stateRef.current;
        if (now?.status === 'ready' && now.data.task._id === id) {
          const restored = { ...now.data.task };
          for (const key of Object.keys(patch) as Array<keyof Task>) (restored as Record<string, unknown>)[key] = previous[key];
          apply({ ...now, data: { ...now.data, task: restored } });
        }
        throw error;
      } finally {
        savingRef.current--;
      }
    },
    [apply]
  );

  const deleteTask = useCallback(async (id: string) => {
    await apiFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }, tRef.current.projects.errors.deleteTask);
    callbacks.current.onTaskDelete?.(id);
  }, []);

  const loadTask = useCallback((id: string) => apiFetch<Task>(`/api/tasks/${encodeURIComponent(id)}`), []);
  const createTask = useCallback(() => Promise.reject(new Error(tRef.current.projects.ticket.createOnProjectPage)), []);
  const openTicket = useCallback(() => undefined, []);

  // While closing (taskId null) the last task stays shown until the drawer has faded out
  const ready = state && state.status === 'ready' && (taskId === null || state.taskId === taskId) ? state.data : null;
  const source = useMemo<TicketSource | null>(() => {
    if (!ready) return null;
    const archived = !!ready.project.archivedAt;
    const teamId = ready.team.workspaceId;
    const projectId = ready.project._id;
    return {
      team: ready.team,
      myId,
      project: ready.project,
      milestones: ready.milestones,
      tasks: [ready.task],
      tasksAreFull: true,
      archived,
      canCreate: false,
      taskAccess: (task: Task) => (archived ? NO_ACCESS : teamTaskAccess(task, ready.team, myId)),
      loadTask,
      createTask,
      updateTask,
      deleteTask,
      openTicket,
      linkTo: (id: string) => `${window.location.origin}${projectTaskPath(teamId, projectId, id)}`,
      projectHref: projectTaskPath(teamId, projectId),
    };
  }, [createTask, deleteTask, loadTask, myId, openTicket, ready, updateTask]);

  let sourceStatus: TicketSourceStatus = 'loading';
  if (ready) sourceStatus = 'ready';
  else if (state && state.taskId === taskId && state.status === 'missing') sourceStatus = 'missing';
  else if (state && state.taskId === taskId && state.status === 'error') {
    sourceStatus = { error: state.message, retry: () => setAttempt((n) => n + 1) };
  }

  return (
    <TicketDrawerView
      ticket={taskId ? { mode: 'view', taskId } : null}
      onClose={onClose}
      source={source}
      sourceStatus={taskId ? sourceStatus : ready ? 'ready' : 'loading'}
    />
  );
}
