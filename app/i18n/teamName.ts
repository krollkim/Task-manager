import { formatDisplayName } from '@/utils/name';
import type { Messages } from './messages';

/**
 * A team's name in the current language. Admins may name a team; one nobody named is called after its owner
 * ("Kim’s team" / "הצוות של Kim"). Built here, not taken from the server's ready-made `name`, so it follows a
 * language switch at once. Pass what you have: `customName` ('' = never named) wins; an object without it
 * (an older shape) uses the server's `name`; either way the owner's first name is the fallback.
 *
 *   const t = useT();  teamName(team, t)            // client
 *   teamName(team, getT(localeFromRequest(request)))  // server
 */
export function teamName(
  team: { customName?: string | null; name?: string | null; owner?: { name?: string | null } | null },
  t: Messages
): string {
  const own = team.customName !== undefined ? team.customName?.trim() : team.name?.trim();
  return own || defaultTeamName(team.owner?.name, t);
}

/** "kim kroll" → "Kim’s team" / "הצוות של Kim"; an owner whose account is gone → "Team" / "צוות" */
export function defaultTeamName(ownerName: string | null | undefined, t: Messages): string {
  const first = formatDisplayName(ownerName)?.split(' ')[0];
  return first ? t.common.team.defaultName(first) : t.common.team.fallback;
}
