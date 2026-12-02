import Invite, { type IInvite } from '@/models/mongoDB/Invite';
import TeamMember, { type TeamRole } from '@/models/mongoDB/TeamMember';
import { httpError } from '@/lib/httpError';
import { isDuplicateKey, isOnline, isUserId, loadPeople, toIso } from '@/lib/services/peopleService';
import { notifySafely } from '@/lib/services/notificationService';
import type { SharedTeam, TeamMemberView, TeamView } from '@/types/social';

// Teams (CLAUDE.md Stage 3, decisions 2 + 3): every user owns one team whose workspaceId is their own user
// id; inviting someone makes them a member of the inviter's team; a user can be in several teams.
// Every workspace id here comes from the session or from an invite row — never from the browser
// unchecked (routes validate a requested workspaceId with isTeamMember first).

/** Before per-user teams every invite and membership used this one shared workspace */
export const LEGACY_WORKSPACE = 'default';

/**
 * The team an invite joins. A pending invite made before per-user teams says 'default' — it joins the
 * inviter's team instead, so old links already behave by the new rules before the migration has run.
 */
export const inviteWorkspace = (invite: Pick<IInvite, 'workspaceId' | 'invitedBy'>) =>
  invite.workspaceId && invite.workspaceId !== LEGACY_WORKSPACE ? invite.workspaceId : invite.invitedBy;

/** The user's owner row in their own team (created on first need; a legacy 'member' row is promoted) */
export async function ensureOwnTeam(userId: string) {
  const write = () =>
    TeamMember.updateOne(
      { userId, workspaceId: userId },
      { $set: { role: 'owner' }, $setOnInsert: { joinedAt: new Date() } },
      { upsert: true }
    );
  try {
    await write();
  } catch (error) {
    // Two first invites at the same moment: both upserts tried to insert, the unique index let one
    // through — the row exists now, so the retry is a plain update
    if (!isDuplicateKey(error)) throw error;
    await write();
  }
}

/**
 * An invite link into the inviter's own team. A live invite for the same address in the same team is
 * reused (same link again) instead of piling up tokens.
 */
export async function createInvite(userId: string, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  await ensureOwnTeam(userId);

  const existing = await Invite.findOne({
    workspaceId: userId,
    email,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });
  if (existing) return { invite: existing, created: false };

  const invite = await Invite.create({ email, invitedBy: userId, workspaceId: userId });
  return { invite, created: true };
}

export type AcceptInviteResult =
  | { outcome: 'joined'; workspaceId: string; role: TeamRole }
  | { outcome: 'already-member'; workspaceId: string; role: TeamRole };

const USED = 'Invite not found or already used';
const EXPIRED = 'Invite has expired';

/**
 * Join the team behind an invite link. Check first, burn only when the join happened (decision 3):
 * - already in that team (the owner included) → 'already-member', the invite stays pending for whoever it
 *   was meant for;
 * - unknown / used → 404, expired → 410;
 * - otherwise the invite is claimed atomically (status pending → accepted in one write, so two accepts
 *   can't both win), then the membership is added; if that fails the claim is released.
 * No email match on purpose: any signed-in account holding the link may join (decision 3).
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

  // The team's owner (workspaceId = their id) hears about it; a failure here doesn't undo the join
  await notifySafely(workspaceId, 'team_joined', userId, { workspaceId });
  return { outcome: 'joined', workspaceId, role: 'member' };
}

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

const ROLE_ORDER: Record<TeamRole, number> = { owner: 0, member: 1 };

/**
 * The user's teams with everyone in them (the user included). `onlyWorkspaceId` narrows it to one team —
 * an empty list when the user isn't in it. Own team first, then in the order the user joined.
 */
export async function getTeamsForUser(userId: string, onlyWorkspaceId?: string): Promise<TeamView[]> {
  const mine = await TeamMember.find(onlyWorkspaceId ? { userId, workspaceId: onlyWorkspaceId } : { userId })
    .select('workspaceId role joinedAt')
    .sort({ joinedAt: 1 })
    .lean();
  if (mine.length === 0) return [];

  const workspaceIds = mine.map((row) => row.workspaceId);
  const rows = await TeamMember.find({ workspaceId: { $in: workspaceIds } })
    .select('userId workspaceId role joinedAt')
    .lean();
  const people = await loadPeople([...rows.map((row) => row.userId), ...workspaceIds]);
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
    return {
      workspaceId: membership.workspaceId,
      role: membership.role,
      // The legacy 'default' workspace has no owner
      owner: people.get(membership.workspaceId)?.user ?? null,
      members,
    };
  });

  return teams.sort((x, y) => Number(y.workspaceId === userId) - Number(x.workspaceId === userId));
}

/** Teams both users are in, each with its owner (a profile's "shared teams") — own profile: all my teams */
export async function getSharedTeams(viewerId: string, otherId: string): Promise<SharedTeam[]> {
  const workspaceIds = viewerId === otherId ? await workspaceIdsOf(viewerId) : await sharedWorkspaceIds(viewerId, otherId);
  const owners = await loadPeople(workspaceIds.filter(isUserId));
  return workspaceIds.map((workspaceId) => ({ workspaceId, owner: owners.get(workspaceId)?.user ?? null }));
}

/** Live invites of the user's own team (only its owner sees them — they hold other people's addresses) */
export async function getPendingInvites(ownerId: string) {
  return Invite.find({ workspaceId: ownerId, status: 'pending', expiresAt: { $gt: new Date() } })
    .select('email createdAt expiresAt')
    .sort({ createdAt: -1 })
    .lean();
}
