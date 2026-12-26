// Rules for a NEW password — signing up and changing it (Stage 3, wave 2). Signing in doesn't check them,
// so passwords set before 2026-12-02 keep working. The forms and the routes share this file.
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';

export const PASSWORD_MIN = 8;

/** bcrypt uses only the first 72 bytes: anything after them would silently not count */
export const PASSWORD_MAX_BYTES = 72;

/**
 * The message to show, or null when the password is fine. `empty` = the wording for a missing one (default:
 * `m.auth.password.empty`). `m` = the dictionary to word it in — a form passes useT()'s `t`, a route
 * getT(localeFromRequest(request)); English when left out.
 */
export function passwordProblem(password: unknown, empty?: string, m: Messages = loadedMessages()): string | null {
  if (typeof password !== 'string' || password.length === 0) return empty ?? m.auth.password.empty;
  // Characters as people count them (an emoji is one), not UTF-16 units
  if (Array.from(password).length < PASSWORD_MIN) return m.auth.password.tooShort(PASSWORD_MIN);
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return m.auth.password.tooLong(PASSWORD_MAX_BYTES);
  }
  return null;
}
