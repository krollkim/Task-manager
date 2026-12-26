import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { ACCOUNT_USER_FIELDS, checkProfileBio, checkProfileName, toAccountUser } from '@/lib/publicUser';
import { isAvatarColor } from '@/types/user';
import { isLocale } from '@/i18n/locale';
import User from '@/models/mongoDB/User';

export const dynamic = 'force-dynamic';

// A field error the Settings form shows under that field (ApiError.data.field)
const fieldError = (field: string, error: string) => NextResponse.json({ error, field }, { status: 400 });

/** Same answer as /api/auth/me (also keeps GET /api/users/me from meaning "the user with id 'me'") */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();
    const user = await User.findById(session.id).select(ACCOUNT_USER_FIELDS).lean();
    if (!user) return respondUnauthorized(request);
    return NextResponse.json({ user: toAccountUser(user) });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.users.loadAccountFailed);
  }
}

/**
 * Edit your own profile: { name?, bio?, avatarColor?, locale? } — only the keys sent change.
 * bio '' / null removes it; avatarColor null goes back to the color picked from your id.
 * Email, password and photo have their own routes (password/, avatar/); unknown keys are ignored.
 */
export async function PATCH(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: messagesFor(request).server.invalidBody }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: messagesFor(request).server.invalidBody }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const m = messagesFor(request);

    const set: Record<string, string> = {};
    const unset: Record<string, ''> = {};

    if ('name' in input) {
      const checked = checkProfileName(input.name, m);
      if ('error' in checked) return fieldError('name', checked.error);
      set.name = checked.value;
    }
    if ('bio' in input) {
      const checked = checkProfileBio(input.bio, m);
      if ('error' in checked) return fieldError('bio', checked.error);
      if (checked.value) set.bio = checked.value;
      else unset.bio = '';
    }
    if ('avatarColor' in input) {
      if (input.avatarColor === null) unset.avatarColor = '';
      else if (isAvatarColor(input.avatarColor)) set.avatarColor = input.avatarColor;
      else return fieldError('avatarColor', m.server.users.badAvatarColor);
    }
    if ('locale' in input) {
      if (isLocale(input.locale)) set.locale = input.locale;
      else return fieldError('locale', m.server.users.badLocale);
    }

    if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) {
      return NextResponse.json({ error: m.server.users.nothingToUpdate }, { status: 400 });
    }

    await connectDB();
    const user = await User.findByIdAndUpdate(
      session.id,
      { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { returnDocument: 'after', runValidators: true }
    )
      .select(ACCOUNT_USER_FIELDS)
      .lean();
    if (!user) return respondUnauthorized(request);

    return NextResponse.json({ user: toAccountUser(user) });
  } catch (error) {
    console.error('Profile update error:', error);
    return errorResponse(error, request, (m) => m.server.users.saveProfileFailed);
  }
}
