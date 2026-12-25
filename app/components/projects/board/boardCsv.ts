import type { Task } from '@/types/types';
import type { TeamMemberView } from '@/types/social';
import {
  STAGE_GROUP_LABEL,
  TASK_EFFORT_LABEL,
  TASK_TYPE_LABEL,
  type Milestone,
  type ProjectStage,
} from '@/types/project';
import { groupOfTask, stageOfTask, taskDayKey } from '@/lib/projectRules';
import { TASK_PRIORITY } from '@/components/tasks/taskVisuals';
import { priorityOf } from '@/components/projects/board/boardModel';

// Stage 4 — the table's "Export CSV", built in the browser (no library). RFC 4180: fields with a quote,
// comma or line break are quoted, quotes doubled, CRLF between records. A UTF-8 BOM first so Excel reads
// Hebrew right. A cell starting with = + - @ (or tab / CR) gets a leading ' so a spreadsheet never runs it
// as a formula (CSV injection).

export const CSV_BOM = '\uFEFF';

/** One field, escaped */
export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows → the whole file's text (BOM included) */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>): string {
  return `${CSV_BOM}${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export const TASK_CSV_HEADER = [
  'Ticket',
  'Type',
  'Stage',
  'Status',
  'Priority',
  'Effort',
  'Milestone',
  'Assignee',
  'Start',
  'Due',
  'Tags',
  'Summary',
] as const;

export interface CsvContext {
  stages: readonly ProjectStage[];
  milestones: readonly Milestone[];
  members: readonly TeamMemberView[];
}

/** The tasks as a CSV file's text, in the given order — names, not ids; days as YYYY-MM-DD */
export function tasksCsv(tasks: readonly Task[], ctx: CsvContext): string {
  const milestoneName = new Map(ctx.milestones.map((m) => [m._id, m.name]));
  const memberName = new Map(ctx.members.map((m) => [m.user.id, m.user.name]));
  const rows = tasks.map((task) => [
    task.task ?? '',
    TASK_TYPE_LABEL[task.taskType ?? 'task'] ?? 'Task',
    stageOfTask(task, ctx.stages)?.name ?? '',
    STAGE_GROUP_LABEL[groupOfTask(task, ctx.stages)],
    TASK_PRIORITY[priorityOf(task)].label,
    task.effort ? TASK_EFFORT_LABEL[task.effort] ?? '' : '',
    (task.milestoneId && milestoneName.get(task.milestoneId)) || '',
    task.assigneeId ? memberName.get(task.assigneeId) ?? 'Former member' : '',
    taskDayKey(task.startDate) ?? '',
    taskDayKey(task.dueDate) ?? '',
    (task.tags ?? []).join(', '),
    task.description ?? '',
  ]);
  return toCsv([TASK_CSV_HEADER, ...rows]);
}

/** "<project>-tasks-YYYY-MM-DD.csv" — characters a file name can't hold dropped, spaces → "-", Hebrew kept */
export function csvFileName(projectName: string, todayKey: string): string {
  const base = projectName
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  const short = Array.from(base).slice(0, 60).join('');
  return `${short || 'project'}-tasks-${todayKey}.csv`;
}

/** Browser only: saves `text` as a file through a temporary link */
export function downloadTextFile(fileName: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
