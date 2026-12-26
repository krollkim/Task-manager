'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { useT } from '@/i18n/LocaleContext';
import { useTasks, type NewTask } from '@/hooks/useTasks';
import { useLiveResource } from '@/components/people/useLiveResource';
import { ApiError, apiFetch } from '@/services/http';
import { canOnProject, canOnTeamTask } from '@/lib/teamPermissions';
import { localTodayKey, stageById } from '@/lib/projectRules';
import { taskAccess as teamTaskAccess, type TaskAccess, type TaskScope } from '@/components/dashboard/taskScope';
import type { ProjectWorkspace, TicketState } from '@/components/projects/projectWorkspace';
import {
  applyOverlay,
  mirrorStatus,
  orderedMilestones,
  searchWithTask,
  ticketFromQuery,
  withPending,
  withoutPending,
  type Overlay,
} from '@/components/projects/workspaceState';
import type { Task } from '@/types/types';
import type { TeamResponse, TeamView } from '@/types/social';
import type {
  Milestone,
  MilestoneInput,
  MilestoneListResponse,
  Project,
  ProjectResponse,
  ProjectUpdateInput,
} from '@/types/project';

// Stage 4 — everything the project page shows and does (PO). One source for the overview cards and for
// PT / PB / PD through ProjectWorkspaceContext (components/projects/projectWorkspace.ts is the contract).
//
//   team      GET /api/teams/[teamId]           (useLiveResource: refreshes on the pulse)
//   project   GET /api/projects/[projectId]      → { project, milestones } (the same)
//   tasks     useTasks({ kind: 'project', … })   (refreshes on the pulse itself)
//
// Task and milestone changes show at once (an overlay on top of the server's lists) and the server's answer
// replaces them; a failure takes the overlay away again (= the old value) and rejects with the server's own
// sentence (an ApiError, so callers can read its status too). The ticket drawer's state is mirrored into the
// URL (?task=<id>, history.replaceState — like the team page's tabs) so a link can open a ticket.

const NO_ACCESS: TaskAccess = Object.freeze({ edit: false, status: false, delete: false });

export type ProjectPageState = 'loading' | 'ready' | 'team-missing' | 'project-missing' | 'error';

export interface UseProjectResult {
  state: ProjectPageState;
  /** The error behind 'error' (or a missing team / project) */
  error: unknown;
  /** Set once team and project are loaded (also while the tasks are still loading) */
  workspace: ProjectWorkspace | null;
  /** The project lives in another team than the URL says → that team's id (the page sends the user there) */
  wrongTeamId: string | null;
  /** Try again after an error */
  retry: () => void;
}

const isMissing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 403);

/** Rethrow what the server said (ApiError keeps its status); anything else → Error(fallback) */
const asError = (error: unknown, fallback: string): Error =>
  error instanceof Error && error.message ? error : new Error(fallback);

const projectUrl = (id: string) => `/api/projects/${encodeURIComponent(id)}`;

export function useProject(teamId: string, projectId: string): UseProjectResult {
  const { user } = useAuth();
  const myId = user?.id;
  const t = useT();
  // Callbacks that outlive a render read the dictionary through a ref (their identity stays stable)
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });

  const teamRes = useLiveResource<TeamResponse>(teamId ? `/api/teams/${encodeURIComponent(teamId)}` : null, t.projects.errors.loadTeam);
  const projectRes = useLiveResource<ProjectResponse>(projectId ? projectUrl(projectId) : null, t.projects.errors.loadProject);
  const scope = useMemo<TaskScope>(() => ({ kind: 'project', projectId }), [projectId]);
  const board = useTasks(scope);

  // ---- Optimistic overlays (cleared by the request they belong to) -------------------------------------
  const seqRef = useRef(0);
  const [taskOverlay, setTaskOverlay] = useState<Overlay<Task>>({});
  const [hiddenTasks, setHiddenTasks] = useState<Record<string, number>>({});
  const [milestoneOverlay, setMilestoneOverlay] = useState<Overlay<Milestone>>({});
  const [hiddenMilestones, setHiddenMilestones] = useState<Record<string, number>>({});
  const [pendingOrder, setPendingOrder] = useState<{ seq: number; ids: string[] } | null>(null);

  const team: TeamView | null = teamRes.data?.team ?? null;
  const project: Project | null = projectRes.data?.project ?? null;
  const serverMilestones = projectRes.data?.milestones;

  const tasks = useMemo(() => applyOverlay(board.tasks, taskOverlay, hiddenTasks), [board.tasks, taskOverlay, hiddenTasks]);
  const milestones = useMemo(
    () => orderedMilestones(applyOverlay(serverMilestones ?? [], milestoneOverlay, hiddenMilestones), pendingOrder?.ids ?? null),
    [serverMilestones, milestoneOverlay, hiddenMilestones, pendingOrder]
  );

  // The actions are stable (callers may keep them in effect deps) and read the newest values from here.
  // Written after every render; the actions only run later (events, effects), never during a render.
  const latest = useRef({ board, project, tasks, milestones });
  useEffect(() => {
    latest.current = { board, project, tasks, milestones };
  });

  const { mutate: mutateProject, reload: reloadProject } = projectRes;
  const { reload: reloadTeam } = teamRes;

  // ---- Tasks ---------------------------------------------------------------------------------------------
  const updateTask = useCallback(async (id: string, patch: Partial<Task>): Promise<Task> => {
    const { project: current, tasks: shown, board: tasksBoard } = latest.current;
    const seq = ++seqRef.current;
    const before = shown.find((t) => t._id === id);
    setTaskOverlay((o) => withPending(o, id, seq, mirrorStatus(patch, current?.stages ?? [], before)));
    try {
      return await tasksBoard.handleEdit(id, patch);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) tasksBoard.forgetTask(id);
      throw asError(error, tRef.current.projects.errors.saveTask);
    } finally {
      setTaskOverlay((o) => withoutPending(o, id, seq));
    }
  }, []);

  const createTask = useCallback(async (fields: Partial<Task>): Promise<Task> => {
    const { project: current, board: tasksBoard } = latest.current;
    if (!current) throw new Error(tRef.current.projects.errors.notLoaded);
    const rest: Partial<Task> = { ...fields };
    delete rest._id;
    delete rest.createdAt;
    const stage = stageById(current.stages, fields.stageId);
    const body: NewTask = {
      ...rest,
      task: fields.task ?? '',
      status: stage?.group ?? fields.status ?? 'todo',
      teamId: current.teamId,
      projectId: current._id,
    };
    try {
      return await tasksBoard.handleAddTask(body);
    } catch (error) {
      throw asError(error, tRef.current.projects.errors.addTask);
    }
  }, []);

  const deleteTask = useCallback(async (id: string): Promise<void> => {
    const { board: tasksBoard } = latest.current;
    const seq = ++seqRef.current;
    setHiddenTasks((h) => ({ ...h, [id]: seq }));
    try {
      await tasksBoard.handleDelete(id);
    } catch (error) {
      // Already gone (or never visible): that's what deleting wanted
      if (error instanceof ApiError && error.status === 404) {
        tasksBoard.forgetTask(id);
        return;
      }
      throw asError(error, tRef.current.projects.errors.deleteTask);
    } finally {
      setHiddenTasks((h) => withoutPending(h, id, seq));
    }
  }, []);

  // ---- Milestones ----------------------------------------------------------------------------------------
  const putMilestone = useCallback(
    (milestone: Milestone) =>
      mutateProject((current) => ({
        ...current,
        milestones: [...current.milestones.filter((m) => m._id !== milestone._id), milestone],
      })),
    [mutateProject]
  );

  const createMilestone = useCallback(
    async (input: MilestoneInput): Promise<Milestone> => {
      try {
        const { milestone } = await apiFetch<{ milestone: Milestone }>(
          `${projectUrl(projectId)}/milestones`,
          { method: 'POST', body: input },
          tRef.current.projects.errors.addMilestone
        );
        putMilestone(milestone);
        return milestone;
      } catch (error) {
        throw asError(error, tRef.current.projects.errors.addMilestone);
      }
    },
    [projectId, putMilestone]
  );

  // One save at a time per milestone, in the order they were made: two quick moves of one bar can't land
  // out of order (a slow first request finishing last would win on the server)
  const milestoneQueueRef = useRef(new Map<string, Promise<unknown>>());
  const updateMilestone = useCallback(
    async (id: string, patch: MilestoneInput): Promise<Milestone> => {
      const seq = ++seqRef.current;
      setMilestoneOverlay((o) => withPending(o, id, seq, patch as Partial<Milestone>));
      const queue = milestoneQueueRef.current;
      const request = (queue.get(id) ?? Promise.resolve())
        .catch(() => undefined)
        .then(() =>
          apiFetch<{ milestone: Milestone }>(
            `${projectUrl(projectId)}/milestones/${encodeURIComponent(id)}`,
            { method: 'PATCH', body: patch },
            tRef.current.projects.errors.saveMilestone
          )
        );
      queue.set(id, request);
      try {
        const { milestone } = await request;
        putMilestone(milestone);
        return milestone;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) reloadProject();
        throw asError(error, tRef.current.projects.errors.saveMilestone);
      } finally {
        if (queue.get(id) === request) queue.delete(id);
        setMilestoneOverlay((o) => withoutPending(o, id, seq));
      }
    },
    [projectId, putMilestone, reloadProject]
  );

  const deleteMilestone = useCallback(
    async (id: string): Promise<void> => {
      const seq = ++seqRef.current;
      setHiddenMilestones((h) => ({ ...h, [id]: seq }));
      try {
        await apiFetch(
          `${projectUrl(projectId)}/milestones/${encodeURIComponent(id)}`,
          { method: 'DELETE' },
          tRef.current.projects.errors.deleteMilestone
        );
        mutateProject((current) => ({ ...current, milestones: current.milestones.filter((m) => m._id !== id) }));
        // Its tasks stay, without a milestone — the server cleared them; show that
        latest.current.board.reloadTasks();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          reloadProject();
          return;
        }
        throw asError(error, tRef.current.projects.errors.deleteMilestone);
      } finally {
        setHiddenMilestones((h) => withoutPending(h, id, seq));
      }
    },
    [projectId, mutateProject, reloadProject]
  );

  const reorderMilestones = useCallback(
    async (ids: string[]): Promise<void> => {
      const seq = ++seqRef.current;
      setPendingOrder({ seq, ids });
      try {
        const answer = await apiFetch<MilestoneListResponse>(
          `${projectUrl(projectId)}/milestones/order`,
          { method: 'POST', body: { ids } },
          tRef.current.projects.errors.reorderMilestones
        );
        if (Array.isArray(answer?.milestones)) mutateProject((current) => ({ ...current, milestones: answer.milestones }));
        else reloadProject();
      } catch (error) {
        // The list changed meanwhile (a teammate added / removed one): load it now so the next try matches
        if (error instanceof ApiError && error.status === 400) {
          reloadProject();
          throw new Error(tRef.current.projects.errors.milestonesChanged);
        }
        throw asError(error, tRef.current.projects.errors.reorderMilestones);
      } finally {
        setPendingOrder((p) => (p?.seq === seq ? null : p));
      }
    },
    [projectId, mutateProject, reloadProject]
  );

  // ---- Project -------------------------------------------------------------------------------------------
  const updateProject = useCallback(
    async (patch: ProjectUpdateInput): Promise<Project> => {
      try {
        const answer = await apiFetch<{ project: Project }>(projectUrl(projectId), { method: 'PATCH', body: patch }, tRef.current.projects.errors.saveProject);
        mutateProject((current) => ({ ...current, project: answer.project }));
        // Deleted / regrouped stages move tasks on the server; archiving changes what they allow
        if (patch.stages !== undefined || patch.archived !== undefined) latest.current.board.reloadTasks();
        return answer.project;
      } catch (error) {
        throw asError(error, tRef.current.projects.errors.saveProject);
      }
    },
    [projectId, mutateProject]
  );

  // ---- Ticket (?task=<id>) -------------------------------------------------------------------------------
  const searchParams = useSearchParams();
  const urlTask = searchParams?.get('task') || null;
  const [ticket, setTicket] = useState<TicketState | null>(() => ticketFromQuery(urlTask));
  // A link to ?task=<other> while the page is open follows the URL (our own replaceState lands here too and
  // agrees with the state already set)
  const [seenUrlTask, setSeenUrlTask] = useState(urlTask);
  if (urlTask !== seenUrlTask) {
    setSeenUrlTask(urlTask);
    setTicket(ticketFromQuery(urlTask));
  }

  const writeTaskToUrl = useCallback((taskId: string | null) => {
    const { pathname, search, hash } = window.location;
    const next = searchWithTask(search, taskId);
    if (next === search || (next === '' && search === '?')) return;
    // Next 14.1+ keeps useSearchParams in step with history.replaceState — no navigation, no refetch. The
    // state must be null: a state already carrying Next's own markers (window.history.state) is taken as
    // Next's internal write and useSearchParams is NOT updated (the board's ?view= writes do the same).
    window.history.replaceState(null, '', `${pathname}${next}${hash}`);
  }, []);

  const openTicket = useCallback(
    (taskId: string) => {
      setTicket({ mode: 'view', taskId });
      writeTaskToUrl(taskId);
    },
    [writeTaskToUrl]
  );

  const openNewTicket = useCallback((defaults: Partial<Task> = {}) => {
    setTicket({ mode: 'new', defaults });
  }, []);

  const closeTicket = useCallback(() => {
    setTicket(null);
    writeTaskToUrl(null);
  }, [writeTaskToUrl]);

  // ---- Today (rolls over at midnight while the page stays open) ------------------------------------------
  const [todayKey, setTodayKey] = useState(() => localTodayKey());
  useEffect(() => {
    const timer = window.setInterval(() => setTodayKey(localTodayKey()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const reload = useCallback(() => {
    reloadTeam();
    reloadProject();
    latest.current.board.reloadTasks();
  }, [reloadTeam, reloadProject]);

  // ---- Permissions ---------------------------------------------------------------------------------------
  const archived = !!project?.archivedAt;
  const role = team?.role;
  const permissions = team?.permissions;
  const can = useMemo(
    () => ({
      editProject: canOnProject(role, permissions, 'edit', { archived }),
      manageProject: canOnProject(role, permissions, 'manage', { archived }),
      createTask: !archived && canOnTeamTask(role, permissions, 'create'),
    }),
    [role, permissions, archived]
  );
  const taskAccess = useCallback(
    (task: Task): TaskAccess => (archived || !team ? NO_ACCESS : teamTaskAccess(task, team, myId)),
    [archived, team, myId]
  );

  // ---- Result --------------------------------------------------------------------------------------------
  const workspace = useMemo<ProjectWorkspace | null>(() => {
    if (!team || !project) return null;
    return {
      team,
      myId,
      project,
      milestones,
      tasks,
      tasksLoading: board.loading,
      tasksError: board.loadError,
      todayKey,
      can,
      taskAccess,
      createTask,
      updateTask,
      deleteTask,
      createMilestone,
      updateMilestone,
      deleteMilestone,
      reorderMilestones,
      updateProject,
      ticket,
      openTicket,
      openNewTicket,
      closeTicket,
      reload,
    };
  }, [
    team,
    myId,
    project,
    milestones,
    tasks,
    board.loading,
    board.loadError,
    todayKey,
    can,
    taskAccess,
    createTask,
    updateTask,
    deleteTask,
    createMilestone,
    updateMilestone,
    deleteMilestone,
    reorderMilestones,
    updateProject,
    ticket,
    openTicket,
    openNewTicket,
    closeTicket,
    reload,
  ]);

  let state: ProjectPageState;
  let error: unknown = null;
  if (teamRes.loading) state = 'loading';
  else if (!team) {
    state = isMissing(teamRes.error) ? 'team-missing' : 'error';
    error = teamRes.error;
  } else if (projectRes.loading) state = 'loading';
  else if (!project) {
    state = isMissing(projectRes.error) ? 'project-missing' : 'error';
    error = projectRes.error;
  } else state = 'ready';

  const wrongTeamId = project && team && project.teamId !== team.workspaceId ? project.teamId : null;

  return { state, error, workspace, wrongTeamId, retry: reload };
}
