import type { TaskType } from '@/types/project';
import type { DueTone } from '@/components/projects/board/boardModel';

// Stage 4 — class strings shared by the live board's views (static, so Tailwind's JIT sees every one).
// Kept out of the component files so those stay Fast Refresh boundaries.

/** Type icon color — the icon's shape and its label carry the meaning, the hue only helps scanning */
export const TASK_TYPE_TONE: Record<TaskType, string> = {
  task: 'text-tone-blue',
  feature: 'text-tone-lav',
  bug: 'text-rose-300',
  improvement: 'text-tone-green',
};

export const DUE_TONE: Record<DueTone, string> = {
  overdue: 'text-red-300 font-semibold',
  today: 'text-pink-300 font-semibold',
  normal: 'text-ink-muted',
};

export const PRIMARY_BUTTON =
  'focus-ring inline-flex h-9 flex-none items-center gap-2 whitespace-nowrap rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white transition-[filter] hover:brightness-110 motion-reduce:transition-none';

export const GHOST_BUTTON =
  'focus-ring inline-flex h-9 flex-none items-center gap-2 whitespace-nowrap rounded-tm-sm border border-line-strong px-3.5 text-sm font-medium text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none';

/** Small square icon button (column "+", menus) — the touch area grows to 36px */
export const ICON_BUTTON =
  'focus-ring touch-hit grid h-8 w-8 flex-none place-items-center rounded-lg text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink motion-reduce:transition-none';

/** A pill-shaped native select in the toolbar (the text is 16px on phones: no iOS zoom) */
export const FILTER_SELECT_WRAP =
  'relative inline-flex h-10 min-w-0 items-center rounded-full border bg-white/[0.03] transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25 md:h-9';

export const FILTER_SELECT =
  'h-full min-w-0 max-w-[13rem] cursor-pointer appearance-none truncate rounded-full bg-transparent pe-8 ps-8 text-base font-medium text-ink outline-none md:text-sm [&_optgroup]:bg-surface [&_option]:bg-surface';

/** A select / date input inside a table cell: quiet until hovered or focused (the text color is the caller's) */
export const CELL_CONTROL =
  'h-9 w-full min-w-0 cursor-pointer appearance-none rounded-lg border border-transparent bg-transparent px-2 text-sm outline-none transition-colors hover:border-line-strong hover:bg-white/[0.03] focus:border-tone-primary focus:bg-white/[0.04] focus:ring-1 focus:ring-tone-primary disabled:cursor-wait [&_optgroup]:bg-surface [&_option]:bg-surface motion-reduce:transition-none';

export const POPUP_PANEL =
  'fixed z-50 rounded-tm-sm border border-line-strong bg-surface-3 p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]';

export const MENU_ITEM =
  'focus-ring flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 text-start text-sm text-ink transition-colors hover:bg-white/[0.06] focus:bg-white/[0.06] motion-reduce:transition-none';
