import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { isEmailConfigured } from '@/lib/email';
import { errorResponse, httpError } from '@/lib/httpError';
import { requestPasswordReset } from '@/lib/services/passwordResetService';
import { safeNextPath } from '@/utils/nextPath';

export const dynamic = 'force-dynamic';

/**
 * Base of the emailed link. The request's own address comes from its Host header, which the sender chooses:
 * a forged one would put a working reset link on someone else's site. Fine on a dev machine; in production
 * the address has to be set.
 */
function appUrlFor(request: NextRequest): string | null {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  return process.env.NODE_ENV === 'production' ? null : request.nextUrl.origin;
}

/**
 * POST { email, next? } — "Forgot password?". Always { ok: true } for a well-formed address, whether it has
 * an account or not. 503 while email isn't set up, 502 when the email couldn't be sent.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const email = body?.email;
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: 'Enter a valid email address.', field: 'email' }, { status: 400 });
    }

    const appUrl = appUrlFor(request);
    if (!isEmailConfigured() || !appUrl) {
      console.error(`Password reset is off: ${appUrl ? 'RESEND_API_KEY' : 'NEXT_PUBLIC_APP_URL'} is not set`);
      throw httpError('Password reset isn’t set up yet.', 503);
    }

    await connectDB();
    await requestPasswordReset({ email, appUrl, next: safeNextPath(body?.next) });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, 'Could not send the link');
  }
}
