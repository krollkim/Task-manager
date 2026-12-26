'use client';

import React, { useRef } from 'react';
import type { Task } from '@/types/types';
import type { ProjectStage } from '@/types/project';
import { useLocale, useT } from '@/i18n/LocaleContext';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { PILL, TASK_PRIORITY } from '@/components/tasks/taskVisuals';
import { PROJECT_COLOR_HEX, STAGE_GROUP_ICON, TASK_TYPE_ICON, pillStyle } from '@/components/projects/projectVisuals';
import type { AssigneeInfo } from '@/components/dashboard/taskScope';
import { priorityOf, type DueInfo } from '@/components/projects/board/boardModel';
import { DUE_TONE, GHOST_BUTTON, PRIMARY_BUTTON, TASK_TYPE_TONE } from '@/components/projects/board/boardVisuals';

// Stage 4 — small pieces every live board view shares. Components only (Fast Refresh boundary); the class
// strings live in boardVisuals.ts, the rules in boardModel.ts.

/** Type icon (its name for screen readers and as a tooltip); `showLabel` prints the name too */
export function TypeMark({ task, showLabel = false, className = '' }: { task: Pick<Task, 'taskType'>; showLabel?: boolean; className?: string }) {
  const t = useT();
  const type = task.taskType ?? 'task';
  const label = t.projects.taskType[type] ?? t.projects.taskType.task;
  return (
    <span className={`inline-flex flex-none items-center gap-1.5 ${className}`} title={label}>
      <Icon name={TASK_TYPE_ICON[type] ?? 'tasks'} className={`h-4 w-4 ${TASK_TYPE_TONE[type] ?? 'text-tone-blue'}`} />
      {showLabel ? <span className="text-xs font-medium text-ink-muted">{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );
}

/** Stage pill: its color as a tint + dot, the name always printed */
export function StagePill({ stage, className = '' }: { stage: ProjectStage | undefined; className?: string }) {
  const t = useT();
  if (!stage) return null;
  return (
    <span
      className={`${PILL} max-w-[11rem] font-medium text-ink ${className}`}
      style={pillStyle(stage.color)}
      title={t.projects.board.pieces.stageTitle(stage.name, t.projects.group[stage.group])}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full" style={{ backgroundColor: PROJECT_COLOR_HEX[stage.color] }} />
      <span className="sr-only">{t.projects.board.pieces.stagePrefix}</span>
      <span className="truncate" dir="auto">
        {stage.name}
      </span>
    </span>
  );
}

/** Priority pill (read-only) — the app's priority colors, the word always printed */
export function PriorityPill({ task, className = '' }: { task: Pick<Task, 'priority'>; className?: string }) {
  const t = useT();
  const priority = priorityOf(task);
  return (
    <span className={`${PILL} ${TASK_PRIORITY[priority].pill} ${className}`}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      <span className="sr-only">{t.projects.board.pieces.priorityPrefix}</span>
      {t.common.priority[priority]}
    </span>
  );
}

/** The assignee's avatar with the name for screen readers (and as a tooltip); a dashed person when nobody */
export function AssigneeMark({ info, size = 22, showName = false }: { info: AssigneeInfo; size?: number; showName?: boolean }) {
  const t = useT();
  const text = info.user ? t.projects.board.pieces.assignedTo(info.label) : info.label;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" title={text}>
      {info.user ? (
        <Avatar user={info.user} size={size} />
      ) : (
        <span
          aria-hidden="true"
          className="grid flex-none place-items-center rounded-full border border-dashed border-line-strong text-ink-faint"
          style={{ width: size, height: size }}
        >
          <Icon name="user" className="h-3 w-3" />
        </span>
      )}
      {showName ? (
        <span className={`truncate text-sm ${info.user ? 'text-ink' : 'text-ink-faint'}`} dir="auto">
          <span className="sr-only">{info.user ? t.projects.board.pieces.assignedToPrefix : ''}</span>
          {info.label}
        </span>
      ) : (
        <span className="sr-only">{text}</span>
      )}
    </span>
  );
}

/** Due date text — "Overdue · Dec 3" in red with an alert icon, "Due today" in pink, else the day */
export function DueMark({ due, className = '' }: { due: DueInfo | null; className?: string }) {
  if (!due) return null;
  const icon: IconName = due.tone === 'overdue' ? 'alert' : 'calendar';
  return (
    <span className={`inline-flex flex-none items-center gap-1 whitespace-nowrap text-xs ${DUE_TONE[due.tone]} ${className}`}>
      <Icon name={icon} className="h-3.5 w-3.5" />
      <span aria-hidden="true">{due.label}</span>
      <span className="sr-only">{due.srLabel}</span>
    </span>
  );
}

/** Progress bar under a number (the number is the text; the bar only shows it) */
export function MiniBar({ ratio, className = '' }: { ratio: number | null; className?: string }) {
  const width = ratio === null ? 0 : Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <span aria-hidden="true" className={`block h-1.5 overflow-hidden rounded-full bg-white/[0.08] ${className}`}>
      <span className="block h-full rounded-full bg-tone-green" style={{ width: `${width}%` }} />
    </span>
  );
}

/** Stage group icon in the stage's color (decorative — the stage name is next to it) */
export function StageIcon({ stage, className = 'h-4 w-4' }: { stage: ProjectStage; className?: string }) {
  return <Icon name={STAGE_GROUP_ICON[stage.group]} className={className} style={{ color: PROJECT_COLOR_HEX[stage.color] }} />;
}

export interface EmptyAction {
  label: string;
  onClick: () => void;
  primary?: boolean;
  icon?: IconName;
}

/** A view's empty state: what's going on in one line, why / what next, and one action */
export function BoardEmpty({ title, body, action }: { title: string; body: string; action?: EmptyAction | null }) {
  return (
    <div className="rounded-tm border border-dashed border-line-strong px-4 py-10 text-center text-ink-muted">
      <p className="mb-1 text-[15px] font-semibold text-ink">{title}</p>
      <p className="text-sm">{body}</p>
      {action && (
        <button type="button" onClick={action.onClick} className={`mt-4 ${action.primary ? PRIMARY_BUTTON : GHOST_BUTTON}`}>
          {action.icon && <Icon name={action.icon} className="h-4 w-4" strokeWidth={2.2} />}
          {action.label}
        </button>
      )}
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

/**
 * A segmented control that behaves like radio buttons (role="radiogroup"): one tab stop, ← → ↑ ↓ Home End
 * move the choice and the focus, the picked one is aria-checked. ← / → follow the screen (in Hebrew the
 * first option is on the right, so ← goes to the next one).
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  stretch = false,
  className = '',
}: {
  label: string;
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Phones: the segments share the full width (from 768px they size to their labels) */
  stretch?: boolean;
  className?: string;
}) {
  const { dir } = useLocale();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const at = Math.max(0, options.findIndex((o) => o.value === value));

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    let next = -1;
    if (e.key === forward || e.key === 'ArrowDown') next = (at + 1) % options.length;
    else if (e.key === back || e.key === 'ArrowUp') next = (at - 1 + options.length) % options.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = options.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(options[next].value);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`inline-flex flex-none items-center gap-0.5 rounded-tm-sm border border-line bg-white/[0.03] p-0.5 ${className}`}
    >
      {options.map((option, i) => {
        const checked = i === at;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={`focus-ring inline-flex h-9 items-center justify-center gap-1.5 ${stretch ? 'flex-1 md:flex-none' : ''} whitespace-nowrap rounded-[8px] px-3 text-sm font-medium transition-colors motion-reduce:transition-none md:h-8 ${
              checked ? 'bg-white/[0.10] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {option.icon && <Icon name={option.icon} className="h-4 w-4" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
