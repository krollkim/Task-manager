'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Task } from '@/types/types';
import { addDays, formatLocalDate, toDateKey } from '@/utils/date';
import { formatDate } from '@/utils/format';
import { useLocale } from '@/i18n/LocaleContext';
import { Icon } from '@/components/ui/Icon';
import { FULL_ACCESS, type TaskAccess } from '@/components/dashboard/taskScope';
import {
  NEXT_STEP,
  PRIORITY_ORDER,
  STATUS_ORDER,
  TASK_PRIORITY,
  TASK_STATUS,
  type TaskPriority,
} from '@/components/tasks/taskVisuals';

// Moved out of TaskCard.tsx unchanged (wave 7): a hook exported from a component file kept the card from
// being a Fast Refresh boundary.

const POPUP =
  'fixed z-50 p-1 rounded-tm-sm border border-line-strong bg-surface-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]';
const MENU_ITEM =
  'focus-ring w-full min-h-9 px-2.5 rounded-lg text-start text-sm flex items-center gap-2 hover:bg-white/[0.06] focus:bg-white/[0.06] transition-colors';
// Approximate popup sizes, to flip/shift them inside the viewport
const POPUP_SIZE = { priority: { w: 168, h: 160 }, due: { w: 232, h: 220 }, more: { w: 208, h: 200 } };

type PopupKind = keyof typeof POPUP_SIZE;

/** ↑ ↓ Home End between the items of a popup menu (Tab still leaves it; Escape closes it) */
const handleMenuKeys = (e: React.KeyboardEvent<HTMLElement>) => {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
  if (items.length === 0) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  let next = -1;
  if (e.key === 'ArrowDown') next = at < 0 ? 0 : (at + 1) % items.length;
  else if (e.key === 'ArrowUp') next = at < 0 ? items.length - 1 : (at - 1 + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  if (next < 0) return;
  e.preventDefault();
  items[next].focus();
};

interface QuickActionHandlers {
  onStatusChange?: (id: string, status: Task['status']) => void;
  onQuickUpdate?: (id: string, updates: Partial<Task>) => void;
  /** "More actions" menu (compact board cards) */
  onEdit?: (task: Task) => void;
  onDelete?: (id: string) => void;
  access?: TaskAccess;
}

/**
 * Status changes + the pill popups (priority menu, due-date popup) and the compact card's "More actions"
 * menu, shared by the card and the list row. Render `popups` inside the component.
 */
export function useTaskQuickActions(task: Task, handlers: QuickActionHandlers = {}) {
  const { onStatusChange, onQuickUpdate, onEdit, onDelete, access = FULL_ACCESS } = handlers;
  const { t, locale, dir } = useLocale();
  const [menu, setMenu] = useState<PopupKind | null>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const status: Task['status'] = NEXT_STEP[task.status] ? task.status : 'todo';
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

  const open = (kind: PopupKind, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    triggerRef.current = e.currentTarget;
    const { w, h } = POPUP_SIZE[kind];
    const rect = e.currentTarget.getBoundingClientRect();
    // Lined up with the pill's start edge (its left in English, its right in Hebrew); shifted in when that
    // would leave the viewport
    const left =
      dir === 'rtl'
        ? rect.right - w < 8 ? Math.min(rect.left, window.innerWidth - w - 8) : rect.right - w
        : rect.left + w > window.innerWidth - 8 ? Math.max(8, rect.right - w) : rect.left;
    // Not enough room below → open upwards, anchored by its bottom edge (exact whatever its real height)
    const flipUp = rect.bottom + 4 + h > window.innerHeight && rect.top > h;
    setPos(flipUp ? { bottom: window.innerHeight - rect.top + 4, left } : { top: rect.bottom + 4, left });
    dateTypedRef.current = false;
    pendingDateRef.current = null;
    setMenu(kind);
  };

  const setStatus = (next: Task['status']) => {
    if (next !== status) onStatusChange?.(task._id, next);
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

  // A "More actions" item: focus goes back to the menu button first (it's inside the card), then the action
  // runs — so a board move can put focus on the same button in the card's new column
  const runMenuAction = (action: () => void) => {
    close();
    action();
  };

  const inDays = (days: number) => addDays(new Date(), days);

  let popup: React.ReactNode = null;
  if (menu === 'priority') {
    popup = (
      <div role="menu" aria-label={t.tasks.priority.menu} onKeyDown={handleMenuKeys} className={`${POPUP} w-[168px]`} style={pos}>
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
            <span className="flex-1">{t.common.priority[p]}</span>
            {priority === p && <Icon name="check" className="w-3.5 h-3.5 text-ink-muted" />}
          </button>
        ))}
      </div>
    );
  } else if (menu === 'due') {
    popup = (
      <div role="dialog" aria-label={t.tasks.due.dialog} className={`${POPUP} w-[232px]`} style={pos}>
        <button
          type="button"
          autoFocus
          onClick={() => setDue(formatLocalDate(inDays(1)))}
          className={`${MENU_ITEM} text-ink`}
        >
          <Icon name="chevron-right" className="w-3.5 h-3.5 text-tone-blue rtl:-scale-x-100" />
          <span className="flex-1">{t.tasks.due.tomorrow}</span>
          <span className="text-xs text-ink-faint">{formatDate(inDays(1), locale, { weekday: 'short' })}</span>
        </button>
        <button
          type="button"
          onClick={() => setDue(formatLocalDate(inDays(7)))}
          className={`${MENU_ITEM} text-ink`}
        >
          <Icon name="chevron-right" className="w-3.5 h-3.5 text-tone-blue rtl:-scale-x-100" />
          <span className="flex-1">{t.tasks.due.nextWeek}</span>
          <span className="text-xs text-ink-faint">
            {formatDate(inDays(7), locale, { month: 'short', day: 'numeric' })}
          </span>
        </button>
        <div className="my-1 border-t border-line" />
        <label className="block px-2.5 pt-1 pb-1.5">
          <span className="block mb-1 text-xs font-medium text-ink-muted">{t.tasks.due.pick}</span>
          <input
            type="date"
            title={t.tasks.due.pickHint}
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
            <span>{t.tasks.due.remove}</span>
          </button>
        )}
      </div>
    );
  } else if (menu === 'more') {
    const moves = access.status ? STATUS_ORDER.filter((s) => s !== status) : [];
    popup = (
      <div role="menu" aria-label={t.tasks.actions.menu} onKeyDown={handleMenuKeys} className={`${POPUP} w-[208px]`} style={pos}>
        <button
          type="button"
          role="menuitem"
          autoFocus
          onClick={() => runMenuAction(() => onEdit?.(task))}
          className={`${MENU_ITEM} text-ink`}
        >
          <Icon name={access.edit ? 'pencil' : 'eye'} className="w-4 h-4 text-ink-muted" />
          {access.edit ? t.tasks.actions.editTask : t.tasks.actions.viewTask}
        </button>
        {moves.length > 0 && <div className="my-1 border-t border-line" role="separator" />}
        {moves.map((s) => (
          <button
            key={s}
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(() => setStatus(s))}
            className={`${MENU_ITEM} text-ink`}
          >
            <Icon name={TASK_STATUS[s].icon} className="w-4 h-4 text-ink-muted" />
            {t.tasks.actions.moveTo(t.common.status[s])}
          </button>
        ))}
        {access.delete && (
          <>
            <div className="my-1 border-t border-line" role="separator" />
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(() => onDelete?.(task._id))}
              className={`${MENU_ITEM} text-red-300`}
            >
              <Icon name="trash" className="w-4 h-4" />
              {t.tasks.actions.deleteTask}
            </button>
          </>
        )}
      </div>
    );
  }

  const popups =
    popup &&
    createPortal(
      <>
        <div className="fixed inset-0 z-40" onClick={() => close(false)} />
        {popup}
      </>,
      document.body
    );

  return {
    status,
    priority,
    menu,
    access,
    openPriority: (e: React.MouseEvent<HTMLElement>) => open('priority', e),
    openDue: (e: React.MouseEvent<HTMLElement>) => open('due', e),
    openMore: (e: React.MouseEvent<HTMLElement>) => open('more', e),
    /** Design's check: done ↔ to do */
    toggleDone: () => setStatus(status === 'done' ? 'todo' : 'done'),
    /** The status step button: to do → in progress → completed → to do, one labelled step at a time */
    advance: () => setStatus(NEXT_STEP[status].to),
    popups,
  };
}

export type TaskQuickActions = ReturnType<typeof useTaskQuickActions>;
