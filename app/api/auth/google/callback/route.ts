import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { connectDB } from '@/lib/db';
import { signToken, setAuthCookie } from '@/lib/auth';
import User from '@/models/mongoDB/User';
import {
  exchangeCodeForIdToken,
  getGoogleConfig,
  googleRedirectUri,
  googleResultPath,
  readGoogleProfile,
  GOOGLE_NEXT_COOKIE,
  GOOGLE_STATE_COOKIE,
  GOOGLE_STATE_COOKIE_PATH,
  type GoogleResult,
} from '@/lib/googleOAuth';
import { safeNextPath } from '@/utils/nextPath';
import { localeFromRequest } from '@/i18n/server';

export const dynamic = 'force-dynamic';

// Both one-time cookies from the start route (state + next), cleared on every outcome
const clearGoogleCookies = (response: NextResponse) => {
  for (const name of [GOOGLE_STATE_COOKIE, GOOGLE_NEXT_COOKIE]) {
    response.cookies.set(name, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 0,
      path: GOOGLE_STATE_COOKIE_PATH,
    });
  }
};

// Back on the sign-in page with the outcome (and next, so trying again still ends up there);
// GoogleLogin shows it in the form's error box
const backToLogin = (request: NextRequest, result: GoogleResult, next: string | null) => {
  const response = NextResponse.redirect(new URL(googleResultPath(result, next), request.url));
  clearGoogleCookies(response);
  return response;
};

// Google redirects here after the account chooser: ?code&state, or ?error (e.g. access_denied = cancelled)
export async function GET(request: NextRequest) {
  // Checked again: a cookie is only as trustworthy as whoever could set it
  const next = safeNextPath(request.cookies.get(GOOGLE_NEXT_COOKIE)?.value);
  const config = getGoogleConfig();
  if (!config) return backToLogin(request, 'unavailable', next);

  const params = request.nextUrl.searchParams;
  const error = params.get('error');
  if (error) return backToLogin(request, error === 'access_denied' ? 'cancelled' : 'failed', next);

  const code = params.get('code');
  const state = params.get('state');
  const expectedState = request.cookies.get(GOOGLE_STATE_COOKIE)?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    console.error('Google sign-in: missing code, or state does not match the cookie');
    return backToLogin(request, 'failed', next);
  }

  try {
    const idToken = await exchangeCodeForIdToken(config, code, googleRedirectUri(request.nextUrl.origin));
    const profile = readGoogleProfile(idToken, config.clientId);

    await connectDB();
    // 1. returning Google user → 2. an account with the same email (any case) → link it → 3. new account
    let user = await User.findOne({ googleId: profile.googleId });
    if (!user) {
      user = await User.findOne({ email: profile.email }).collation({ locale: 'en', strength: 2 });
      if (user) {
        user.googleId = profile.googleId;
        if (!user.avatar && profile.picture) user.avatar = profile.picture;
        await user.save(); // password untouched → the pre-save hook doesn't re-hash it
      } else {
        user = await User.create({
          name: profile.name || profile.email.split('@')[0],
          email: profile.email,
          // The schema requires one; random and never shown → this account signs in with Google
          password: randomBytes(32).toString('hex'),
          googleId: profile.googleId,
          avatar: profile.picture,
          authProvider: 'google',
          locale: localeFromRequest(request),
        });
      }
    }

    const response = NextResponse.redirect(new URL(next ?? '/dashboard', request.url));
    clearGoogleCookies(response);
    await setAuthCookie(signToken(user._id.toString()), response);
    return response;
  } catch (err) {
    console.error('Google sign-in failed:', err instanceof Error && err.message ? err.message : err);
    return backToLogin(request, 'failed', next);
  }
}
