import type { Task } from '@/types/types';
import type { TeamMemberView } from '@/types/social';
import {
  STAGE_GROUPS,
  STAGE_GROUP_LABEL,
  type Milestone,
  type ProjectStage,
  type StageGroup,
  type TaskEffort,
  type TaskType,
} from '@/types/project';
import { firstStageOf, sortMilestones, stageById, taskDayKey } from '@/lib/projectRules';

// The ticket drawer's pure helpers (no React): the meta line, relative times, stage groups for the select,
// a new ticket's starting values, the task link. Shared by the drawer and its tests.

/** A person's name in the drawer: "you", a member's name, or "a former member" */
export function personName(members: readonly TeamMemberView[], id: string | null | undefined, myId: string | undefined): string | null {
  if (!id) return null;
  if (id === myId) return 'you';
  return members.find((m) => m.user.id === id)?.user.name ?? 'a former member';
}

const toTime = (value: string | Date | null | undefined) => {
  if (!value) return NaN;
  return new Date(value).getTime();
};

/** "Dec 3" this year, "Dec 3, 2025" otherwise */
export function shortDate(value: string | Date, now: Date = new Date()): string {
  const date = new Date(value);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** "just now", "5 min ago", "2 h ago", "yesterday", "3 days ago", then the date */
export function relativeTime(value: string | Date, now: Date = new Date()): string {
  const time = toTime(value);
  if (isNaN(time)) return '';
  const seconds = Math.max(0, Math.round((now.getTime() - time) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(new Date(time))) / 86_400_000);
  if (days <= 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return shortDate(new Date(time), now);
}

/** "Created Dec 3 by Dana · Updated 2 h ago" (Updated only when it changed a minute or more after creation) */
export function ticketMetaLine(
  task: Pick<Task, 'createdAt' | 'updatedAt' | 'userId'>,
  members: readonly TeamMemberView[],
  myId: string | undefined,
  now: Date = new Date()
): string {
  const parts: string[] = [];
  const created = toTime(task.createdAt);
  if (!isNaN(created)) {
    const by = personName(members, task.userId, myId);
    parts.push(`Created ${shortDate(new Date(created), now)}${by ? ` by ${by}` : ''}`);
  }
  const updated = toTime(task.updatedAt);
  if (!isNaN(updated) && (isNaN(created) || updated - created >= 60_000)) parts.push(`Updated ${relativeTime(new Date(updated), now)}`);
  return parts.join(' · ');
}

/** The stage select's <optgroup>s: every group that has stages, in group order, stages in project order */
export function stageGroups(stages: readonly ProjectStage[]): Array<{ group: StageGroup; label: string; stages: ProjectStage[] }> {
  return STAGE_GROUPS.map((group) => ({ group, label: STAGE_GROUP_LABEL[group], stages: stages.filter((s) => s.group === group) })).filter(
    (entry) => entry.stages.length > 0
  );
}

/** What a ticket's property fields hold (dates as YYYY-MM-DD, '' = none) */
export interface TicketFieldValues {
  stageId: string;
  priority: NonNullable<Task['priority']>;
  taskType: TaskType;
  effort: TaskEffort | '';
  milestoneId: string;
  assigneeId: string;
  startDate: string;
  dueDate: string;
  tags: string[];
}

export type TicketFieldName = keyof TicketFieldValues;

/** A task's field values (an unknown stage / milestone shows as the group's first stage / no milestone) */
export function fieldValuesOf(
  task: Task,
  stages: readonly ProjectStage[],
  milestones: readonly Pick<Milestone, '_id'>[]
): TicketFieldValues {
  const stage = stageById(stages, task.stageId) ?? firstStageOf(stages, task.status ?? 'todo') ?? stages[0];
  return {
    stageId: stage?.id ?? '',
    priority: task.priority ?? 'medium',
    taskType: task.taskType ?? 'task',
    effort: task.effort ?? '',
    milestoneId: task.milestoneId && milestones.some((m) => m._id === task.milestoneId) ? task.milestoneId : '',
    assigneeId: task.assigneeId ?? '',
    startDate: taskDayKey(task.startDate) ?? '',
    dueDate: taskDayKey(task.dueDate) ?? '',
    tags: Array.isArray(task.tags) ? [...task.tags] : [],
  };
}

/** A new ticket's starting values: defaults the board asked for, when they fit this project */
export function newTicketValues(
  defaults: Partial<Task>,
  stages: readonly ProjectStage[],
  milestones: readonly Pick<Milestone, '_id' | 'order' | 'createdAt'>[],
  memberIds: readonly string[]
): TicketFieldValues {
  const stage = stageById(stages, defaults.stageId) ?? firstStageOf(stages, defaults.status ?? 'todo') ?? firstStageOf(stages, 'todo') ?? stages[0];
  const milestone = defaults.milestoneId ? sortMilestones(milestones as Milestone[]).find((m) => m._id === defaults.milestoneId) : undefined;
  return {
    stageId: stage?.id ?? '',
    priority: defaults.priority ?? 'medium',
    taskType: defaults.taskType ?? 'task',
    effort: defaults.effort ?? '',
    milestoneId: milestone?._id ?? '',
    assigneeId: defaults.assigneeId && memberIds.includes(defaults.assigneeId) ? defaults.assigneeId : '',
    startDate: taskDayKey(defaults.startDate) ?? '',
    dueDate: taskDayKey(defaults.dueDate) ?? '',
    tags: Array.isArray(defaults.tags) ? [...defaults.tags] : [],
  };
}

/** One field's PATCH body (none → null, the API's "clear") */
export function patchFor<K extends TicketFieldName>(name: K, value: TicketFieldValues[K]): Partial<Task> {
  switch (name) {
    case 'effort':
      return { effort: (value as TaskEffort | '') || null };
    case 'milestoneId':
      return { milestoneId: (value as string) || null };
    case 'assigneeId':
      return { assigneeId: (value as string) || null };
    case 'startDate':
      return { startDate: (value as string) || null };
    case 'dueDate':
      // The task type says string | undefined; the API takes null to clear (as the task sheet sends it)
      return { dueDate: ((value as string) || null) as unknown as string };
    default:
      return { [name]: value } as Partial<Task>;
  }
}

/** The fields of a new task (POST /api/tasks — teamId / projectId are filled in by the workspace) */
export function createBody(title: string, summary: string, values: TicketFieldValues, content: Task['content']): Partial<Task> {
  const body: Partial<Task> = {
    task: title.trim(),
    description: summary.trim(),
    stageId: values.stageId || null,
    priority: values.priority,
    taskType: values.taskType,
    effort: values.effort || null,
    milestoneId: values.milestoneId || null,
    assigneeId: values.assigneeId || null,
    tags: values.tags,
  };
  if (values.startDate) body.startDate = values.startDate;
  if (values.dueDate) body.dueDate = values.dueDate;
  if (content) body.content = content;
  return body;
}

/** A URL with ?task=<id> (the rest of its query kept) */
export function withTaskParam(href: string, taskId: string): string {
  const url = new URL(href);
  url.searchParams.set('task', taskId);
  url.hash = '';
  return url.toString();
}

/** The project page's path for a task (the drawer opened outside the page links there) */
export const projectTaskPath = (teamId: string, projectId: string, taskId?: string) =>
  `/spaces/${encodeURIComponent(teamId)}/projects/${encodeURIComponent(projectId)}${taskId ? `?task=${encodeURIComponent(taskId)}` : ''}`;

/** A YYYY-MM-DD the date input may save while typing: a real day with a 4-digit year from 1000 on, or none */
export const isSavableDay = (value: string) => value === '' || /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value);
