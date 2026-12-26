import { v4 as uuidv4 } from 'uuid';
import Conversation, { dmPairKey, type IConversation } from '@/models/mongoDB/Conversation';
import ConversationRead from '@/models/mongoDB/ConversationRead';
import Message, { type IMessage } from '@/models/mongoDB/Message';
import TeamMember from '@/models/mongoDB/TeamMember';
import type { ITask } from '@/models/mongoDB/Task';
import type { INote } from '@/models/mongoDB/Note';
import { createTask } from '@/models/TaskAccessDataService';
import { createNote } from '@/models/NoteAccessDataService';
import { httpError, type ErrorText } from '@/lib/httpError';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { defaultTeamName } from '@/i18n/teamName';
import { isDuplicateKey, isUserId, loadPeople, type Person } from '@/lib/services/peopleService';
import { getTeamsForUser, isTeamMember, sharesTeam } from '@/lib/services/teamService';
import { getFriendStatus, listFriends } from '@/lib/services/friendService';
import {
  CONVERTED_TITLE_MAX,
  GROUP_MEMBERS_MAX,
  GROUP_NAME_MAX,
  MESSAGE_MAX,
  type ChatMessageView,
  type ConversationDetailResponse,
  type ConversationSummary,
  type MessagesResponse,
  type UnreadResponse,
} from '@/types/chat';
import type { TeamView } from '@/types/social';
import type { PublicUser } from '@/types/user';

// Messaging (CLAUDE.md Stage 3, wave 3). Rules, in one place:
// - Access: a dm / group is open to its memberIds; a team conversation to the team's members right now
//   (TeamMember). Anyone else gets the same 404 as a missing id — no answer reveals that a conversation exists.
// - dm: only between friends or teammates; one per pair. Once it exists it stays readable for both even if the
//   friendship / team ends; sending then answers 403 "You can no longer message <name>" (they can see the
//   thread and its history anyway, so the name reveals nothing new).
// - group: anyone may create one with their friends / teammates; the creator is its admin. Admins rename,
//   add (their own friends / teammates) and remove; anyone may leave; when the last admin leaves, the
//   longest-standing member takes over; when the last member leaves, the group is deleted with its messages.
// - team: one per team, created on first need (listing, or GET /api/chat/team/[teamId]).
// - Unread = messages from others created after the reader's lastReadAt (ConversationRead). Sending marks
//   your own read; being added to a group starts you with its history read; a team conversation with no
//   marker counts from when you joined the team.
// People always leave here as PublicUser.

export const CONVERSATION_NOT_FOUND: ErrorText = (m) => m.server.chat.conversationNotFound;
export const PERSON_NOT_FOUND: ErrorText = (m) => m.server.chat.personNotFound;
export const TEAM_NOT_FOUND: ErrorText = (m) => m.server.teams.notFound;

const PAGE_DEFAULT = 50;
const PAGE_MAX = 100;
/** dm: the other person; group / team: this many members (not you) for a stacked avatar */
const PREVIEW_PEOPLE = 3;
/** The list's last-message preview — a long message isn't sent whole for every row */
const PREVIEW_CHARS = 200;
const CLIENT_ID_MAX = 100;
/** Longer ids can't be ours (uuids) — refuse them before they reach a query */
const ID_MAX = 100;

type ConversationRow = Pick<
  IConversation,
  '_id' | 'type' | 'pairKey' | 'teamId' | 'name' | 'memberIds' | 'adminIds' | 'createdBy' | 'createdAt' | 'changedAt'
>;
type MessageRow = Pick<IMessage, '_id' | 'conversationId' | 'senderId' | 'text' | 'clientId' | 'createdAt'>;
/** The created task / note documents (serialized by the route exactly like POST /api/tasks / POST /api/notes) */
type ConvertedItem =
  | { task: Awaited<ReturnType<typeof createTask>> }
  | { note: Awaited<ReturnType<typeof createNote>> };

const iso = (date: Date | string) => new Date(date).toISOString();
const stamp = (date: Date | string | null | undefined) => (date ? iso(date) : '-');
const isIdLike = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= ID_MAX;

/** Someone whose account is gone still has messages in threads */
const deletedAccount = (id: string, t: Messages): PublicUser => ({
  id,
  name: t.server.people.deletedAccount,
  avatar: null,
  avatarColor: null,
  bio: null,
});

const personOf = (people: Map<string, Person>, id: string, t: Messages) => people.get(id)?.user ?? deletedAccount(id, t);

/** The team's name (getTeamsForUser already falls back to "<owner's first name>’s team"; this guards a blank one) */
const teamTitle = (team: Pick<TeamView, 'name' | 'owner'> | undefined, t: Messages): string =>
  team?.name?.trim() || defaultTeamName(team?.owner?.name, t);

// ---------------------------------------------------------------------------------------------------------
// Validation

/** The group name to store (trimmed, inner whitespace collapsed) or a 400 */
function checkGroupName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw httpError((m) => m.server.chat.groupNameMissing, 400);
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length > GROUP_NAME_MAX) throw httpError((m) => m.server.chat.groupNameTooLong(GROUP_NAME_MAX), 400);
  return name;
}

/** A list of ids from the browser: deduped; not a list / not strings / too long → 400 (unknown ids are checked later) */
function checkIdList(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
    throw httpError((m) => m.server.chat.notUserIdList(field), 400);
  }
  const ids = Array.from(new Set(value as string[]));
  if (ids.length > GROUP_MEMBERS_MAX) throw httpError((m) => m.server.chat.groupTooBig(GROUP_MEMBERS_MAX), 400);
  return ids;
}

/** The message text to store or a 400. Lengths are String.length, like the schema's maxlength and a textarea's maxLength. */
function checkText(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw httpError((m) => m.server.chat.messageEmpty, 400);
  if (text.length > MESSAGE_MAX) throw httpError((m) => m.server.chat.messageTooLong(MESSAGE_MAX), 400);
  return text;
}

function checkClientId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !value || value.length > CLIENT_ID_MAX) throw httpError((m) => m.server.chat.badClientId, 400);
  return value;
}

// ---------------------------------------------------------------------------------------------------------
// Who may talk to whom

/** dm rule: friends, or in a team together */
async function canMessage(userId: string, otherId: string): Promise<boolean> {
  const [friendship, teammates] = await Promise.all([getFriendStatus(userId, otherId), sharesTeam(userId, otherId)]);
  return friendship === 'friends' || teammates;
}

/** Everyone the user may put in a group: friends + teammates (existing accounts only), never the user */
async function connectionIds(userId: string): Promise<Set<string>> {
  const [friends, teams] = await Promise.all([listFriends(userId), getTeamsForUser(userId)]);
  const ids = new Set<string>(friends.friends.map((entry) => entry.user.id));
  for (const team of teams) for (const member of team.members) ids.add(member.user.id);
  ids.delete(userId);
  return ids;
}

// ---------------------------------------------------------------------------------------------------------
// Loading + access

const findConversation = (id: string) => Conversation.findById(id).lean<ConversationRow>().exec();

/** The conversation if the user is in it — otherwise the same 404 as a missing id */
async function requireMember(userId: string, conversationId: unknown): Promise<ConversationRow> {
  if (!isIdLike(conversationId)) throw httpError(CONVERSATION_NOT_FOUND, 404);
  const conv = await findConversation(conversationId);
  if (!conv) throw httpError(CONVERSATION_NOT_FOUND, 404);
  const member =
    conv.type === 'team' ? !!conv.teamId && (await isTeamMember(userId, conv.teamId)) : conv.memberIds.includes(userId);
  if (!member) throw httpError(CONVERSATION_NOT_FOUND, 404);
  return conv;
}

/** A team's conversation, created on first need. Same row for every caller (createdBy = the owner). */
async function ensureTeamConversation(teamId: string): Promise<ConversationRow> {
  // The unique teamId index must exist before two first visits race (Model.init() is cached after the first call)
  await Conversation.init();
  const now = new Date();
  try {
    const row = await Conversation.findOneAndUpdate(
      { type: 'team', teamId },
      {
        $setOnInsert: { _id: uuidv4(), createdBy: teamId, createdAt: now, changedAt: now, memberIds: [], adminIds: [] },
      },
      { upsert: true, returnDocument: 'after' }
    )
      .lean<ConversationRow>()
      .exec();
    if (row) return row;
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
  }
  // Another request created it a moment ago
  const row = await Conversation.findOne({ type: 'team', teamId }).lean<ConversationRow>().exec();
  if (!row) throw httpError((m) => m.server.chat.teamConversationFailed, 500);
  return row;
}

/** Moves the user's read marker forward to `at` (never back) */
async function markRead(userId: string, conversationId: string, at: Date) {
  const filter = { userId, conversationId };
  try {
    await ConversationRead.updateOne(
      filter,
      { $max: { lastReadAt: at }, $setOnInsert: { _id: uuidv4() } },
      { upsert: true }
    );
  } catch (error) {
    // Two marks at once both tried to insert — the row exists now
    if (!isDuplicateKey(error)) throw error;
    await ConversationRead.updateOne(filter, { $max: { lastReadAt: at } });
  }
}

// ---------------------------------------------------------------------------------------------------------
// Counting

interface UnreadEntry {
  id: string;
  /** Unread = messages from others after this; null = every message from others */
  since: Date | null;
}

/** Unread messages per conversation, in one query (conversations with none are missing from the map) */
async function unreadCounts(userId: string, entries: UnreadEntry[]): Promise<Map<string, number>> {
  if (entries.length === 0) return new Map();
  const rows = await Message.aggregate<{ _id: string; n: number }>([
    {
      $match: {
        senderId: { $ne: userId },
        $or: entries.map((entry) =>
          entry.since ? { conversationId: entry.id, createdAt: { $gt: entry.since } } : { conversationId: entry.id }
        ),
      },
    },
    { $group: { _id: '$conversationId', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.n]));
}

/** The newest message of each conversation, in one query (walks the {conversationId, createdAt, _id} index backwards) */
async function lastMessages(ids: string[]): Promise<Map<string, MessageRow>> {
  if (ids.length === 0) return new Map();
  const rows = await Message.aggregate<{ _id: string; doc: MessageRow }>([
    { $match: { conversationId: { $in: ids } } },
    { $sort: { conversationId: -1, createdAt: -1, _id: -1 } },
    { $group: { _id: '$conversationId', doc: { $first: '$$ROOT' } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.doc]));
}

/**
 * Where unread starts for each conversation: the user's read marker; for a team conversation without one,
 * when the user joined the team; otherwise null (everything from others is unread).
 */
function unreadEntries(
  convs: ConversationRow[],
  reads: Array<{ conversationId: string; lastReadAt: Date }>,
  teamJoinedAt: Map<string, Date | string | null | undefined>
): UnreadEntry[] {
  const marker = new Map(reads.map((row) => [row.conversationId, row.lastReadAt]));
  return convs.map((conv) => {
    const read = marker.get(conv._id);
    const joined = conv.type === 'team' && conv.teamId ? teamJoinedAt.get(conv.teamId) : null;
    // A team conversation counts from the later of your read marker and when you (re)joined the team —
    // leaving and coming back must not turn everything said meanwhile into "unread"
    const times = [read, joined].filter(Boolean).map((date) => new Date(date as Date | string).getTime());
    return { id: conv._id, since: times.length ? new Date(Math.max(...times)) : null };
  });
}

const readsOf = (userId: string, ids: string[]) =>
  ConversationRead.find({ userId, conversationId: { $in: ids } })
    .select('conversationId lastReadAt')
    .lean<Array<{ conversationId: string; lastReadAt: Date }>>()
    .exec();

// ---------------------------------------------------------------------------------------------------------
// Shapes

function previewText(text: string): string {
  const chars = Array.from(text); // code points: never cuts an emoji / surrogate pair in half
  return chars.length > PREVIEW_CHARS ? `${chars.slice(0, PREVIEW_CHARS).join('').trimEnd()}…` : text;
}

const otherMember = (conv: ConversationRow, userId: string) =>
  conv.memberIds.find((id) => id !== userId) ?? conv.memberIds[0] ?? '';

/** The summaries of these conversations (any order) — 4 queries whatever their number */
async function summarize(
  userId: string,
  convs: ConversationRow[],
  teams: Map<string, TeamView>,
  t: Messages
): Promise<ConversationSummary[]> {
  if (convs.length === 0) return [];
  const ids = convs.map((conv) => conv._id);
  const teamJoinedAt = new Map<string, string | null>();
  for (const [teamId, team] of teams) {
    teamJoinedAt.set(teamId, team.members.find((member) => member.user.id === userId)?.joinedAt ?? null);
  }

  const [reads, last] = await Promise.all([readsOf(userId, ids), lastMessages(ids)]);

  const wanted = new Set<string>();
  for (const conv of convs) {
    if (conv.type === 'dm') wanted.add(otherMember(conv, userId));
    if (conv.type === 'group') {
      for (const id of conv.memberIds.filter((m) => m !== userId).slice(0, PREVIEW_PEOPLE)) wanted.add(id);
    }
  }
  for (const message of last.values()) wanted.add(message.senderId);

  const [unread, people] = await Promise.all([
    unreadCounts(userId, unreadEntries(convs, reads, teamJoinedAt)),
    loadPeople(wanted),
  ]);

  return convs.map((conv): ConversationSummary => {
    const message = last.get(conv._id);
    let title: string;
    let preview: PublicUser[];
    let memberCount: number;
    if (conv.type === 'dm') {
      const other = personOf(people, otherMember(conv, userId), t);
      title = other.name;
      preview = [other];
      memberCount = 2;
    } else if (conv.type === 'group') {
      title = conv.name?.trim() || t.server.chat.groupFallback;
      preview = conv.memberIds
        .filter((id) => id !== userId)
        .slice(0, PREVIEW_PEOPLE)
        .map((id) => people.get(id)?.user)
        .filter((user): user is PublicUser => !!user);
      memberCount = conv.memberIds.length;
    } else {
      const team = conv.teamId ? teams.get(conv.teamId) : undefined;
      title = teamTitle(team, t);
      preview = (team?.members ?? [])
        .filter((member) => member.user.id !== userId)
        .slice(0, PREVIEW_PEOPLE)
        .map((member) => member.user);
      memberCount = team?.members.length ?? 0;
    }
    return {
      id: conv._id,
      type: conv.type,
      title,
      people: preview,
      memberCount,
      teamId: conv.type === 'team' ? conv.teamId ?? null : null,
      lastMessage: message
        ? {
            text: previewText(message.text),
            senderId: message.senderId,
            senderName: personOf(people, message.senderId, t).name,
            createdAt: iso(message.createdAt),
          }
        : null,
      unreadCount: unread.get(conv._id) ?? 0,
      canManage: conv.type === 'group' && conv.adminIds.includes(userId),
      activityAt: iso(message?.createdAt ?? conv.createdAt),
    };
  });
}

/** Newest activity first; ties by id so the order never flickers between two loads */
const byActivity = (a: ConversationSummary, b: ConversationSummary) =>
  b.activityAt.localeCompare(a.activityAt) || a.id.localeCompare(b.id);

function toMessageView(row: MessageRow, people: Map<string, Person>, viewerId: string, t: Messages): ChatMessageView {
  return {
    id: row._id,
    conversationId: row.conversationId,
    sender: personOf(people, row.senderId, t),
    text: row.text,
    createdAt: iso(row.createdAt),
    // Only the sender's own client needs it (to swap its optimistic copy for the real one)
    clientId: row.senderId === viewerId ? row.clientId ?? null : null,
  };
}

const teamMap = (teams: TeamView[]) => new Map(teams.map((team) => [team.workspaceId, team]));

// ---------------------------------------------------------------------------------------------------------
// Conversations

/**
 * GET /api/chat/conversations — my DMs + groups + the conversation of each of my teams (created on the fly
 * for teams with someone besides me). A team I'm alone in is listed only while its conversation holds
 * something unread for me (a teammate wrote, then left before I read it) — every user owns a team, so
 * otherwise everyone would see "<Name>’s team" with nobody in it. Hidden or not, it stays reachable:
 * GET /api/chat/team/[teamId] (/chat?team=) and GET /api/chat/conversations/[id] answer it as before, and
 * the unread badge (getUnread) counts exactly what this list shows (a hidden one has 0 unread).
 */
export async function listConversations(userId: string, t: Messages = MESSAGES.en): Promise<ConversationSummary[]> {
  const allTeams = await getTeamsForUser(userId, undefined, t);
  const teams = teamMap(allTeams);
  const solo = new Set(
    allTeams.filter((team) => !team.members.some((member) => member.user.id !== userId)).map((team) => team.workspaceId)
  );
  const teamIds = Array.from(teams.keys());

  const convs = await Conversation.find({
    $or: [{ type: { $in: ['dm', 'group'] }, memberIds: userId }, { type: 'team', teamId: { $in: teamIds } }],
  })
    .lean<ConversationRow[]>()
    .exec();

  // Only shared teams get their conversation created here — a solo team's would only ever be hidden
  const haveTeam = new Set(convs.filter((conv) => conv.type === 'team').map((conv) => conv.teamId));
  const missing = teamIds.filter((teamId) => !haveTeam.has(teamId) && !solo.has(teamId));
  if (missing.length) convs.push(...(await Promise.all(missing.map(ensureTeamConversation))));

  return (await summarize(userId, convs, teams, t))
    .filter((conv) => !(conv.type === 'team' && conv.teamId && solo.has(conv.teamId) && conv.unreadCount === 0))
    .sort(byActivity);
}

/** GET /api/chat/conversations/[id] */
export async function getConversation(
  userId: string,
  conversationId: unknown,
  t: Messages = MESSAGES.en
): Promise<ConversationDetailResponse> {
  const conv = await requireMember(userId, conversationId);

  if (conv.type === 'team') {
    const teams = conv.teamId ? await getTeamsForUser(userId, conv.teamId, t) : [];
    if (teams.length === 0) throw httpError(CONVERSATION_NOT_FOUND, 404); // left the team a moment ago
    const [conversation] = await summarize(userId, [conv], teamMap(teams), t);
    return { conversation, members: teams[0].members.map((member) => member.user), adminIds: [] };
  }

  const [[conversation], people] = await Promise.all([summarize(userId, [conv], new Map(), t), loadPeople(conv.memberIds)]);
  return {
    conversation,
    // Join order; deleted accounts drop out of the member list (their messages keep a placeholder sender)
    members: conv.memberIds.map((id) => people.get(id)?.user).filter((user): user is PublicUser => !!user),
    adminIds: conv.type === 'group' ? conv.adminIds : [],
  };
}

/**
 * POST /api/chat/conversations { type: 'dm', userId } — the DM with this person; created only for friends /
 * teammates. Anyone else (or an id that doesn't exist) → 404 "Person not found". An existing DM is returned
 * whatever the friendship is now (its history stays readable).
 */
export async function openDm(
  userId: string,
  otherId: unknown,
  t: Messages = MESSAGES.en
): Promise<{ conversation: ConversationSummary; created: boolean }> {
  if (!isUserId(otherId)) throw httpError(PERSON_NOT_FOUND, 404);
  if (otherId === userId) throw httpError((m) => m.server.chat.dmWithYourself, 400);

  const pairKey = dmPairKey(userId, otherId);
  let conv = await Conversation.findOne({ type: 'dm', pairKey }).lean<ConversationRow>().exec();
  let created = false;

  if (!conv) {
    const [people, allowed] = await Promise.all([loadPeople([otherId]), canMessage(userId, otherId)]);
    if (!people.has(otherId) || !allowed) throw httpError(PERSON_NOT_FOUND, 404);
    // The unique pairKey index must exist before two first messages race
    await Conversation.init();
    try {
      const doc = await Conversation.create({ type: 'dm', pairKey, memberIds: [userId, otherId], createdBy: userId });
      conv = doc.toObject() as ConversationRow;
      created = true;
    } catch (error) {
      // Both opened the DM at the same moment: the other request created it
      if (!isDuplicateKey(error)) throw error;
      conv = await Conversation.findOne({ type: 'dm', pairKey }).lean<ConversationRow>().exec();
      if (!conv) throw error;
    }
  }

  const [conversation] = await summarize(userId, [conv], new Map(), t);
  return { conversation, created };
}

/** POST /api/chat/conversations { type: 'group', name, memberIds } — the creator is its admin */
export async function createGroup(
  userId: string,
  rawName: unknown,
  rawMemberIds: unknown,
  t: Messages = MESSAGES.en
): Promise<ConversationSummary> {
  const name = checkGroupName(rawName);
  const memberIds = checkIdList(rawMemberIds ?? [], 'memberIds').filter((id) => id !== userId);
  if (memberIds.length === 0) throw httpError((m) => m.server.chat.groupNeedsPeople, 400);
  if (memberIds.length + 1 > GROUP_MEMBERS_MAX) throw httpError((m) => m.server.chat.groupTooBig(GROUP_MEMBERS_MAX), 400);

  const allowed = await connectionIds(userId);
  // Strangers and ids that don't exist look the same
  if (memberIds.some((id) => !allowed.has(id))) throw httpError(PERSON_NOT_FOUND, 404);

  const doc = await Conversation.create({
    type: 'group',
    name,
    memberIds: [userId, ...memberIds],
    adminIds: [userId],
    createdBy: userId,
  });
  const [conversation] = await summarize(userId, [doc.toObject() as ConversationRow], new Map(), t);
  return conversation;
}

/** A guarded write found nothing: the group is gone / I'm out (404) or I'm no longer an admin (403) */
async function lostAdminError(userId: string, conversationId: string) {
  const conv = await findConversation(conversationId);
  return conv && conv.memberIds.includes(userId)
    ? httpError((m) => m.server.chat.groupAdminsOnly, 403)
    : httpError(CONVERSATION_NOT_FOUND, 404);
}

/** PATCH /api/chat/conversations/[id] { name?, addMemberIds?, removeMemberIds? } — group admins only */
export async function updateGroup(
  userId: string,
  conversationId: unknown,
  body: { name?: unknown; addMemberIds?: unknown; removeMemberIds?: unknown },
  t: Messages = MESSAGES.en
): Promise<ConversationDetailResponse> {
  const conv = await requireMember(userId, conversationId);
  if (conv.type !== 'group') throw httpError((m) => m.server.chat.onlyGroupsChange, 400);
  if (!conv.adminIds.includes(userId)) throw httpError((m) => m.server.chat.groupAdminsOnly, 403);

  const name = body.name === undefined ? undefined : checkGroupName(body.name);
  const add = body.addMemberIds === undefined ? [] : checkIdList(body.addMemberIds, 'addMemberIds');
  const remove = body.removeMemberIds === undefined ? [] : checkIdList(body.removeMemberIds, 'removeMemberIds');
  if (name === undefined && add.length === 0 && remove.length === 0) throw httpError((m) => m.server.nothingToChange, 400);
  // Leaving has its own rules (admin handover, deleting an empty group) — one path for them
  if (remove.includes(userId)) throw httpError((m) => m.server.chat.leaveInstead, 400);
  if (add.some((id) => remove.includes(id))) throw httpError((m) => m.server.chat.addAndRemove, 400);

  const removing = remove.filter((id) => conv.memberIds.includes(id));
  const adding = add.filter((id) => id !== userId && !conv.memberIds.includes(id));
  if (adding.length) {
    // Only people the admin making the change knows (friends / teammates) — same rule as creating
    const allowed = await connectionIds(userId);
    if (adding.some((id) => !allowed.has(id))) throw httpError(PERSON_NOT_FOUND, 404);
    if (conv.memberIds.length - removing.length + adding.length > GROUP_MEMBERS_MAX) {
      throw httpError((m) => m.server.chat.groupTooBig(GROUP_MEMBERS_MAX), 400);
    }
  }

  const id = conv._id;
  const now = new Date();
  // Every write re-checks "still a group I administer", so a concurrent demotion / removal can't be overtaken
  const guard = { _id: id, type: 'group' as const, adminIds: userId };

  // $pull and $addToSet on the same array can't share one update → removals (and the rename) first
  if (name !== undefined || removing.length) {
    const result = await Conversation.updateOne(guard, {
      $set: { changedAt: now, ...(name !== undefined ? { name } : {}) },
      ...(removing.length ? { $pull: { memberIds: { $in: removing }, adminIds: { $in: removing } } } : {}),
    });
    if (result.matchedCount === 0) throw await lostAdminError(userId, id);
    if (removing.length) await ConversationRead.deleteMany({ conversationId: id, userId: { $in: removing } });
  }

  if (adding.length) {
    const result = await Conversation.updateOne(guard, {
      $addToSet: { memberIds: { $each: adding } },
      $set: { changedAt: now },
    });
    if (result.matchedCount === 0) throw await lostAdminError(userId, id);
    // The newcomers can scroll back through the history, but it doesn't count as unread for them
    await ConversationRead.bulkWrite(
      adding.map((memberId) => ({
        updateOne: {
          filter: { userId: memberId, conversationId: id },
          update: { $max: { lastReadAt: now }, $setOnInsert: { _id: uuidv4() } },
          upsert: true,
        },
      }))
    );
  }

  return getConversation(userId, id, t);
}

/**
 * POST /api/chat/conversations/[id]/leave — groups only. The last admin leaving hands the group to the
 * longest-standing member (first in memberIds = join order); the last member leaving deletes it with its
 * messages and read markers.
 */
export async function leaveGroup(userId: string, conversationId: unknown): Promise<{ left: true }> {
  const conv = await requireMember(userId, conversationId);
  if (conv.type !== 'group') throw httpError((m) => m.server.chat.onlyGroupsLeave, 400);

  const id = conv._id;
  const after = await Conversation.findOneAndUpdate(
    { _id: id, type: 'group', memberIds: userId },
    { $pull: { memberIds: userId, adminIds: userId }, $set: { changedAt: new Date() } },
    { returnDocument: 'after' }
  )
    .lean<ConversationRow>()
    .exec();
  if (!after) throw httpError(CONVERSATION_NOT_FOUND, 404); // left in another tab a moment ago
  await ConversationRead.deleteOne({ userId, conversationId: id });

  if (after.memberIds.length === 0) {
    // Only delete while it's still empty (nobody can add — no admin is left — but stay exact)
    const gone = await Conversation.deleteOne({ _id: id, memberIds: { $size: 0 } });
    if (gone.deletedCount) {
      await Promise.all([Message.deleteMany({ conversationId: id }), ConversationRead.deleteMany({ conversationId: id })]);
    }
  } else if (after.adminIds.length === 0) {
    // One atomic write: if two people leave at once, the new admin is whoever is first *now* — never someone
    // who just left, and never two promotions
    await Conversation.updateOne(
      { _id: id, adminIds: { $size: 0 } },
      [{ $set: { adminIds: { $slice: ['$memberIds', 1] } } }],
      { updatePipeline: true }
    );
  }
  return { left: true };
}

/** GET /api/chat/team/[teamId] — the team's conversation (created on first need); not in the team → 404 */
export async function getTeamConversation(
  userId: string,
  teamId: unknown,
  t: Messages = MESSAGES.en
): Promise<ConversationSummary> {
  if (!isIdLike(teamId)) throw httpError(TEAM_NOT_FOUND, 404);
  const teams = await getTeamsForUser(userId, teamId, t);
  if (teams.length === 0) throw httpError(TEAM_NOT_FOUND, 404);
  const conv =
    (await Conversation.findOne({ type: 'team', teamId }).lean<ConversationRow>().exec()) ??
    (await ensureTeamConversation(teamId));
  const [conversation] = await summarize(userId, [conv], teamMap(teams), t);
  return conversation;
}

// ---------------------------------------------------------------------------------------------------------
// Messages

/**
 * GET …/messages — always oldest first.
 * - no cursor: the newest `limit`; hasMore = older ones exist
 * - before=<id>: the `limit` just before that message; hasMore = even older ones exist
 * - after=<id>: the `limit` just after it (the open thread's poll); hasMore = more newer ones wait beyond the limit
 * Order is (createdAt, _id); a cursor that isn't a message of this conversation → 400.
 */
export async function listMessages(
  userId: string,
  conversationId: unknown,
  query: { after?: string | null; before?: string | null; limit?: string | null },
  t: Messages = MESSAGES.en
): Promise<MessagesResponse> {
  const conv = await requireMember(userId, conversationId);
  const { after, before } = query;
  if (after && before) throw httpError((m) => m.server.chat.afterAndBefore, 400);

  const parsed = Number.parseInt(query.limit ?? '', 10);
  const limit = Number.isNaN(parsed) ? PAGE_DEFAULT : Math.min(Math.max(parsed, 1), PAGE_MAX);

  const cursorId = after || before;
  let filter: Record<string, unknown> = { conversationId: conv._id };
  if (cursorId) {
    const cursor = isIdLike(cursorId)
      ? await Message.findOne({ _id: cursorId, conversationId: conv._id }).select('createdAt').lean<MessageRow>().exec()
      : null;
    if (!cursor) throw httpError((m) => m.server.chat.unknownCursor, 400);
    const op = after ? '$gt' : '$lt';
    filter = {
      conversationId: conv._id,
      $or: [{ createdAt: { [op]: cursor.createdAt } }, { createdAt: cursor.createdAt, _id: { [op]: cursor._id } }],
    };
  }

  const direction = after ? 1 : -1;
  const rows = await Message.find(filter)
    .sort({ createdAt: direction, _id: direction })
    .limit(limit + 1)
    .lean<MessageRow[]>()
    .exec();
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  if (!after) page.reverse();

  const people = await loadPeople(page.map((row) => row.senderId));
  return { messages: page.map((row) => toMessageView(row, people, userId, t)), hasMore };
}

/**
 * POST …/messages { text, clientId? } — a retry with a clientId already used by this sender here returns
 * the first message (created: false) instead of a second copy. Sending marks the conversation read for you.
 */
export async function sendMessage(
  userId: string,
  conversationId: unknown,
  body: { text?: unknown; clientId?: unknown },
  t: Messages = MESSAGES.en
): Promise<{ message: ChatMessageView; created: boolean }> {
  const conv = await requireMember(userId, conversationId);
  const text = checkText(body.text);
  const clientId = checkClientId(body.clientId);

  const replay = async () => {
    const row = clientId
      ? await Message.findOne({ conversationId: conv._id, senderId: userId, clientId }).lean<MessageRow>().exec()
      : null;
    return row ? { message: toMessageView(row, await loadPeople([userId]), userId, t), created: false } : null;
  };
  const earlier = await replay();
  if (earlier) return earlier;

  if (conv.type === 'dm') {
    const otherId = otherMember(conv, userId);
    if (!otherId || otherId === userId || !(await canMessage(userId, otherId))) {
      const other = otherId ? (await loadPeople([otherId])).get(otherId)?.user : undefined;
      throw httpError((m) => m.server.chat.cantMessage(other?.name), 403);
    }
  }

  let row: MessageRow;
  try {
    const doc = await Message.create({ conversationId: conv._id, senderId: userId, text, ...(clientId ? { clientId } : {}) });
    row = doc.toObject() as MessageRow;
  } catch (error) {
    // The same retry arrived twice at once — the other copy won
    if (clientId && isDuplicateKey(error)) {
      const winner = await replay();
      if (winner) return winner;
    }
    throw error;
  }

  await markRead(userId, conv._id, row.createdAt);
  return { message: toMessageView(row, await loadPeople([userId]), userId, t), created: true };
}

/** POST …/read — everything up to now is read; answers what's still unread (normally 0) */
export async function markConversationRead(userId: string, conversationId: unknown): Promise<{ unreadCount: number }> {
  const conv = await requireMember(userId, conversationId);
  await markRead(userId, conv._id, new Date());
  const [read] = await readsOf(userId, [conv._id]);
  const counts = await unreadCounts(userId, [{ id: conv._id, since: read ? new Date(read.lastReadAt) : null }]);
  return { unreadCount: counts.get(conv._id) ?? 0 };
}

// ---------------------------------------------------------------------------------------------------------
// Message → task / note

export const MESSAGE_NOT_FOUND: ErrorText = (m) => m.server.chat.messageNotFound;

/** The IANA zone the browser sent, if Intl knows it; otherwise UTC (the date line is cosmetic — never a 400) */
function zoneOrUtc(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 64) return 'UTC';
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

/** Title + body of an item made from a message (rules in types/chat.ts ConvertMessageRequest) */
export function convertedText(
  text: string,
  senderName: string,
  createdAt: Date,
  timeZone = 'UTC',
  t: Messages = MESSAGES.en
) {
  const firstLine = text.split(/\r?\n/)[0].trim();
  const chars = Array.from(firstLine); // code points: an emoji at the cut isn't split in half
  const title = !firstLine
    ? t.server.chat.convertedTitle(senderName)
    : chars.length > CONVERTED_TITLE_MAX
      ? `${chars.slice(0, CONVERTED_TITLE_MAX - 1).join('').trimEnd()}…`
      : firstLine;
  const date = createdAt.toLocaleDateString(t.server.dateLocale, { month: 'short', day: 'numeric', year: 'numeric', timeZone });
  return { title, body: `${text}\n\n${t.server.chat.convertedFrom(senderName, date)}` };
}

/**
 * POST /api/chat/messages/[messageId]/convert — a PERSONAL task / note of the caller, made from a message of a
 * conversation they're in (otherwise, or for an unknown id: 404 "Message not found"). Goes through the task /
 * note data services, so the schema hooks (completedAt…) and defaults apply exactly as for POST /api/tasks.
 * Converting the same message twice makes two items.
 */
export async function convertMessage(
  userId: string,
  messageId: unknown,
  body: { to?: unknown; tz?: unknown },
  t: Messages = MESSAGES.en
): Promise<ConvertedItem> {
  if (body.to !== 'task' && body.to !== 'note') throw httpError((m) => m.server.chat.convertTarget, 400);
  if (!isIdLike(messageId)) throw httpError(MESSAGE_NOT_FOUND, 404);

  const message = await Message.findById(messageId).lean<MessageRow>().exec();
  // Legacy stub documents have no conversationId → not found, like any message you can't read
  if (!message?.conversationId) throw httpError(MESSAGE_NOT_FOUND, 404);
  try {
    await requireMember(userId, message.conversationId);
  } catch (error) {
    // Not in that conversation → the same answer as a missing message; a database failure stays a 500
    if (error instanceof Error && 'status' in error && error.status === 404) throw httpError(MESSAGE_NOT_FOUND, 404);
    throw error;
  }

  const sender = personOf(await loadPeople([message.senderId]), message.senderId, t);
  const { title, body: text } = convertedText(message.text, sender.name, new Date(message.createdAt), zoneOrUtc(body.tz), t);

  if (body.to === 'task') {
    // Typed as createTask's input plus linkedMessageId (a Task schema field the input type doesn't list):
    // createTask passes the remaining fields through to `new Task`, so it's stored.
    const input: Parameters<typeof createTask>[0] & Pick<ITask, 'linkedMessageId'> = {
      task: title,
      description: text,
      userId,
      linkedMessageId: message._id,
    };
    return { task: await createTask(input) };
  }
  const input: Parameters<typeof createNote>[0] & Pick<INote, 'linkedMessageId'> = {
    title,
    content: text,
    userId,
    linkedMessageId: message._id,
  };
  return { note: await createNote(input) };
}

// ---------------------------------------------------------------------------------------------------------
// Totals: the Chat badge, the pulse, search

interface MyConversations {
  /** Existing conversations I'm in (team conversations not created yet are simply absent — they hold nothing) */
  convs: ConversationRow[];
  entries: UnreadEntry[];
  /** Number of my teams = number of team conversations I have, created or not */
  teamCount: number;
}

/** The existing conversations I'm in + when I joined each of my teams — no people, no team views, 2 queries */
async function findMyConversations(userId: string) {
  // TeamMember read directly (not getTeamsForUser): only my rows + joinedAt are needed, for a 5 s poll
  const memberships = await TeamMember.find({ userId }).select('workspaceId joinedAt').lean();
  const joinedAt = new Map<string, Date | null>(memberships.map((row) => [row.workspaceId, row.joinedAt ?? null]));

  const convs = await Conversation.find({
    $or: [{ type: { $in: ['dm', 'group'] }, memberIds: userId }, { type: 'team', teamId: { $in: Array.from(joinedAt.keys()) } }],
  })
    .select('_id type teamId memberIds changedAt createdAt')
    .lean<ConversationRow[]>()
    .exec();
  return { convs, joinedAt };
}

/** findMyConversations + where unread starts in each — 3 queries */
async function myConversations(userId: string): Promise<MyConversations> {
  const { convs, joinedAt } = await findMyConversations(userId);
  const reads = await readsOf(
    userId,
    convs.map((conv) => conv._id)
  );
  return { convs, entries: unreadEntries(convs, reads, joinedAt), teamCount: joinedAt.size };
}

/**
 * GET /api/chat/unread — the sidebar / bottom-nav Chat badge. Matches the list: a solo team's conversation
 * is listed exactly when it has unread messages, so counting every conversation counts what the list shows.
 */
export async function getUnread(userId: string): Promise<UnreadResponse> {
  const { entries } = await myConversations(userId);
  const counts = await unreadCounts(userId, entries);
  let messages = 0;
  for (const n of counts.values()) messages += n;
  return { conversations: counts.size, messages };
}

/**
 * The chat part of the pulse (pulseService adds it as a source): my conversation count (DMs + groups, plus one
 * per team whether its conversation exists yet or not — so creating it lazily doesn't move the hash), the
 * newest message across them, my total unread, and the newest rename / membership change of my DMs + groups.
 * Same data → same string; no clock value goes in. A message, a read (here or in another tab), a rename,
 * an add / remove / leave all change it.
 */
export async function chatPulsePart(userId: string): Promise<string> {
  const { convs, entries, teamCount } = await myConversations(userId);
  const ids = convs.map((conv) => conv._id);
  const [last, unread] = await Promise.all([lastMessages(ids), unreadCounts(userId, entries)]);

  let newest = 0;
  for (const message of last.values()) newest = Math.max(newest, new Date(message.createdAt).getTime());
  let unreadTotal = 0;
  for (const n of unread.values()) unreadTotal += n;
  const own = convs.filter((conv) => conv.type !== 'team');
  const changed = own.reduce((max, conv) => Math.max(max, conv.changedAt ? new Date(conv.changedAt).getTime() : 0), 0);

  return `n:${own.length}+${teamCount}/m:${stamp(newest ? new Date(newest) : null)}/u:${unreadTotal}/c:${stamp(
    changed ? new Date(changed) : null
  )}`;
}

/** Ids of every existing conversation the user is in (search's message bucket) */
export async function conversationIdsOf(userId: string): Promise<string[]> {
  return (await findMyConversations(userId)).convs.map((conv) => conv._id);
}
