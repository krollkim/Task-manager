import type { Task } from '@/types/types';
import { isStageGroup, type Milestone, type ProjectStage } from '@/types/project';
import { sortMilestones, stageById, stageForStatus } from '@/lib/projectRules';
import type { TicketState } from '@/components/projects/projectWorkspace';

// Stage 4 — the pure part of hooks/useProject (PO): optimistic overlays on top of the server's lists, the
// stage ↔ status mirror for what's shown, and the ticket's place in the URL. No React, no fetch.

/** A change shown before the server answers; `seq` = the request it belongs to (only that request clears it) */
export interface Pending<T> {
  seq: number;
  patch: Partial<T>;
}

export type Overlay<T> = Record<string, Pending<T>>;

/**
 * What a task patch looks like once the server has kept stage and status in step (decision 2), so the page
 * shows it at once: a new stageId → status = that stage's group; a status alone → the stage the server will
 * pick (the current one when it's already in that group, else the group's first stage).
 */
export function mirrorStatus(patch: Partial<Task>, stages: readonly ProjectStage[], current?: Pick<Task, 'stageId'>): Partial<Task> {
  if ('stageId' in patch) {
    const stage = stageById(stages, patch.stageId);
    return stage ? { ...patch, status: stage.group } : patch;
  }
  if (patch.status !== undefined && isStageGroup(patch.status)) {
    const stage = stageForStatus(stages, patch.status, current?.stageId);
    return stage ? { ...patch, stageId: stage.id } : patch;
  }
  return patch;
}

/** The server's list with the pending changes on top and the pending deletes left out */
export function applyOverlay<T extends { _id: string }>(list: readonly T[], overlay: Overlay<T>, hidden: Record<string, number>): T[] {
  const ids = Object.keys(overlay);
  const hiddenIds = Object.keys(hidden);
  if (ids.length === 0 && hiddenIds.length === 0) return list as T[];
  return list.filter((item) => !(item._id in hidden)).map((item) => (overlay[item._id] ? { ...item, ...overlay[item._id].patch } : item));
}

/** Adds a pending change (merged with one already pending for the same item) */
export const withPending = <T>(overlay: Overlay<T>, id: string, seq: number, patch: Partial<T>): Overlay<T> => ({
  ...overlay,
  [id]: { seq, patch: { ...(overlay[id]?.patch ?? {}), ...patch } },
});

/** Drops the item's pending change only if it still belongs to request `seq` (a newer one keeps its own) */
export function withoutPending<T extends Record<string, { seq: number } | number>>(record: T, id: string, seq: number): T {
  const entry = record[id];
  if (entry === undefined) return record;
  const entrySeq = typeof entry === 'number' ? entry : entry.seq;
  if (entrySeq !== seq) return record;
  const next = { ...record };
  delete next[id];
  return next;
}

/** Milestones in order — a pending reorder (`ids`) wins; ids it doesn't know go last in their own order */
export function orderedMilestones<T extends Milestone>(milestones: readonly T[], order: string[] | null): T[] {
  const sorted = sortMilestones(milestones);
  if (!order) return sorted;
  const rank = new Map(order.map((id, i) => [id, i]));
  return sorted
    .map((m, i) => ({ m, i }))
    .sort((a, b) => (rank.get(a.m._id) ?? order.length + a.i) - (rank.get(b.m._id) ?? order.length + b.i))
    .map(({ m }) => m);
}

/** ?task=<id> → the drawer's state; nothing → closed */
export const ticketFromQuery = (taskId: string | null | undefined): TicketState | null =>
  taskId ? { mode: 'view', taskId } : null;

/** The search part of the URL with ?task= set (an id) or dropped (null); other params stay as they were */
export function searchWithTask(search: string, taskId: string | null): string {
  const query = new URLSearchParams(search);
  if (taskId) query.set('task', taskId);
  else query.delete('task');
  const text = query.toString();
  return text ? `?${text}` : '';
}
