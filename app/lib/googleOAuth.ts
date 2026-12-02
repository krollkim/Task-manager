// Google sign-in, server side (OAuth 2.0 authorization code flow — no client library, no popup):
//
//   button → GET /api/auth/google[?next=]    state (+ next) cookie, redirect to Google's consent page
//   Google → GET /api/auth/google/callback   check state, code → id_token, find/link/create the user,
//                                            auth cookie, redirect to next (e.g. an invite) or /dashboard
//
// Needs GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (.env.local, server only). The OAuth client's
// "Authorized redirect URI" must be exactly <origin>/api/auth/google/callback
// (dev: http://localhost:3002/api/auth/google/callback).

export const GOOGLE_STATE_COOKIE = 'google_oauth_state';
/** The state cookie is only sent to the start + callback routes */
export const GOOGLE_STATE_COOKIE_PATH = '/api/auth/google';
export const GOOGLE_STATE_MAX_AGE = 10 * 60; // seconds — enough to pick an account
/** Where to land after signing in (?next= on the start route, e.g. back to an invite) — same path and lifetime */
export const GOOGLE_NEXT_COOKIE = 'google_oauth_next';

/** Result codes the routes hand back to /login?google=<code> (GoogleLogin shows the message) */
export type GoogleResult = 'unavailable' | 'cancelled' | 'failed';

/** /login?google=<result>, keeping ?next= so trying again still ends up there */
export function googleResultPath(result: GoogleResult, next: string | null): string {
  const params = new URLSearchParams({ google: result });
  if (next) params.set('next', next);
  return `/login?${params.toString()}`;
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
}

/** null when Google sign-in isn't set up (missing or placeholder values) */
export function getGoogleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || clientId.startsWith('YOUR_')) return null;
  return { clientId, clientSecret };
}

export const googleRedirectUri = (origin: string) => `${origin}/api/auth/google/callback`;

export function buildGoogleAuthUrl(config: GoogleConfig, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account', // always show the account chooser (several Google accounts on one browser)
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/** Exchanges the one-time code for tokens; returns the id_token (JWT). */
export async function exchangeCodeForIdToken(config: GoogleConfig, code: string, redirectUri: string): Promise<string> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    cache: 'no-store',
  });
  // Google's answer, unchecked until read here (a body that isn't JSON counts as empty)
  const data: { id_token?: unknown; error?: unknown } | null = await response.json().catch(() => ({}));
  const idToken = data?.id_token;
  if (!response.ok || typeof idToken !== 'string') {
    // Google's error code only (e.g. invalid_grant, redirect_uri_mismatch) — never the tokens
    throw new Error(`Google token exchange failed (${response.status}${data?.error ? ` ${data.error}` : ''})`);
  }
  return idToken;
}

export interface GoogleProfile {
  googleId: string;
  email: string;
  name?: string;
  picture?: string;
}

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/** The id_token payload fields read below — nothing is trusted until it's checked */
type GoogleClaims = Partial<
  Record<'aud' | 'iss' | 'exp' | 'sub' | 'email' | 'email_verified' | 'name' | 'picture', unknown>
>;

/**
 * Reads and checks the id_token's claims. No signature check: the token came straight from Google's
 * token endpoint over TLS in this same request (OpenID Connect Core 3.1.3.7 allows that). Checked:
 * audience = our client, issuer = Google, not expired, verified email.
 */
export function readGoogleProfile(idToken: string, clientId: string, now = Date.now()): GoogleProfile {
  const payload = idToken.split('.')[1];
  if (!payload) throw new Error('Malformed id_token');
  let claims: GoogleClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Malformed id_token');
  }

  if (claims.aud !== clientId) throw new Error('id_token is for another client');
  if (typeof claims.iss !== 'string' || !GOOGLE_ISSUERS.includes(claims.iss)) {
    throw new Error('id_token has an unexpected issuer');
  }
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < now - 60_000) throw new Error('id_token expired');
  if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('id_token has no subject');
  if (typeof claims.email !== 'string' || !claims.email) throw new Error('Google account has no email');
  if (claims.email_verified !== true && claims.email_verified !== 'true') {
    throw new Error('Google account email is not verified');
  }

  return {
    googleId: claims.sub,
    email: claims.email.trim().toLowerCase(),
    name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim() : undefined,
    picture: typeof claims.picture === 'string' ? claims.picture : undefined,
  };
}
