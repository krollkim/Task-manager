// Stage 4 — Projects in Spaces (CLAUDE.md). Pure rules shared by the server (which enforces them) and the
// client (which shows the same figures): field checks, stages ↔ status, progress, milestone states, the
// summary card's lists and the ticket content format. No React, no fetch, no data layer — safe everywhere.

import type { Task } from '@/types/types';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';
import {
  DEFAULT_STAGES,
  CONTENT_MAX_BLOCKS,
  CONTENT_MAX_BYTES,
  CONTENT_MAX_LIST_ITEMS,
  DETAIL_LABEL_MAX,
  DETAIL_VALUE_MAX,
  LINK_LABEL_MAX,
  LINK_URL_MAX,
  MAX_PROJECT_DETAILS,
  MAX_PROJECT_LINKS,
  MAX_STAGES,
  MILESTONE_DESCRIPTION_MAX,
  MILESTONE_NAME_MAX,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  STAGE_GROUPS,
  STAGE_NAME_MAX,
  isProjectColor,
  isStageGroup,
  isTaskEffort,
  isTaskType,
  type ContentBlock,
  type Milestone,
  type ProjectColor,
  type ProjectDetail,
  type ProjectLink,
  type ProjectStage,
  type StageGroup,
  type TaskContent,
  type TaskEffort,
  type TaskType,
  type TextRun,
} from '@/types/project';

/** A checked value, or the one sentence that says what's wrong (the server answers it as a 400) */
export type Checked<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

// Every function that returns a sentence takes the dictionary last (`t` on the client,
// getT(localeFromRequest(request)) on the server); without one: English on the server, the page's language
// in the browser
type RuleLabel = keyof Messages['projects']['rules']['labels'];

const ok = <T>(value: T): Checked<T> => ({ value });
const fail = <T>(error: string): Checked<T> => ({ error });

// ---------------------------------------------------------------------------------------------------------
// Text

// C0 / C1 controls (tab and newline handled per field) and the bidi embedding / override / isolate marks
// that can make text display as something else. Zero-width joiners stay (Hebrew / emoji need them).
const CONTROLS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;
const BIDI_MARKS = /[\u202A-\u202E\u2066-\u2069]/g;

const codePoints = (text: string) => Array.from(text).length;

/** NFC, hidden marks removed, trimmed; single-line text also loses tabs / newlines (→ one space) */
export function cleanText(value: string, multiline = false): string {
  let text = value.normalize('NFC').replace(BIDI_MARKS, '');
  text = multiline ? text.replace(/\r\n?/g, '\n').replace(/\t/g, ' ') : text.replace(/[\t\r\n]+/g, ' ');
  return text.replace(CONTROLS, '').trim();
}

interface TextRule {
  label: RuleLabel;
  max: number;
  required?: boolean;
  multiline?: boolean;
}

/** undefined = not sent; otherwise the cleaned text or why it can't be stored */
function checkText(value: unknown, rule: TextRule, m: Messages = loadedMessages()): Checked<string | undefined> {
  const r = m.projects.rules;
  const label = r.labels[rule.label];
  if (value === undefined) return ok(undefined);
  if (value === null && !rule.required) return ok('');
  if (typeof value !== 'string') return fail(r.mustBeText(label));
  const text = cleanText(value, rule.multiline);
  if (rule.required && !text) return fail(r.empty(label));
  if (codePoints(text) > rule.max) return fail(r.tooLong(label, rule.max));
  return ok(text);
}

export const checkProjectName = (value: unknown, m: Messages = loadedMessages()) =>
  checkText(value, { label: 'projectName', max: PROJECT_NAME_MAX, required: true }, m);
export const checkProjectDescription = (value: unknown, m: Messages = loadedMessages()) =>
  checkText(value, { label: 'description', max: PROJECT_DESCRIPTION_MAX, multiline: true }, m);
export const checkMilestoneName = (value: unknown, m: Messages = loadedMessages()) =>
  checkText(value, { label: 'milestoneName', max: MILESTONE_NAME_MAX, required: true }, m);
export const checkMilestoneDescription = (value: unknown, m: Messages = loadedMessages()) =>
  checkText(value, { label: 'description', max: MILESTONE_DESCRIPTION_MAX, multiline: true }, m);

// ---------------------------------------------------------------------------------------------------------
// Days ('YYYY-MM-DD', no time, no zone)

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const utcOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** A real calendar day written as YYYY-MM-DD (2026-02-30 isn't one) */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Planning dates (a project's start / target, a milestone's start / end) stay within these years. A date
 * field takes any year up to 275760: a typo year (0202, 2206, 9999) would stretch the timeline over centuries
 * — or past what a Date can hold, breaking the project page for the whole team
 */
export const PLAN_YEAR_MIN = 2000;
export const PLAN_YEAR_MAX = 2099;
export const PLAN_DATE_MIN = `${PLAN_YEAR_MIN}-01-01`;
export const PLAN_DATE_MAX = `${PLAN_YEAR_MAX}-12-31`;

export const isPlanDateKey = (value: unknown): value is string =>
  isDateKey(value) && value >= PLAN_DATE_MIN && value <= PLAN_DATE_MAX;

/**
 * The message for a planning date outside those years, else null. `label` names the field: the dictionary's
 * own (m.projects.rules.labels.endDate …) — any other text works too
 */
export const planDateError = (value: string | null | undefined, label: string, m: Messages = loadedMessages()): string | null =>
  value && !isPlanDateKey(value) ? m.projects.rules.planYears(label, PLAN_YEAR_MIN, PLAN_YEAR_MAX) : null;

/** A planning date: undefined = not sent; null / '' = none; a real day within the planning years → it */
export function checkDateKey(value: unknown, label: string, m: Messages = loadedMessages()): Checked<string | null | undefined> {
  if (value === undefined) return ok(undefined);
  if (value === null || value === '') return ok(null);
  if (!isDateKey(value)) return fail(m.projects.rules.notADate(label));
  const outside = planDateError(value, label, m);
  return outside ? fail(outside) : ok(value);
}

/** b − a in days (both YYYY-MM-DD) */
export const daysBetween = (a: string, b: string) => Math.round((utcOf(b) - utcOf(a)) / DAY_MS);

export function addDaysToKey(key: string, days: number): string {
  return new Date(utcOf(key) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The day of a task date from the API (stored at UTC midnight → its first 10 characters), or null */
export const taskDayKey = (value: string | Date | null | undefined): string | null => {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  return value.length >= 10 ? value.slice(0, 10) : null;
};

/** Today in the browser's zone (the client); the server passes its own UTC day */
export function localTodayKey(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Start ≤ end when both are set → null; otherwise the sentence to show */
export function checkDateRange(start: string | null | undefined, end: string | null | undefined, m: Messages = loadedMessages()): string | null {
  return start && end && end < start ? m.projects.rules.dateRange : null;
}

// ---------------------------------------------------------------------------------------------------------
// Links, details, colors

/** http(s):// with a host, or mailto: — nothing else may become a link (no javascript:, data:, relative…) */
export function isSafeHref(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > LINK_URL_MAX) return false;
  if (/[\s\u0000-\u001F\u007F-\u009F]/.test(value)) return false;
  // Invisible characters a reader can't see — direction marks / overrides / isolates (U+202E shows
  // "…/\u202Egpj.exe" as "…/exe.jpg"), zero-width ones, the BOM: a real address never needs them
  if (/[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol === 'mailto:') return url.pathname.length > 0;
  return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.length > 0;
}

/**
 * What the user typed in a link field → a URL to store, or null when it can't be one.
 * "example.com/x" → https://example.com/x, "dana@example.com" → mailto:dana@example.com.
 */
export function normalizeLinkInput(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  if (isSafeHref(text)) return text;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(text)) return `mailto:${text}`;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[^\s/]+\.[^\s/]+/.test(text)) {
    const url = `https://${text}`;
    return isSafeHref(url) ? url : null;
  }
  return null;
}

export function checkDetails(value: unknown, m: Messages = loadedMessages()): Checked<ProjectDetail[] | undefined> {
  const r = m.projects.rules;
  if (value === undefined) return ok(undefined);
  if (value === null) return ok([]);
  if (!Array.isArray(value)) return fail(r.detailsList);
  const details: ProjectDetail[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return fail(r.detailShape);
    const label = checkText((entry as ProjectDetail).label ?? '', { label: 'detailLabel', max: DETAIL_LABEL_MAX }, m);
    const text = checkText((entry as ProjectDetail).value ?? '', { label: 'detailValue', max: DETAIL_VALUE_MAX }, m);
    if (label.error !== undefined) return fail(label.error);
    if (text.error !== undefined) return fail(text.error);
    if (!label.value && !text.value) continue; // an empty row is just dropped
    if (!label.value) return fail(r.detailLabel);
    details.push({ label: label.value, value: text.value ?? '' });
  }
  if (details.length > MAX_PROJECT_DETAILS) return fail(r.detailsMax(MAX_PROJECT_DETAILS));
  return ok(details);
}

export function checkLinks(value: unknown, m: Messages = loadedMessages()): Checked<ProjectLink[] | undefined> {
  const r = m.projects.rules;
  if (value === undefined) return ok(undefined);
  if (value === null) return ok([]);
  if (!Array.isArray(value)) return fail(r.linksList);
  const links: ProjectLink[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return fail(r.linkAddress);
    const label = checkText((entry as ProjectLink).label ?? '', { label: 'linkName', max: LINK_LABEL_MAX }, m);
    if (label.error !== undefined) return fail(label.error);
    const rawUrl = (entry as ProjectLink).url;
    if ((rawUrl === undefined || rawUrl === null || rawUrl === '') && !label.value) continue;
    if (!isSafeHref(rawUrl)) return fail(r.linkScheme);
    links.push({ label: label.value ?? '', url: rawUrl });
  }
  if (links.length > MAX_PROJECT_LINKS) return fail(r.linksMax(MAX_PROJECT_LINKS));
  return ok(links);
}

export function checkColor(value: unknown, m: Messages = loadedMessages()): Checked<ProjectColor | undefined> {
  if (value === undefined) return ok(undefined);
  return isProjectColor(value) ? ok(value) : fail(m.projects.rules.color);
}

export function checkTaskType(value: unknown, m: Messages = loadedMessages()): Checked<TaskType | undefined> {
  if (value === undefined) return ok(undefined);
  return isTaskType(value) ? ok(value) : fail(m.projects.rules.taskType);
}

/** undefined = not sent; null / '' = none */
export function checkEffort(value: unknown, m: Messages = loadedMessages()): Checked<TaskEffort | null | undefined> {
  if (value === undefined) return ok(undefined);
  if (value === null || value === '') return ok(null);
  return isTaskEffort(value) ? ok(value) : fail(m.projects.rules.effort);
}

// ---------------------------------------------------------------------------------------------------------
// Stages

const STAGE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The whole new stage list (PATCH { stages }) → stages to store. An entry whose id is one of `known` keeps
 * it; any other entry (no id, or an id the project never had) gets `makeId()`. Names: 1–30 characters,
 * unique (case-insensitive). Every group keeps at least one stage; at most 12. A missing color → slate.
 */
export function checkStages(
  value: unknown,
  known: ReadonlySet<string>,
  makeId: () => string,
  m: Messages = loadedMessages()
): Checked<ProjectStage[]> {
  const r = m.projects.rules;
  if (!Array.isArray(value)) return fail(r.stagesList);
  if (value.length > MAX_STAGES) return fail(r.stagesMax(MAX_STAGES));
  const stages: ProjectStage[] = [];
  const names = new Set<string>();
  const ids = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return fail(r.stageShape);
    const raw = entry as Partial<ProjectStage>;
    const name = checkText(raw.name, { label: 'stageName', max: STAGE_NAME_MAX, required: true }, m);
    if (name.error !== undefined || name.value === undefined) return fail(name.error ?? r.stageName);
    if (!isStageGroup(raw.group)) return fail(r.stageGroup(name.value));
    if (raw.color !== undefined && !isProjectColor(raw.color)) return fail(r.stageColor(name.value));
    const key = name.value.toLocaleLowerCase();
    if (names.has(key)) return fail(r.stageDuplicate(name.value));
    names.add(key);
    let id = typeof raw.id === 'string' && STAGE_ID.test(raw.id) && known.has(raw.id) ? raw.id : makeId();
    if (ids.has(id)) id = makeId(); // the same known id sent twice: the second one is a new stage
    ids.add(id);
    stages.push({ id, name: name.value, group: raw.group, color: raw.color ?? 'slate' });
  }
  const missing = STAGE_GROUPS.filter((group) => !stages.some((stage) => stage.group === group));
  if (missing.length > 0) return fail(r.groupsMissing(missing.map((g) => m.projects.group[g])));
  return ok(stages);
}

/** A new project's stages (DEFAULT_STAGES) with their names in the dictionary's language */
export function defaultStages(m: Messages = loadedMessages()): Array<Omit<ProjectStage, 'id'>> {
  const names = m.projects.defaultStages;
  const keys = ['notStarted', 'inProgress', 'inReview', 'done'] as const;
  return DEFAULT_STAGES.map((stage, i) => ({ ...stage, name: keys[i] ? names[keys[i]] : stage.name }));
}

export const stageById = (stages: readonly ProjectStage[], id: string | null | undefined) =>
  id ? stages.find((stage) => stage.id === id) : undefined;

export const firstStageOf = (stages: readonly ProjectStage[], group: StageGroup) => stages.find((stage) => stage.group === group);

/** A status set from outside the project → the current stage when it's already in that group, else the group's first */
export function stageForStatus(stages: readonly ProjectStage[], status: StageGroup, currentStageId?: string | null) {
  const current = stageById(stages, currentStageId);
  return current && current.group === status ? current : firstStageOf(stages, status);
}

/** A task's group: its stage's when the stage is known, else its stored status */
export function groupOfTask(task: Pick<Task, 'status' | 'stageId'>, stages: readonly ProjectStage[]): StageGroup {
  return stageById(stages, task.stageId)?.group ?? (isStageGroup(task.status) ? task.status : 'todo');
}

/** The stage a task shows in: its own, or (unknown / missing id) the first stage of its group */
export function stageOfTask(task: Pick<Task, 'status' | 'stageId'>, stages: readonly ProjectStage[]): ProjectStage | undefined {
  return stageById(stages, task.stageId) ?? firstStageOf(stages, groupOfTask(task, stages));
}

/** Stages deleted by a new list → the stage their tasks move to (the first of the same group in the new list) */
export function stageReplacements(before: readonly ProjectStage[], after: readonly ProjectStage[]): Map<string, string> {
  const moves = new Map<string, string>();
  for (const stage of before) {
    if (after.some((s) => s.id === stage.id)) continue;
    const target = firstStageOf(after, stage.group);
    if (target) moves.set(stage.id, target.id);
  }
  return moves;
}

/** Kept stages whose group changed → their tasks' new status */
export function regroupedStages(before: readonly ProjectStage[], after: readonly ProjectStage[]): Array<{ id: string; group: StageGroup }> {
  return after
    .filter((stage) => {
      const old = before.find((s) => s.id === stage.id);
      return old !== undefined && old.group !== stage.group;
    })
    .map(({ id, group }) => ({ id, group }));
}

/** A task moving to another project: a stage of the same name and group there, else that group's first stage */
export function stageInOtherProject(
  task: Pick<Task, 'status' | 'stageId'>,
  from: readonly ProjectStage[],
  to: readonly ProjectStage[]
): ProjectStage | undefined {
  const group = groupOfTask(task, from);
  const name = stageById(from, task.stageId)?.name.toLocaleLowerCase();
  return (name && to.find((s) => s.group === group && s.name.toLocaleLowerCase() === name)) || firstStageOf(to, group);
}

// ---------------------------------------------------------------------------------------------------------
// Progress

type ProgressTask = Pick<Task, 'status' | 'stageId'>;

export interface Progress {
  total: number;
  todo: number;
  inProgress: number;
  done: number;
  /** done / total, null when there are no tasks (no data ≠ 0%) */
  ratio: number | null;
  /** Every stage in project order, with how many tasks show in it */
  byStage: Array<{ stage: ProjectStage; count: number }>;
}

export function progressOf(tasks: readonly ProgressTask[], stages: readonly ProjectStage[]): Progress {
  const perStage = new Map<string, number>(stages.map((stage) => [stage.id, 0]));
  let todo = 0;
  let inProgress = 0;
  let done = 0;
  for (const task of tasks) {
    const group = groupOfTask(task, stages);
    if (group === 'done') done++;
    else if (group === 'in-progress') inProgress++;
    else todo++;
    const stage = stageOfTask(task, stages);
    if (stage) perStage.set(stage.id, (perStage.get(stage.id) ?? 0) + 1);
  }
  const total = tasks.length;
  return {
    total,
    todo,
    inProgress,
    done,
    ratio: total > 0 ? done / total : null,
    byStage: stages.map((stage) => ({ stage, count: perStage.get(stage.id) ?? 0 })),
  };
}

/** The tasks of one milestone (null = "No milestone") */
export const tasksOfMilestone = <T extends Pick<Task, 'milestoneId'>>(tasks: readonly T[], milestoneId: string | null) =>
  tasks.filter((task) => (task.milestoneId ?? null) === milestoneId);

/** 0.714… → "71%" (rounded down, so "100%" only when everything is done) */
export const percentLabel = (ratio: number | null) => (ratio === null ? '—' : `${Math.floor(ratio * 100)}%`);

// ---------------------------------------------------------------------------------------------------------
// Milestones

export const sortMilestones = <T extends Pick<Milestone, 'order' | 'createdAt'>>(milestones: readonly T[]) =>
  [...milestones].sort((a, b) => a.order - b.order || String(a.createdAt).localeCompare(String(b.createdAt)));

/** The days a milestone covers (one date alone = that single day), or null when it has none */
export function milestoneSpan(milestone: Pick<Milestone, 'startDate' | 'endDate'>): { start: string; end: string } | null {
  // A date outside the planning years (stored before they were checked) counts as no date — never a
  // timeline centuries wide
  const startKey = isPlanDateKey(milestone.startDate) ? milestone.startDate : null;
  const endKey = isPlanDateKey(milestone.endDate) ? milestone.endDate : null;
  const start = startKey ?? endKey;
  const end = endKey ?? startKey;
  return start && end ? { start, end } : null;
}

/** Length in days, both ends counted ("Dec 1 – Dec 7" = 7) */
export function spanDays(milestone: Pick<Milestone, 'startDate' | 'endDate'>): number | null {
  const span = milestoneSpan(milestone);
  return span ? daysBetween(span.start, span.end) + 1 : null;
}

/** Today falls within its dates */
export function isRunning(milestone: Pick<Milestone, 'startDate' | 'endDate'>, todayKey: string): boolean {
  const span = milestoneSpan(milestone);
  return !!span && span.start <= todayKey && todayKey <= span.end;
}

/** Milestones running today, in order */
export const runningMilestones = <T extends Milestone>(milestones: readonly T[], todayKey: string) =>
  sortMilestones(milestones).filter((m) => isRunning(m, todayKey));

/** "Now": the first running milestone, else the next one to start, else null */
export function currentMilestone<T extends Milestone>(milestones: readonly T[], todayKey: string): T | null {
  const running = runningMilestones(milestones, todayKey);
  if (running.length > 0) return running[0];
  let next: T | null = null;
  let nextStart = '';
  for (const milestone of sortMilestones(milestones)) {
    const span = milestoneSpan(milestone);
    if (span && span.start > todayKey && (!next || span.start < nextStart)) {
      next = milestone;
      nextStart = span.start;
    }
  }
  return next;
}

/**
 * done — has tasks and all are done · running — today within its dates · upcoming — starts later ·
 * overdue — ended with work left · ended — ended with no tasks at all · undated — no dates
 */
/** Its label: m.projects.milestoneState[state] */
export type MilestoneState = 'done' | 'running' | 'upcoming' | 'overdue' | 'ended' | 'undated';

export function milestoneState(
  milestone: Pick<Milestone, 'startDate' | 'endDate'>,
  progress: Pick<Progress, 'total' | 'done'>,
  todayKey: string
): MilestoneState {
  if (progress.total > 0 && progress.done === progress.total) return 'done';
  const span = milestoneSpan(milestone);
  if (!span) return 'undated';
  if (span.end < todayKey) return progress.total === 0 ? 'ended' : 'overdue';
  if (span.start > todayKey) return 'upcoming';
  return 'running';
}

// ---------------------------------------------------------------------------------------------------------
// Summary card

const timeOf = (value: string | Date | null | undefined) => {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return isNaN(time) ? 0 : time;
};

export interface ProjectSummaryLists<T> {
  /** In an In-progress stage, the most recently changed first */
  inProgress: T[];
  /** Done, the most recently completed first (done tasks without a completion time last) */
  recentlyDone: T[];
  /** Every task, newest first */
  recentlyAdded: T[];
}

export function projectSummary<T extends Task>(tasks: readonly T[], stages: readonly ProjectStage[], limit = 5): ProjectSummaryLists<T> {
  const inProgress = tasks
    .filter((t) => groupOfTask(t, stages) === 'in-progress')
    .sort((a, b) => timeOf(b.updatedAt ?? b.createdAt) - timeOf(a.updatedAt ?? a.createdAt));
  const recentlyDone = tasks
    .filter((t) => groupOfTask(t, stages) === 'done')
    .sort((a, b) => timeOf(b.completedAt) - timeOf(a.completedAt) || timeOf(b.updatedAt) - timeOf(a.updatedAt));
  const recentlyAdded = [...tasks].sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt));
  return {
    inProgress: inProgress.slice(0, limit),
    recentlyDone: recentlyDone.slice(0, limit),
    recentlyAdded: recentlyAdded.slice(0, limit),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Ticket content

const MARKS = ['bold', 'italic', 'underline'] as const;

const sameMarks = (a: TextRun, b: TextRun) => MARKS.every((mark) => !!a[mark] === !!b[mark]) && (a.href ?? '') === (b.href ?? '');

function checkRuns(value: unknown, m: Messages): Checked<TextRun[]> {
  const r = m.projects.rules;
  if (!Array.isArray(value)) return fail(r.contentMalformedPart('text'));
  const runs: TextRun[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || typeof (entry as TextRun).text !== 'string') {
      return fail(r.contentMalformedPart('text'));
    }
    const raw = entry as TextRun;
    // Newlines inside a run are soft line breaks (kept); other controls and bidi marks go
    const text = raw.text.normalize('NFC').replace(BIDI_MARKS, '').replace(/\r\n?/g, '\n').replace(CONTROLS, '');
    if (!text) continue;
    const run: TextRun = { text };
    for (const mark of MARKS) if (raw[mark] === true) run[mark] = true;
    if (raw.href !== undefined && raw.href !== null && raw.href !== '') {
      if (!isSafeHref(raw.href)) return fail(r.contentLink);
      run.href = raw.href;
    }
    const last = runs[runs.length - 1];
    if (last && sameMarks(last, run)) last.text += run.text;
    else runs.push(run);
  }
  return ok(runs);
}

function checkBlock(value: unknown, m: Messages): Checked<ContentBlock | null> {
  const r = m.projects.rules;
  if (!value || typeof value !== 'object') return fail(r.contentMalformedPart('block'));
  const raw = value as { type?: unknown; level?: unknown; runs?: unknown; items?: unknown };
  switch (raw.type) {
    case 'paragraph':
    case 'quote': {
      const runs = checkRuns(raw.runs, m);
      return runs.error !== undefined ? fail(runs.error) : ok({ type: raw.type, runs: runs.value });
    }
    case 'heading': {
      if (raw.level !== 1 && raw.level !== 2 && raw.level !== 3) return fail(r.contentMalformedPart('heading level'));
      const runs = checkRuns(raw.runs, m);
      if (runs.error !== undefined) return fail(runs.error);
      return ok(runs.value.length > 0 ? { type: 'heading', level: raw.level, runs: runs.value } : null);
    }
    case 'bullet':
    case 'numbered': {
      if (!Array.isArray(raw.items)) return fail(r.contentMalformedPart('list'));
      if (raw.items.length > CONTENT_MAX_LIST_ITEMS) return fail(r.contentListMax(CONTENT_MAX_LIST_ITEMS));
      const items: TextRun[][] = [];
      for (const item of raw.items) {
        const runs = checkRuns(item, m);
        if (runs.error !== undefined) return fail(runs.error);
        if (runs.value.length > 0) items.push(runs.value);
      }
      return ok(items.length > 0 ? { type: raw.type, items } : null);
    }
    default:
      return fail(r.contentBlockType);
  }
}

const blockIsEmpty = (block: ContentBlock) =>
  'runs' in block ? block.runs.every((run) => !run.text.trim()) : block.items.length === 0;

/** Nothing worth keeping: no blocks, or only empty paragraphs / quotes */
export const isContentEmpty = (content: TaskContent | null | undefined) => !content || content.blocks.every(blockIsEmpty);

/**
 * undefined = not sent; null = no content; otherwise the content cleaned to our format (unknown keys dropped,
 * empty runs / headings / lists dropped, adjacent runs with the same marks merged, links http(s) / mailto
 * only) — or why it can't be stored. Empty content → null. At most 2000 blocks and 100 KB of JSON.
 */
export function checkContent(value: unknown, m: Messages = loadedMessages()): Checked<TaskContent | null | undefined> {
  const r = m.projects.rules;
  if (value === undefined) return ok(undefined);
  if (value === null) return ok(null);
  if (typeof value !== 'object' || (value as TaskContent).v !== 1 || !Array.isArray((value as TaskContent).blocks)) {
    return fail(r.contentMalformed);
  }
  const rawBlocks = (value as TaskContent).blocks;
  if (rawBlocks.length > CONTENT_MAX_BLOCKS) return fail(r.contentBlocksMax(CONTENT_MAX_BLOCKS));
  const blocks: ContentBlock[] = [];
  for (const raw of rawBlocks) {
    const block = checkBlock(raw, m);
    if (block.error !== undefined) return fail(block.error);
    if (block.value) blocks.push(block.value);
  }
  // Empty paragraphs at the very start / end carry nothing
  while (blocks.length > 0 && blockIsEmpty(blocks[0])) blocks.shift();
  while (blocks.length > 0 && blockIsEmpty(blocks[blocks.length - 1])) blocks.pop();
  if (blocks.length === 0) return ok(null);
  const content: TaskContent = { v: 1, blocks };
  if (new TextEncoder().encode(JSON.stringify(content)).length > CONTENT_MAX_BYTES) {
    return fail(r.contentTooLong);
  }
  return ok(content);
}

const runsText = (runs: readonly TextRun[]) => runs.map((run) => run.text).join('');

/** Plain text of the content (search, CSV, previews): one line per block / list item */
export function contentText(content: TaskContent | null | undefined): string {
  if (!content) return '';
  return content.blocks
    .map((block) =>
      'runs' in block
        ? runsText(block.runs)
        : block.items.map((item, i) => `${block.type === 'numbered' ? `${i + 1}.` : '•'} ${runsText(item)}`).join('\n')
    )
    .join('\n');
}
