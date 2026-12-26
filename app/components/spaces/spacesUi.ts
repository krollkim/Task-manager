import type { TeamMemberView } from '@/types/social';
import type { TeamRole } from '@/types/team';

// Pure helpers + class strings for the Spaces pages (no React) — shared by the pages and the tests. Their text
// is in the dictionaries (i18n/messages/*/spaces.ts: tab labels under spaces.tabs).
// (Not in a component file: Next hot-swaps a component module only when it exports nothing else.)

/**
 * The team page's tabs, in order; the URL carries the open one (?tab=…) so links can point at a tab.
 * Stage 4: Projects is the first tab and the default.
 */
export const TEAM_TABS = ['projects', 'board', 'members', 'settings', 'whiteboard'] as const;
export type TeamTab = (typeof TEAM_TABS)[number];

export const DEFAULT_TEAM_TAB: TeamTab = 'projects';

/** Anything unknown (or no ?tab=) → Projects */
export const parseTeamTab = (value: string | null | undefined): TeamTab =>
  (TEAM_TABS as readonly string[]).includes(value ?? '') ? (value as TeamTab) : DEFAULT_TEAM_TAB;

/** The team page's link to one tab (the default tab needs no ?tab=) */
export const teamTabHref = (teamId: string, tab: TeamTab = DEFAULT_TEAM_TAB) =>
  `/spaces/${encodeURIComponent(teamId)}${tab === DEFAULT_TEAM_TAB ? '' : `?tab=${tab}`}`;

/**
 * The tab the keyboard moves to: ← → wrap around, Home / End jump to the ends; null = not a tab key.
 * ← / → follow the screen: in a right-to-left page the tabs run from the right, so → goes to the previous one.
 */
export function tabForKey(current: TeamTab, key: string, rtl = false): TeamTab | null {
  const at = TEAM_TABS.indexOf(current);
  const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (step) return TEAM_TABS[(at + (rtl ? -step : step) + TEAM_TABS.length) % TEAM_TABS.length];
  if (key === 'Home') return TEAM_TABS[0];
  if (key === 'End') return TEAM_TABS[TEAM_TABS.length - 1];
  return null;
}

export const ROLE_RANK: Record<TeamRole, number> = { owner: 0, admin: 1, member: 2 };

/** Owner, then admins, then members; online first within each; then by name */
export const sortMembers = (members: TeamMemberView[]) =>
  [...members].sort(
    (a, b) =>
      (ROLE_RANK[a.role] ?? 3) - (ROLE_RANK[b.role] ?? 3) ||
      Number(b.online) - Number(a.online) ||
      a.user.name.localeCompare(b.user.name)
  );

export const PRIMARY_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-[1.08] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';
export const SECONDARY_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm border border-line-strong px-4 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';
export const SMALL_BTN =
  'focus-ring touch-hit inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-tm-sm border px-3 text-xs font-semibold transition-colors disabled:cursor-progress disabled:opacity-60 motion-reduce:transition-none';
export const CARD = 'rounded-tm-lg border border-line bg-surface';
export const SECTION_TITLE =
  'flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal';
