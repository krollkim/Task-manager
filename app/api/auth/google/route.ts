import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import {
  buildGoogleAuthUrl,
  getGoogleConfig,
  googleRedirectUri,
  googleResultPath,
  GOOGLE_NEXT_COOKIE,
  GOOGLE_STATE_COOKIE,
  GOOGLE_STATE_COOKIE_PATH,
  GOOGLE_STATE_MAX_AGE,
} from '@/lib/googleOAuth';
import { safeNextPath } from '@/utils/nextPath';

export const dynamic = 'force-dynamic';

// Start of Google sign-in. The "Continue with Google" button navigates here (a page load, not fetch):
// a random state goes into a short-lived cookie and to Google; the callback only accepts a matching one.
// ?next=<path> (a path on this site) rides along in a second cookie: where the callback lands afterwards.
export async function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get('next'));
  const config = getGoogleConfig();
  if (!config) {
    return NextResponse.redirect(new URL(googleResultPath('unavailable', next), request.url));
  }

  const state = randomBytes(24).toString('hex');
  const response = NextResponse.redirect(
    buildGoogleAuthUrl(config, googleRedirectUri(request.nextUrl.origin), state)
  );
  const cookie = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const, // sent on Google's top-level redirect back to the callback
    maxAge: GOOGLE_STATE_MAX_AGE,
    path: GOOGLE_STATE_COOKIE_PATH,
  };
  response.cookies.set(GOOGLE_STATE_COOKIE, state, cookie);
  // No next → clear one left over from an earlier, abandoned attempt
  response.cookies.set(GOOGLE_NEXT_COOKIE, next ?? '', { ...cookie, maxAge: next ? GOOGLE_STATE_MAX_AGE : 0 });
  return response;
}
