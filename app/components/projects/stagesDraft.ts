import type { Task } from '@/types/types';
import type { Messages } from '@/i18n/messages';
import {
  MAX_STAGES,
  type ProjectColor,
  type ProjectStage,
  type ProjectUpdateInput,
  type StageGroup,
} from '@/types/project';
import { checkStages, stageOfTask } from '@/lib/projectRules';

// Stage 4 — the stages editor's draft (Project settings, managers only). Pure: move / add / delete rows, what a
// delete does to the tasks (decision 4: they move to the first remaining stage of the same group), the check
// before sending (lib/projectRules.checkStages — the server's own rule) and the PATCH payload.

export interface StageDraft {
  /** React key: the stage id for a saved stage, a temporary one for a new row */
  key: string;
  /** Set for a stage the project already has; a new row has none (the server makes its id) */
  id?: string;
  name: string;
  group: StageGroup;
  color: ProjectColor;
}

export const draftFromStages = (stages: readonly ProjectStage[]): StageDraft[] =>
  stages.map((stage) => ({ key: stage.id, id: stage.id, name: stage.name, group: stage.group, color: stage.color }));

/** The row moved by `delta` (−1 up, +1 down); out of range → the same list */
export function moveStage(list: readonly StageDraft[], index: number, delta: -1 | 1): StageDraft[] {
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** A new row at the end (In progress, blue — the group most teams add to); at the cap → the same list */
export function addStage(list: readonly StageDraft[], key: string): StageDraft[] {
  if (list.length >= MAX_STAGES) return [...list];
  return [...list, { key, name: '', group: 'in-progress', color: 'blue' }];
}

export const updateStage = (list: readonly StageDraft[], index: number, patch: Partial<Omit<StageDraft, 'key' | 'id'>>) =>
  list.map((stage, i) => (i === index ? { ...stage, ...patch } : stage));

export const removeStage = (list: readonly StageDraft[], index: number) => list.filter((_, i) => i !== index);

/** How many of the project's tasks show in a saved stage right now (a new row: 0) */
export function tasksInStage(stageId: string | undefined, tasks: readonly Task[], savedStages: readonly ProjectStage[]): number {
  if (!stageId) return 0;
  return tasks.filter((task) => stageOfTask(task, savedStages)?.id === stageId).length;
}

export interface StageDeleteInfo {
  canDelete: boolean;
  /** Why not (the last stage of its group) */
  reason?: string;
  taskCount: number;
  /** Where its tasks go: the first remaining stage of the same group */
  target?: StageDraft;
  /** The confirm dialog's text */
  message: string;
}

/** A stage's name in quotes ("Untitled stage" for an empty row) */
export const quotedStage = (name: string, t: Messages) => t.projects.quoted(name.trim() || t.projects.untitledStage);

/** What deleting row `index` does — computed on the draft as it is now */
export function stageDeleteInfo(
  list: readonly StageDraft[],
  index: number,
  tasks: readonly Task[],
  savedStages: readonly ProjectStage[],
  t: Messages
): StageDeleteInfo {
  const s = t.projects.stages;
  const stage = list[index];
  if (!stage) return { canDelete: false, taskCount: 0, message: '' };
  const rest = list.filter((_, i) => i !== index);
  const target = rest.find((s) => s.group === stage.group);
  const taskCount = tasksInStage(stage.id, tasks, savedStages);
  if (!target) {
    const reason = s.onlyOfGroup(quotedStage(stage.name, t), t.projects.group[stage.group]);
    return { canDelete: false, reason, taskCount, message: reason };
  }
  const message =
    taskCount === 0 ? s.noTasksIn(quotedStage(stage.name, t)) : s.tasksMoveTo(taskCount, quotedStage(target.name, t));
  return { canDelete: true, taskCount, target, message };
}

/** Row `index` is the only one of its group (its delete button is disabled) */
export const isLastOfGroup = (list: readonly StageDraft[], index: number) =>
  !!list[index] && list.filter((s) => s.group === list[index].group).length === 1;

/** The server's rule on the draft: null = fine, else its sentence */
export function checkStageDraft(list: readonly StageDraft[], savedStages: readonly ProjectStage[], t: Messages): string | null {
  const known = new Set(savedStages.map((s) => s.id));
  let n = 0;
  const result = checkStages(
    list.map(({ id, name, group, color }) => ({ id, name, group, color })),
    known,
    () => `check-${n++}`,
    t
  );
  return result.error ?? null;
}

/** PATCH { stages }: saved rows keep their id, new rows go without one */
export const stagesPayload = (list: readonly StageDraft[]): NonNullable<ProjectUpdateInput['stages']> =>
  list.map(({ id, name, group, color }) => (id ? { id, name: name.trim(), group, color } : { name: name.trim(), group, color }));

/** The draft says the same as the saved stages (same order, names, groups, colors; no new or removed rows) */
export function sameStages(list: readonly StageDraft[], saved: readonly ProjectStage[]): boolean {
  if (list.length !== saved.length) return false;
  return list.every((row, i) => {
    const stage = saved[i];
    return row.id === stage.id && row.name.trim() === stage.name && row.group === stage.group && row.color === stage.color;
  });
}

/** Tasks whose group changes because their stage moved to another group (for the save confirm) */
export function regroupSummary(list: readonly StageDraft[], saved: readonly ProjectStage[]): Array<{ name: string; from: StageGroup; to: StageGroup }> {
  return list.flatMap((row) => {
    const before = row.id ? saved.find((s) => s.id === row.id) : undefined;
    return before && before.group !== row.group ? [{ name: row.name.trim() || before.name, from: before.group, to: row.group }] : [];
  });
}

/** Saved stages left out of the draft → where their tasks go (the first stage of the same group in the draft) */
export function deletedStageMoves(
  list: readonly StageDraft[],
  saved: readonly ProjectStage[]
): Array<{ from: ProjectStage; to: StageDraft | undefined }> {
  return saved
    .filter((stage) => !list.some((row) => row.id === stage.id))
    .map((stage) => ({ from: stage, to: list.find((row) => row.group === stage.group) }));
}
