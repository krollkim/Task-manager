/**
 * A person's name as shown in the UI (greeting, sidebar, avatar title). Only display — the stored name
 * is untouched.
 *   "kim" → "Kim", "kim kroll" → "Kim Kroll"   (typed all in lowercase → each word capitalized)
 *   "McDonald", "de la Cruz" → as typed         (any capital letter means the person chose the casing)
 * Scripts without letter case (Hebrew) come back unchanged.
 */
export function formatDisplayName(name?: string | null): string | undefined {
  const trimmed = name?.trim().replace(/\s+/g, ' ');
  if (!trimmed) return undefined;
  if (trimmed !== trimmed.toLocaleLowerCase()) return trimmed;
  return trimmed.replace(/(^|[\s-])(\S)/g, (_match, sep: string, ch: string) => sep + ch.toLocaleUpperCase());
}
