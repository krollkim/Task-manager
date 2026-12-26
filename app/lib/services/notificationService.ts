import Notification, { type NotificationType as StoredNotificationType } from '@/models/mongoDB/Notification';
import Friendship, { friendshipPairKey } from '@/models/mongoDB/Friendship';
import { loadPeople, toIso } from '@/lib/services/peopleService';
import { isTeamRole } from '@/types/team';
// The API's list of types (wave 2 adds task_assigned / team_role_changed). The model's enum must hold the
// same values, or Mongoose refuses the new ones at create time (notifySafely logs it).
import type { NotificationType, NotificationView, NotificationsResponse } from '@/types/social';

export const NOTIFICATION_LIST_LIMIT = 30;

/** A new notification for `recipient` about something `actorId` did (never one about yourself) */
export async function notify(
  recipient: string,
  type: NotificationType,
  actorId: string,
  data?: Record<string, unknown>
) {
  if (!recipient || recipient === actorId) return null;
  // Cast: the model's enum type lags the API's list until NOTIFICATION_TYPES gains the wave 2 types (asked
  // of the lead); once it has them this cast changes nothing
  return Notification.create({ recipient, type: type as StoredNotificationType, actorId, data });
}

// projectId (Stage 4): a task_assigned item for a project task links to its ticket on the project page
// teamOwnerName: only for a team nobody named (lib/services/teamService.teamNotificationData) — the bell builds
// the team's name from it in the reader's language
const DATA_TEXT_KEYS = ['workspaceId', 'teamName', 'teamOwnerName', 'taskId', 'taskTitle', 'projectId'] as const;
type ViewData = NonNullable<NotificationView['data']>;

/**
 * The stored data → what the bell may show: only the known keys, only strings (a role only if it's a real
 * one). The row is written by the server, but this is the line between the database and a browser.
 */
function viewData(data: unknown): NotificationView['data'] | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const source = data as Record<string, unknown>;
  const view: ViewData = {};
  for (const key of DATA_TEXT_KEYS) {
    if (typeof source[key] === 'string' && source[key]) view[key] = source[key] as string;
  }
  if (isTeamRole(source.role)) view.role = source.role;
  return Object.keys(view).length ? view : undefined;
}

/**
 * Same as notify, but a failure is only logged: the action that triggered it (a join, a friend request)
 * already happened and must not answer with an error because the bell couldn't be told.
 */
export async function notifySafely(...args: Parameters<typeof notify>) {
  try {
    await notify(...args);
  } catch (error) {
    console.error('Notification failed:', error);
  }
}

/** The bell: newest first, each with its actor's public profile, plus the unread count */
export async function listNotifications(
  userId: string,
  limit = NOTIFICATION_LIST_LIMIT
): Promise<NotificationsResponse> {
  const [rows, unreadCount] = await Promise.all([
    Notification.find({ recipient: userId }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
    // readAt: null matches both "null" and "missing"
    Notification.countDocuments({ recipient: userId, readAt: null }),
  ]);

  const people = await loadPeople(rows.map((row) => row.actorId));

  // A friend request notification shows Accept / Decline only while that request still waits for me
  const requestActors = rows.filter((row) => row.type === 'friend_request').map((row) => row.actorId);
  const friendships = requestActors.length
    ? await Friendship.find({ pairKey: { $in: requestActors.map((id) => friendshipPairKey(userId, id)) } })
        .select('requester recipient status')
        .lean()
    : [];
  const requestState = (actorId: string): NotificationView['request'] => {
    const row = friendships.find((f) => f.requester === actorId || f.recipient === actorId);
    if (row?.status === 'accepted') return 'accepted';
    if (row?.status === 'pending' && row.requester === actorId) return 'pending';
    return 'closed';
  };

  const notifications: NotificationView[] = [];
  for (const row of rows) {
    // The actor's account is gone → nothing to show or link to
    const actor = people.get(row.actorId)?.user;
    if (!actor) continue;
    const data = viewData(row.data);
    notifications.push({
      id: row._id,
      type: row.type,
      actor,
      createdAt: toIso(row.createdAt) ?? new Date(0).toISOString(),
      readAt: toIso(row.readAt),
      ...(row.type === 'friend_request' ? { request: requestState(row.actorId) } : {}),
      ...(data ? { data } : {}),
    });
  }

  return { notifications, unreadCount };
}

/** Marks the given notifications (only the user's own) — or all of them — as read; returns how many changed */
export async function markNotificationsRead(userId: string, target: { ids: string[] } | 'all') {
  const filter =
    target === 'all'
      ? { recipient: userId, readAt: null }
      : { recipient: userId, readAt: null, _id: { $in: target.ids } };
  const result = await Notification.updateMany(filter, { $set: { readAt: new Date() } });
  return result.modifiedCount;
}

/** Marks the friend request notifications `actorId` sent to `recipient` as read (I answered them) */
export async function markFriendRequestNotificationsRead(recipient: string, actorId: string) {
  await Notification.updateMany(
    { recipient, actorId, type: 'friend_request', readAt: null },
    { $set: { readAt: new Date() } }
  );
}

/** A withdrawn request disappears from the recipient's bell (they never had to answer it) */
export async function deleteFriendRequestNotifications(recipient: string, actorId: string) {
  await Notification.deleteMany({ recipient, actorId, type: 'friend_request' });
}
