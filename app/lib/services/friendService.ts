import Friendship, { friendshipPairKey, type IFriendship } from '@/models/mongoDB/Friendship';
import { httpError, type ErrorText } from '@/lib/httpError';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { isDuplicateKey, isOnline, isUserId, loadPeople, toIso } from '@/lib/services/peopleService';
import {
  deleteFriendRequestNotifications,
  markFriendRequestNotificationsRead,
  notifySafely,
} from '@/lib/services/notificationService';
import { getSharedTeams, sharesTeam } from '@/lib/services/teamService';
import type { FriendEntry, FriendStatus, FriendsResponse, ProfileResponse } from '@/types/social';

// Friendships: one row per pair (unique pairKey), pending → accepted. Declining, cancelling and
// unfriending delete the row, so a new request is possible later.
//
// Who may see a profile: yourself, people you share a team with, friends, and anyone with a pending
// request either way. Everyone else gets the same 404 as a missing account — no answer reveals that an
// account exists.

export const PROFILE_NOT_FOUND: ErrorText = (m) => m.server.people.profileNotFound;

type FriendshipRow = Pick<IFriendship, 'requester' | 'recipient' | 'status'>;

/** A friendship row seen from `viewerId` */
export function statusFor(viewerId: string, row: FriendshipRow | null | undefined): FriendStatus {
  if (!row) return 'none';
  if (row.status === 'accepted') return 'friends';
  return row.requester === viewerId ? 'outgoing' : 'incoming';
}

const findPair = (a: string, b: string) =>
  Friendship.findOne({ pairKey: friendshipPairKey(a, b) }).select('requester recipient status').lean();

export async function getFriendStatus(viewerId: string, otherId: string): Promise<FriendStatus> {
  if (viewerId === otherId) return 'none';
  return statusFor(viewerId, await findPair(viewerId, otherId));
}

/** The visibility rule above (any friendship row, pending either way, counts) */
export async function canSeeProfile(viewerId: string, targetId: string) {
  if (viewerId === targetId) return true;
  if (await Friendship.exists({ pairKey: friendshipPairKey(viewerId, targetId) })) return true;
  return sharesTeam(viewerId, targetId);
}

/** GET /api/users/[id] — null = "Profile not found" (missing account and not-allowed look the same) */
export async function getProfile(
  viewerId: string,
  targetId: string,
  m: Messages = MESSAGES.en
): Promise<ProfileResponse | null> {
  if (!isUserId(targetId)) return null;
  const person = (await loadPeople([targetId])).get(targetId);
  if (!person) return null;

  const isSelf = viewerId === targetId;
  const row = isSelf ? null : await findPair(viewerId, targetId);
  if (!isSelf && !row && !(await sharesTeam(viewerId, targetId))) return null;

  return {
    user: person.user,
    isSelf,
    online: isOnline(person.lastSeenAt),
    memberSince: toIso(person.createdAt),
    friendship: statusFor(viewerId, row),
    sharedTeams: await getSharedTeams(viewerId, targetId, m),
  };
}

const acceptPending = (pairKey: string, recipient: string) =>
  Friendship.findOneAndUpdate(
    { pairKey, status: 'pending', recipient },
    { $set: { status: 'accepted', respondedAt: new Date() } },
    { returnDocument: 'after' }
  );

/**
 * Send a friend request. Only to someone whose profile you may see (in practice: a teammate). If they
 * already asked you, this accepts their request. Repeating a request / asking a friend is a no-op.
 */
export async function sendFriendRequest(userId: string, otherId: string): Promise<FriendStatus> {
  if (userId === otherId) throw httpError((m) => m.server.friends.addYourself, 400);
  if (!isUserId(otherId) || !(await loadPeople([otherId])).has(otherId)) throw httpError(PROFILE_NOT_FOUND, 404);

  const pairKey = friendshipPairKey(userId, otherId);
  const existing = await findPair(userId, otherId);
  if (existing) {
    const status = statusFor(userId, existing);
    return status === 'incoming' ? acceptFriendRequest(userId, otherId) : status;
  }

  if (!(await sharesTeam(userId, otherId))) throw httpError(PROFILE_NOT_FOUND, 404);

  try {
    await Friendship.create({ pairKey, requester: userId, recipient: otherId, status: 'pending' });
  } catch (error) {
    // Both asked at the same moment: the other request got the row first → this one accepts it
    if (!isDuplicateKey(error)) throw error;
    const status = statusFor(userId, await findPair(userId, otherId));
    return status === 'incoming' ? acceptFriendRequest(userId, otherId) : status;
  }

  // One request notification per pair in their bell, even after decline → ask again
  await deleteFriendRequestNotifications(otherId, userId).catch(() => undefined);
  await notifySafely(otherId, 'friend_request', userId);
  return 'outgoing';
}

/** Accept the request `otherId` sent me (accepting twice is a no-op) */
export async function acceptFriendRequest(userId: string, otherId: string): Promise<FriendStatus> {
  if (!isUserId(otherId)) throw httpError((m) => m.server.friends.requestNotFound, 404);
  const pairKey = friendshipPairKey(userId, otherId);

  const accepted = await acceptPending(pairKey, userId);
  if (!accepted) {
    const status = statusFor(userId, await findPair(userId, otherId));
    if (status === 'friends') return status;
    throw httpError((m) => m.server.friends.requestNotFound, 404);
  }

  await markFriendRequestNotificationsRead(userId, otherId).catch(() => undefined);
  await notifySafely(otherId, 'friend_accepted', userId);
  return 'friends';
}

export type RemovedFriendship = 'declined' | 'cancelled' | 'unfriended' | null;

/** Decline (their request), cancel (mine) or unfriend — whatever row exists between us; none → no-op */
export async function removeFriendship(
  userId: string,
  otherId: string
): Promise<{ removed: RemovedFriendship; friendship: FriendStatus }> {
  if (!isUserId(otherId) || userId === otherId) return { removed: null, friendship: 'none' };

  const row = await Friendship.findOneAndDelete({ pairKey: friendshipPairKey(userId, otherId) }).lean();
  if (!row) return { removed: null, friendship: 'none' };

  let removed: RemovedFriendship = 'unfriended';
  if (row.status === 'pending' && row.requester === userId) {
    removed = 'cancelled';
    // They never had to answer it — the request leaves their bell
    await deleteFriendRequestNotifications(otherId, userId).catch(() => undefined);
  } else if (row.status === 'pending') {
    removed = 'declined';
    await markFriendRequestNotificationsRead(userId, otherId).catch(() => undefined);
  }
  return { removed, friendship: 'none' };
}

/** Friends (by name) + requests waiting for me + requests I sent (newest first) */
export async function listFriends(userId: string): Promise<FriendsResponse> {
  const rows = await Friendship.find({ $or: [{ requester: userId }, { recipient: userId }] }).lean();
  const people = await loadPeople(rows.map((row) => (row.requester === userId ? row.recipient : row.requester)));

  const result: FriendsResponse = { friends: [], incoming: [], outgoing: [] };
  for (const row of rows) {
    const otherId = row.requester === userId ? row.recipient : row.requester;
    const person = people.get(otherId);
    if (!person) continue;
    const status = statusFor(userId, row);
    const entry: FriendEntry = {
      user: person.user,
      since: toIso(status === 'friends' ? row.respondedAt ?? row.createdAt : row.createdAt),
    };
    if (status === 'friends') result.friends.push(entry);
    else if (status === 'incoming') result.incoming.push(entry);
    else result.outgoing.push(entry);
  }

  result.friends.sort((a, b) => a.user.name.localeCompare(b.user.name));
  const newestFirst = (a: FriendEntry, b: FriendEntry) => (b.since ?? '').localeCompare(a.since ?? '');
  result.incoming.sort(newestFirst);
  result.outgoing.sort(newestFirst);
  return result;
}
