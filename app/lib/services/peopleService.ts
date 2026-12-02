import User from '@/models/mongoDB/User';
import { PUBLIC_USER_FIELDS, toPublicUser } from '@/lib/publicUser';
import type { PublicUser } from '@/types/user';

// Small helpers every social service shares (teams, friends, notifications). No other service imports
// back into this file, so it can't take part in an import cycle.

/** Online = a request seen from that user in the last 60 s (CLAUDE.md Stage 3, decision 1) */
export const ONLINE_WINDOW_MS = 60_000;

export const isOnline = (lastSeenAt: Date | string | null | undefined, now: number = Date.now()) =>
  !!lastSeenAt && now - new Date(lastSeenAt).getTime() < ONLINE_WINDOW_MS;

/**
 * User ids are Mongo ObjectIds (24 hex). Anything else — 'default', a typo in a URL, 'me' — can't be a user;
 * checking first keeps a CastError (→ 500) out of every query. (mongoose.isValidObjectId accepts any
 * 12-character string, so it's not used here.)
 */
export const isUserId = (value: unknown): value is string => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);

export interface Person {
  user: PublicUser;
  lastSeenAt: Date | null;
  createdAt: Date | null;
}

/** Public profiles (+ presence and account age) for these ids; unknown / deleted ids are simply missing */
export async function loadPeople(ids: Iterable<string>): Promise<Map<string, Person>> {
  const unique = Array.from(new Set(Array.from(ids).filter(isUserId)));
  const people = new Map<string, Person>();
  if (unique.length === 0) return people;

  const rows = await User.find({ _id: { $in: unique } })
    .select(`${PUBLIC_USER_FIELDS} lastSeenAt createdAt`)
    .lean();
  for (const row of rows) {
    const user = toPublicUser(row);
    people.set(user.id, {
      user,
      lastSeenAt: row.lastSeenAt ?? null,
      createdAt: row.createdAt ?? null,
    });
  }
  return people;
}

/** Mongo's duplicate-key error (a unique index refused the write) */
export const isDuplicateKey = (error: unknown) =>
  !!error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 11000;

export const toIso = (date: Date | string | null | undefined): string | null =>
  date ? new Date(date).toISOString() : null;
