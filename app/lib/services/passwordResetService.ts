import { createHash, randomBytes } from 'crypto';
import PasswordReset from '@/models/mongoDB/PasswordReset';
import User, { type IUser } from '@/models/mongoDB/User';
import { sendEmail } from '@/lib/email';
import { googleAccountEmail, passwordResetEmail } from '@/lib/emailTemplates';
import { httpError } from '@/lib/httpError';
import { withNextPath } from '@/utils/nextPath';
import { isLocale, type Locale } from '@/i18n/locale';

// "Forgot password": email → single-use link → new password. The routes call connectDB() first.

const LINK_MINUTES = 30;
const COOLDOWN_MS = 60 * 1000;
const MAX_PER_HOUR = 5;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** A link that still works: not used, not expired */
const liveLink = (token: string) => ({
  tokenHash: hashToken(token),
  usedAt: null,
  expiresAt: { $gt: new Date() },
});

interface ResetRequest {
  email: string;
  /** Where the app lives, for the link: "https://app.example.com" */
  appUrl: string;
  /** Where to continue after the reset (already checked by safeNextPath), e.g. back to an invite */
  next: string | null;
  /** The request's language — the email uses the account's own (User.locale) when it has one */
  locale?: Locale;
}

/**
 * Emails the account behind `email` a link to choose a new password. Returns the same way when there is no
 * such account, or when it already got an email in the last minute / five in the last hour (that link still
 * works) — the caller answers the same for all of them. Throws 502 when the email couldn't be sent.
 */
export async function requestPasswordReset({ email, appUrl, next, locale = 'en' }: ResetRequest): Promise<void> {
  // Same lookup as signing in: any case finds the account
  const user = await User.findOne({ email: email.trim().toLowerCase() })
    .collation({ locale: 'en', strength: 2 })
    .select('email authProvider locale');
  if (!user) return;

  const userId = String(user._id);
  const now = Date.now();
  const recent = await PasswordReset.find({ userId, createdAt: { $gt: new Date(now - 60 * 60 * 1000) } })
    .sort({ createdAt: -1 })
    .select('createdAt')
    .lean();
  if (recent.length >= MAX_PER_HOUR) return;
  if (recent.length > 0 && now - recent[0].createdAt.getTime() < COOLDOWN_MS) return;

  const isGoogleAccount = user.authProvider === 'google';
  const token = randomBytes(32).toString('base64url');
  const row = await PasswordReset.create({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(now + LINK_MINUTES * 60 * 1000),
    // A Google account gets no link; the row only counts towards the limits
    usedAt: isGoogleAccount ? new Date(now) : null,
  });

  const language = isLocale(user.locale) ? user.locale : locale;
  const content = isGoogleAccount
    ? googleAccountEmail({ url: `${appUrl}${withNextPath('/login', next)}` }, language)
    : passwordResetEmail({ url: `${appUrl}${withNextPath(`/reset-password/${token}`, next)}`, minutes: LINK_MINUTES }, language);
  try {
    // To the address on the account, never the one typed: the lookup is looser than "the same mailbox"
    await sendEmail({ to: user.email, ...content });
  } catch (error) {
    console.error('Password reset email failed:', error instanceof Error ? error.message : error);
    // Nothing was sent, so it doesn't count: trying again right away must work
    await PasswordReset.deleteOne({ _id: row._id });
    throw httpError((m) => m.server.auth.emailSendFailed, 502);
  }
}

/** The account a reset link belongs to, or null when the link was used, expired or never existed */
export async function getPasswordResetEmail(token: string): Promise<string | null> {
  const row = await PasswordReset.findOne(liveLink(token)).select('userId').lean();
  if (!row) return null;
  const user = await User.findById(row.userId).select('email').lean();
  return user?.email ?? null;
}

/**
 * Sets the new password (already checked by passwordProblem) and uses up the link, with every other open link
 * of the account. Null when the link doesn't work any more.
 */
export async function completePasswordReset(token: string, password: string): Promise<IUser | null> {
  // Claimed first, atomically: the same link sent twice at once changes the password once
  const row = await PasswordReset.findOneAndUpdate(liveLink(token), { $set: { usedAt: new Date() } });
  if (!row) return null;
  try {
    const user = await User.findById(row.userId);
    if (!user) return null;
    await PasswordReset.updateMany({ userId: row.userId, usedAt: null }, { $set: { usedAt: new Date() } });
    user.password = password;
    await user.save(); // the model's pre-save hook hashes it
    return user;
  } catch (error) {
    // The password didn't change, so the link stays good
    await PasswordReset.updateOne({ _id: row._id }, { $set: { usedAt: null } });
    throw error;
  }
}
