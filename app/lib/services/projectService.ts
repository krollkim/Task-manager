import { randomBytes } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import Project, { type IProject } from '@/models/mongoDB/Project';
import Milestone from '@/models/mongoDB/Milestone';
import Task from '@/models/mongoDB/Task';
import { httpError, type ErrorText } from '@/lib/httpError';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { canOnProject, type ProjectAction } from '@/lib/teamPermissions';
import { getTeamAccess, isTeamMember, TEAM_NOT_FOUND, type TeamAccess } from '@/lib/services/teamService';
import { isUserId } from '@/lib/services/peopleService';
import {
  checkColor,
  checkDateKey,
  checkDateRange,
  checkDetails,
  checkLinks,
  checkMilestoneDescription,
  checkMilestoneName,
  checkProjectDescription,
  checkProjectName,
  checkStages,
  currentMilestone,
  defaultStages,
  regroupedStages,
  sortMilestones,
  stageReplacements,
  type Checked,
} from '@/lib/projectRules';
import {
  DEFAULT_PROJECT_COLOR,
  MAX_MILESTONES,
  MAX_PROJECTS_PER_TEAM,
  type Milestone as MilestoneView,
  type Project as ProjectView,
  type ProjectDeleteResponse,
  type ProjectDetail,
  type ProjectLink,
  type ProjectListItem,
  type ProjectStage,
  type StageGroup,
} from '@/types/project';

// Projects in team spaces (CLAUDE.md Stage 4). Access: the project's team decides — a member sees every
// project of the team; anyone else (and an unknown id) gets the same 404 "Project not found". What a member
// may do is lib/teamPermissions.canOnProject: 'create' / 'edit' (details, links, dates, lead, milestones) =
// whoever may edit team tasks, 'manage' (stages, archive / restore, delete) = owner and admins. An archived
// project accepts only a restore ({ archived: false }) and DELETE; anything else → 403 "This project is
// archived". Every field goes through lib/projectRules (a bad one → 400 with its sentence).
// Writes happen only when something really changes, so a repeated Save doesn't move updatedAt (= doesn't make
// every teammate's page refetch through the pulse).

export const PROJECT_NOT_FOUND: ErrorText = (m) => m.server.projects.notFound;
export const PROJECT_ARCHIVED: ErrorText = (m) => m.server.projects.archived;
const MILESTONE_NOT_FOUND: ErrorText = (m) => m.server.projects.milestoneNotFound;
const LEAD_NOT_A_MEMBER: ErrorText = (m) => m.server.projects.leadNotAMember;
const NOTHING_TO_CHANGE: ErrorText = (m) => m.server.nothingToChange;
const TARGET_BEFORE_START: ErrorText = (m) => m.server.projects.targetBeforeStart;
const BAD_ORDER: ErrorText = (m) => m.server.projects.badOrder;

const DENIED: Record<ProjectAction, ErrorText> = {
  create: (m) => m.server.projects.createDenied,
  edit: (m) => m.server.projects.editDenied,
  manage: (m) => m.server.projects.manageDenied,
};
const STAGES_DENIED: ErrorText = (m) => m.server.projects.stagesDenied;
const ARCHIVE_DENIED: ErrorText = (m) => m.server.projects.archiveDenied;
const DELETE_DENIED: ErrorText = (m) => m.server.projects.deleteDenied;

/** The fields PATCH /api/projects/[id] knows (anything else in the body is ignored) */
const PATCH_KEYS = [
  'name',
  'description',
  'color',
  'leadId',
  'startDate',
  'targetDate',
  'details',
  'links',
  'stages',
  'archived',
] as const;
const MILESTONE_KEYS = ['name', 'description', 'startDate', 'endDate'] as const;

type Body = Record<string, unknown>;
type ProjectDoc = HydratedDocument<IProject>;

/** A checked value, or the rule's sentence as a 400 (already in the request's language: the rules take `m`) */
function valueOf<T>(result: Checked<T>): T {
  if (result.error !== undefined) throw httpError(result.error, 400);
  return result.value as T;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Today as the server sees it (UTC) — the list's currentMilestone */
export const utcTodayKey = (now: Date = new Date()) => now.toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------------------
// Answers (types/project.ts)

const iso = (value: Date | string | null | undefined) => (value ? new Date(value).toISOString() : null);

/** A project row (lean, or doc.toObject()) → the API's Project */
export function toProjectView(row: Partial<IProject> & Pick<IProject, '_id'>): ProjectView {
  return {
    _id: String(row._id),
    teamId: row.teamId ?? '',
    name: row.name ?? '',
    description: row.description ?? '',
    color: row.color ?? DEFAULT_PROJECT_COLOR,
    leadId: row.leadId ?? null,
    startDate: row.startDate ?? null,
    targetDate: row.targetDate ?? null,
    details: (row.details ?? []).map(({ label, value }) => ({ label, value: value ?? '' })),
    links: (row.links ?? []).map(({ label, url }) => ({ label: label ?? '', url })),
    stages: plainStages(row.stages ?? []),
    archivedAt: iso(row.archivedAt),
    createdBy: row.createdBy ?? '',
    createdAt: iso(row.createdAt) ?? '',
    updatedAt: iso(row.updatedAt) ?? '',
  };
}

type MilestoneRow = {
  _id: string;
  projectId: string;
  teamId: string;
  name?: string;
  description?: string;
  startDate?: string | null;
  endDate?: string | null;
  order?: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
};

export function toMilestoneView(row: MilestoneRow): MilestoneView {
  return {
    _id: String(row._id),
    projectId: row.projectId,
    teamId: row.teamId,
    name: row.name ?? '',
    description: row.description ?? '',
    startDate: row.startDate ?? null,
    endDate: row.endDate ?? null,
    order: row.order ?? 0,
    createdAt: iso(row.createdAt) ?? '',
    updatedAt: iso(row.updatedAt) ?? '',
  };
}

/** Stages as plain { id, name, group, color } in order (subdocuments → objects, nothing else carried) */
function plainStages(stages: readonly ProjectStage[]): ProjectStage[] {
  return stages.map(({ id, name, group, color }) => ({ id, name, group, color }));
}

const plainDetails = (details: readonly ProjectDetail[]) => details.map(({ label, value }) => ({ label, value }));
const plainLinks = (links: readonly ProjectLink[]) => links.map(({ label, url }) => ({ label, url }));

/** A project's milestones in order */
async function milestonesOf(projectId: string): Promise<MilestoneView[]> {
  const rows = await Milestone.find({ projectId }).lean<MilestoneRow[]>();
  return sortMilestones(rows.map(toMilestoneView));
}

// ---------------------------------------------------------------------------------------------------------
// Access

export interface ProjectAccess {
  project: ProjectDoc;
  team: TeamAccess;
}

/** The project + the user's place in its team; missing, malformed or not yours → the same 404 */
export async function loadProject(userId: string, projectId: unknown): Promise<ProjectAccess> {
  if (typeof projectId !== 'string' || !projectId || projectId.length > 100) throw httpError(PROJECT_NOT_FOUND, 404);
  const project = await Project.findById(projectId);
  if (!project) throw httpError(PROJECT_NOT_FOUND, 404);
  const team = await getTeamAccess(userId, project.teamId);
  if (!team) throw httpError(PROJECT_NOT_FOUND, 404);
  return { project, team };
}

/** 403 unless canOnProject allows it; an archived project refuses everything but 'manage' with its own sentence */
function assertCan({ project, team }: ProjectAccess, action: ProjectAction, denied: ErrorText = DENIED[action]) {
  const archived = !!project.archivedAt;
  if (archived && action !== 'manage') throw httpError(PROJECT_ARCHIVED, 403);
  if (!canOnProject(team.role, team.permissions, action, { archived })) throw httpError(denied, 403);
}

/** undefined = not sent; null / '' = no lead; otherwise a member of the team (400 for anything else) */
async function checkedLead(value: unknown, teamId: string): Promise<string | null | undefined> {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (!isUserId(value) || !(await isTeamMember(value, teamId))) throw httpError(LEAD_NOT_A_MEMBER, 400);
  return value;
}

/** Short random stage ids, never one the project already uses (lib/projectRules.checkStages' makeId) */
function stageIdMaker(taken: Iterable<string>) {
  const used = new Set(taken);
  return () => {
    let id: string;
    do id = randomBytes(6).toString('base64url');
    while (used.has(id));
    used.add(id);
    return id;
  };
}

// ---------------------------------------------------------------------------------------------------------
// Projects

/**
 * GET /api/projects?teamId=[&archived=1] — the team's projects, newest first, each with its task counts (one
 * aggregate over the team's tasks grouped by project) and its current milestone (the server's UTC day).
 * Without archived=1 archived projects are left out; with it they are included. Not in the team → 404.
 */
export async function listProjects(
  userId: string,
  teamId: unknown,
  includeArchived: boolean,
  now: Date = new Date()
): Promise<ProjectListItem[]> {
  const team = await getTeamAccess(userId, teamId);
  if (!team) throw httpError(TEAM_NOT_FOUND, 404);

  const rows = await Project.find({ teamId: team.workspaceId, ...(includeArchived ? {} : { archivedAt: null }) })
    .sort({ createdAt: -1, _id: 1 })
    .lean<IProject[]>();
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row._id);
  const [counts, milestoneRows] = await Promise.all([
    Task.aggregate<{ _id: string; total: number; done: number }>([
      { $match: { teamId: team.workspaceId, projectId: { $in: ids } } },
      {
        $group: {
          _id: '$projectId',
          total: { $sum: 1 },
          done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
        },
      },
    ]),
    Milestone.find({ projectId: { $in: ids } }).lean<MilestoneRow[]>(),
  ]);

  const countOf = new Map(counts.map((row) => [row._id, row]));
  const milestonesByProject = new Map<string, MilestoneView[]>();
  for (const row of milestoneRows) {
    const list = milestonesByProject.get(row.projectId) ?? [];
    list.push(toMilestoneView(row));
    milestonesByProject.set(row.projectId, list);
  }
  const today = utcTodayKey(now);

  return rows.map((row) => {
    const count = countOf.get(row._id);
    const total = count?.total ?? 0;
    const done = count?.done ?? 0;
    const current = currentMilestone(milestonesByProject.get(row._id) ?? [], today);
    return {
      ...toProjectView(row),
      counts: { total, done, open: total - done },
      currentMilestone: current
        ? { _id: current._id, name: current.name, startDate: current.startDate, endDate: current.endDate }
        : null,
    };
  });
}

/** POST /api/projects — the team's 'create' right; the default stages; creator = the session user */
export async function createProject(userId: string, body: Body, m: Messages = MESSAGES.en): Promise<ProjectView> {
  const team = await getTeamAccess(userId, body.teamId);
  if (!team) throw httpError(TEAM_NOT_FOUND, 404);
  if (!canOnProject(team.role, team.permissions, 'create')) throw httpError(DENIED.create, 403);

  const labels = m.projects.rules.labels;
  const name = valueOf(checkProjectName(body.name === undefined ? '' : body.name, m)) as string;
  const description = valueOf(checkProjectDescription(body.description, m)) ?? '';
  const color = valueOf(checkColor(body.color, m)) ?? DEFAULT_PROJECT_COLOR;
  const startDate = valueOf(checkDateKey(body.startDate, labels.startDate, m)) ?? null;
  const targetDate = valueOf(checkDateKey(body.targetDate, labels.targetDate, m)) ?? null;
  if (checkDateRange(startDate, targetDate, m)) throw httpError(TARGET_BEFORE_START, 400);
  const details = valueOf(checkDetails(body.details, m)) ?? [];
  const links = valueOf(checkLinks(body.links, m)) ?? [];
  const leadId = (await checkedLead(body.leadId, team.workspaceId)) ?? null;

  if ((await Project.countDocuments({ teamId: team.workspaceId })) >= MAX_PROJECTS_PER_TEAM) {
    throw httpError((t) => t.server.projects.tooManyProjects(MAX_PROJECTS_PER_TEAM), 400);
  }

  const makeId = stageIdMaker([]);
  const project = await Project.create({
    teamId: team.workspaceId,
    name,
    description,
    color,
    leadId,
    startDate,
    targetDate,
    details,
    links,
    stages: defaultStages(m).map((stage) => ({ ...stage, id: makeId() })),
    archivedAt: null,
    createdBy: userId,
  });
  return toProjectView(project.toObject());
}

/** GET /api/projects/[id] → the project + its milestones in order (archived projects are readable) */
export async function getProject(userId: string, projectId: unknown) {
  const { project } = await loadProject(userId, projectId);
  return { project: toProjectView(project.toObject()), milestones: await milestonesOf(project._id) };
}

/**
 * A changed stage list moves the project's tasks: a deleted stage's tasks → its replacement (the first stage
 * of the same group in the new list), a regrouped stage's tasks → the new group as their status. updateMany
 * skips Task's pre('save') hook, so completedAt is written here by the same rule: into done from not done →
 * now, out of done → null, done → done keeps its time. updateMany moves Task.updatedAt (schema timestamps),
 * so the pulse's `tasks` source sees the change.
 */
async function moveStageTasks(projectId: string, from: string[], to: string, group: StageGroup, now: Date) {
  const base = { projectId, stageId: { $in: from } };
  if (group !== 'done') {
    const result = await Task.updateMany(base, { $set: { stageId: to, status: group, completedAt: null } });
    return result.modifiedCount ?? 0;
  }
  const entering = await Task.updateMany(
    { ...base, status: { $ne: 'done' } },
    { $set: { stageId: to, status: 'done', completedAt: now } }
  );
  let moved = entering.modifiedCount ?? 0;
  // Already done: only the stage changes (a regrouped stage keeps its id → nothing left to do)
  if (from.some((id) => id !== to)) {
    const staying = await Task.updateMany({ ...base, status: 'done' }, { $set: { stageId: to } });
    moved += staying.modifiedCount ?? 0;
  }
  return moved;
}

async function remapStageTasks(projectId: string, before: ProjectStage[], after: ProjectStage[]) {
  const now = new Date();
  const groupOf = new Map(after.map((stage) => [stage.id, stage.group]));
  let moved = 0;
  for (const { id, group } of regroupedStages(before, after)) moved += await moveStageTasks(projectId, [id], id, group, now);
  const byTarget = new Map<string, string[]>();
  for (const [from, to] of stageReplacements(before, after)) byTarget.set(to, [...(byTarget.get(to) ?? []), from]);
  for (const [to, from] of byTarget) moved += await moveStageTasks(projectId, from, to, groupOf.get(to) as StageGroup, now);
  return moved;
}

/**
 * PATCH /api/projects/[id] (types/project.ProjectUpdateInput). Fields left out keep their value, null clears.
 * Details / links / dates / lead = 'edit'; stages and archiving = 'manage'. A date sent alone is checked
 * against the stored other end. An archived project accepts only { archived: false } (managers).
 */
export async function updateProject(
  userId: string,
  projectId: unknown,
  body: Body,
  m: Messages = MESSAGES.en
): Promise<ProjectView> {
  const access = await loadProject(userId, projectId);
  const { project } = access;
  const keys = PATCH_KEYS.filter((key) => body[key] !== undefined);
  if (keys.length === 0) throw httpError(NOTHING_TO_CHANGE, 400);
  if (body.archived !== undefined && typeof body.archived !== 'boolean') {
    throw httpError((t) => t.server.projects.archivedNotBoolean, 400);
  }

  if (project.archivedAt) {
    if (keys.length !== 1 || body.archived !== false) throw httpError(PROJECT_ARCHIVED, 403);
    assertCan(access, 'manage', ARCHIVE_DENIED);
    project.archivedAt = null;
    await project.save();
    return toProjectView(project.toObject());
  }

  // Rights first (a member asking to manage hears 403 whatever the values), then every value, then the write
  if (keys.some((key) => key !== 'stages' && key !== 'archived')) assertCan(access, 'edit');
  if (body.stages !== undefined) assertCan(access, 'manage', STAGES_DENIED);
  if (body.archived === true) assertCan(access, 'manage', ARCHIVE_DENIED);

  const labels = m.projects.rules.labels;
  const name = valueOf(checkProjectName(body.name, m));
  const description = valueOf(checkProjectDescription(body.description, m));
  const color = valueOf(checkColor(body.color, m));
  const startDate = valueOf(checkDateKey(body.startDate, labels.startDate, m));
  const targetDate = valueOf(checkDateKey(body.targetDate, labels.targetDate, m));
  const nextStart = startDate === undefined ? project.startDate ?? null : startDate;
  const nextTarget = targetDate === undefined ? project.targetDate ?? null : targetDate;
  if (checkDateRange(nextStart, nextTarget, m)) throw httpError(TARGET_BEFORE_START, 400);
  const details = valueOf(checkDetails(body.details, m));
  const links = valueOf(checkLinks(body.links, m));
  const leadId = await checkedLead(body.leadId, project.teamId);
  const before = plainStages(project.stages ?? []);
  const stages =
    body.stages === undefined
      ? undefined
      : valueOf(checkStages(body.stages, new Set(before.map((stage) => stage.id)), stageIdMaker(before.map((s) => s.id)), m));

  if (name !== undefined && name !== project.name) project.name = name;
  if (description !== undefined && description !== project.description) project.description = description;
  if (color !== undefined && color !== project.color) project.color = color;
  if (nextStart !== (project.startDate ?? null)) project.startDate = nextStart;
  if (nextTarget !== (project.targetDate ?? null)) project.targetDate = nextTarget;
  if (details !== undefined && !sameJson(details, plainDetails(project.details ?? []))) project.set('details', details);
  if (links !== undefined && !sameJson(links, plainLinks(project.links ?? []))) project.set('links', links);
  if (leadId !== undefined && leadId !== (project.leadId ?? null)) project.leadId = leadId;
  const newStages = stages !== undefined && !sameJson(stages, before) ? stages : null;
  if (newStages) project.set('stages', newStages);
  if (body.archived === true) project.archivedAt = new Date();

  if (project.isModified()) await project.save();
  // After the project: a task left on a deleted stage id still shows in its group's first stage meanwhile
  if (newStages) await remapStageTasks(project._id, before, newStages);
  return toProjectView(project.toObject());
}

/**
 * DELETE /api/projects/[id] (managers; archived ones too) — nothing disappears: its tasks go back to the team
 * board (project / milestone / stage cleared; status and completedAt kept), its milestones are deleted.
 */
export async function deleteProject(userId: string, projectId: unknown): Promise<ProjectDeleteResponse> {
  const access = await loadProject(userId, projectId);
  assertCan(access, 'manage', DELETE_DENIED);
  const id = access.project._id;
  // The project first, then its tasks: a task saved into it meanwhile either lands before the clear (cleared
  // here) or after the delete (TaskAccessDataService.settlePlacement finds the project gone and clears it)
  await access.project.deleteOne();
  const moved = await Task.updateMany({ projectId: id }, { $set: { projectId: null, milestoneId: null, stageId: null } });
  await Milestone.deleteMany({ projectId: id });
  return { ok: true, movedTasks: moved.modifiedCount ?? 0 };
}

// ---------------------------------------------------------------------------------------------------------
// Milestones ('edit' — whoever may edit the project; refused while it's archived)

/** GET /api/projects/[id]/milestones → in order */
export async function listMilestones(userId: string, projectId: unknown) {
  const { project } = await loadProject(userId, projectId);
  return milestonesOf(project._id);
}

/** POST /api/projects/[id]/milestones — added last */
export async function createMilestone(
  userId: string,
  projectId: unknown,
  body: Body,
  m: Messages = MESSAGES.en
): Promise<MilestoneView> {
  const access = await loadProject(userId, projectId);
  assertCan(access, 'edit');
  const { project } = access;

  const labels = m.projects.rules.labels;
  const name = valueOf(checkMilestoneName(body.name === undefined ? '' : body.name, m)) as string;
  const description = valueOf(checkMilestoneDescription(body.description, m)) ?? '';
  const startDate = valueOf(checkDateKey(body.startDate, labels.startDate, m)) ?? null;
  const endDate = valueOf(checkDateKey(body.endDate, labels.endDate, m)) ?? null;
  const range = checkDateRange(startDate, endDate, m);
  if (range) throw httpError(range, 400);

  if ((await Milestone.countDocuments({ projectId: project._id })) >= MAX_MILESTONES) {
    throw httpError((t) => t.server.projects.tooManyMilestones(MAX_MILESTONES), 400);
  }
  const last = await Milestone.findOne({ projectId: project._id }).sort({ order: -1 }).select('order').lean();
  const milestone = await Milestone.create({
    projectId: project._id,
    teamId: project.teamId,
    name,
    description,
    startDate,
    endDate,
    order: last ? (last.order ?? 0) + 1 : 0,
  });
  return toMilestoneView(milestone.toObject());
}

async function loadMilestone(projectId: string, milestoneId: unknown) {
  if (typeof milestoneId !== 'string' || !milestoneId) throw httpError(MILESTONE_NOT_FOUND, 404);
  const milestone = await Milestone.findOne({ _id: milestoneId, projectId });
  if (!milestone) throw httpError(MILESTONE_NOT_FOUND, 404);
  return milestone;
}

/** PATCH /api/projects/[id]/milestones/[milestoneId] — a date sent alone is checked against the stored other */
export async function updateMilestone(
  userId: string,
  projectId: unknown,
  milestoneId: unknown,
  body: Body,
  m: Messages = MESSAGES.en
) {
  const access = await loadProject(userId, projectId);
  assertCan(access, 'edit');
  const milestone = await loadMilestone(access.project._id, milestoneId);
  if (!MILESTONE_KEYS.some((key) => body[key] !== undefined)) throw httpError(NOTHING_TO_CHANGE, 400);

  const labels = m.projects.rules.labels;
  const name = valueOf(checkMilestoneName(body.name, m));
  const description = valueOf(checkMilestoneDescription(body.description, m));
  const startDate = valueOf(checkDateKey(body.startDate, labels.startDate, m));
  const endDate = valueOf(checkDateKey(body.endDate, labels.endDate, m));
  const nextStart = startDate === undefined ? milestone.startDate ?? null : startDate;
  const nextEnd = endDate === undefined ? milestone.endDate ?? null : endDate;
  const range = checkDateRange(nextStart, nextEnd, m);
  if (range) throw httpError(range, 400);

  if (name !== undefined && name !== milestone.name) milestone.name = name;
  if (description !== undefined && description !== milestone.description) milestone.description = description;
  if (nextStart !== (milestone.startDate ?? null)) milestone.startDate = nextStart;
  if (nextEnd !== (milestone.endDate ?? null)) milestone.endDate = nextEnd;
  if (milestone.isModified()) await milestone.save();
  return toMilestoneView(milestone.toObject());
}

/** Orders 0..n-1 in the current order (after a delete); only rows whose number changes are written */
async function renumber(projectId: string) {
  const ordered = await milestonesOf(projectId);
  const writes = ordered
    .map((milestone, index) => ({ milestone, index }))
    .filter(({ milestone, index }) => milestone.order !== index)
    .map(({ milestone, index }) => ({
      updateOne: { filter: { _id: milestone._id, projectId }, update: { $set: { order: index } } },
    }));
  if (writes.length > 0) await Milestone.bulkWrite(writes);
}

/** DELETE /api/projects/[id]/milestones/[milestoneId] — its tasks stay in the project without a milestone */
export async function deleteMilestone(userId: string, projectId: unknown, milestoneId: unknown) {
  const access = await loadProject(userId, projectId);
  assertCan(access, 'edit');
  const projectKey = access.project._id;
  const milestone = await loadMilestone(projectKey, milestoneId);
  // The milestone first, then its tasks (same race as deleteProject — settlePlacement covers a late save)
  await milestone.deleteOne();
  const unassigned = await Task.updateMany({ projectId: projectKey, milestoneId: milestone._id }, { $set: { milestoneId: null } });
  await renumber(projectKey);
  return { ok: true as const, unassignedTasks: unassigned.modifiedCount ?? 0 };
}

/** POST /api/projects/[id]/milestones/order { ids } — exactly the project's milestone ids, each once (else 400) */
export async function reorderMilestones(userId: string, projectId: unknown, ids: unknown) {
  const access = await loadProject(userId, projectId);
  assertCan(access, 'edit');
  const projectKey = access.project._id;
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw httpError(BAD_ORDER, 400);
  const current = await Milestone.find({ projectId: projectKey }).select('_id order').lean();
  const known = new Map(current.map((row) => [String(row._id), row.order ?? 0]));
  if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
    throw httpError(BAD_ORDER, 400);
  }
  const writes = (ids as string[])
    .map((id, index) => ({ id, index }))
    .filter(({ id, index }) => known.get(id) !== index)
    .map(({ id, index }) => ({ updateOne: { filter: { _id: id, projectId: projectKey }, update: { $set: { order: index } } } }));
  if (writes.length > 0) await Milestone.bulkWrite(writes);
  return milestonesOf(projectKey);
}
