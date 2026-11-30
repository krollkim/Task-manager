import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import {
  buildGoogleAuthUrl,
  getGoogleConfig,
  googleRedirectUri,
  GOOGLE_STATE_COOKIE,
  GOOGLE_STATE_COOKIE_PATH,
  GOOGLE_STATE_MAX_AGE,
} from '@/lib/googleOAuth';

export const dynamic = 'force-dynamic';

// Start of Google sign-in. The "Continue with Google" button navigates here (a page load, not fetch):
// a random state goes into a short-lived cookie and to Google; the callback only accepts a matching one.
export async function GET(request: NextRequest) {
  const config = getGoogleConfig();
  if (!config) {
    return NextResponse.redirect(new URL('/login?google=unavailable', request.url));
  }

  const state = randomBytes(24).toString('hex');
  const response = NextResponse.redirect(
    buildGoogleAuthUrl(config, googleRedirectUri(request.nextUrl.origin), state)
  );
  response.cookies.set(GOOGLE_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', // sent on Google's top-level redirect back to the callback
    maxAge: GOOGLE_STATE_MAX_AGE,
    path: GOOGLE_STATE_COOKIE_PATH,
  });
  return response;
}
