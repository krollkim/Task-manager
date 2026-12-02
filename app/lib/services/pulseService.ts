import { createHash } from 'node:crypto';
import Notification from '@/models/mongoDB/Notification';
import Friendship from '@/models/mongoDB/Friendship';
import TeamMember from '@/models/mongoDB/TeamMember';
import Task from '@/models/mongoDB/Task';
import User from '@/models/mongoDB/User';
import { ONLINE_WINDOW_MS, isUserId } from '@/lib/services/peopleService';

// The pulse (CLAUDE.md Stage 3, decision 1): a short hash of counts + newest timestamps of what the user
// may see. Open tabs poll it; only a changed hash makes them refetch. Same data → same string: no clock
// value and nothing random goes in (the presence part only *filters* by the clock — see below).
//
// To add a source (wave 2: messages): append one [label, reader] pair to SOURCES. Each reader returns a
// short string; labels keep two sources from ever producing the same text by accident.

type Reader = (userId: string, now: Date) => Promise<string>;

const stamp = (date: unknown) => (date ? new Date(date as string).toISOString() : '-');

/** The bell: count, unread count, newest createdAt, newest readAt (reading one changes the hash too) */
const notifications: Reader = async (userId) => {
  const [row] = await Notification.aggregate<{ count: number; unread: number; newest: Date; newestRead: Date }>([
    { $match: { recipient: userId } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        unread: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$readAt', null] }, null] }, 1, 0] } },
        newest: { $max: '$createdAt' },
        newestRead: { $max: '$readAt' },
      },
    },
  ]);
  return row ? `${row.count}/${row.unread}/${stamp(row.newest)}/${stamp(row.newestRead)}` : '0';
};

/** Friendships involving the user: count + newest change (a request, or an acceptance). Deletes change the count. */
const friendships: Reader = async (userId) => {
  const [row] = await Friendship.aggregate<{ count: number; created: Date; responded: Date }>([
    { $match: { $or: [{ requester: userId }, { recipient: userId }] } },
    { $group: { _id: null, count: { $sum: 1 }, created: { $max: '$createdAt' }, responded: { $max: '$respondedAt' } } },
  ]);
  if (!row) return '0';
  const newest = [row.created, row.responded].filter(Boolean).map((d) => new Date(d).getTime());
  return `${row.count}/${newest.length ? new Date(Math.max(...newest)).toISOString() : '-'}`;
};

/**
 * Membership of the user's teams: count + newest joinedAt, plus which teammates are online. Presence is
 * part of the pulse so the Team panel's green dots follow people coming and going; it changes only when
 * someone's online state flips (the clock only filters, the hash holds the set of ids — not a time).
 */
const teams: Reader = async (userId, now) => {
  const mine = (await TeamMember.find({ userId }).select('workspaceId').lean()).map((row) => row.workspaceId);
  if (mine.length === 0) return '0';

  const [row] = await TeamMember.aggregate<{ count: number; newest: Date; users: string[] }>([
    { $match: { workspaceId: { $in: mine } } },
    { $group: { _id: null, count: { $sum: 1 }, newest: { $max: '$joinedAt' }, users: { $addToSet: '$userId' } } },
  ]);
  if (!row) return '0';

  const teammates = row.users.filter((id) => id !== userId && isUserId(id));
  const online = teammates.length
    ? (
        await User.find({ _id: { $in: teammates }, lastSeenAt: { $gte: new Date(now.getTime() - ONLINE_WINDOW_MS) } })
          .select('_id')
          .lean()
      )
        .map((user) => String(user._id))
        .sort()
    : [];
  return `${mine.length}/${row.count}/${stamp(row.newest)}/online:${online.join(',')}`;
};

/**
 * Everyone whose name / photo / color / bio the user sees — themselves, their teammates and anyone they share
 * a friendship row with (pending or accepted): count + newest updatedAt. A profile edit, a photo upload or
 * removal bumps updatedAt; the presence write doesn't (timestamps: false). Accounts from before timestamps
 * have no updatedAt until their first edit.
 */
const people: Reader = async (userId) => {
  const workspaces = (await TeamMember.find({ userId }).select('workspaceId').lean()).map((row) => row.workspaceId);
  const [members, pairs] = await Promise.all([
    workspaces.length ? TeamMember.find({ workspaceId: { $in: workspaces } }).select('userId').lean() : [],
    Friendship.find({ $or: [{ requester: userId }, { recipient: userId }] }).select('requester recipient').lean(),
  ]);
  const ids = new Set<string>([userId]);
  for (const row of members) ids.add(row.userId);
  for (const row of pairs) {
    ids.add(row.requester);
    ids.add(row.recipient);
  }
  const rows = await User.find({ _id: { $in: Array.from(ids).filter(isUserId) } }).select('updatedAt').lean();
  const newest = rows.reduce((max, row) => Math.max(max, row.updatedAt ? new Date(row.updatedAt).getTime() : 0), 0);
  return `${rows.length}/${newest ? new Date(newest).toISOString() : '-'}`;
};

/**
 * The user's own tasks, for the Charts page. Tasks have no updatedAt, and a status change moves neither
 * the count nor the newest createdAt — so the hash also holds the status counts, the newest completedAt,
 * the open tasks per priority and the sum of the open tasks' due dates (a moved due date changes it).
 * A title-only edit doesn't change it: nothing on the Charts page shows titles.
 */
const tasks: Reader = async (userId) => {
  const open = { $ne: ['$status', 'done'] };
  const openWith = (priority: string) => ({ $sum: { $cond: [{ $and: [open, { $eq: ['$priority', priority] }] }, 1, 0] } });
  const [row] = await Task.aggregate<{
    count: number;
    inProgress: number;
    done: number;
    newest: Date;
    completed: Date;
    urgent: number;
    high: number;
    medium: number;
    low: number;
    dueSum: number;
  }>([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        inProgress: { $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] } },
        done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
        newest: { $max: '$createdAt' },
        completed: { $max: '$completedAt' },
        urgent: openWith('urgent'),
        high: openWith('high'),
        medium: openWith('medium'),
        low: openWith('low'),
        dueSum: {
          $sum: {
            $cond: [{ $and: [open, { $ne: [{ $ifNull: ['$dueDate', null] }, null] }] }, { $toLong: '$dueDate' }, 0],
          },
        },
      },
    },
  ]);
  if (!row) return '0';
  return [
    row.count,
    row.inProgress,
    row.done,
    stamp(row.newest),
    stamp(row.completed),
    `p:${row.urgent},${row.high},${row.medium},${row.low}`,
    `due:${row.dueSum}`,
  ].join('/');
};

const SOURCES: ReadonlyArray<readonly [string, Reader]> = [
  ['notifications', notifications],
  ['friendships', friendships],
  ['teams', teams],
  ['tasks', tasks],
  ['people', people],
];

/** The labelled values in their fixed order — what the hash is made of (exported for tests) */
export async function pulseParts(userId: string, now: Date = new Date()): Promise<string[]> {
  const values = await Promise.all(SOURCES.map(([, read]) => read(userId, now)));
  return [`user=${userId}`, ...SOURCES.map(([label], i) => `${label}=${values[i]}`)];
}

export const fingerprintOf = (parts: string[]) =>
  createHash('sha256').update(parts.join('\n')).digest('base64url').slice(0, 16);

export async function pulseFingerprint(userId: string, now: Date = new Date()) {
  return fingerprintOf(await pulseParts(userId, now));
}

/** lastSeenAt is written at most every 30 s per user (the online window is 60 s, the poll 5 s) */
export const LAST_SEEN_THROTTLE_MS = 30_000;

/**
 * Records that the user is around. Returns false when the account doesn't exist (a valid token of a
 * deleted user). timestamps: false — being online isn't a profile change, updatedAt stays put.
 */
export async function touchLastSeen(userId: string, now: Date = new Date()): Promise<boolean> {
  if (!isUserId(userId)) return false;
  const user = await User.findById(userId).select('lastSeenAt').lean();
  if (!user) return false;
  if (!user.lastSeenAt || now.getTime() - new Date(user.lastSeenAt).getTime() >= LAST_SEEN_THROTTLE_MS) {
    await User.updateOne({ _id: userId }, { $set: { lastSeenAt: now } }, { timestamps: false });
  }
  return true;
}
