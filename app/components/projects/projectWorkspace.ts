'use client';

import { createContext, useContext } from 'react';
import type { Task } from '@/types/types';
import type { TeamView } from '@/types/social';
import type { Milestone, MilestoneInput, Project, ProjectUpdateInput } from '@/types/project';
import type { TaskAccess } from '@/components/dashboard/taskScope';

// Stage 4 — the contract between the project page's parts (CLAUDE.md, wave P1):
//   PO  provides it (hooks/useProject.ts → <ProjectWorkspaceContext.Provider> in the project page)
//   PT  the timeline, PB the live board, PD the ticket drawer — read it with useProjectWorkspace()
// Every action rejects with Error(<the server's sentence>) on failure (and puts optimistic changes back);
// the caller shows it (toast or inline). Nobody fetches project data on their own while inside the page.

/** What the ticket drawer shows: an existing task (?task=<id> in the URL) or a new one with defaults */
export type TicketState = { mode: 'view'; taskId: string } | { mode: 'new'; defaults: Partial<Task> };

export interface ProjectWorkspace {
  team: TeamView;
  myId: string | undefined;
  project: Project;
  /** In order (lib/projectRules.sortMilestones) */
  milestones: Milestone[];
  /** The project's tasks — list answers, so without `content` (the drawer loads a task in full) */
  tasks: Task[];
  /** (PO addition) The tasks' first load is still running — show placeholders, not "No tasks yet" */
  tasksLoading?: boolean;
  /** (PO addition) The tasks' first load failed (the page shows it with a Retry); null / undefined = fine */
  tasksError?: string | null;
  /** The browser's today, 'YYYY-MM-DD' (lib/projectRules.localTodayKey) — one value for every part */
  todayKey: string;
  /** canOnProject for the signed-in user; all false except manageProject while the project is archived */
  can: {
    /** Details, links, milestones */
    editProject: boolean;
    /** Stages, archive / restore, delete */
    manageProject: boolean;
    /** Add tasks to this project */
    createTask: boolean;
  };
  /** canOnTeamTask for one task (all false while the project is archived) */
  taskAccess: (task: Task) => TaskAccess;

  /** POST /api/tasks with teamId + projectId filled in; the new task joins `tasks` */
  createTask: (fields: Partial<Task>) => Promise<Task>;
  /** PATCH /api/tasks/[id]; `tasks` shows the change at once and takes the server's answer */
  updateTask: (id: string, patch: Partial<Task>) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;

  createMilestone: (input: MilestoneInput) => Promise<Milestone>;
  updateMilestone: (id: string, patch: MilestoneInput) => Promise<Milestone>;
  /** Its tasks stay, without a milestone */
  deleteMilestone: (id: string) => Promise<void>;
  /** The whole order, every milestone id once */
  reorderMilestones: (ids: string[]) => Promise<void>;

  updateProject: (patch: ProjectUpdateInput) => Promise<Project>;

  /** The drawer's state; null = closed */
  ticket: TicketState | null;
  /** Opens a task (writes ?task=<id> with history.replaceState) */
  openTicket: (taskId: string) => void;
  /** Opens the drawer for a new task in this project (e.g. { milestoneId, stageId } from where it was asked) */
  openNewTicket: (defaults?: Partial<Task>) => void;
  /** Closes it (drops ?task=); react-modal hands focus back to what opened it */
  closeTicket: () => void;

  /** Refetch project, milestones and tasks (the pulse does it too) */
  reload: () => void;
}

export const ProjectWorkspaceContext = createContext<ProjectWorkspace | null>(null);

export function useProjectWorkspace(): ProjectWorkspace {
  const workspace = useContext(ProjectWorkspaceContext);
  if (!workspace) throw new Error('useProjectWorkspace must be used inside the project page');
  return workspace;
}
