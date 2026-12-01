import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { connectDB } from '@/lib/db';
import { signToken, setAuthCookie } from '@/lib/auth';
import User from '@/models/mongoDB/User';
import {
  exchangeCodeForIdToken,
  getGoogleConfig,
  googleRedirectUri,
  readGoogleProfile,
  GOOGLE_STATE_COOKIE,
  GOOGLE_STATE_COOKIE_PATH,
  type GoogleResult,
} from '@/lib/googleOAuth';

export const dynamic = 'force-dynamic';

const clearStateCookie = (response: NextResponse) => {
  response.cookies.set(GOOGLE_STATE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: GOOGLE_STATE_COOKIE_PATH,
  });
};

// Back on the sign-in page with the outcome; GoogleLogin shows it in the form's error box
const backToLogin = (request: NextRequest, result: GoogleResult) => {
  const response = NextResponse.redirect(new URL(`/login?google=${result}`, request.url));
  clearStateCookie(response);
  return response;
};

// Google redirects here after the account chooser: ?code&state, or ?error (e.g. access_denied = cancelled)
export async function GET(request: NextRequest) {
  const config = getGoogleConfig();
  if (!config) return backToLogin(request, 'unavailable');

  const params = request.nextUrl.searchParams;
  const error = params.get('error');
  if (error) return backToLogin(request, error === 'access_denied' ? 'cancelled' : 'failed');

  const code = params.get('code');
  const state = params.get('state');
  const expectedState = request.cookies.get(GOOGLE_STATE_COOKIE)?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    console.error('Google sign-in: missing code, or state does not match the cookie');
    return backToLogin(request, 'failed');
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
        });
      }
    }

    const response = NextResponse.redirect(new URL('/dashboard', request.url));
    clearStateCookie(response);
    await setAuthCookie(signToken(user._id.toString()), response);
    return response;
  } catch (err) {
    console.error('Google sign-in failed:', err instanceof Error && err.message ? err.message : err);
    return backToLogin(request, 'failed');
  }
}
