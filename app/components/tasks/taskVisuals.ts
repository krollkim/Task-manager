import type { Task } from '@/types/types';
import type { IconName } from '@/components/ui/Icon';
import type { Messages } from '@/i18n/messages';
import type { Locale } from '@/i18n/locale';
import { formatDate } from '@/utils/format';
import { formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';

/* ==================== Shared task visuals (TaskCard, TaskListItem, KanbanBoard, TaskBoard, the task sheet) ====
   Moved out of TaskCard.tsx (wave 7): a component file that also exports constants / hooks isn't a Fast
   Refresh boundary, so every edit to the card reloaded the whole page in dev.

   Colors follow Task Manager Redesign.html: low = blue, medium = yellow, high = rose. Urgent is not in the
   design (it has 3 levels) → red with a filled, bold pill so it reads stronger than high.
   Bar / ring / dot / tint use the design token. Pill *text* uses a lighter shade where the token is under
   4.5:1 on its own tinted pill (blue 3.8, rose 3.3, pink 3.0, red 2.9); yellow and green pass as-is. */

export type TaskPriority = NonNullable<Task['priority']>;

export const PRIORITY_ORDER: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export const TASK_PRIORITY: Record<TaskPriority, {
  dot: string;     // swatch (menus, dialog segments)
  bar: string;     // card's 3px left bar
  ring: string;    // check button ring + its hover tint
  pill: string;    // priority pill
  pressed: string; // selected segment in the task dialog
}> = {
  low: {
    dot: 'bg-tone-blue',
    bar: 'before:bg-tone-blue',
    ring: 'border-tone-blue hover:bg-tone-blue/20',
    pill: 'bg-tone-blue/15 border-tone-blue/30 text-blue-300 font-semibold',
    pressed: 'border-tone-blue/60 bg-tone-blue/15',
  },
  medium: {
    dot: 'bg-tone-yellow',
    bar: 'before:bg-tone-yellow',
    ring: 'border-tone-yellow hover:bg-tone-yellow/20',
    pill: 'bg-tone-yellow/15 border-tone-yellow/30 text-tone-yellow font-semibold',
    pressed: 'border-tone-yellow/60 bg-tone-yellow/15',
  },
  high: {
    dot: 'bg-tone-rose',
    bar: 'before:bg-tone-rose',
    ring: 'border-tone-rose hover:bg-tone-rose/20',
    pill: 'bg-tone-rose/15 border-tone-rose/30 text-rose-300 font-semibold',
    pressed: 'border-tone-rose/60 bg-tone-rose/15',
  },
  urgent: {
    dot: 'bg-tone-red',
    bar: 'before:bg-tone-red',
    ring: 'border-tone-red hover:bg-tone-red/20',
    pill: 'bg-tone-red/30 border-tone-red/70 text-white font-bold',
    pressed: 'border-tone-red/70 bg-tone-red/25',
  },
};

/** The words are in the dictionary: t.common.status[status] */
export const TASK_STATUS: Record<Task['status'], { pill: string; icon: IconName }> = {
  todo:          { icon: 'status-todo',     pill: 'bg-tone-blue/15 border-tone-blue/30 text-blue-300 font-semibold' },
  'in-progress': { icon: 'status-progress', pill: 'bg-tone-yellow/15 border-tone-yellow/30 text-tone-yellow font-semibold' },
  done:          { icon: 'status-done',     pill: 'bg-tone-green/15 border-tone-green/30 text-tone-green font-semibold' },
};

export const STATUS_ORDER: Task['status'][] = ['todo', 'in-progress', 'done'];

/**
 * The one status button on every card (Kim, 2026-12-02): the next step, labelled — replaces the old
 * "Change status" cycle (and the board's › button, which did the same thing). The tone is the destination's.
 * The word on it is in the dictionary: t.tasks.step[status].
 */
export const NEXT_STEP: Record<Task['status'], { to: Task['status']; icon: IconName; tone: string }> = {
  todo: {
    to: 'in-progress',
    icon: 'play',
    tone: 'border-tone-yellow/35 text-tone-yellow hover:bg-tone-yellow/10 hover:border-tone-yellow/60',
  },
  'in-progress': {
    to: 'done',
    icon: 'check',
    tone: 'border-tone-green/35 text-tone-green hover:bg-tone-green/10 hover:border-tone-green/60',
  },
  done: {
    to: 'todo',
    icon: 'rotate-ccw',
    tone: 'border-line-strong text-ink-muted hover:text-ink hover:bg-white/[0.06]',
  },
};

/** "Start — move to In progress": the visible word first (label in name), then where the task goes */
export const nextStepLabel = (status: Task['status'], t: Messages) => {
  const from = NEXT_STEP[status] ? status : 'todo';
  return t.tasks.step.label(t.tasks.step[from], t.common.status[NEXT_STEP[from].to]);
};

/** Design `.pill`: 24px high, 12px. Weight and colors come from the variant. */
export const PILL = 'inline-flex items-center gap-1.5 h-6 px-[9px] rounded-full border text-xs whitespace-nowrap';

const DUE_PILL = {
  none:    'border-dashed border-line-strong text-ink-muted font-medium',
  normal:  'bg-white/[0.04] border-line text-ink-muted font-medium',
  today:   'bg-tone-pink/10 border-tone-pink/30 text-pink-300 font-semibold',
  overdue: 'bg-tone-red/10 border-tone-red/40 text-red-300 font-semibold',
};

/** Due pill: ghost by default, pink "Due today", red alert when past and not done. */
export const getDueInfo = (
  task: Task,
  t: Messages,
  locale: Locale
): { tone: string; icon: IconName; label: string; ariaLabel: string } => {
  const due = t.tasks.due;
  if (!task.dueDate) {
    return { tone: DUE_PILL.none, icon: 'calendar', label: due.add, ariaLabel: due.addLabel };
  }
  // Due dates are stored at UTC midnight → the calendar day is the string's date part, not the local reading
  const key = toDateKey(task.dueDate);
  const today = formatLocalDate(new Date());
  const day = formatDate(parseLocalDate(key), locale, { month: 'short', day: 'numeric' });
  const open = task.status !== 'done';
  if (open && key === today) {
    return { tone: DUE_PILL.today, icon: 'calendar', label: due.today, ariaLabel: due.todayLabel };
  }
  if (open && key < today) {
    return { tone: DUE_PILL.overdue, icon: 'alert', label: due.overdue(day), ariaLabel: due.overdueLabel(day) };
  }
  return { tone: DUE_PILL.normal, icon: 'calendar', label: due.on(day), ariaLabel: due.onLabel(day) };
};
