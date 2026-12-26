import type { HydratedDocument, QueryFilter } from 'mongoose';
import Task, { type ITask } from './mongoDB/Task';
import Note from './mongoDB/Note';
import Meeting from './mongoDB/Meeting';
import Project from './mongoDB/Project';
import Milestone from './mongoDB/Milestone';
import { httpError, type ErrorText } from '@/lib/httpError';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { canOnTeamTask, type TeamTaskAction } from '@/lib/teamPermissions';
import { getTeamAccess, isTeamMember, teamNotificationData, workspaceIdsOf, type TeamAccess } from '@/lib/services/teamService';
import { isUserId } from '@/lib/services/peopleService';
import { notifySafely } from '@/lib/services/notificationService';
// Pure tag rules, shared with the task sheet's tag input (same answers on both sides)
import { normalizeTags, sameList } from '@/components/tasks/tagRules';
// Stage 4 — pure project rules (field checks, stage ↔ status), shared with the client
import {
  checkContent,
  checkEffort,
  checkTaskType,
  isDateKey,
  stageById,
  stageForStatus,
  stageInOtherProject,
  type Checked,
} from '@/lib/projectRules';
import type { ProjectStage, StageGroup, TaskContent, TaskEffort, TaskType } from '@/types/project';

// Who may do what with a task (CLAUDE.md Stage 3, wave 2):
// - personal task (teamId null): only its owner (userId) — anyone else gets the same 404 as a missing id;
// - team task (teamId = a workspace id): the team's members see it (anyone else: 404); what they may do is
//   lib/teamPermissions.canOnTeamTask(role, team.permissions, action, { isCreator, isAssignee }) — visible
//   but not allowed → 403.
// "My work" (dashboard, agenda, Charts) = personal tasks + team tasks assigned to me. A team task I created
// but assigned to someone else is theirs, not mine.

// Unknown id → httpError 404 (the route answers with its status). A malformed id
// (Mongoose CastError) is just as unknown, so it maps to the same 404.
const notFound = (message: ErrorText = (m) => m.server.tasks.notFound) => httpError(message, 404);
const withNotFound = (error: unknown) =>
  error instanceof Error && error.name === 'CastError' && 'path' in error && error.path === '_id' ? notFound() : error;

const DENIED: Record<TeamTaskAction, ErrorText> = {
  create: (m) => m.server.tasks.createDenied,
  edit: (m) => m.server.tasks.editDenied,
  status: (m) => m.server.tasks.statusDenied,
  delete: (m) => m.server.tasks.deleteDenied,
};
const MOVE_REFUSED: ErrorText = (m) => m.server.tasks.moveRefused;
const PERSONAL_ASSIGNEE: ErrorText = (m) => m.server.tasks.personalAssignee;
const NOT_A_MEMBER: ErrorText = (m) => m.server.tasks.assigneeNotAMember;
// Notes and meetings are personal: a link on a team task would show teammates the title of something they
// can't open (wave 7 decision)
const TEAM_LINKS: ErrorText = (m) => m.server.tasks.teamLinks;
const NOTE_NOT_FOUND: ErrorText = (m) => m.server.tasks.linkedNoteMissing;
const MEETING_NOT_FOUND: ErrorText = (m) => m.server.tasks.linkedMeetingMissing;
const MAX_LINKED_NOTES = 20;
// Stage 4 — projects (types/project.ts, the comment block at its end)
const PERSONAL_PROJECT: ErrorText = (m) => m.server.tasks.personalProject;
const PROJECT_NOT_IN_TEAM: ErrorText = (m) => m.server.tasks.projectNotInTeam;
const PROJECT_ARCHIVED: ErrorText = (m) => m.server.projects.archived;
const STAGE_NOT_IN_PROJECT: ErrorText = (m) => m.server.tasks.stageNotInProject;
const MILESTONE_NOT_IN_PROJECT: ErrorText = (m) => m.server.tasks.milestoneNotInProject;
const NEEDS_PROJECT: ErrorText = (m) => m.server.tasks.needsProject;

/**
 * A shared rule's result (tagRules / projectRules take the dictionary last): the value, or its sentence as a
 * 400 — worded again in the request's language when the route answers (the rules are pure, so the same
 * input gives the same problem in every language).
 */
function ruleValue<T>(check: (m: Messages) => { value?: T; error?: string }): T {
  const result = check(MESSAGES.en);
  if (result.error !== undefined) {
    const english = result.error;
    throw httpError((m) => check(m).error ?? english, 400);
  }
  return result.value as T;
}

type TaskFields = Pick<ITask, 'task' | 'description' | 'status' | 'priority' | 'dueDate' | 'estimateMinutes' | 'spentMinutes'>;
/** Fields that come from the browser and are checked here (anything malformed → 400) */
type CheckedFields = {
  teamId?: unknown;
  assigneeId?: unknown;
  tags?: unknown;
  linkedNoteIds?: unknown;
  linkedMeetingId?: unknown;
  // Stage 4
  projectId?: unknown;
  milestoneId?: unknown;
  stageId?: unknown;
  taskType?: unknown;
  effort?: unknown;
  startDate?: unknown;
  content?: unknown;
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
  throw httpError((m) => m.server.tasks.notAnId(field), 400);
}

// ---------------------------------------------------------------------------------------------------------
// Tags and links (wave 7)

/** undefined = not sent; otherwise the list to store (components/tasks/tagRules) or a 400 with the problem */
function tagsFrom(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  return ruleValue((m) => {
    const result = normalizeTags(value, m);
    return result.error !== undefined ? { error: result.error } : { value: result.tags };
  });
}

/** undefined = not sent; null = none; otherwise note ids, trimmed and deduplicated (order kept) */
function noteIdsFrom(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null) return [];
  if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
    throw httpError((m) => m.server.tasks.notNoteIdList, 400);
  }
  const ids = Array.from(new Set((value as string[]).map((id) => id.trim()).filter(Boolean)));
  if (ids.length > MAX_LINKED_NOTES) throw httpError((m) => m.server.tasks.tooManyNotes(MAX_LINKED_NOTES), 400);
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
// Projects and ticket fields (Stage 4)

/** A lib/projectRules check: the value, or its sentence as a 400 (in the request's language — ruleValue) */
const checked = <T>(check: (m: Messages) => Checked<T>): T => ruleValue(check);

/** What a task needs to know about its project */
type TaskProject = { _id: string; teamId: string; stages: ProjectStage[]; archivedAt?: Date | null };

const loadTaskProject = (projectId: string) =>
  Project.findById(projectId).select('teamId stages archivedAt').lean<TaskProject | null>();

/** A project a task may go into: one of the task's team (400 otherwise — missing or another team's alike), not archived (403) */
async function projectOfTeam(projectId: string, teamId: string): Promise<TaskProject> {
  const project = await loadTaskProject(projectId);
  if (!project || project.teamId !== teamId) throw httpError(PROJECT_NOT_IN_TEAM, 400);
  if (project.archivedAt) throw httpError(PROJECT_ARCHIVED, 403);
  return project;
}

/** The project a task is in now, or null (none — or one that no longer exists) */
async function currentProjectOf(task: Pick<ITask, 'projectId' | 'teamId'>): Promise<TaskProject | null> {
  if (!task.projectId || !task.teamId) return null;
  const project = await loadTaskProject(task.projectId);
  return project && project.teamId === task.teamId ? project : null;
}

/** Any change or delete of a task in an archived project → 403 */
function assertNotArchived(project: TaskProject | null) {
  if (project?.archivedAt) throw httpError(PROJECT_ARCHIVED, 403);
}

async function assertMilestoneOf(milestoneId: string, projectId: string) {
  if (!(await Milestone.exists({ _id: milestoneId, projectId }))) throw httpError(MILESTONE_NOT_IN_PROJECT, 400);
}

/**
 * After a task was saved into a project / milestone: closes the race with deleting it. Those deletes remove
 * the project (milestone) first and then clear its tasks (projectService), so a save that lands after the
 * clear finds it gone here and leaves it the way the delete would have (decision 4): out of the project with
 * its status kept, or in the project without a milestone.
 */
async function settlePlacement(task: TaskDoc) {
  if (!task.projectId) return;
  if (!(await Project.exists({ _id: task.projectId }))) {
    task.projectId = null;
    task.stageId = null;
    task.milestoneId = null;
  } else if (task.milestoneId && !(await Milestone.exists({ _id: task.milestoneId, projectId: task.projectId }))) {
    task.milestoneId = null;
  }
  if (task.isModified()) await task.save();
}

/**
 * A calendar day like dueDate: undefined = not sent, null / '' = none, 'YYYY-MM-DD' (or an ISO time — its
 * day) → that day at UTC midnight; anything else → 400.
 */
function dayFrom(value: unknown, invalid: ErrorText): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'string' && isDateKey(value.slice(0, 10)) && (value.length === 10 || !isNaN(Date.parse(value)))) {
    return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  }
  throw httpError(invalid, 400);
}

/** The ticket fields of a body, checked (only the ones sent) */
interface TicketFields {
  taskType?: TaskType;
  effort?: TaskEffort | null;
  startDate?: Date | null;
  content?: TaskContent | null;
}

function ticketFieldsFrom(raw: Pick<CheckedFields, 'taskType' | 'effort' | 'startDate' | 'content'>): TicketFields {
  const fields: TicketFields = {};
  const taskType = checked((m) => checkTaskType(raw.taskType, m));
  const effort = checked((m) => checkEffort(raw.effort, m));
  const startDate = dayFrom(raw.startDate, (m) => m.server.tasks.startDateNotADate);
  const content = checked((m) => checkContent(raw.content, m));
  if (taskType !== undefined) fields.taskType = taskType;
  if (effort !== undefined) fields.effort = effort;
  if (startDate !== undefined) fields.startDate = startDate;
  if (content !== undefined) fields.content = content;
  return fields;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sameTime = (a: Date | null | undefined, b: Date | null | undefined) =>
  (a ? new Date(a).getTime() : null) === (b ? new Date(b).getTime() : null);

// ---------------------------------------------------------------------------------------------------------
// List answers

/**
 * Task lists never carry `content` (it can be up to 100 KB per task); `hasContent` says whether there is any —
 * the ticket drawer loads the task in full. Same Task shape as before otherwise (the documents' own JSON).
 */
async function listAnswer(filter: QueryFilter<ITask>, sort?: Record<string, 1 | -1>) {
  const query = Task.find(filter).select('-content');
  const docs = await (sort ? query.sort(sort) : query);
  const ids = docs.map((doc) => doc._id);
  const withContent = new Set<string>(
    ids.length > 0
      ? (await Task.find({ _id: { $in: ids }, content: { $ne: null } }).distinct('_id')).map((id) => String(id))
      : []
  );
  return docs.map((doc) => ({ ...doc.toJSON(), hasContent: withContent.has(doc._id) }));
}

/** A single task's answer (GET / POST / PATCH): the whole task with its content, plus hasContent */
export function taskAnswer(task: TaskDoc) {
  return { ...task.toJSON(), hasContent: task.content != null };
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
async function loadVisible(
  taskId: string,
  userId: string,
  message?: ErrorText
): Promise<{ task: TaskDoc; team: TeamAccess | null }> {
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
  const teamData = await teamNotificationData(task.teamId, team.customName).catch(() => ({}));
  await notifySafely(task.assigneeId, 'task_assigned', actorId, {
    workspaceId: task.teamId,
    ...teamData,
    taskId: task._id,
    taskTitle: task.task,
    // Stage 4: the bell opens the ticket on its project page
    ...(task.projectId ? { projectId: task.projectId } : {}),
  });
}

// ---------------------------------------------------------------------------------------------------------
// Reads

export type TaskScope =
  | { kind: 'mine' }
  | { kind: 'personal' }
  | { kind: 'team'; teamId: string }
  | { kind: 'project'; projectId: string };

/**
 * GET /api/tasks: 'mine' (default) = my work; 'personal' = personal tasks only; 'team' = every task of one of
 * my teams (not a member → 404 "Team not found"); 'project' = every task of one project of my teams (archived
 * ones too; anyone else / unknown id → 404 "Project not found"). List answers: no content, hasContent.
 */
const getTasks = async (userId: string, scope: TaskScope = { kind: 'mine' }) => {
  if (scope.kind === 'personal') return listAnswer(personalFilter(userId));
  if (scope.kind === 'team') {
    const team = await getTeamAccess(userId, scope.teamId);
    if (!team) throw httpError((m) => m.server.teams.notFound, 404);
    return listAnswer({ teamId: team.workspaceId });
  }
  if (scope.kind === 'project') {
    const project = await loadTaskProject(scope.projectId);
    if (!project || !(await getTeamAccess(userId, project.teamId))) throw httpError((m) => m.server.projects.notFound, 404);
    return listAnswer({ projectId: project._id, teamId: project.teamId });
  }
  return listAnswer(await myWorkTaskFilter(userId));
};

/**
 * GET /api/tasks?linkedNote= / ?linkedMeeting= — the user's personal tasks that link to one of their notes /
 * meetings (the note and meeting sheets list them). Only personal tasks can link, so nothing else is
 * searched; an occurrence id of a series (`<seriesId>_YYYY-MM-DD`) asks for the series, which is what a link
 * stores. Someone else's id simply matches nothing.
 */
const getLinkedTasks = async (userId: string, link: { noteId: string } | { meetingId: string }) =>
  listAnswer(
    'noteId' in link
      ? { ...personalFilter(userId), linkedNoteIds: link.noteId }
      : { ...personalFilter(userId), linkedMeetingId: OCCURRENCE_ID.exec(link.meetingId)?.[1] ?? link.meetingId },
    { createdAt: -1 }
  );

/** GET /api/tasks/[id] — the whole task, content included */
const getTask = async (taskId: string, userId: string) =>
  taskAnswer((await loadVisible(taskId, userId, (m) => m.server.tasks.notInDatabase)).task);

// ---------------------------------------------------------------------------------------------------------
// Writes

/**
 * A personal task, or — with `teamId` — a team task: the creator must be a member allowed to 'create', an
 * assignee must be a member of that team, and personal tasks can't have one. The assignee hears about it.
 * Tags on any task (cleaned / deduplicated / checked); note + meeting links on personal tasks only (400 on a
 * team task), each one of the creator's own.
 * Stage 4: projectId only on a team task, a project of that team (400) that isn't archived (403); stageId one
 * of its stages (400) → status = its group, none → the stage for the status; milestoneId one of its
 * milestones (400); without a project no stage / milestone (400). taskType / effort / startDate / content per
 * lib/projectRules on any task.
 */
const createTask = async (taskData: NewTask) => {
  const {
    teamId: rawTeamId,
    assigneeId: rawAssigneeId,
    tags: rawTags,
    linkedNoteIds: rawNoteIds,
    linkedMeetingId: rawMeetingId,
    projectId: rawProjectId,
    milestoneId: rawMilestoneId,
    stageId: rawStageId,
    taskType: rawTaskType,
    effort: rawEffort,
    startDate: rawStartDate,
    content: rawContent,
    ...fields
  } = taskData;
  const teamId = optionalId(rawTeamId, 'teamId') ?? null;
  const assigneeId = optionalId(rawAssigneeId, 'assigneeId') ?? null;
  const tags = tagsFrom(rawTags) ?? [];
  const noteIds = noteIdsFrom(rawNoteIds) ?? [];
  const meetingId = optionalId(rawMeetingId, 'linkedMeetingId') ?? null;
  const projectId = optionalId(rawProjectId, 'projectId') ?? null;
  const milestoneId = optionalId(rawMilestoneId, 'milestoneId') ?? null;
  const stageId = optionalId(rawStageId, 'stageId') ?? null;
  const ticket = ticketFieldsFrom({ taskType: rawTaskType, effort: rawEffort, startDate: rawStartDate, content: rawContent });

  if (!teamId) {
    if (assigneeId) throw httpError(PERSONAL_ASSIGNEE, 400);
    if (projectId) throw httpError(PERSONAL_PROJECT, 400);
    if (stageId || milestoneId) throw httpError(NEEDS_PROJECT, 400);
    const task = new Task({
      ...fields,
      ...ticket,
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
  if (!team) throw httpError((m) => m.server.teams.notFound, 404);
  if (!canOnTeamTask(team.role, team.permissions, 'create', { isCreator: true })) throw httpError(DENIED.create, 403);
  if (assigneeId) await assertAssignable(assigneeId, teamId);

  const placement: Pick<ITask, 'projectId' | 'milestoneId' | 'stageId'> = { projectId: null, milestoneId: null, stageId: null };
  let status = fields.status;
  if (projectId) {
    const project = await projectOfTeam(projectId, teamId);
    const stage = stageId
      ? stageById(project.stages, stageId)
      : stageForStatus(project.stages, (status ?? 'todo') as StageGroup);
    if (stageId && !stage) throw httpError(STAGE_NOT_IN_PROJECT, 400);
    if (milestoneId) await assertMilestoneOf(milestoneId, project._id);
    placement.projectId = project._id;
    placement.milestoneId = milestoneId;
    // An unknown status finds no stage → the schema refuses it (400) when the task is saved
    placement.stageId = stage?.id ?? null;
    if (stage) status = stage.group;
  } else if (stageId || milestoneId) {
    throw httpError(NEEDS_PROJECT, 400);
  }

  const task = new Task({ ...fields, ...ticket, ...placement, ...(status ? { status } : {}), tags, teamId, assigneeId });
  await task.save();
  await settlePlacement(task);
  await notifyAssignee(task, fields.userId, team);
  return task;
};

const deleteTask = async (id: string, userId: string) => {
  const { task, team } = await loadVisible(id, userId);
  assertNotArchived(await currentProjectOf(task));
  assertAllowed(task, team, userId, 'delete');
  await task.deleteOne();
  return task;
};

/**
 * Fields a PATCH may change; status alone is the 'status' action, anything else among them is 'edit' — tags
 * included (wave 7). The links are listed for completeness: a team task can't have any. Stage 4: the project,
 * milestone and ticket fields are 'edit'; stageId is not listed — a stage change (with the status that
 * follows it) is the 'status' action, like the status it stands for.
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
  'projectId',
  'milestoneId',
  'taskType',
  'effort',
  'startDate',
  'content',
] as const;

/**
 * PATCH /api/tasks/[id]. The changes are applied to the loaded document first, then Mongoose's own change
 * tracking says what really changed: a client that sends the whole task with only the status different is
 * still a status change (so an assignee without edit rights can complete their task). Moving a task between
 * personal and a team (or two teams) → 400. A new assignee hears about it. Tags / links are assigned only
 * when they differ from what's stored, for the same reason — an unchanged list must not count as an edit.
 * Stage 4: stageId → status = its group; a status alone → stageForStatus (the current stage when it's in that
 * group); projectId → another project of the same team (stage mapped by name + group, milestone cleared unless
 * one of the new project is sent) or null (stage + milestone cleared). A task in an archived project → 403.
 */
const editTask = async (taskId: string, updatedData: TaskUpdate, userId: string) => {
  const { task: editedTask, team } = await loadVisible(taskId, userId);
  // Stage 4: a task in an archived project can't change at all
  const currentProject = await currentProjectOf(editedTask);
  assertNotArchived(currentProject);
  const previousStatus = editedTask.status;
  const previousStageId = editedTask.stageId ?? null;
  const previousMilestoneId = editedTask.milestoneId ?? null;
  const rawProjectId = optionalId(updatedData.projectId, 'projectId');
  const rawMilestoneId = optionalId(updatedData.milestoneId, 'milestoneId');
  const rawStageId = optionalId(updatedData.stageId, 'stageId');
  if (rawProjectId && !editedTask.teamId) throw httpError(PERSONAL_PROJECT, 400);
  const ticket = ticketFieldsFrom(updatedData);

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

  // Stage 4 — the project, its stage (status follows it, and a status picks it) and milestone
  const storedProjectId = editedTask.projectId ?? null;
  let target: TaskProject | null = currentProject;
  let moved = false;
  if (rawProjectId === null) {
    target = null;
    moved = storedProjectId !== null;
  } else if (rawProjectId !== undefined && rawProjectId !== storedProjectId) {
    target = await projectOfTeam(rawProjectId, editedTask.teamId as string);
    moved = true;
  }
  // A client that sends the whole task back repeats the stored stage / milestone: an unchanged id next to the
  // change that matters (another project, a new status) is no request — otherwise it would undo that change
  const statusChanged = !!updatedData.status && updatedData.status !== previousStatus;
  const stageRequest =
    rawStageId && rawStageId === previousStageId && (moved || statusChanged) ? undefined : rawStageId;
  const milestoneRequest = rawMilestoneId && moved && rawMilestoneId === previousMilestoneId ? undefined : rawMilestoneId;
  if (target) {
    let stage: ProjectStage | undefined;
    if (stageRequest) {
      stage = stageById(target.stages, stageRequest);
      if (!stage) throw httpError(STAGE_NOT_IN_PROJECT, 400);
    } else if (moved && currentProject && !updatedData.status) {
      // Another project of the team: a stage of the same name and group there, else that group's first
      stage = stageInOtherProject({ status: previousStatus, stageId: previousStageId }, currentProject.stages, target.stages);
    } else {
      // A status alone (step button, check ring, team board) → the current stage when it's in that group
      stage = stageForStatus(target.stages, editedTask.status as StageGroup, moved ? null : previousStageId);
    }
    // An unknown status finds no stage → nothing set here; the schema refuses the status on save (400)
    if (stage) {
      if (editedTask.stageId !== stage.id) editedTask.stageId = stage.id;
      if (editedTask.status !== stage.group) editedTask.status = stage.group;
    }
    if (moved) editedTask.projectId = target._id;
    if (milestoneRequest) {
      await assertMilestoneOf(milestoneRequest, target._id);
      if (editedTask.milestoneId !== milestoneRequest) editedTask.milestoneId = milestoneRequest;
    } else if ((milestoneRequest === null || moved) && editedTask.milestoneId) {
      editedTask.milestoneId = null;
    }
  } else {
    // No project: the team board, a personal task, just moved out of one (stage and milestone go with it), or a
    // stored project that no longer exists (left behind by a delete — the task heals on its next edit, and a
    // stage / milestone for it is a 400, not silently dropped)
    if (stageRequest || milestoneRequest) throw httpError(NEEDS_PROJECT, 400);
    if (editedTask.projectId) editedTask.projectId = null;
    if (editedTask.stageId) editedTask.stageId = null;
    if (editedTask.milestoneId) editedTask.milestoneId = null;
  }

  // Ticket fields — assigned only when they differ, so resending the same value isn't an edit
  if (ticket.taskType !== undefined && ticket.taskType !== (editedTask.taskType ?? 'task')) editedTask.taskType = ticket.taskType;
  if (ticket.effort !== undefined && ticket.effort !== (editedTask.effort ?? null)) editedTask.effort = ticket.effort;
  if (ticket.startDate !== undefined && !sameTime(ticket.startDate, editedTask.startDate)) editedTask.startDate = ticket.startDate;
  if (ticket.content !== undefined && !sameJson(ticket.content, editedTask.content)) {
    editedTask.content = ticket.content;
    editedTask.markModified('content');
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
  // A save writes only the changed paths: a new stage / milestone / project written after a delete cleared the
  // task would bring back an id of something gone → checked after the save
  const placed = ['projectId', 'milestoneId', 'stageId'].some((path) => editedTask.isModified(path));
  await editedTask.save();
  if (placed) await settlePlacement(editedTask);
  if (team && assigneeChanged) await notifyAssignee(editedTask, userId, team);
  return taskAnswer(editedTask);
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Quick reschedule (PATCH /api/tasks/[id]/quick-reschedule) — an 'edit'. dueDate is stored as UTC midnight
 * of its calendar day (what `new Date('YYYY-MM-DD')` gives), which is how the agenda matches a task to a day.
 */
const rescheduleTask = async (taskId: string, userId: string, dueDate: string) => {
  const parsed = new Date(DATE_ONLY.test(dueDate) ? dueDate + 'T00:00:00.000Z' : dueDate);
  if (isNaN(parsed.getTime())) throw httpError((m) => m.server.tasks.badDueDate, 400);
  const { task, team } = await loadVisible(taskId, userId);
  assertNotArchived(await currentProjectOf(task));
  assertAllowed(task, team, userId, 'edit');
  task.dueDate = parsed;
  await task.save();
  return task.toObject();
};

export { getTasks, getTask, getLinkedTasks, createTask, deleteTask, editTask, rescheduleTask };
