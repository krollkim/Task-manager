import Invite, { type IInvite } from '@/models/mongoDB/Invite';
import TeamMember from '@/models/mongoDB/TeamMember';
import Team from '@/models/mongoDB/Team';
import Task from '@/models/mongoDB/Task';
import Project from '@/models/mongoDB/Project';
import { httpError, type ErrorText } from '@/lib/httpError';
import { canChangeRole, canManageTeam, canRemoveMember, isTeamAdmin } from '@/lib/teamPermissions';
import { isDuplicateKey, isOnline, isUserId, loadPeople, toIso } from '@/lib/services/peopleService';
import { notifySafely } from '@/lib/services/notificationService';
import { DEFAULT_TEAM_PERMISSIONS, TEAM_NAME_MAX, type TeamPermissions, type TeamRole } from '@/types/team';
import type { PendingInviteView, SharedTeam, TeamMemberView, TeamResponse, TeamView } from '@/types/social';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { defaultTeamName } from '@/i18n/teamName';

// Teams (CLAUDE.md Stage 3, decisions 2 + 3, wave 2): every user owns one team whose workspaceId is their own
// user id; a user can be in several teams. Roles owner / admin / member; the rules are the pure functions in
// lib/teamPermissions.ts (the client uses the same ones to hide what the server would refuse).
// Every workspace id here comes from the session or from an invite row — never from the browser
// unchecked (getTeamAccess / isTeamMember validate a requested workspaceId first).

/** Before per-user teams every invite and membership used this one shared workspace */
export const LEGACY_WORKSPACE = 'default';

export const TEAM_NOT_FOUND: ErrorText = (m) => m.server.teams.notFound;

/**
 * The team an invite joins. A pending invite made before per-user teams says 'default' — it joins the
 * inviter's team instead, so old links already behave by the new rules before the migration has run.
 */
export const inviteWorkspace = (invite: Pick<IInvite, 'workspaceId' | 'invitedBy'>) =>
  invite.workspaceId && invite.workspaceId !== LEGACY_WORKSPACE ? invite.workspaceId : invite.invitedBy;

// ---------------------------------------------------------------------------------------------------------
// The team row and the owner row

/** Both upserts can race (two first requests at once): the unique index lets one insert through and the
 *  other fails with a duplicate key — the row exists either way. */
async function upsertQuietly(write: () => Promise<unknown>) {
  try {
    await write();
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    await write();
  }
}

/**
 * The user's own team: their owner row (a legacy 'member' row is promoted) and the Team settings row. Called
 * on every GET /api/teams, so it reads first and writes only what's missing — a write here on every call
 * would also churn the pulse. The Team row is inserted with timestamps off and its dates set by hand: an
 * upsert with timestamps on would bump updatedAt on every call even when the row already exists.
 */
export async function ensureOwnTeam(userId: string) {
  const [ownerRow, teamRow] = await Promise.all([
    TeamMember.exists({ userId, workspaceId: userId, role: 'owner' }),
    Team.exists({ _id: userId }),
  ]);
  if (!ownerRow) {
    await upsertQuietly(() =>
      TeamMember.updateOne(
        { userId, workspaceId: userId },
        { $set: { role: 'owner' }, $setOnInsert: { joinedAt: new Date() } },
        { upsert: true }
      )
    );
  }
  if (!teamRow) {
    const now = new Date();
    await upsertQuietly(() =>
      Team.updateOne(
        { _id: userId },
        { $setOnInsert: { name: '', permissions: { ...DEFAULT_TEAM_PERMISSIONS }, createdAt: now, updatedAt: now } },
        { upsert: true, timestamps: false }
      )
    );
  }
}

type TeamRow = { name?: string | null; permissions?: Partial<TeamPermissions> | null } | null | undefined;

const permissionsOf = (row: TeamRow): TeamPermissions => ({
  membersCanEdit: row?.permissions?.membersCanEdit ?? DEFAULT_TEAM_PERMISSIONS.membersCanEdit,
  membersCanDelete: row?.permissions?.membersCanDelete ?? DEFAULT_TEAM_PERMISSIONS.membersCanDelete,
});

/**
 * The name to show: the one admins set, else "<owner's first name>’s team" (i18n/teamName, in `m`'s language).
 * Notifications store it at the moment they're made (no request language there → English).
 */
export async function getTeamName(workspaceId: string, customName?: string | null, m: Messages = MESSAGES.en): Promise<string> {
  const name = customName ?? (await Team.findById(workspaceId).select('name').lean())?.name;
  if (name) return name;
  return defaultTeamName((await loadPeople([workspaceId])).get(workspaceId)?.user.name, m);
}

/**
 * What a notification stores about a team (no reader language when it's made): `teamName` as shown in English
 * (older bells read it), plus, for a team nobody named, `teamOwnerName` — the owner's name, so the bell can
 * build "<first name>’s team" / "הצוות של …" in the reader's language with defaultTeamName(teamOwnerName, t).
 * A named team's `teamName` is the admins' own text and needs no translation.
 */
export async function teamNotificationData(
  workspaceId: string,
  customName?: string | null
): Promise<{ teamName: string; teamOwnerName?: string }> {
  const name = customName || (await Team.findById(workspaceId).select('name').lean())?.name;
  if (name) return { teamName: name };
  const ownerName = (await loadPeople([workspaceId])).get(workspaceId)?.user.name;
  return { teamName: defaultTeamName(ownerName, MESSAGES.en), ...(ownerName ? { teamOwnerName: ownerName } : {}) };
}

/** The signed-in user's place in one team */
export interface TeamAccess {
  workspaceId: string;
  role: TeamRole;
  permissions: TeamPermissions;
  /** '' = never named */
  customName: string;
}

/**
 * The user's role + the team's permissions, or null when they aren't in it (or the id is garbage). Asking
 * about your own team creates it first, so "my team" always works — even for a brand-new account.
 */
export async function getTeamAccess(userId: string, workspaceId: unknown): Promise<TeamAccess | null> {
  if (typeof workspaceId !== 'string' || !workspaceId) return null;
  if (workspaceId === userId) await ensureOwnTeam(userId);
  const [member, team] = await Promise.all([
    TeamMember.findOne({ userId, workspaceId }).select('role').lean(),
    Team.findById(workspaceId).select('name permissions').lean(),
  ]);
  if (!member) return null;
  return { workspaceId, role: member.role, permissions: permissionsOf(team), customName: team?.name ?? '' };
}

/** getTeamAccess, or the same 404 for "no such team" and "not your team" */
export async function requireTeamAccess(userId: string, workspaceId: unknown): Promise<TeamAccess> {
  const access = await getTeamAccess(userId, workspaceId);
  if (!access) throw httpError(TEAM_NOT_FOUND, 404);
  return access;
}

// ---------------------------------------------------------------------------------------------------------
// Invites

/**
 * An invite link into a team: the caller's own team by default, or a team where they are the owner / an
 * admin (anyone else: 403; not in it: 404). A live invite for the same address in the same team is reused
 * (same link again) instead of piling up tokens.
 */
export async function createInvite(userId: string, rawEmail: string, workspaceId: string = userId) {
  const email = rawEmail.trim().toLowerCase();
  const access = await requireTeamAccess(userId, workspaceId);
  if (!canManageTeam(access.role)) throw httpError((m) => m.server.teams.inviteDenied, 403);

  const existing = await Invite.findOne({
    workspaceId,
    email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });
  if (existing) return { invite: existing, created: false };

  const invite = await Invite.create({ email, invitedBy: userId, workspaceId });
  return { invite, created: true };
}

export type AcceptInviteResult =
  | { outcome: 'joined'; workspaceId: string; role: TeamRole }
  | { outcome: 'already-member'; workspaceId: string; role: TeamRole };

const USED: ErrorText = (m) => m.server.teams.inviteUsed;
const EXPIRED: ErrorText = (m) => m.server.teams.inviteExpired;

/**
 * Join the team behind an invite link. Check first, burn only when the join happened (decision 3):
 * - already in that team (the owner included) → 'already-member', the invite stays pending for whoever it
 *   was meant for;
 * - unknown / used → 404, expired → 410;
 * - otherwise the invite is claimed atomically (status pending → accepted in one write, so two accepts
 *   can't both win), then the membership is added; if that fails the claim is released.
 * No email match on purpose: any signed-in account holding the link may join (decision 3).
 * Wave 2: the invite's own workspaceId is the team (an admin's invite joins the team they admin, not theirs).
 */
export async function acceptInvite(token: string, userId: string): Promise<AcceptInviteResult> {
  const invite = await Invite.findOne({ token });
  if (!invite) throw httpError(USED, 404);
  const workspaceId = inviteWorkspace(invite);

  const existing = await TeamMember.findOne({ userId, workspaceId }).select('role').lean();
  if (existing) return { outcome: 'already-member', workspaceId, role: existing.role };
  // The owner opening their own link before they have an owner row (an invite made by the old code)
  if (userId === workspaceId) return { outcome: 'already-member', workspaceId, role: 'owner' };

  if (invite.status !== 'pending') throw httpError(USED, 404);
  if (!(invite.expiresAt > new Date())) throw httpError(EXPIRED, 410);
  // An admin's invite lives only as long as their admin rights: demoted or removed since → the link is dead
  // (the owner's own invites — invitedBy = workspaceId — never need this check)
  if (invite.invitedBy !== workspaceId) {
    const inviter = await TeamMember.findOne({ userId: invite.invitedBy, workspaceId }).select('role').lean();
    if (!isTeamAdmin(inviter?.role)) throw httpError(USED, 404);
  }

  const now = new Date();
  const claimed = await Invite.findOneAndUpdate(
    { _id: invite._id, status: 'pending', expiresAt: { $gt: now } },
    { $set: { status: 'accepted', acceptedAt: now, acceptedBy: userId } },
    { returnDocument: 'after' }
  );
  if (!claimed) {
    // Lost a race. If the winner is this same user (a double click / a second tab), they're joining
    // right now — answer as a member, not "already used".
    const latest = await Invite.findById(invite._id).select('status acceptedBy expiresAt').lean();
    if (latest?.acceptedBy === userId) return { outcome: 'already-member', workspaceId, role: 'member' };
    if (latest?.status === 'pending') throw httpError(EXPIRED, 410);
    throw httpError(USED, 404);
  }

  try {
    // A team with members always has its owner row (an old invite's inviter may not have one yet)
    if (workspaceId === invite.invitedBy) await ensureOwnTeam(workspaceId);
    await TeamMember.create({ userId, workspaceId, role: 'member', joinedAt: now });
  } catch (error) {
    // The join didn't happen → the link isn't burned
    await Invite.updateOne(
      { _id: invite._id, status: 'accepted', acceptedBy: userId },
      { $set: { status: 'pending' }, $unset: { acceptedAt: 1, acceptedBy: 1 } }
    );
    // Joined the same team through another invite at the same moment
    if (isDuplicateKey(error)) return { outcome: 'already-member', workspaceId, role: 'member' };
    throw error;
  }

  // The team's owner (workspaceId = their id) hears about it, and the admin who sent the link if that was
  // someone else; a failure here doesn't undo the join
  const team = await teamNotificationData(workspaceId).catch(() => ({}));
  const data = { workspaceId, ...team };
  await notifySafely(workspaceId, 'team_joined', userId, data);
  if (invite.invitedBy !== workspaceId) await notifySafely(invite.invitedBy, 'team_joined', userId, data);
  return { outcome: 'joined', workspaceId, role: 'member' };
}

/** Live invites of one team (only its owner / admins may see them — they hold other people's addresses) */
export async function getPendingInvites(workspaceId: string) {
  return Invite.find({ workspaceId, status: 'pending', expiresAt: { $gt: new Date() } })
    .select('email createdAt expiresAt')
    .sort({ createdAt: -1 })
    .lean();
}

/** The same, as the API answers them */
export async function getPendingInviteViews(workspaceId: string): Promise<PendingInviteView[]> {
  return (await getPendingInvites(workspaceId)).map((invite) => ({
    id: invite._id,
    email: invite.email,
    createdAt: toIso(invite.createdAt),
    expiresAt: toIso(invite.expiresAt),
  }));
}

// ---------------------------------------------------------------------------------------------------------
// Membership queries (MS / friendService import these — keep their signatures)

/** Is the user in this team? (validates any workspaceId that came from the browser) */
export async function isTeamMember(userId: string, workspaceId: string) {
  return !!(await TeamMember.exists({ userId, workspaceId }));
}

/** Ids of the teams the user is in */
export async function workspaceIdsOf(userId: string): Promise<string[]> {
  return (await TeamMember.find({ userId }).select('workspaceId').lean()).map((row) => row.workspaceId);
}

/** Teams both users are in */
export async function sharedWorkspaceIds(a: string, b: string): Promise<string[]> {
  const mine = await workspaceIdsOf(a);
  if (mine.length === 0) return [];
  return (await TeamMember.find({ userId: b, workspaceId: { $in: mine } }).select('workspaceId').lean()).map(
    (row) => row.workspaceId
  );
}

export async function sharesTeam(a: string, b: string) {
  if (a === b) return true;
  return (await sharedWorkspaceIds(a, b)).length > 0;
}

const ROLE_ORDER: Record<TeamRole, number> = { owner: 0, admin: 1, member: 2 };

/**
 * The user's teams with everyone in them (the user included). `onlyWorkspaceId` narrows it to one team —
 * an empty list when the user isn't in it. Own team first, then in the order the user joined.
 */
export async function getTeamsForUser(
  userId: string,
  onlyWorkspaceId?: string,
  m: Messages = MESSAGES.en
): Promise<TeamView[]> {
  const mine = await TeamMember.find(onlyWorkspaceId ? { userId, workspaceId: onlyWorkspaceId } : { userId })
    .select('workspaceId role joinedAt')
    .sort({ joinedAt: 1 })
    .lean();
  if (mine.length === 0) return [];

  const workspaceIds = mine.map((row) => row.workspaceId);
  const [rows, settings, open] = await Promise.all([
    TeamMember.find({ workspaceId: { $in: workspaceIds } }).select('userId workspaceId role joinedAt').lean(),
    Team.find({ _id: { $in: workspaceIds } }).select('name permissions').lean(),
    Task.aggregate<{ _id: string; count: number }>([
      { $match: { teamId: { $in: workspaceIds }, status: { $ne: 'done' } } },
      { $group: { _id: '$teamId', count: { $sum: 1 } } },
    ]),
  ]);
  const people = await loadPeople([...rows.map((row) => row.userId), ...workspaceIds]);
  const settingsOf = new Map(settings.map((row) => [row._id, row]));
  const openOf = new Map(open.map((row) => [row._id, row.count]));
  const now = Date.now();

  const teams = mine.map((membership): TeamView => {
    const members: TeamMemberView[] = [];
    for (const row of rows) {
      if (row.workspaceId !== membership.workspaceId) continue;
      const person = people.get(row.userId);
      if (!person) continue; // deleted account
      members.push({
        user: person.user,
        role: row.role,
        online: isOnline(person.lastSeenAt, now),
        joinedAt: toIso(row.joinedAt),
      });
    }
    members.sort(
      (x, y) => ROLE_ORDER[x.role] - ROLE_ORDER[y.role] || (x.joinedAt ?? '').localeCompare(y.joinedAt ?? '')
    );
    // The legacy 'default' workspace has no owner
    const owner = people.get(membership.workspaceId)?.user ?? null;
    const row = settingsOf.get(membership.workspaceId);
    const customName = row?.name ?? '';
    const defaultName = defaultTeamName(owner?.name, m);
    return {
      workspaceId: membership.workspaceId,
      name: customName || defaultName,
      customName,
      defaultName,
      permissions: permissionsOf(row),
      openTaskCount: openOf.get(membership.workspaceId) ?? 0,
      role: membership.role,
      owner,
      members,
    };
  });

  return teams.sort((x, y) => Number(y.workspaceId === userId) - Number(x.workspaceId === userId));
}

/** Teams both users are in, each with its name + owner (a profile's "shared teams") — own profile: all my teams */
export async function getSharedTeams(viewerId: string, otherId: string, m: Messages = MESSAGES.en): Promise<SharedTeam[]> {
  const workspaceIds = viewerId === otherId ? await workspaceIdsOf(viewerId) : await sharedWorkspaceIds(viewerId, otherId);
  if (workspaceIds.length === 0) return [];
  const [owners, settings] = await Promise.all([
    loadPeople(workspaceIds.filter(isUserId)),
    Team.find({ _id: { $in: workspaceIds } }).select('name').lean(),
  ]);
  const names = new Map(settings.map((row) => [row._id, row.name]));
  return workspaceIds.map((workspaceId) => {
    const owner = owners.get(workspaceId)?.user ?? null;
    const customName = names.get(workspaceId) || '';
    return { workspaceId, name: customName || defaultTeamName(owner?.name, m), customName, owner };
  });
}

/**
 * One team as GET / PATCH /api/teams/[id] answer it: the team + its live invites when the user manages it.
 * Not in the team → 404 (also right after leaving it).
 */
export async function getTeamResponse(userId: string, workspaceId: string, m: Messages = MESSAGES.en): Promise<TeamResponse> {
  const access = await requireTeamAccess(userId, workspaceId);
  const [team] = await getTeamsForUser(userId, workspaceId, m);
  if (!team) throw httpError(TEAM_NOT_FOUND, 404);
  return { team, pendingInvites: isTeamAdmin(access.role) ? await getPendingInviteViews(workspaceId) : [] };
}

// ---------------------------------------------------------------------------------------------------------
// Managing a team (owner / admins)

export interface TeamSettingsPatch {
  name?: string;
  permissions?: Partial<TeamPermissions>;
}

/**
 * A PATCH /api/teams/[id] body → the fields to change. Throws 400 for anything else: a name that isn't a
 * string or is longer than TEAM_NAME_MAX (after trimming; '' = back to the default name), permissions that
 * aren't booleans, unknown permission keys, or nothing to change at all.
 */
export function checkTeamSettings(body: unknown): TeamSettingsPatch {
  if (!body || typeof body !== 'object') throw httpError((m) => m.server.nothingToChange, 400);
  const { name, permissions } = body as { name?: unknown; permissions?: unknown };
  const patch: TeamSettingsPatch = {};

  if (name !== undefined) {
    if (typeof name !== 'string') throw httpError((m) => m.server.teams.nameNotText, 400);
    const trimmed = name.trim().replace(/\s+/g, ' ');
    // .length (UTF-16 units) like the schema's maxlength and the profile name rule
    if (trimmed.length > TEAM_NAME_MAX) throw httpError((m) => m.server.teams.nameTooLong(TEAM_NAME_MAX), 400);
    patch.name = trimmed;
  }

  if (permissions !== undefined) {
    if (!permissions || typeof permissions !== 'object' || Array.isArray(permissions)) {
      throw httpError((m) => m.server.teams.permissionsNotObject, 400);
    }
    const next: Partial<TeamPermissions> = {};
    for (const [key, value] of Object.entries(permissions)) {
      if (key !== 'membersCanEdit' && key !== 'membersCanDelete') throw httpError((m) => m.server.teams.unknownPermission(key), 400);
      if (typeof value !== 'boolean') throw httpError((m) => m.server.teams.permissionNotBoolean(key), 400);
      next[key] = value;
    }
    patch.permissions = next;
  }

  if (patch.name === undefined && (!patch.permissions || Object.keys(patch.permissions).length === 0)) {
    throw httpError((m) => m.server.nothingToChange, 400);
  }
  return patch;
}

/**
 * Rename the team / set its permissions (owner and admins). Writes only when something really changes, so a
 * repeated Save doesn't move updatedAt (= doesn't make every teammate's page refetch).
 */
export async function updateTeamSettings(userId: string, workspaceId: string, patch: TeamSettingsPatch) {
  const access = await requireTeamAccess(userId, workspaceId);
  if (!canManageTeam(access.role)) throw httpError((m) => m.server.teams.settingsDenied, 403);

  const set: Record<string, unknown> = {};
  if (patch.name !== undefined && patch.name !== access.customName) set.name = patch.name;
  for (const [key, value] of Object.entries(patch.permissions ?? {}) as [keyof TeamPermissions, boolean][]) {
    if (access.permissions[key] !== value) set[`permissions.${key}`] = value;
  }
  if (Object.keys(set).length > 0) {
    // Upsert: a team made before the Team model has no row yet; the defaults fill what isn't set
    await upsertQuietly(() => Team.updateOne({ _id: workspaceId }, { $set: set }, { upsert: true, runValidators: true }));
  }
  return { changed: Object.keys(set).length > 0 };
}

/**
 * Make a member an admin or back (lib/teamPermissions.canChangeRole: the owner and admins; never the owner,
 * nobody becomes owner). The same role again is a no-op. The person hears about it (team_role_changed).
 */
export async function changeMemberRole(actorId: string, workspaceId: string, targetId: string, nextRole: unknown) {
  if (nextRole !== 'admin' && nextRole !== 'member') throw httpError((m) => m.server.teams.badRole, 400);
  const actor = await requireTeamAccess(actorId, workspaceId);
  const target = await TeamMember.findOne({ userId: targetId, workspaceId }).select('role').lean();
  if (!target) throw httpError((m) => m.server.teams.memberNotFound, 404);
  if (target.role === nextRole) return { changed: false };

  if (!canChangeRole(actor.role, target.role, nextRole)) {
    throw httpError(
      target.role === 'owner' ? (m) => m.server.teams.ownerUnchangeable : (m) => m.server.teams.rolesDenied,
      403
    );
  }

  // Only if the role is still the one the rule was checked against (two admins clicking at once)
  const result = await TeamMember.updateOne({ _id: target._id, role: target.role }, { $set: { role: nextRole } });
  if (result.modifiedCount === 0) return { changed: false };

  const team = await teamNotificationData(workspaceId, actor.customName).catch(() => ({}));
  await notifySafely(targetId, 'team_role_changed', actorId, { workspaceId, ...team, role: nextRole });
  return { changed: true };
}

/**
 * Remove someone from the team, or leave it (targetId = yourself). lib/teamPermissions.canRemoveMember: the
 * owner and admins remove anyone but the owner; anyone but the owner may leave. Their tasks in this team
 * that were assigned to them become unassigned (tasks they created stay — they belong to the team).
 */
export async function removeMember(actorId: string, workspaceId: string, targetId: string) {
  const actor = await requireTeamAccess(actorId, workspaceId);
  const isSelf = actorId === targetId;
  const target = isSelf ? { role: actor.role } : await TeamMember.findOne({ userId: targetId, workspaceId }).select('role').lean();
  if (!target) throw httpError((m) => m.server.teams.memberNotFound, 404);

  if (!canRemoveMember(actor.role, target.role, isSelf)) {
    const message: ErrorText =
      target.role !== 'owner'
        ? (m) => m.server.teams.removeDenied
        : isSelf
          ? (m) => m.server.teams.ownerCantLeave
          : (m) => m.server.teams.ownerCantBeRemoved;
    throw httpError(message, 403);
  }

  const removed = await TeamMember.deleteOne({ userId: targetId, workspaceId, role: { $ne: 'owner' } });
  if (removed.deletedCount === 0) throw httpError((m) => m.server.teams.memberNotFound, 404);
  // updateMany moves the tasks' updatedAt (schema timestamps) → teammates' boards refresh through the pulse
  const unassigned = await Task.updateMany({ teamId: workspaceId, assigneeId: targetId }, { $set: { assigneeId: null } });
  // Stage 4: a project's lead must be a member — projects they led have no lead now
  await Project.updateMany({ teamId: workspaceId, leadId: targetId }, { $set: { leadId: null } });
  // ?? 0: Mongoose skips an update that casts to nothing (a schema without assigneeId) and reports no count
  return { left: isSelf, unassignedTasks: unassigned.modifiedCount ?? 0 };
}
