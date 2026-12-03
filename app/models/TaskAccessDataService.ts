import type { HydratedDocument, QueryFilter } from 'mongoose';
import Task, { type ITask } from './mongoDB/Task';
import Note from './mongoDB/Note';
import Meeting from './mongoDB/Meeting';
import { httpError } from '@/lib/httpError';
import { canOnTeamTask, type TeamTaskAction } from '@/lib/teamPermissions';
import { getTeamAccess, getTeamName, isTeamMember, workspaceIdsOf, type TeamAccess } from '@/lib/services/teamService';
import { isUserId } from '@/lib/services/peopleService';
import { notifySafely } from '@/lib/services/notificationService';
// Pure tag rules, shared with the task sheet's tag input (same answers on both sides)
import { normalizeTags, sameList } from '@/components/tasks/tagRules';

// Who may do what with a task (CLAUDE.md Stage 3, wave 2):
// - personal task (teamId null): only its owner (userId) — anyone else gets the same 404 as a missing id;
// - team task (teamId = a workspace id): the team's members see it (anyone else: 404); what they may do is
//   lib/teamPermissions.canOnTeamTask(role, team.permissions, action, { isCreator, isAssignee }) — visible
//   but not allowed → 403.
// "My work" (dashboard, agenda, Charts) = personal tasks + team tasks assigned to me. A team task I created
// but assigned to someone else is theirs, not mine.

// Unknown id → httpError 404 (the route answers with its status). A malformed id
// (Mongoose CastError) is just as unknown, so it maps to the same 404.
const notFound = (message = 'Task not found') => httpError(message, 404);
const withNotFound = (error: unknown) =>
  error instanceof Error && error.name === 'CastError' && 'path' in error && error.path === '_id' ? notFound() : error;

const DENIED: Record<TeamTaskAction, string> = {
  create: 'You don’t have permission to create tasks in this team',
  edit: 'You don’t have permission to edit this task',
  status: 'You don’t have permission to change the status of this task',
  delete: 'You don’t have permission to delete this task',
};
const MOVE_REFUSED = 'A task can’t move between your personal tasks and a team, or between teams';
const PERSONAL_ASSIGNEE = 'Only team tasks can be assigned';
const NOT_A_MEMBER = 'The assignee must be a member of this team';
// Notes and meetings are personal: a link on a team task would show teammates the title of something they
// can't open (wave 7 decision)
const TEAM_LINKS = 'Only personal tasks can link to notes and meetings';
const NOTE_NOT_FOUND = 'One of the linked notes doesn’t exist';
const MEETING_NOT_FOUND = 'The linked meeting doesn’t exist';
const MAX_LINKED_NOTES = 20;

type TaskFields = Pick<ITask, 'task' | 'description' | 'status' | 'priority' | 'dueDate' | 'estimateMinutes' | 'spentMinutes'>;
/** Fields that come from the browser and are checked here (anything malformed → 400) */
type CheckedFields = {
  teamId?: unknown;
  assigneeId?: unknown;
  tags?: unknown;
  linkedNoteIds?: unknown;
  linkedMeetingId?: unknown;
};
/** A new task: the route has checked `task`; fields left out get the schema defaults.
 *  linkedMessageId: set by chat's "convert to task" (MS, wave 3) — keep it if fields are ever whitelisted. */
type NewTask = Pick<ITask, 'task' | 'userId'> & Partial<TaskFields> & Partial<Pick<ITask, 'linkedMessageId'>> & CheckedFields;
/** A PATCH body: fields left out keep their value. Dates arrive as 'YYYY-MM-DD' (Mongoose casts them), null clears. */
type TaskUpdate = Partial<TaskFields> & CheckedFields;
type TaskDoc = HydratedDocument<ITask>;

/** undefined = not sent; null / '' = none; a string = an id; anything else → 400 */
function optionalId(value: unknown, field: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'string') return value.trim() || null;
  throw httpError(`${field} must be an id or null`, 400);
}

// ---------------------------------------------------------------------------------------------------------
// Tags and links (wave 7)

/** undefined = not sent; otherwise the list to store (components/tasks/tagRules) or a 400 with the problem */
function tagsFrom(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  const result = normalizeTags(value);
  if (result.error !== undefined) throw httpError(result.error, 400);
  return result.tags;
}

/** undefined = not sent; null = none; otherwise note ids, trimmed and deduplicated (order kept) */
function noteIdsFrom(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null) return [];
  if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
    throw httpError('linkedNoteIds must be a list of note ids', 400);
  }
  const ids = Array.from(new Set((value as string[]).map((id) => id.trim()).filter(Boolean)));
  if (ids.length > MAX_LINKED_NOTES) throw httpError(`A task can link at most ${MAX_LINKED_NOTES} notes`, 400);
  return ids;
}

/**
 * The note ids to store: each must be one of the user's own notes. An id the task already had whose note is
 * gone now is dropped quietly — the note was deleted, and a stale link must not block every later save.
 * A newly added id that isn't one of the user's notes → 400, the same answer whether it's missing or
 * someone else's (nothing about other people's notes leaks).
 */
async function checkedNoteIds(ids: string[], userId: string, previous: ArrayLike<string> = []): Promise<string[]> {
  if (ids.length === 0) return ids;
  const rows = await Note.find({ _id: { $in: ids }, userId }).select('_id').lean();
  const found = new Set(rows.map((row) => String(row._id)));
  const before = new Set(Array.from(previous));
  if (ids.some((id) => !found.has(id) && !before.has(id))) throw httpError(NOTE_NOT_FOUND, 400);
  return ids.filter((id) => found.has(id));
}

/** A recurring meeting's occurrence has no document of its own: `<seriesId>_YYYY-MM-DD` */
const OCCURRENCE_ID = /^(.+)_\d{4}-\d{2}-\d{2}$/;

/**
 * The meeting id to store, or null. An occurrence of a series — virtual (`<seriesId>_YYYY-MM-DD`) or a moved
 * one (an exception document with `recurringId`) — links the series itself, so the link survives the
 * occurrence passing or being moved again. The task's current link whose meeting is gone → null (dropped,
 * like a deleted note); any other id that isn't one of the user's meetings → 400.
 */
async function checkedMeetingId(raw: string | null, userId: string, previous: string | null): Promise<string | null> {
  if (!raw) return null;
  const id = OCCURRENCE_ID.exec(raw)?.[1] ?? raw;
  const meeting = await Meeting.findOne({ _id: id, userId }).select('_id recurringId isRecurringBase').lean();
  if (!meeting) {
    if (raw === previous || id === previous) return null;
    throw httpError(MEETING_NOT_FOUND, 400);
  }
  if (!meeting.isRecurringBase && meeting.recurringId && (await Meeting.exists({ _id: meeting.recurringId, userId }))) {
    return meeting.recurringId;
  }
  return String(meeting._id);
}

// ---------------------------------------------------------------------------------------------------------
// Filters (agenda, stats, the pulse — and search: MS can use visibleTaskFilter for the task bucket)

/** Personal tasks: no team. `teamId: null` also matches tasks saved before the field existed. */
const personalFilter = (userId: string): QueryFilter<ITask> => ({ userId, teamId: null });

/** "My work": personal tasks + team tasks assigned to me, in teams I'm still in */
export async function myWorkTaskFilter(userId: string): Promise<QueryFilter<ITask>> {
  const teams = await workspaceIdsOf(userId);
  if (teams.length === 0) return personalFilter(userId);
  return { $or: [personalFilter(userId), { teamId: { $in: teams }, assigneeId: userId }] };
}

/** Everything I may see: personal tasks + every task of my teams */
export async function visibleTaskFilter(userId: string): Promise<QueryFilter<ITask>> {
  const teams = await workspaceIdsOf(userId);
  if (teams.length === 0) return personalFilter(userId);
  return { $or: [personalFilter(userId), { teamId: { $in: teams } }] };
}

// ---------------------------------------------------------------------------------------------------------
// Access

/**
 * The task + the user's place in its team (null for a personal task). Throws 404 when the task is missing or
 * not the user's to see — the two answers are identical on purpose.
 */
async function loadVisible(taskId: string, userId: string, message?: string): Promise<{ task: TaskDoc; team: TeamAccess | null }> {
  let task: TaskDoc | null;
  try {
    task = await Task.findById(taskId);
  } catch (error) {
    throw withNotFound(error);
  }
  if (!task) throw notFound(message);
  if (!task.teamId) {
    if (task.userId !== userId) throw notFound(message);
    return { task, team: null };
  }
  const team = await getTeamAccess(userId, task.teamId);
  if (!team) throw notFound(message);
  return { task, team };
}

/** 403 unless the team's rules allow it (personal tasks: their owner may do anything) */
function assertAllowed(
  task: { userId: string; assigneeId?: string | null },
  team: TeamAccess | null,
  userId: string,
  action: TeamTaskAction
) {
  if (!team) return;
  const context = { isCreator: task.userId === userId, isAssignee: !!task.assigneeId && task.assigneeId === userId };
  if (!canOnTeamTask(team.role, team.permissions, action, context)) throw httpError(DENIED[action], 403);
}

async function assertAssignable(assigneeId: string, teamId: string) {
  if (!isUserId(assigneeId) || !(await isTeamMember(assigneeId, teamId))) throw httpError(NOT_A_MEMBER, 400);
}

/** "Dana assigned you a task" — never to yourself (notify skips it); a failure doesn't undo the save */
async function notifyAssignee(task: TaskDoc, actorId: string, team: TeamAccess) {
  if (!task.assigneeId || task.assigneeId === actorId || !task.teamId) return;
  const teamName = await getTeamName(task.teamId, team.customName).catch(() => undefined);
  await notifySafely(task.assigneeId, 'task_assigned', actorId, {
    workspaceId: task.teamId,
    ...(teamName ? { teamName } : {}),
    taskId: task._id,
    taskTitle: task.task,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Reads

export type TaskScope = { kind: 'mine' } | { kind: 'personal' } | { kind: 'team'; teamId: string };

/**
 * GET /api/tasks: 'mine' (default) = my work; 'personal' = personal tasks only; 'team' = every task of one of
 * my teams (not a member → 404 "Team not found").
 */
const getTasks = async (userId: string, scope: TaskScope = { kind: 'mine' }) => {
  if (scope.kind === 'personal') return Task.find(personalFilter(userId));
  if (scope.kind === 'team') {
    const team = await getTeamAccess(userId, scope.teamId);
    if (!team) throw httpError('Team not found', 404);
    return Task.find({ teamId: team.workspaceId });
  }
  return Task.find(await myWorkTaskFilter(userId));
};

/**
 * GET /api/tasks?linkedNote= / ?linkedMeeting= — the user's personal tasks that link to one of their notes /
 * meetings (the note and meeting sheets list them). Only personal tasks can link, so nothing else is
 * searched; an occurrence id of a series (`<seriesId>_YYYY-MM-DD`) asks for the series, which is what a link
 * stores. Someone else's id simply matches nothing.
 */
const getLinkedTasks = async (userId: string, link: { noteId: string } | { meetingId: string }) =>
  Task.find(
    'noteId' in link
      ? { ...personalFilter(userId), linkedNoteIds: link.noteId }
      : { ...personalFilter(userId), linkedMeetingId: OCCURRENCE_ID.exec(link.meetingId)?.[1] ?? link.meetingId }
  ).sort({ createdAt: -1 });

const getTask = async (taskId: string, userId: string) =>
  (await loadVisible(taskId, userId, 'Could not find this task in the database')).task;

// ---------------------------------------------------------------------------------------------------------
// Writes

/**
 * A personal task, or — with `teamId` — a team task: the creator must be a member allowed to 'create', an
 * assignee must be a member of that team, and personal tasks can't have one. The assignee hears about it.
 * Tags on any task (cleaned / deduplicated / checked); note + meeting links on personal tasks only (400 on a
 * team task), each one of the creator's own.
 */
const createTask = async (taskData: NewTask) => {
  const {
    teamId: rawTeamId,
    assigneeId: rawAssigneeId,
    tags: rawTags,
    linkedNoteIds: rawNoteIds,
    linkedMeetingId: rawMeetingId,
    ...fields
  } = taskData;
  const teamId = optionalId(rawTeamId, 'teamId') ?? null;
  const assigneeId = optionalId(rawAssigneeId, 'assigneeId') ?? null;
  const tags = tagsFrom(rawTags) ?? [];
  const noteIds = noteIdsFrom(rawNoteIds) ?? [];
  const meetingId = optionalId(rawMeetingId, 'linkedMeetingId') ?? null;

  if (!teamId) {
    if (assigneeId) throw httpError(PERSONAL_ASSIGNEE, 400);
    const task = new Task({
      ...fields,
      tags,
      linkedNoteIds: await checkedNoteIds(noteIds, fields.userId),
      linkedMeetingId: await checkedMeetingId(meetingId, fields.userId, null),
      teamId: null,
      assigneeId: null,
    });
    await task.save();
    return task;
  }

  if (noteIds.length > 0 || meetingId) throw httpError(TEAM_LINKS, 400);
  const team = await getTeamAccess(fields.userId, teamId);
  if (!team) throw httpError('Team not found', 404);
  if (!canOnTeamTask(team.role, team.permissions, 'create', { isCreator: true })) throw httpError(DENIED.create, 403);
  if (assigneeId) await assertAssignable(assigneeId, teamId);

  const task = new Task({ ...fields, tags, teamId, assigneeId });
  await task.save();
  await notifyAssignee(task, fields.userId, team);
  return task;
};

const deleteTask = async (id: string, userId: string) => {
  const { task, team } = await loadVisible(id, userId);
  assertAllowed(task, team, userId, 'delete');
  await task.deleteOne();
  return task;
};

/**
 * Fields a PATCH may change; status alone is the 'status' action, anything else among them is 'edit' — tags
 * included (wave 7). The links are listed for completeness: a team task can't have any.
 */
const EDIT_PATHS = [
  'task',
  'description',
  'priority',
  'dueDate',
  'estimateMinutes',
  'spentMinutes',
  'assigneeId',
  'tags',
  'linkedNoteIds',
  'linkedMeetingId',
] as const;

/**
 * PATCH /api/tasks/[id]. The changes are applied to the loaded document first, then Mongoose's own change
 * tracking says what really changed: a client that sends the whole task with only the status different is
 * still a status change (so an assignee without edit rights can complete their task). Moving a task between
 * personal and a team (or two teams) → 400. A new assignee hears about it. Tags / links are assigned only
 * when they differ from what's stored, for the same reason — an unchanged list must not count as an edit.
 */
const editTask = async (taskId: string, updatedData: TaskUpdate, userId: string) => {
  const { task: editedTask, team } = await loadVisible(taskId, userId);

  const teamId = optionalId(updatedData.teamId, 'teamId');
  if (teamId !== undefined && teamId !== (editedTask.teamId ?? null)) throw httpError(MOVE_REFUSED, 400);
  const assigneeId = optionalId(updatedData.assigneeId, 'assigneeId');
  if (assigneeId && !editedTask.teamId) throw httpError(PERSONAL_ASSIGNEE, 400);
  const previousAssignee = editedTask.assigneeId ?? null;
  const tags = tagsFrom(updatedData.tags);
  const noteIds = noteIdsFrom(updatedData.linkedNoteIds);
  const meetingId = optionalId(updatedData.linkedMeetingId, 'linkedMeetingId');
  // Sending empty links for a team task is harmless (nothing to store); real ones are refused
  if (editedTask.teamId && ((noteIds?.length ?? 0) > 0 || meetingId)) throw httpError(TEAM_LINKS, 400);

  editedTask.task = updatedData.task || editedTask.task;
  editedTask.status = updatedData.status || editedTask.status;
  editedTask.description = updatedData.description !== undefined ? updatedData.description : editedTask.description;

  if (updatedData.priority !== undefined) {
    editedTask.priority = updatedData.priority;
  }
  if (updatedData.dueDate !== undefined) {
    editedTask.dueDate = updatedData.dueDate;
  }
  if (updatedData.estimateMinutes !== undefined) {
    editedTask.estimateMinutes = updatedData.estimateMinutes;
  }
  if (updatedData.spentMinutes !== undefined) {
    editedTask.spentMinutes = updatedData.spentMinutes;
  }
  if (assigneeId !== undefined && editedTask.teamId && assigneeId !== previousAssignee) {
    editedTask.assigneeId = assigneeId;
  }
  if (tags !== undefined && !sameList(tags, editedTask.tags)) {
    editedTask.tags = tags;
  }
  if (!editedTask.teamId) {
    if (noteIds !== undefined) {
      const ids = await checkedNoteIds(noteIds, userId, editedTask.linkedNoteIds ?? []);
      if (!sameList(ids, editedTask.linkedNoteIds)) editedTask.linkedNoteIds = ids;
    }
    if (meetingId !== undefined) {
      const current = editedTask.linkedMeetingId ?? null;
      const id = await checkedMeetingId(meetingId, userId, current);
      if (id !== current) editedTask.linkedMeetingId = id;
    }
  }

  if (team) {
    // The rule is checked against the task as it was (isAssignee = assigned to me before this change)
    const action: TeamTaskAction = EDIT_PATHS.some((path) => editedTask.isModified(path)) ? 'edit' : 'status';
    assertAllowed({ userId: editedTask.userId, assigneeId: previousAssignee }, team, userId, action);
    if (editedTask.isModified('assigneeId') && editedTask.assigneeId) {
      await assertAssignable(editedTask.assigneeId, editedTask.teamId as string);
    }
  }

  const assigneeChanged = editedTask.isModified('assigneeId');
  await editedTask.save();
  if (team && assigneeChanged) await notifyAssignee(editedTask, userId, team);
  return editedTask.toObject();
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Quick reschedule (PATCH /api/tasks/[id]/quick-reschedule) — an 'edit'. dueDate is stored as UTC midnight
 * of its calendar day (what `new Date('YYYY-MM-DD')` gives), which is how the agenda matches a task to a day.
 */
const rescheduleTask = async (taskId: string, userId: string, dueDate: string) => {
  const parsed = new Date(DATE_ONLY.test(dueDate) ? dueDate + 'T00:00:00.000Z' : dueDate);
  if (isNaN(parsed.getTime())) throw httpError('dueDate is required and must be a valid date (YYYY-MM-DD)', 400);
  const { task, team } = await loadVisible(taskId, userId);
  assertAllowed(task, team, userId, 'edit');
  task.dueDate = parsed;
  await task.save();
  return task.toObject();
};

export { getTasks, getTask, getLinkedTasks, createTask, deleteTask, editTask, rescheduleTask };
