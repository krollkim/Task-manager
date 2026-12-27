import { isAvatarColor, type PublicUser } from '@/types/user';
import { isLocale, type Locale } from '@/i18n/locale';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';

/** Fields to select when a query only needs the public profile (never email, password, googleId) */
export const PUBLIC_USER_FIELDS = 'name avatar avatarColor bio';

interface UserLike {
  _id: unknown;
  name?: string | null;
  avatar?: string | null;
  avatarColor?: string | null;
  bio?: string | null;
}

/** The user as other people see them — the only user shape that goes to someone else's browser */
export function toPublicUser(user: UserLike): PublicUser {
  return {
    id: String(user._id),
    name: user.name?.trim() || 'User',
    avatar: user.avatar?.trim() || null,
    avatarColor: isAvatarColor(user.avatarColor) ? user.avatarColor : null,
    bio: user.bio?.trim() || null,
  };
}

// ---- The signed-in user's own account (adds private fields) ----
// Only /api/auth/me and /api/users/me/** answer with this shape, and only about the session's own user.

/** Fields to select for toAccountUser (googleId is read to derive signIn.google, never sent) */
export const ACCOUNT_USER_FIELDS = 'name email avatar avatarColor bio authProvider googleId locale createdAt';

export interface AccountUser extends PublicUser {
  email: string;
  /** 'local' (signed up with a password) or 'google' (created by Google sign-in) */
  authProvider: string;
  /**
   * How this account can sign in. A Google-created account got a random password nobody knows → no
   * password; a password account that later used "Continue with Google" with the same email → both.
   */
  signIn: { password: boolean; google: boolean };
  /** UI language saved on the account; none on accounts from before Stage 5 until their first visit */
  locale?: Locale;
  /** ISO date; accounts created before 2026-12-02 have none */
  createdAt?: string;
}

interface AccountUserLike extends UserLike {
  email?: string | null;
  authProvider?: string | null;
  googleId?: string | null;
  locale?: string | null;
  createdAt?: Date | string | null;
}

export function toAccountUser(user: AccountUserLike): AccountUser {
  const authProvider = user.authProvider || 'local';
  const createdAt = user.createdAt ? new Date(user.createdAt) : null;
  return {
    ...toPublicUser(user),
    email: user.email ?? '',
    authProvider,
    signIn: { password: authProvider !== 'google', google: authProvider === 'google' || !!user.googleId },
    ...(isLocale(user.locale) ? { locale: user.locale } : {}),
    ...(createdAt && !Number.isNaN(createdAt.getTime()) ? { createdAt: createdAt.toISOString() } : {}),
  };
}

// ---- Profile rules (Settings form + PATCH /api/users/me use the same ones) ----
// Lengths are String.length (UTF-16 units) on purpose: the schema's maxlength and the browser's
// maxLength attribute count the same way, so the counter, the form and the server always agree.

export const PROFILE_NAME_MAX = 60;
export const PROFILE_BIO_MAX = 280;

/** The name to store (trimmed, inner whitespace collapsed) or the error to show */
export function checkProfileName(value: unknown, m: Messages = loadedMessages()): { value: string } | { error: string } {
  if (typeof value !== 'string' || !value.trim()) return { error: m.server.profile.nameMissing };
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length > PROFILE_NAME_MAX) return { error: m.server.profile.nameTooLong(PROFILE_NAME_MAX) };
  return { value: name };
}

/** The bio to store ('' = remove it) or the error to show; null clears it too */
export function checkProfileBio(value: unknown, m: Messages = loadedMessages()): { value: string } | { error: string } {
  if (value === null) return { value: '' };
  if (typeof value !== 'string') return { error: m.server.profile.bioNotText };
  const bio = value.trim();
  if (bio.length > PROFILE_BIO_MAX) return { error: m.server.profile.bioTooLong(PROFILE_BIO_MAX) };
  return { value: bio };
}
