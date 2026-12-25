// Stage 4 — Projects in Spaces (CLAUDE.md). One contract for the server and the client: data shapes, limits,
// defaults and the API's request / answer shapes. Pure types and constants — no imports from the data layer.
//
// A project lives in one team (teamId = the team's workspace id); every member of the team sees it. Its tasks
// are team tasks (Task.teamId = the same team) with Task.projectId set. Dates of projects and milestones are
// calendar days, 'YYYY-MM-DD' strings (no time, no zone); a task's startDate / dueDate stay Dates at UTC
// midnight like dueDate always was (the agenda matches tasks by that day).

import { AVATAR_COLORS, type AvatarColor } from '@/types/user';

// ---------------------------------------------------------------------------------------------------------
// Colors — the avatar palette, so projects, stages and people share one set of hues

export const PROJECT_COLORS = AVATAR_COLORS;
export type ProjectColor = AvatarColor;
export const DEFAULT_PROJECT_COLOR: ProjectColor = 'violet';

export const isProjectColor = (value: unknown): value is ProjectColor =>
  typeof value === 'string' && (PROJECT_COLORS as readonly string[]).includes(value);

// ---------------------------------------------------------------------------------------------------------
// Stages (Kim, 2026-12-25: "סטטוסים לכל פרויקט") — each project has its own ordered stages; every stage is in
// one of three groups, and a task's `status` is always its stage's group (the server keeps them in step).

/** = Task['status']: the rest of the app (dashboard, Charts, filters, completedAt) only ever sees the group */
export type StageGroup = 'todo' | 'in-progress' | 'done';
export const STAGE_GROUPS: readonly StageGroup[] = ['todo', 'in-progress', 'done'];
export const STAGE_GROUP_LABEL: Record<StageGroup, string> = {
  todo: 'To do',
  'in-progress': 'In progress',
  done: 'Done',
};

export const isStageGroup = (value: unknown): value is StageGroup =>
  typeof value === 'string' && (STAGE_GROUPS as readonly string[]).includes(value);

export interface ProjectStage {
  /** Stable within the project (tasks store it in Task.stageId). Made by the server for a new stage. */
  id: string;
  name: string;
  group: StageGroup;
  color: ProjectColor;
}

export const STAGE_NAME_MAX = 30;
export const MAX_STAGES = 12;

/** A new project's stages (the server gives them ids) */
export const DEFAULT_STAGES: ReadonlyArray<Omit<ProjectStage, 'id'>> = [
  { name: 'Not started', group: 'todo', color: 'slate' },
  { name: 'In progress', group: 'in-progress', color: 'blue' },
  { name: 'In review', group: 'in-progress', color: 'amber' },
  { name: 'Done', group: 'done', color: 'green' },
];

// ---------------------------------------------------------------------------------------------------------
// Project

export interface ProjectDetail {
  /** "Company", "Contact", "Phone"… whatever the team needs */
  label: string;
  value: string;
}

export interface ProjectLink {
  label: string;
  /** http(s):// or mailto: only (lib/projectRules.isSafeHref) */
  url: string;
}

export interface Project {
  _id: string;
  teamId: string;
  name: string;
  description: string;
  color: ProjectColor;
  /** A member of the team, or null */
  leadId: string | null;
  startDate: string | null;
  targetDate: string | null;
  details: ProjectDetail[];
  links: ProjectLink[];
  stages: ProjectStage[];
  /** ISO time; set = archived (read-only, hidden from the list unless asked for) */
  archivedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const PROJECT_NAME_MAX = 80;
export const PROJECT_DESCRIPTION_MAX = 500;
export const MAX_PROJECT_DETAILS = 12;
export const DETAIL_LABEL_MAX = 40;
export const DETAIL_VALUE_MAX = 200;
export const MAX_PROJECT_LINKS = 10;
export const LINK_LABEL_MAX = 60;
export const LINK_URL_MAX = 2048;
export const MAX_PROJECTS_PER_TEAM = 100;

// ---------------------------------------------------------------------------------------------------------
// Milestone

export interface Milestone {
  _id: string;
  projectId: string;
  /** The project's team (kept on the milestone for access checks and the pulse) */
  teamId: string;
  name: string;
  description: string;
  /** Both null = "Undated"; one alone is allowed; when both are set endDate ≥ startDate */
  startDate: string | null;
  endDate: string | null;
  /** 0, 1, 2… — the timeline's and the Milestones view's order */
  order: number;
  createdAt: string;
  updatedAt: string;
}

export const MILESTONE_NAME_MAX = 80;
export const MILESTONE_DESCRIPTION_MAX = 500;
export const MAX_MILESTONES = 100;

// ---------------------------------------------------------------------------------------------------------
// Ticket fields (new Task fields — the field is `taskType`: `type` is already the search results' discriminator)

export type TaskType = 'task' | 'feature' | 'bug' | 'improvement';
export const TASK_TYPES: readonly TaskType[] = ['task', 'feature', 'bug', 'improvement'];
export const DEFAULT_TASK_TYPE: TaskType = 'task';
export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  task: 'Task',
  feature: 'Feature',
  bug: 'Bug',
  improvement: 'Improvement',
};
export const isTaskType = (value: unknown): value is TaskType =>
  typeof value === 'string' && (TASK_TYPES as readonly string[]).includes(value);

export type TaskEffort = 'xs' | 's' | 'm' | 'l' | 'xl';
export const TASK_EFFORTS: readonly TaskEffort[] = ['xs', 's', 'm', 'l', 'xl'];
export const TASK_EFFORT_LABEL: Record<TaskEffort, string> = { xs: 'XS', s: 'S', m: 'M', l: 'L', xl: 'XL' };
export const isTaskEffort = (value: unknown): value is TaskEffort =>
  typeof value === 'string' && (TASK_EFFORTS as readonly string[]).includes(value);

// ---------------------------------------------------------------------------------------------------------
// Ticket content — our own block format (decision 9: never HTML; rendered as React elements)

export interface TextRun {
  text: string;
  bold?: true;
  italic?: true;
  underline?: true;
  /** http(s):// or mailto: only */
  href?: string;
}

export type ContentBlock =
  | { type: 'paragraph'; runs: TextRun[] }
  | { type: 'heading'; level: 1 | 2 | 3; runs: TextRun[] }
  | { type: 'quote'; runs: TextRun[] }
  | { type: 'bullet'; items: TextRun[][] }
  | { type: 'numbered'; items: TextRun[][] };

export interface TaskContent {
  v: 1;
  blocks: ContentBlock[];
}

/** JSON size of the whole content */
export const CONTENT_MAX_BYTES = 100_000;
export const CONTENT_MAX_BLOCKS = 2000;
export const CONTENT_MAX_LIST_ITEMS = 500;

// ---------------------------------------------------------------------------------------------------------
// API (the routes answer `{ error }` with a status on failure; a stranger gets the same 404 as a missing id)

/** GET /api/projects?teamId=<id>[&archived=1] → { projects } — newest first; archived ones only with archived=1 */
export interface ProjectListItem extends Project {
  /** The project's tasks: all / in a Done stage / not */
  counts: { total: number; done: number; open: number };
  /** lib/projectRules.currentMilestone over the project's milestones (today = the server's UTC day) */
  currentMilestone: Pick<Milestone, '_id' | 'name' | 'startDate' | 'endDate'> | null;
}
export interface ProjectListResponse {
  projects: ProjectListItem[];
}

/** POST /api/projects → 201 { project } — the default stages; creator = the session user */
export interface ProjectCreateInput {
  teamId: string;
  name: string;
  description?: string;
  color?: ProjectColor;
  leadId?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  details?: ProjectDetail[];
  links?: ProjectLink[];
}

/**
 * PATCH /api/projects/[id] → { project }. Fields left out keep their value; null clears. `stages` = the whole
 * new list in order: an entry with a known id keeps it (rename / regroup / recolor / move), an entry without
 * an id is new; a stage left out is deleted — its tasks move to the first stage of the same group in the new
 * list (every group must keep at least one stage). A stage whose group changed moves its tasks' status with it.
 * `archived: true / false` archives / restores (managers only); an archived project accepts nothing else.
 */
export interface ProjectUpdateInput {
  name?: string;
  description?: string;
  color?: ProjectColor;
  leadId?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  details?: ProjectDetail[];
  links?: ProjectLink[];
  stages?: Array<Omit<ProjectStage, 'id'> & { id?: string }>;
  archived?: boolean;
}

/** GET / PATCH /api/projects/[id] → { project, milestones } (GET) / { project } (PATCH) */
export interface ProjectResponse {
  project: Project;
  milestones: Milestone[];
}

/** DELETE /api/projects/[id] → { ok, movedTasks } — its tasks go to the team board, its milestones are deleted */
export interface ProjectDeleteResponse {
  ok: true;
  movedTasks: number;
}

/** POST /api/projects/[id]/milestones → 201 { milestone } (added last) · PATCH …/[milestoneId] → { milestone } */
export interface MilestoneInput {
  name?: string;
  description?: string;
  startDate?: string | null;
  endDate?: string | null;
}

/** GET /api/projects/[id]/milestones → { milestones } (by order) · POST …/milestones/order { ids } → the same */
export interface MilestoneListResponse {
  milestones: Milestone[];
}

/**
 * Tasks: the existing routes with the new fields (Task in types/types.ts):
 *   GET  /api/tasks?scope=project&projectId=<id> → Task[] — the project's tasks (list answers never carry
 *        `content`; `hasContent` says whether there is any) · GET /api/tasks/[id] → the task with `content`
 *   POST /api/tasks { …, teamId, projectId, milestoneId?, stageId?, taskType?, effort?, startDate?, content? }
 *   PATCH /api/tasks/[id] the same fields. stageId sets status to its group; a status alone picks the first
 *        stage of that group (or keeps the current stage when it's already in it). projectId may change to
 *        another project of the same team (milestone cleared, stage mapped by group) or to null (back to the
 *        team board); never on a personal task. Editing any of these fields is the team's 'edit' action;
 *        stageId alone counts as 'status'.
 */
export type ProjectTaskScope = { kind: 'project'; projectId: string };
