// Stage 4 — class strings for the milestones timeline and its sheet (PT). No React: a component module that
// also exports constants makes Next reload the page instead of hot-swapping it.

export const SEG = 'inline-flex gap-0.5 rounded-xl border border-line bg-white/[0.04] p-1';
export const segButton = (pressed: boolean) =>
  `focus-ring touch-hit inline-flex h-8 items-center rounded-[9px] px-3 text-sm font-medium transition-colors motion-reduce:transition-none ${
    pressed ? 'bg-tone-primary text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]' : 'text-ink-muted hover:text-ink'
  }`;

export const PRIMARY_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';
export const SECONDARY_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-tm-sm border border-line-strong px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none';
export const GHOST_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm px-4 text-sm font-semibold text-ink-muted transition-colors hover:bg-white/[0.05] hover:text-ink disabled:cursor-not-allowed disabled:opacity-60';
export const DANGER_BTN =
  'focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm px-3 text-sm font-semibold text-rose-300 transition-colors hover:bg-tone-rose/10 disabled:cursor-not-allowed disabled:opacity-60';
export const SMALL_BTN =
  'focus-ring touch-hit inline-flex h-8 items-center gap-1.5 rounded-tm-sm border border-line-strong px-2.5 text-xs font-semibold text-ink transition-colors hover:bg-white/[0.05] aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent';

export const FIELD = 'flex flex-col gap-1.5';
export const LABEL = 'text-xs font-medium text-ink-muted';
export const INPUT =
  'h-[42px] w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none transition-colors [color-scheme:dark] placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary aria-[invalid=true]:border-tone-rose/70';
export const TEXTAREA =
  'min-h-[88px] w-full resize-y rounded-tm-sm border border-line bg-white/[0.04] px-3 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary aria-[invalid=true]:border-tone-rose/70';
export const FIELD_ERROR = 'flex items-start gap-1.5 text-xs text-rose-300';
export const ERROR_BOX =
  'flex items-start gap-2 rounded-tm-sm border border-tone-rose/30 bg-tone-rose/10 px-3 py-2 text-sm text-rose-300';
export const SECTION_TITLE = 'text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal';

/** Stage group swatches (the board's meaning: to do blue, in progress yellow, done green) */
export const GROUP_SWATCH = {
  todo: 'bg-tone-blue',
  'in-progress': 'bg-tone-yellow',
  done: 'bg-tone-green',
} as const;
