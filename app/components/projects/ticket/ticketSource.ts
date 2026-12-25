import type { Task } from '@/types/types';
import type { TeamView } from '@/types/social';
import type { Milestone, Project } from '@/types/project';
import type { TaskAccess } from '@/components/dashboard/taskScope';

// What the ticket drawer works from. On the project page it's the ProjectWorkspace (TicketDrawer.tsx adapts
// it); outside the page (dashboard, team board, palette — wave P2) StandaloneTicketDrawer.tsx builds one
// from the task, its project and its team. The drawer itself never fetches anything but the opened task.

export interface TicketSource {
  team: TeamView;
  myId: string | undefined;
  project: Project;
  /** In order */
  milestones: Milestone[];
  /** Tasks known from a list (shown at once); the drawer loads the opened one in full (with content) */
  tasks: Task[];
  /**
   * The listed tasks are already the full tasks, content included (the standalone drawer's one-task list).
   * Said by the source, never guessed from `content` being present: a list that merged a PATCH answer
   * carries content until its next refresh drops it again
   */
  tasksAreFull?: boolean;
  /** The project is archived: everything read-only */
  archived: boolean;
  /** May add tasks to this project (the 'new' form) */
  canCreate: boolean;
  taskAccess: (task: Task) => TaskAccess;
  /** GET /api/tasks/[id] — rejects with an ApiError (status 404 = gone or not visible) */
  loadTask: (taskId: string) => Promise<Task>;
  createTask: (fields: Partial<Task>) => Promise<Task>;
  /** Shows the change at once, takes the server's answer, puts it back and rejects on failure */
  updateTask: (taskId: string, patch: Partial<Task>) => Promise<Task>;
  deleteTask: (taskId: string) => Promise<void>;
  openTicket: (taskId: string) => void;
  /** Absolute link that opens this task (Copy link) */
  linkTo: (taskId: string) => string;
  /** Set when the drawer is opened outside the project page: the header's project name links there */
  projectHref?: string;
}

/** What the drawer body shows besides a ready source */
export type TicketSourceStatus = 'ready' | 'loading' | 'missing' | { error: string; retry: () => void };
