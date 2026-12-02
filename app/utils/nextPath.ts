// Where to continue after signing in: ?next=<path> — e.g. an invite link sends a signed-out visitor to
// /login?next=/join/<token>, and they land back on the invite. Used by the client (sign-in / sign-up pages)
// and the server (Google sign-in routes), so it's plain TypeScript with no browser or Next imports.

const BASE = 'http://next-path.invalid';
const MAX_LENGTH = 2048;
// Never a destination: the sign-in pages themselves (a loop) or an API route (not a page)
const NOT_A_DESTINATION = /^\/(api|login|register)(\/|$)/;

/**
 * `value` as a path on this site, or null when it isn't one — missing, not a string, another site
 * ("https://…", "//host", "/\host", a path the URL parser turns into "//host"), an auth page or an API route.
 * Returns the parsed form (path + query + hash), never the raw input.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_LENGTH) return null;
  // Browsers treat "\" as "/" and "//" as another host
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;

  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  // The parser drops tabs / newlines ("/<tab>/host" → "//host") — whatever it made of it must stay here
  if (url.origin !== BASE) return null;
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (path.startsWith('//')) return null; // "/.//host" normalizes to "//host"
  if (NOT_A_DESTINATION.test(url.pathname)) return null;
  return path;
}

/** `page` carrying ?next=<path>, or just `page` when there's nowhere to come back to */
export function withNextPath(page: string, next: string | null | undefined): string {
  return next ? `${page}?next=${encodeURIComponent(next)}` : page;
}
