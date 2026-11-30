'use client';

import React, { useRef, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { Task } from '@/types/types';
import { cardEnter } from '@/lib/animations';
import { addDays, formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
import { Icon, type IconName } from '@/components/ui/Icon';

interface TaskCardProps {
  task: Task;
  onEdit?: (task: Task) => void;
  onDelete?: (id: string) => void;
  onStatusChange?: (id: string, status: Task['status']) => void;
  onQuickUpdate?: (id: string, updates: Partial<Task>) => void;
  className?: string;
  /**
   * Narrow board columns: tighter padding, and the actions move from the title row to a footer row
   * so the title keeps the card's full width. Same pieces and handlers — layout only.
   */
  compact?: boolean;
  /** Compact only: extra controls at the start of the footer row (the board's Move buttons) */
  footer?: React.ReactNode;
  /**
   * Entrance animation on mount. Off when the card only re-mounts (a board card moved to another column).
   * A function is asked once, when the card mounts — for answers that live in a ref (read after render).
   */
  animateIn?: boolean | (() => boolean);
}

/* ==================== Shared task visuals (TaskCard, TaskListItem, ModalComponent) ====================
   Colors follow Task Manager Redesign.html: low = blue, medium = yellow, high = rose. Urgent is not in the
   design (it has 3 levels) → red with a filled, bold pill so it reads stronger than high.
   Bar / ring / dot / tint use the design token. Pill *text* uses a lighter shade where the token is under
   4.5:1 on its own tinted pill (blue 3.8, rose 3.3, pink 3.0, red 2.9); yellow and green pass as-is. */

export type TaskPriority = NonNullable<Task['priority']>;

export const PRIORITY_ORDER: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

export const TASK_PRIORITY: Record<TaskPriority, {
  label: string;
  dot: string;     // swatch (menus, dialog segments)
  bar: string;     // card's 3px left bar
  ring: string;    // check button ring + its hover tint
  pill: string;    // priority pill
  pressed: string; // selected segment in the task dialog
}> = {
  low: {
    label: 'Low',
    dot: 'bg-tone-blue',
    bar: 'before:bg-tone-blue',
    ring: 'border-tone-blue hover:bg-tone-blue/20',
    pill: 'bg-tone-blue/15 border-tone-blue/30 text-blue-300 font-semibold',
    pressed: 'border-tone-blue/60 bg-tone-blue/15',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-tone-yellow',
    bar: 'before:bg-tone-yellow',
    ring: 'border-tone-yellow hover:bg-tone-yellow/20',
    pill: 'bg-tone-yellow/15 border-tone-yellow/30 text-tone-yellow font-semibold',
    pressed: 'border-tone-yellow/60 bg-tone-yellow/15',
  },
  high: {
    label: 'High',
    dot: 'bg-tone-rose',
    bar: 'before:bg-tone-rose',
    ring: 'border-tone-rose hover:bg-tone-rose/20',
    pill: 'bg-tone-rose/15 border-tone-rose/30 text-rose-300 font-semibold',
    pressed: 'border-tone-rose/60 bg-tone-rose/15',
  },
  urgent: {
    label: 'Urgent',
    dot: 'bg-tone-red',
    bar: 'before:bg-tone-red',
    ring: 'border-tone-red hover:bg-tone-red/20',
    pill: 'bg-tone-red/30 border-tone-red/70 text-white font-bold',
    pressed: 'border-tone-red/70 bg-tone-red/25',
  },
};

export const TASK_STATUS: Record<Task['status'], { label: string; pill: string }> = {
  todo:          { label: 'To do',       pill: 'bg-tone-blue/15 border-tone-blue/30 text-blue-300 font-semibold' },
  'in-progress': { label: 'In progress', pill: 'bg-tone-yellow/15 border-tone-yellow/30 text-tone-yellow font-semibold' },
  done:          { label: 'Completed',   pill: 'bg-tone-green/15 border-tone-green/30 text-tone-green font-semibold' },
};

// Cycle: todo → in-progress → done → todo
const NEXT_STATUS: Record<Task['status'], Task['status']> = {
  todo: 'in-progress',
  'in-progress': 'done',
  done: 'todo',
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
export const getDueInfo = (task: Task): { tone: string; icon: IconName; label: string; ariaLabel: string } => {
  if (!task.dueDate) {
    return { tone: DUE_PILL.none, icon: 'calendar', label: 'Add due', ariaLabel: 'Add due date' };
  }
  // Due dates are stored at UTC midnight → the calendar day is the string's date part, not the local reading
  const key = toDateKey(task.dueDate);
  const today = formatLocalDate(new Date());
  const day = parseLocalDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const open = task.status !== 'done';
  if (open && key === today) {
    return { tone: DUE_PILL.today, icon: 'calendar', label: 'Due today', ariaLabel: 'Due today — change due date' };
  }
  if (open && key < today) {
    return { tone: DUE_PILL.overdue, icon: 'alert', label: `Overdue · ${day}`, ariaLabel: `Overdue, was due ${day} — change due date` };
  }
  return { tone: DUE_PILL.normal, icon: 'calendar', label: `Due ${day}`, ariaLabel: `Due ${day} — change due date` };
};

const POPUP =
  'fixed z-50 p-1 rounded-tm-sm border border-line-strong bg-surface-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]';
const MENU_ITEM =
  'focus-ring w-full min-h-9 px-2.5 rounded-lg text-left text-sm flex items-center gap-2 hover:bg-white/[0.06] focus:bg-white/[0.06] transition-colors';
// Approximate popup sizes, to flip/shift them inside the viewport
const POPUP_SIZE = { priority: { w: 168, h: 160 }, due: { w: 232, h: 220 } };

/**
 * Status toggles + the two pill popups (priority menu, due-date popup) shared by the card and the list row.
 * Render `popups` inside the component.
 */
export function useTaskQuickActions(
  task: Task,
  onStatusChange?: (id: string, status: Task['status']) => void,
  onQuickUpdate?: (id: string, updates: Partial<Task>) => void
) {
  const [menu, setMenu] = useState<'priority' | 'due' | null>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const status = task.status || 'todo';
  const priority: TaskPriority = task.priority || 'medium';

  // The pill that opened a popup — keyboard focus goes back to it when the popup closes
  const triggerRef = useRef<HTMLElement | null>(null);
  const close = (restoreFocus = true) => {
    setMenu(null);
    if (restoreFocus) triggerRef.current?.focus();
  };

  // Close popups on Escape
  useEffect(() => {
    if (!menu) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [menu]);

  // Keyboard-typed due date: saved on Enter (see the date input)
  const dateTypedRef = useRef(false);
  const pendingDateRef = useRef<string | null>(null);

  const open = (kind: 'priority' | 'due', e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    triggerRef.current = e.currentTarget;
    const { w, h } = POPUP_SIZE[kind];
    const rect = e.currentTarget.getBoundingClientRect();
    const left = rect.left + w > window.innerWidth - 8 ? Math.max(8, rect.right - w) : rect.left;
    // Not enough room below → open upwards, anchored by its bottom edge (exact whatever its real height)
    const flipUp = rect.bottom + 4 + h > window.innerHeight && rect.top > h;
    setPos(flipUp ? { bottom: window.innerHeight - rect.top + 4, left } : { top: rect.bottom + 4, left });
    dateTypedRef.current = false;
    pendingDateRef.current = null;
    setMenu(kind);
  };

  const setPriority = (p: TaskPriority) => {
    if (p !== priority) onQuickUpdate?.(task._id, { priority: p });
    close();
  };

  const setDue = (value: string) => {
    onQuickUpdate?.(task._id, { dueDate: value || null }); // null clears; undefined is dropped from JSON
    close();
  };

  const commitTypedDate = () => {
    const value = pendingDateRef.current;
    if (value === null) { close(); return; }                // unchanged
    if (value && Number(value.slice(0, 4)) < 1970) return;  // incomplete year — keep editing
    setDue(value);
  };

  const inDays = (days: number) => addDays(new Date(), days);

  const popups = menu && createPortal(
    <>
      <div className="fixed inset-0 z-40" onClick={() => close(false)} />
      {menu === 'priority' ? (
        <div role="menu" aria-label="Priority" className={`${POPUP} w-[168px]`} style={pos}>
          {PRIORITY_ORDER.map((p) => (
            <button
              key={p}
              type="button"
              role="menuitemradio"
              aria-checked={priority === p}
              autoFocus={priority === p}
              onClick={() => setPriority(p)}
              className={`${MENU_ITEM} text-ink ${priority === p ? 'bg-white/[0.05]' : ''}`}
            >
              <span className={`w-2 h-2 rounded-full ${TASK_PRIORITY[p].dot}`} />
              <span className="flex-1">{TASK_PRIORITY[p].label}</span>
              {priority === p && <Icon name="check" className="w-3.5 h-3.5 text-ink-muted" />}
            </button>
          ))}
        </div>
      ) : (
        <div role="dialog" aria-label="Due date" className={`${POPUP} w-[232px]`} style={pos}>
          <button
            type="button"
            autoFocus
            onClick={() => setDue(formatLocalDate(inDays(1)))}
            className={`${MENU_ITEM} text-ink`}
          >
            <Icon name="chevron-right" className="w-3.5 h-3.5 text-tone-blue" />
            <span className="flex-1">Tomorrow</span>
            <span className="text-xs text-ink-faint">
              {inDays(1).toLocaleDateString('en-US', { weekday: 'short' })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setDue(formatLocalDate(inDays(7)))}
            className={`${MENU_ITEM} text-ink`}
          >
            <Icon name="chevron-right" className="w-3.5 h-3.5 text-tone-blue" />
            <span className="flex-1">Next week</span>
            <span className="text-xs text-ink-faint">
              {inDays(7).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </span>
          </button>
          <div className="my-1 border-t border-line" />
          <label className="block px-2.5 pt-1 pb-1.5">
            <span className="block mb-1 text-xs font-medium text-ink-muted">Pick a date</span>
            <input
              type="date"
              title="Pick a date, or type one and press Enter"
              defaultValue={toDateKey(task.dueDate)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitTypedDate();
                } else if (e.key !== 'Escape' && e.key !== 'Tab') {
                  dateTypedRef.current = true;
                }
              }}
              onChange={(e) => {
                // Typed dates fire change per segment (e.g. year "0002") → wait for Enter; picker clicks save at once
                if (dateTypedRef.current) pendingDateRef.current = e.target.value;
                else setDue(e.target.value);
              }}
              className="w-full h-[38px] px-2.5 rounded-lg bg-white/[0.04] border border-line text-ink text-sm outline-none focus:border-tone-primary focus:ring-1 focus:ring-tone-primary"
            />
          </label>
          {task.dueDate && (
            <button type="button" onClick={() => setDue('')} className={`${MENU_ITEM} text-red-300`}>
              <Icon name="x" className="w-3.5 h-3.5" />
              <span>Remove due date</span>
            </button>
          )}
        </div>
      )}
    </>,
    document.body
  );

  return {
    status,
    priority,
    menu,
    openPriority: (e: React.MouseEvent<HTMLElement>) => open('priority', e),
    openDue: (e: React.MouseEvent<HTMLElement>) => open('due', e),
    /** Design's check: done ↔ to do */
    toggleDone: () => onStatusChange?.(task._id, status === 'done' ? 'todo' : 'done'),
    /** "Change status" action: to do → in progress → done → to do */
    cycleStatus: () => onStatusChange?.(task._id, NEXT_STATUS[status]),
    popups,
  };
}

export type TaskQuickActions = ReturnType<typeof useTaskQuickActions>;

/** Design `.check`: 22px ring in the priority color; in progress = half filled; done = filled green with a tick. */
export function TaskCheck({ quick, className = '' }: { quick: TaskQuickActions; className?: string }) {
  const isDone = quick.status === 'done';
  const label = isDone ? 'Mark as not done' : 'Mark as done';
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); quick.toggleDone(); }}
      title={label}
      aria-label={label}
      className={`focus-ring touch-hit flex-none grid place-items-center w-[22px] h-[22px] rounded-full border-2 transition-colors duration-150 ${
        isDone
          ? 'bg-tone-green border-tone-green'
          : `${TASK_PRIORITY[quick.priority].ring} ${
              quick.status === 'in-progress'
                ? 'bg-[conic-gradient(rgb(var(--c-yellow))_0_50%,transparent_50%_100%)]'
                : ''
            }`
      } ${className}`}
    >
      <Icon name="check" strokeWidth={3} className={`w-3 h-3 text-[#0f1520] ${isDone ? 'opacity-100' : 'opacity-0'}`} />
    </button>
  );
}

const ACTION_BUTTON =
  'focus-ring touch-hit grid place-items-center w-[30px] h-[30px] rounded-lg text-ink-muted transition-colors';

/** Change status / edit / delete. Hover-revealed with a mouse at desktop width; always visible on touch and on focus. */
export function TaskActions({
  quick,
  onEdit,
  onDelete,
  className = '',
}: {
  quick: TaskQuickActions;
  onEdit: () => void;
  onDelete: () => void;
  className?: string;
}) {
  const next = TASK_STATUS[NEXT_STATUS[quick.status]].label;
  return (
    <div className={`hover-reveal flex flex-none items-center gap-1 transition-opacity duration-150 ${className}`}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); quick.cycleStatus(); }}
        title="Change status"
        aria-label={`Change status to ${next}`}
        className={`${ACTION_BUTTON} hover:text-ink hover:bg-white/[0.06]`}
      >
        <Icon name="status-progress" className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onEdit(); }}
        title="Edit"
        aria-label="Edit task"
        className={`${ACTION_BUTTON} hover:text-ink hover:bg-white/[0.06]`}
      >
        <Icon name="pencil" className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        title="Delete"
        aria-label="Delete task"
        className={`${ACTION_BUTTON} hover:text-red-300 hover:bg-tone-red/10`}
      >
        <Icon name="trash" className="w-4 h-4" />
      </button>
    </div>
  );
}

/** Status pill + priority pill (opens the priority menu) + due pill (opens the due-date popup). */
export function TaskPills({ task, quick, className = '' }: { task: Task; quick: TaskQuickActions; className?: string }) {
  const status = TASK_STATUS[quick.status];
  const prio = TASK_PRIORITY[quick.priority];
  const due = getDueInfo(task);
  return (
    <div className={`flex flex-wrap items-center gap-1.5 min-w-0 ${className}`}>
      <span className={`${PILL} ${status.pill}`}>{status.label}</span>
      <button
        type="button"
        onClick={quick.openPriority}
        aria-label={`Priority: ${prio.label} — change`}
        aria-haspopup="menu"
        aria-expanded={quick.menu === 'priority'}
        className={`${PILL} ${prio.pill} focus-ring touch-hit transition-[filter] hover:brightness-125`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
        {prio.label}
      </button>
      <button
        type="button"
        onClick={quick.openDue}
        aria-label={due.ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={quick.menu === 'due'}
        className={`${PILL} ${due.tone} focus-ring touch-hit transition-[filter] hover:brightness-125`}
      >
        <Icon name={due.icon} className="w-[13px] h-[13px]" />
        {due.label}
      </button>
    </div>
  );
}

/* ==================== Card (design `.task`) ==================== */

const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onEdit,
  onDelete,
  onStatusChange,
  onQuickUpdate,
  className = '',
  compact = false,
  footer,
  animateIn = true,
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const quick = useTaskQuickActions(task, onStatusChange, onQuickUpdate);

  // Mount only: decided once (a later prop change must not replay it). A function is asked here, not during
  // render, and replaced by its answer — so StrictMode's second effect run (dev) animates the same way.
  const animateOnMountRef = useRef(animateIn);
  useEffect(() => {
    if (typeof animateOnMountRef.current === 'function') animateOnMountRef.current = animateOnMountRef.current();
    const el = cardRef.current;
    if (!el || !animateOnMountRef.current) return;
    // GSAP leaves an inline transform behind, which would override the CSS hover lift → clear it once done
    cardEnter(el).eventCallback('onComplete', () => gsap.set(el, { clearProps: 'transform' }));
    return () => { gsap.killTweensOf(el); };
  }, []);

  const isDone = quick.status === 'done';
  const urgentOpen = quick.priority === 'urgent' && !isDone;

  const actions = (
    <TaskActions
      quick={quick}
      onEdit={() => onEdit?.(task)}
      onDelete={() => onDelete?.(task._id)}
      className={compact ? 'ml-auto' : '-mt-1 -mr-1.5'}
    />
  );

  return (
    <article
      ref={cardRef}
      className={`
        group relative flex flex-col rounded-tm bg-surface-2 border shadow-card
        ${compact ? 'gap-2.5 p-3' : 'gap-3 p-4'}
        transition-[transform,border-color] duration-150 ease-out
        hover:-translate-y-0.5 motion-reduce:hover:translate-y-0
        before:absolute before:left-0 before:top-3.5 before:bottom-3.5 before:w-[3px] before:rounded-r-[3px]
        ${TASK_PRIORITY[quick.priority].bar}
        ${urgentOpen ? 'border-tone-red/35 hover:border-tone-red/60' : 'border-line hover:border-line-strong'}
        ${className}
      `}
    >
      <div className={`flex items-start ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <TaskCheck quick={quick} className="mt-px" />
        <div className="flex-1 min-w-0">
          <h3 className={`text-[15px] font-semibold leading-[1.35] [overflow-wrap:anywhere] ${
            isDone ? 'line-through text-ink-faint' : 'text-ink'
          }`}>
            {task.task}
          </h3>
          {task.description && (
            <p className="mt-[3px] text-[13px] text-ink-muted [overflow-wrap:anywhere]">
              {task.description}
            </p>
          )}
        </div>
        {!compact && actions}
      </div>

      <TaskPills task={task} quick={quick} className={`${compact ? 'pt-2.5' : 'pt-3'} border-t border-line`} />

      {compact && (
        <div className="flex flex-wrap items-center gap-1 -mx-1 -mb-1">
          {footer}
          {actions}
        </div>
      )}

      {quick.popups}
    </article>
  );
};

export default TaskCard;
