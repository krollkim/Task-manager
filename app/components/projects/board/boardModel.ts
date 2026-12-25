import type { Task } from '@/types/types';
import type { TeamMemberView } from '@/types/social';
import {
  TASK_EFFORTS,
  type Milestone,
  type ProjectStage,
  type TaskEffort,
} from '@/types/project';
import { groupOfTask, milestoneSpan, sortMilestones, stageOfTask, taskDayKey } from '@/lib/projectRules';
import { matchesBoardSearch, matchesTagFilter, activeTagFilter, type BoardTag } from '@/components/tasks/taskFilters';
import type { TaskPriority } from '@/components/tasks/taskVisuals';
import { parseLocalDate } from '@/utils/date';

// Stage 4 — the live board's pure rules (CLAUDE.md, PB): the view in the URL, the filters, the order inside a
// group, grouping by milestone / stage, the table's sort and the bulk summary. No React — the views and the
// tests share it.

// ---------------------------------------------------------------------------------------------------------
// View (?view=milestones|board|table)

export type LiveBoardView = 'milestones' | 'board' | 'table';
export const LIVE_BOARD_VIEWS: readonly LiveBoardView[] = ['milestones', 'board', 'table'];
export const LIVE_BOARD_VIEW_LABEL: Record<LiveBoardView, string> = {
  milestones: 'Milestones',
  board: 'Board',
  table: 'Table',
};

/** Anything from the URL → a view; unknown / missing → Milestones */
export const parseLiveBoardView = (value: unknown): LiveBoardView =>
  typeof value === 'string' && (LIVE_BOARD_VIEWS as readonly string[]).includes(value) ? (value as LiveBoardView) : 'milestones';

/** The same address with ?view= set — every other parameter (?task=…) and the hash kept */
export function hrefWithView(href: string, view: LiveBoardView): string {
  const url = new URL(href);
  url.searchParams.set('view', view);
  return `${url.pathname}${url.search}${url.hash}`;
}

// ---------------------------------------------------------------------------------------------------------
// Filters

export type StatusFilter = 'all' | 'open' | 'done';
/** Select values that aren't ids */
export const ANY = 'all';
export const NO_MILESTONE = 'none';
export const UNASSIGNED = 'unassigned';

export interface BoardFilters {
  /** Title, summary, tags */
  search: string;
  /** By stage group: Open = To do + In progress */
  status: StatusFilter;
  /** ANY · NO_MILESTONE · a milestone id */
  milestone: string;
  /** ANY · UNASSIGNED · a member's user id */
  assignee: string;
  /** Tasks with any of these tags */
  tags: string[];
}

export const NO_FILTERS: BoardFilters = { search: '', status: 'all', milestone: ANY, assignee: ANY, tags: [] };

/**
 * The filters as they apply now: a milestone / member / tag that no longer exists (deleted, left the team,
 * last task retagged) stops filtering instead of leaving an empty board with nothing to unselect.
 */
export function effectiveFilters(
  filters: BoardFilters,
  context: { milestones: readonly Pick<Milestone, '_id'>[]; members: readonly TeamMemberView[]; boardTags: readonly BoardTag[] }
): BoardFilters {
  const milestone =
    filters.milestone === ANY || filters.milestone === NO_MILESTONE || context.milestones.some((m) => m._id === filters.milestone)
      ? filters.milestone
      : ANY;
  const assignee =
    filters.assignee === ANY || filters.assignee === UNASSIGNED || context.members.some((m) => m.user.id === filters.assignee)
      ? filters.assignee
      : ANY;
  const status: StatusFilter = filters.status === 'open' || filters.status === 'done' ? filters.status : 'all';
  return { search: filters.search, status, milestone, assignee, tags: activeTagFilter(filters.tags, context.boardTags) };
}

export const isFiltering = (filters: BoardFilters) =>
  !!filters.search.trim() ||
  filters.status !== 'all' ||
  filters.milestone !== ANY ||
  filters.assignee !== ANY ||
  filters.tags.length > 0;

/** A task's milestone as the board shows it: a milestone id that no longer exists = no milestone */
export const milestoneKeyOf = (task: Pick<Task, 'milestoneId'>, known: ReadonlySet<string>) =>
  task.milestoneId && known.has(task.milestoneId) ? task.milestoneId : null;

export function matchesFilters(
  task: Task,
  filters: BoardFilters,
  stages: readonly ProjectStage[],
  knownMilestones: ReadonlySet<string>
): boolean {
  if (filters.status !== 'all') {
    const done = groupOfTask(task, stages) === 'done';
    if (filters.status === 'done' ? !done : done) return false;
  }
  if (filters.milestone !== ANY) {
    const key = milestoneKeyOf(task, knownMilestones);
    if (filters.milestone === NO_MILESTONE ? key !== null : key !== filters.milestone) return false;
  }
  if (filters.assignee !== ANY) {
    if (filters.assignee === UNASSIGNED ? !!task.assigneeId : task.assigneeId !== filters.assignee) return false;
  }
  return matchesTagFilter(task, filters.tags) && matchesBoardSearch(task, filters.search.trim().toLowerCase());
}

export function filterTasks(
  tasks: readonly Task[],
  filters: BoardFilters,
  stages: readonly ProjectStage[],
  milestones: readonly Pick<Milestone, '_id'>[]
): Task[] {
  const known = new Set(milestones.map((m) => m._id));
  return tasks.filter((task) => matchesFilters(task, filters, stages, known));
}

// ---------------------------------------------------------------------------------------------------------
// Order inside a group / column: priority (urgent → low) → due date (earliest, none last) → newest

const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
export const priorityOf = (task: Pick<Task, 'priority'>): TaskPriority =>
  task.priority && task.priority in PRIORITY_RANK ? task.priority : 'medium';

const timeOf = (value: string | Date | null | undefined) => {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

/** Earliest first, days without a date last (whatever the direction) */
const compareDayKeys = (a: string | null, b: string | null, dir: 1 | -1 = 1) => {
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return (a < b ? -1 : 1) * dir;
};

export function compareBoardTasks(a: Task, b: Task): number {
  return (
    PRIORITY_RANK[priorityOf(a)] - PRIORITY_RANK[priorityOf(b)] ||
    compareDayKeys(taskDayKey(a.dueDate), taskDayKey(b.dueDate)) ||
    timeOf(b.createdAt) - timeOf(a.createdAt) ||
    String(a._id).localeCompare(String(b._id))
  );
}

export const orderTasks = (tasks: readonly Task[]) => [...tasks].sort(compareBoardTasks);

// ---------------------------------------------------------------------------------------------------------
// Grouping

export const NO_MILESTONE_KEY = '__none__';

export interface MilestoneGroup {
  /** The milestone id, or NO_MILESTONE_KEY */
  key: string;
  milestone: Milestone | null;
  /** In board order */
  tasks: Task[];
}

/** Every milestone in order (empty ones included), then "No milestone" — the view decides what to show */
export function groupByMilestone(tasks: readonly Task[], milestones: readonly Milestone[]): MilestoneGroup[] {
  const ordered = sortMilestones(milestones);
  const known = new Set(ordered.map((m) => m._id));
  const byKey = new Map<string, Task[]>(ordered.map((m) => [m._id, []]));
  const none: Task[] = [];
  for (const task of tasks) {
    const key = milestoneKeyOf(task, known);
    if (key) byKey.get(key)!.push(task);
    else none.push(task);
  }
  return [
    ...ordered.map((milestone) => ({ key: milestone._id, milestone, tasks: orderTasks(byKey.get(milestone._id) ?? []) })),
    { key: NO_MILESTONE_KEY, milestone: null, tasks: orderTasks(none) },
  ];
}

/** One column per stage, in the project's order; a task with an unknown stage shows in its group's first */
export function groupByStage(tasks: readonly Task[], stages: readonly ProjectStage[]): Array<{ stage: ProjectStage; tasks: Task[] }> {
  const byStage = new Map<string, Task[]>(stages.map((stage) => [stage.id, []]));
  for (const task of tasks) {
    const stage = stageOfTask(task, stages);
    if (stage) byStage.get(stage.id)?.push(task);
  }
  return stages.map((stage) => ({ stage, tasks: orderTasks(byStage.get(stage.id) ?? []) }));
}

// ---------------------------------------------------------------------------------------------------------
// Table sort — a header click: ascending → descending → back to the board order

export type TableSortKey = 'ticket' | 'stage' | 'priority' | 'effort' | 'milestone' | 'assignee' | 'start' | 'due';
export interface TableSort {
  key: TableSortKey;
  dir: 'asc' | 'desc';
}

export function nextSort(current: TableSort | null, key: TableSortKey): TableSort | null {
  if (!current || current.key !== key) return { key, dir: 'asc' };
  return current.dir === 'asc' ? { key, dir: 'desc' } : null;
}

export interface SortContext {
  stages: readonly ProjectStage[];
  milestones: readonly Milestone[];
  /** A user id → the name to sort by (null = not a member any more) */
  nameOf: (userId: string) => string | null;
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
// Ascending = the smaller value first: Low → Urgent, XS → XL
const PRIORITY_VALUE: Record<TaskPriority, number> = { low: 0, medium: 1, high: 2, urgent: 3 };
const EFFORT_VALUE = new Map<TaskEffort, number>(TASK_EFFORTS.map((effort, i) => [effort, i]));

/** A comparable value per column; null = empty, always sorted last */
function sortValue(task: Task, key: TableSortKey, ctx: SortContext, stageIndex: Map<string, number>, milestoneIndex: Map<string, number>) {
  switch (key) {
    case 'ticket':
      return task.task ?? '';
    case 'stage': {
      const stage = stageOfTask(task, ctx.stages);
      return stage ? stageIndex.get(stage.id) ?? null : null;
    }
    case 'priority':
      return PRIORITY_VALUE[priorityOf(task)];
    case 'effort':
      return task.effort ? EFFORT_VALUE.get(task.effort) ?? null : null;
    case 'milestone':
      return task.milestoneId ? milestoneIndex.get(task.milestoneId) ?? null : null;
    case 'assignee':
      return task.assigneeId ? ctx.nameOf(task.assigneeId) ?? '\uffff' : null; // a former member after the members
    case 'start':
      return taskDayKey(task.startDate);
    case 'due':
      return taskDayKey(task.dueDate);
  }
}

/** The table's rows: sorted by a column (ties → the board order), or the board order */
export function sortTableTasks(tasks: readonly Task[], sort: TableSort | null, ctx: SortContext): Task[] {
  if (!sort) return orderTasks(tasks);
  const stageIndex = new Map(ctx.stages.map((stage, i) => [stage.id, i]));
  const milestoneIndex = new Map(sortMilestones(ctx.milestones).map((m, i) => [m._id, i]));
  const dir = sort.dir === 'asc' ? 1 : -1;
  const values = new Map(tasks.map((task) => [task._id, sortValue(task, sort.key, ctx, stageIndex, milestoneIndex)]));
  return [...tasks].sort((a, b) => {
    const va = values.get(a._id) ?? null;
    const vb = values.get(b._id) ?? null;
    if (va !== vb) {
      if (va === null || va === '') return 1;
      if (vb === null || vb === '') return -1;
      const order = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va), String(vb));
      if (order !== 0) return order * dir;
    }
    return compareBoardTasks(a, b);
  });
}

// ---------------------------------------------------------------------------------------------------------
// Bulk actions — one summary for a run of updates / deletes

export interface BulkOutcome {
  /** Saved (or already in that state) */
  done: number;
  /** Not allowed for the signed-in user — not sent */
  skipped: number;
  failed: Array<{ title: string; message: string }>;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const quoteList = (titles: string[]) => {
  const shown = titles.slice(0, 3).map((t) => `“${t}”`);
  const rest = titles.length - shown.length;
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0] ?? '';
};

export function bulkSummary(action: 'update' | 'delete', outcome: BulkOutcome): { kind: 'success' | 'error' | 'info'; message: string } {
  const past = action === 'update' ? 'Updated' : 'Deleted';
  const { done, skipped, failed } = outcome;
  const skippedNote = skipped > 0 ? ` · ${plural(skipped, 'task')} skipped — you can’t ${action} ${skipped === 1 ? 'it' : 'them'}` : '';
  if (failed.length > 0) {
    const attempted = done + failed.length;
    const head = done > 0 ? `${past} ${done} of ${plural(attempted, 'task')}.` : `Nothing was ${action === 'update' ? 'updated' : 'deleted'}.`;
    return {
      kind: 'error',
      message: `${head} Couldn’t ${action} ${quoteList(failed.map((f) => f.title))}: ${failed[0].message}${skippedNote}`,
    };
  }
  if (done === 0) {
    return { kind: 'info', message: skipped > 0 ? `Nothing was ${action === 'update' ? 'updated' : 'deleted'} — you can’t ${action} ${skipped === 1 ? 'this task' : 'these tasks'}` : 'Nothing to do' };
  }
  return { kind: skipped > 0 ? 'info' : 'success', message: `${past} ${plural(done, 'task')}${skippedNote}` };
}

// ---------------------------------------------------------------------------------------------------------
// Dates as shown on the board

/** "Dec 3", or "Dec 3, 2027" outside today's year */
export function formatDayLabel(key: string, todayKey: string): string {
  const date = parseLocalDate(key);
  const sameYear = key.slice(0, 4) === todayKey.slice(0, 4);
  return date.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

/** "Dec 1 – Dec 14" · "Starts Dec 1" · "Ends Dec 14" · "Undated" */
export function milestoneDatesLabel(milestone: Pick<Milestone, 'startDate' | 'endDate'>, todayKey: string): string {
  if (!milestoneSpan(milestone)) return 'Undated';
  const { startDate, endDate } = milestone;
  if (startDate && endDate) {
    return startDate === endDate
      ? formatDayLabel(startDate, todayKey)
      : `${formatDayLabel(startDate, todayKey)} – ${formatDayLabel(endDate, todayKey)}`;
  }
  return startDate ? `Starts ${formatDayLabel(startDate, todayKey)}` : `Ends ${formatDayLabel(endDate as string, todayKey)}`;
}

export type DueTone = 'overdue' | 'today' | 'normal';
export interface DueInfo {
  key: string;
  tone: DueTone;
  label: string;
  srLabel: string;
}

/** A task's due date as the board shows it (overdue = past and not in a Done stage), or null when none */
export function dueInfo(
  task: Pick<Task, 'dueDate' | 'status' | 'stageId'>,
  stages: readonly ProjectStage[],
  todayKey: string
): DueInfo | null {
  const key = taskDayKey(task.dueDate);
  if (!key) return null;
  const day = formatDayLabel(key, todayKey);
  const open = groupOfTask(task, stages) !== 'done';
  if (open && key < todayKey) return { key, tone: 'overdue', label: `Overdue · ${day}`, srLabel: `Overdue, was due ${day}` };
  if (open && key === todayKey) return { key, tone: 'today', label: 'Due today', srLabel: 'Due today' };
  return { key, tone: 'normal', label: day, srLabel: `Due ${day}` };
}
