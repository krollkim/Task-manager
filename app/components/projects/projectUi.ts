import type { TeamMemberView } from '@/types/social';
import type { PublicUser } from '@/types/user';
import type { Milestone, Project } from '@/types/project';
import { milestoneSpan, taskDayKey } from '@/lib/projectRules';

// Stage 4 — pure helpers + class strings for the project list, the project page and its settings (PO).
// No React: shared by the components and the tests. (A component module that also exports helpers makes
// Next reload the page instead of hot-swapping it.)

// ---------------------------------------------------------------------------------------------------------
// Days ('YYYY-MM-DD' strings — no time, no zone: formatted from their own digits, never through a Date in
// the browser's zone, so "Dec 25" is Dec 25 everywhere)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const partsOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
};

/** "2026-12-25" → "Dec 25, 2026" ("Dec 25" with year: false) */
export function formatDay(key: string, { year = true }: { year?: boolean } = {}): string {
  const { y, m, d } = partsOf(key);
  if (!y || !m || !d) return key;
  return year ? `${MONTHS[m - 1]} ${d}, ${y}` : `${MONTHS[m - 1]} ${d}`;
}

/** "Dec 1 – Dec 14, 2026" · "Dec 28, 2026 – Jan 4, 2027" · one day → "Dec 1, 2026" */
export function formatDayRange(start: string, end: string): string {
  if (start === end) return formatDay(start);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return sameYear ? `${formatDay(start, { year: false })} – ${formatDay(end)}` : `${formatDay(start)} – ${formatDay(end)}`;
}

/** A milestone's dates as people read them; none → "Undated" */
export function formatMilestoneDates(milestone: Pick<Milestone, 'startDate' | 'endDate'>): string {
  const span = milestoneSpan(milestone);
  return span ? formatDayRange(span.start, span.end) : 'Undated';
}

/** A task date from the API (UTC midnight) → "Dec 25, 2026", or null */
export function formatTaskDay(value: string | Date | null | undefined): string | null {
  const key = taskDayKey(value);
  return key ? formatDay(key) : null;
}

/** A project's start / target line for cards: "Target Jan 30, 2027" etc.; nothing set → null */
export function projectDatesLabel(project: Pick<Project, 'startDate' | 'targetDate'>): string | null {
  if (project.startDate && project.targetDate) return formatDayRange(project.startDate, project.targetDate);
  if (project.targetDate) return `Target ${formatDay(project.targetDate)}`;
  if (project.startDate) return `Started ${formatDay(project.startDate)}`;
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// People

/** The project lead as a member of the team; null id → nobody; someone who left → "Former member" */
export function leadOf(
  leadId: string | null | undefined,
  members: TeamMemberView[] | null | undefined,
  myId: string | null | undefined
): { user: PublicUser | null; label: string } {
  if (!leadId) return { user: null, label: 'No lead' };
  const member = members?.find((m) => m.user.id === leadId);
  if (!member) return { user: null, label: 'Former member' };
  return { user: member.user, label: member.user.id === myId ? `${member.user.name} (you)` : member.user.name };
}

/** "17 of 24 done" · no tasks → "No tasks yet" (never "0 of 0") */
export const doneOfLabel = (done: number, total: number) => (total > 0 ? `${done} of ${total} done` : 'No tasks yet');

export const projectHref = (teamId: string, projectId: string) =>
  `/spaces/${encodeURIComponent(teamId)}/projects/${encodeURIComponent(projectId)}`;

// ---------------------------------------------------------------------------------------------------------
// Class strings (the Spaces look: components/spaces/spacesUi)

/** A text input / select / textarea on the dark surfaces — 16px on phones so iOS doesn't zoom */
export const FIELD =
  'w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-base text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-rose-400/70 motion-reduce:transition-none md:text-sm';
export const FIELD_INPUT = `${FIELD} h-[42px]`;
export const FIELD_SELECT = `${FIELD} h-[42px] pr-8 [color-scheme:dark]`;
export const FIELD_DATE = `${FIELD} h-[42px] [color-scheme:dark]`;
export const FIELD_TEXTAREA = `${FIELD} min-h-[88px] resize-y py-2.5 leading-relaxed`;
export const FIELD_LABEL = 'text-xs font-medium text-ink-muted';
/** A square icon button (remove a row, move a stage) — 40px, a 36px target at least */
export const ICON_BTN =
  'focus-ring grid h-10 w-10 flex-none place-items-center rounded-tm-sm border border-line text-ink-muted transition-colors hover:border-line-strong hover:bg-white/[0.05] hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent motion-reduce:transition-none';
export const DANGER_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm border border-rose-400/40 px-4 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';
