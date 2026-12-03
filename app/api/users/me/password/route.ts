import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import User from '@/models/mongoDB/User';
import { passwordProblem } from '@/utils/passwordRules';

export const dynamic = 'force-dynamic';

// Never 401 for a wrong password: the client treats any 401 as "session expired" and signs the user out
const fieldError = (field: 'currentPassword' | 'newPassword', error: string) =>
  NextResponse.json({ error, field }, { status: 400 });

/**
 * Change your password: { currentPassword, newPassword }. The new one follows the sign-up rules
 * (utils/passwordRules.ts: 8+ characters, at most 72 bytes). Other signed-in devices stay signed in (the
 * session is a stateless 7-day JWT).
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    const { currentPassword, newPassword } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

    if (typeof currentPassword !== 'string' || !currentPassword) {
      return fieldError('currentPassword', 'Enter your current password.');
    }
    const weak = passwordProblem(newPassword, 'Enter a new password.');
    if (weak || typeof newPassword !== 'string') return fieldError('newPassword', weak ?? 'Enter a new password.');
    if (newPassword === currentPassword) {
      return fieldError('newPassword', 'Choose a password that’s different from your current one.');
    }

    await connectDB();
    const user = await User.findById(session.id);
    if (!user) return respondUnauthorized();

    // Created by Google sign-in: its stored password is random and was never shown to anyone
    if (user.authProvider === 'google') {
      return NextResponse.json(
        { error: 'This account signs in with Google, so it has no password to change.' },
        { status: 400 }
      );
    }

    if (!(await bcrypt.compare(currentPassword, user.password))) {
      return fieldError('currentPassword', 'Your current password is incorrect.');
    }

    user.password = newPassword;
    await user.save(); // the model's pre-save hook hashes it
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Password change error:', error);
    return errorResponse(error, 'Could not change your password');
  }
}
