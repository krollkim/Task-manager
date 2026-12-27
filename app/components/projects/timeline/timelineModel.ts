import type { Task } from '@/types/types';
import type { Milestone, ProjectStage } from '@/types/project';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';
import type { Locale } from '@/i18n/locale';
import {
  currentMilestone,
  milestoneSpan,
  milestoneState,
  percentLabel,
  progressOf,
  sortMilestones,
  spanDays,
  tasksOfMilestone,
  type MilestoneState,
  type Progress,
} from '@/lib/projectRules';
import { daysLabel, formatSpan, formatSpanCompact, type DaySpan } from './timelineScale';

// Stage 4 — what the timeline shows for each milestone (PT): number, span, progress, state, the words for
// the row and for assistive tech. Pure — the component and the tests build the same views. Words in the
// given language (English by default, for the tests).

export interface MilestoneView {
  /** With any move still being saved applied */
  milestone: Milestone;
  /** 1-based position among all the project's milestones (the Milestones view uses the same numbers) */
  number: number;
  span: DaySpan | null;
  /** Both ends counted; null when undated */
  days: number | null;
  progress: Progress;
  state: MilestoneState;
  /** lib/projectRules.currentMilestone: running today, else the next to start */
  current: boolean;
  /** "Dec 1 – Dec 14" · "Dec 20, 2026 – Jan 3, 2027" · "Undated" (the sheet, assistive tech) */
  dateText: string;
  /** The same for the row's narrow column: "Dec 20 – Jan 3" while near today */
  rowDateText: string;
  /** "14 days" · '' when undated */
  daysText: string;
  /** "71%" · "No tasks" */
  percentText: string;
  /** "Milestone 2, Design, Dec 1 – Dec 14, 71% done, In progress" (+ ", current") */
  label: string;
}

/** Dates to show instead of the stored ones (a drag or keyboard move being saved) */
export type DateOverrides = Readonly<Record<string, { startDate: string | null; endDate: string | null }>>;

export function buildMilestoneViews(
  milestones: readonly Milestone[],
  tasks: readonly Task[],
  stages: readonly ProjectStage[],
  todayKey: string,
  overrides: DateOverrides = {},
  locale: Locale = 'en',
  m: Messages = loadedMessages()
): MilestoneView[] {
  const words = m.projects.timeline;
  const shown = sortMilestones(milestones).map((m) => (overrides[m._id] ? { ...m, ...overrides[m._id] } : m));
  const current = currentMilestone(shown, todayKey);
  return shown.map((milestone, index) => {
    const span = milestoneSpan(milestone);
    const progress = progressOf(tasksOfMilestone(tasks, milestone._id), stages);
    const state = milestoneState(milestone, progress, todayKey);
    const days = spanDays(milestone);
    const dateText = span ? formatSpan(span, todayKey, locale) : m.projects.undated;
    const rowDateText = span ? formatSpanCompact(span, todayKey, locale) : m.projects.undated;
    const percentText = progress.total === 0 ? words.noTasksShort : percentLabel(progress.ratio);
    const isCurrent = current?._id === milestone._id;
    const label = [
      words.rowNumber(index + 1),
      milestone.name,
      span ? dateText : words.noDates,
      progress.total === 0 ? words.noTasks : words.percentDone(percentText),
      m.projects.milestoneState[state],
      ...(isCurrent ? [words.current] : []),
    ].join(', ');
    return {
      milestone,
      number: index + 1,
      span,
      days,
      progress,
      state,
      current: isCurrent,
      dateText,
      rowDateText,
      daysText: days === null ? '' : daysLabel(days, m),
      percentText,
      label,
    };
  });
}

/** Every day the dated milestones start or end on (the grid's range is built around them) */
export const spanKeys = (views: readonly MilestoneView[]): string[] =>
  views.flatMap((view) => (view.span ? [view.span.start, view.span.end] : []));

/** The dated milestones' whole stretch: "Dec 1 – Feb 28"; none dated → null */
export function datedRangeText(views: readonly MilestoneView[], todayKey: string, locale: Locale = 'en'): string | null {
  const keys = spanKeys(views);
  if (keys.length === 0) return null;
  let start = keys[0];
  let end = keys[0];
  for (const key of keys) {
    if (key < start) start = key;
    if (key > end) end = key;
  }
  return formatSpan({ start, end }, todayKey, locale);
}

/** The state's words and text color (≥ 4.5:1 on the card); the color never stands alone */
export const STATE_TEXT_CLASS: Record<MilestoneState, string> = {
  done: 'text-emerald-300',
  running: 'text-sky-300',
  upcoming: 'text-ink-muted',
  overdue: 'text-rose-300',
  ended: 'text-ink-muted',
  undated: 'text-ink-muted',
};

/** Bar colors: the project's color, green when done; overdue gets a rose outline (and says "Overdue") */
export const DONE_HEX = '#3fcf86';
export const OVERDUE_HEX = '#f0607a';

export function barColors(state: MilestoneState, projectHex: string): { track: string; fill: string; border: string } {
  if (state === 'done') return { track: `${DONE_HEX}40`, fill: DONE_HEX, border: DONE_HEX };
  if (state === 'overdue') return { track: `${projectHex}33`, fill: projectHex, border: OVERDUE_HEX };
  if (state === 'ended') return { track: 'rgba(141,152,176,0.18)', fill: '#8d98b0', border: 'rgba(141,152,176,0.5)' };
  return { track: `${projectHex}33`, fill: projectHex, border: `${projectHex}99` };
}

/** The delete confirmation's message ("Its 3 tasks stay, without a milestone.") */
export const deleteMessage = (taskCount: number, m: Messages = loadedMessages()): string => m.projects.milestoneSheet.deleteMessage(taskCount);

/** The whole order with one milestone moved one place up (-1) or down (+1); null at an end */
export function movedOrder(ids: readonly string[], id: string, step: -1 | 1): string[] | null {
  const at = ids.indexOf(id);
  const to = at + step;
  if (at < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}
