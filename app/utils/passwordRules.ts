// Rules for a NEW password — signing up and changing it (Stage 3, wave 2). Signing in doesn't check them,
// so passwords set before 2026-12-02 keep working. The forms and the routes share this file.

export const PASSWORD_MIN = 8;

/** bcrypt uses only the first 72 bytes: anything after them would silently not count */
export const PASSWORD_MAX_BYTES = 72;

/** The message to show, or null when the password is fine. `empty` = the wording for a missing one. */
export function passwordProblem(password: unknown, empty = 'Enter a password.'): string | null {
  if (typeof password !== 'string' || password.length === 0) return empty;
  // Characters as people count them (an emoji is one), not UTF-16 units
  if (Array.from(password).length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return 'That password is too long — keep it to 72 characters (fewer with emoji or non-Latin letters).';
  }
  return null;
}
