// The user as other people see them (profile pages, team lists, avatars, chat).
// Never carries the email or anything private — build it on the server with lib/publicUser.ts.

/** Avatar background choices (Settings). null / unknown → a color picked from the user id. */
export const AVATAR_COLORS = ['violet', 'blue', 'teal', 'green', 'amber', 'rose', 'pink', 'slate'] as const;
export type AvatarColor = (typeof AVATAR_COLORS)[number];

export const isAvatarColor = (value: unknown): value is AvatarColor =>
  typeof value === 'string' && (AVATAR_COLORS as readonly string[]).includes(value);

export interface PublicUser {
  id: string;
  name: string;
  /** Image URL — the Google picture or an uploaded photo; null → the first letter on a color */
  avatar: string | null;
  avatarColor: AvatarColor | null;
  bio: string | null;
}
