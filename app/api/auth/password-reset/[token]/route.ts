import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { signToken, setAuthCookie } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { toAccountUser } from '@/lib/publicUser';
import { completePasswordReset, getPasswordResetEmail } from '@/lib/services/passwordResetService';
import { passwordProblem } from '@/utils/passwordRules';

export const dynamic = 'force-dynamic';

interface Context {
  params: { token: string };
}

const linkGone = () =>
  NextResponse.json({ error: 'This link has expired or was already used.' }, { status: 410 });

/** GET — does the link still work, and for which account? Doesn't use it up (mail scanners open links). */
export async function GET(_request: NextRequest, { params }: Context) {
  try {
    await connectDB();
    const email = await getPasswordResetEmail(params.token);
    return email ? NextResponse.json({ email }) : linkGone();
  } catch (error) {
    console.error('Password reset check error:', error);
    return errorResponse(error, 'Server error');
  }
}

/** POST { password } — sets it, uses up the link and signs the user in: { user }, as signing in answers */
export async function POST(request: NextRequest, { params }: Context) {
  try {
    const body = await request.json().catch(() => null);
    const password = body?.password;
    // Before the link is touched: a password that breaks the rules doesn't use it up
    const weak = passwordProblem(password, 'Enter a new password.');
    if (weak) return NextResponse.json({ error: weak, field: 'password' }, { status: 400 });

    await connectDB();
    const user = await completePasswordReset(params.token, password);
    if (!user) return linkGone();

    const response = NextResponse.json({ user: toAccountUser(user) });
    await setAuthCookie(signToken(String(user._id)), response);
    return response;
  } catch (error) {
    console.error('Password reset error:', error);
    return errorResponse(error, 'Server error');
  }
}
