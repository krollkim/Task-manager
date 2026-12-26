'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Task } from '@/types/types';
import TaskCard, { type TaskCardMeta } from '@/components/dashboard/TaskCard';
import { PILL, TASK_STATUS, type TaskPriority } from '@/components/tasks/taskVisuals';
import { FULL_ACCESS } from '@/components/dashboard/taskScope';
import { Icon, type IconName } from '@/components/ui/Icon';
import { toDateKey } from '@/utils/date';
import { useT } from '@/i18n/LocaleContext';

type Status = Task['status'];

interface KanbanBoardProps {
  /** Tasks after the search and the chip filter */
  tasks: Task[];
  /** A status filter (stat card / status chip) is active → only that column, full width */
  onlyStatus?: Status | null;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  /** Dashboard's status handler (it toasts the outcome). Resolves once the save has settled. */
  onStatusChange: (id: string, status: Status) => void | Promise<void>; // i18n-ok: a type, not text
  onQuickUpdate: (id: string, updates: Partial<Task>) => void;
  /** Per-task access / team badge / assignee (team boards); default: a personal task */
  metaFor?: (task: Task) => TaskCardMeta;
  className?: string;
}

const COLUMNS: Status[] = ['todo', 'in-progress', 'done'];

// Only drags that carry this type (started on a card of this board) are accepted by a column
const DRAG_TYPE = 'application/x-task-id';

// Static class strings per status (Tailwind JIT can't see interpolated names).
// `over` = the drop highlight: status-colored border + ring (like a pressed stat card) + a light tint.
const COLUMN_STYLE: Record<Status, { icon: IconName; iconColor: string; over: string }> = {
  todo: {
    icon: 'status-todo',
    iconColor: 'text-tone-blue',
    over: 'border-tone-blue/[0.55] ring-[3px] ring-tone-blue/[0.14] bg-gradient-to-b from-tone-blue/[0.10] to-tone-blue/[0.03]',
  },
  'in-progress': {
    icon: 'status-progress',
    iconColor: 'text-tone-yellow',
    over: 'border-tone-yellow/[0.55] ring-[3px] ring-tone-yellow/[0.14] bg-gradient-to-b from-tone-yellow/[0.10] to-tone-yellow/[0.03]',
  },
  done: {
    icon: 'status-done',
    iconColor: 'text-tone-green',
    over: 'border-tone-green/[0.55] ring-[3px] ring-tone-green/[0.14] bg-gradient-to-b from-tone-green/[0.10] to-tone-green/[0.03]',
  },
};

/* ==================== Ordering inside a column ====================
   priority (urgent → high → medium → low) → due date (earliest first, none last) → newest first. */

const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const priorityRank = (task: Task) => PRIORITY_RANK[task.priority || 'medium'] ?? PRIORITY_RANK.medium;

const compareDue = (a: Task, b: Task) => {
  const dayA = toDateKey(a.dueDate);
  const dayB = toDateKey(b.dueDate);
  if (dayA === dayB) return 0;
  if (!dayA) return 1;
  if (!dayB) return -1;
  return dayA < dayB ? -1 : 1;
};

const createdTime = (task: Task) => {
  const ms = new Date(task.createdAt).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

const compareTasks = (a: Task, b: Task) =>
  priorityRank(a) - priorityRank(b) || compareDue(a, b) || createdTime(b) - createdTime(a);

/* ==================== Move back (keyboard / touch path — HTML5 drag needs a mouse) ====================
   * Forward is the card’s own status step button (Start / Complete); back has no step button, so it keeps
   * this one. Any column is also reachable from the card’s "More actions" menu. */

const MOVE_BUTTON =
  'focus-ring touch-hit grid place-items-center w-[30px] h-[30px] rounded-lg text-ink-muted hover:text-ink hover:bg-white/[0.06] transition-colors';

function MoveBackButton({ status, onMove }: { status: Status; onMove: (to: Status) => void }) {
  const t = useT();
  const to = COLUMNS[COLUMNS.indexOf(status) - 1];
  if (!to) return null;
  const label = t.dashboard.kanban.moveBack(t.common.status[to]);
  // Always visible (not hover-revealed like ⋯): it's the only way back without dragging, and a hidden one
  // left a blank gap in front of the step button
  return (
    <span className="flex">
      <button
        type="button"
        data-move="prev"
        title={label}
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          onMove(to);
        }}
        className={MOVE_BUTTON}
      >
        {/* Points at the previous column: on the right in Hebrew */}
        <Icon name="chevron-left" className="w-4 h-4 rtl:-scale-x-100" />
      </button>
    </span>
  );
}

// Starting a drag on one of these moves nothing — they keep their own click/typing behaviour
const INTERACTIVE = 'button, a, input, select, textarea, label, [role="menu"], [role="dialog"]';

/**
 * Board view: To do / In progress / Completed columns of TaskCards (compact layout).
 * Drag a card to another column (native HTML5 drag and drop), or use its step button (Start / Complete /
 * Reopen), its ‹ "Move back" button or its "More actions" menu — all work with keyboard and touch.
 * Every status change goes through `onStatusChange`. A card whose status the user may not change (a team
 * task, read-only for them) can't be dragged and has none of those controls.
 */
const KanbanBoard: React.FC<KanbanBoardProps> = ({
  tasks,
  onlyStatus = null,
  onEdit,
  onDelete,
  onStatusChange,
  onQuickUpdate,
  metaFor,
  className = '',
}) => {
  // Optimistic column: a moved card shows in its new column while the save is in flight. The entry is
  // dropped once the save settles — on success the task itself has the new status, on failure the
  // card goes back (and Dashboard shows the error toast). The token keeps a later move's entry alive.
  const t = useT();
  const [pending, setPending] = useState<Record<string, { status: Status; token: number }>>({});
  const tokenRef = useRef(0);

  // Drag: the ref is read by the event handlers (synchronous), the state drives the visuals
  const dragRef = useRef<{ id: string; status: Status } | null>(null);
  const [dragging, setDragging] = useState<{ id: string; status: Status } | null>(null);
  const [overStatus, setOverStatus] = useState<Status | null>(null);
  const dimFrameRef = useRef(0);
  const pointerOnControlRef = useRef(false);

  // Cards already shown on this board: moving one to another column re-mounts it (new parent list),
  // and that must not replay the entrance animation. Recorded after each render; a card asks at mount
  // (its effect runs before this one), so new cards still animate.
  const shownRef = useRef(new Set<string>());
  useEffect(() => {
    tasks.forEach((task) => shownRef.current.add(task._id));
  });

  const boardRef = useRef<HTMLDivElement>(null);
  // A keyboard/button move re-mounts the card in its new column → put focus back on the same control there
  const refocusRef = useRef<{ id: string; from: Status; move?: string; title: string | null } | null>(null);

  const statusOf = (task: Task): Status => {
    const status = pending[task._id]?.status ?? task.status;
    return COLUMNS.includes(status) ? status : 'todo';
  };

  const findCard = (id: string) =>
    boardRef.current?.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"]`) ?? null;

  const moveTask = (id: string, to: Status, restoreFocus: boolean) => {
    const task = tasks.find((item) => item._id === id);
    if (!task) return;
    const from = statusOf(task);
    if (from === to) return; // same column → no-op

    refocusRef.current = null;
    const active = document.activeElement as HTMLElement | null;
    if (restoreFocus && active && findCard(id)?.contains(active)) {
      refocusRef.current = { id, from, move: active.dataset.move, title: active.getAttribute('title') };
    }

    const token = ++tokenRef.current;
    setPending((prev) => ({ ...prev, [id]: { status: to, token } }));
    const settle = () =>
      setPending((prev) => {
        if (prev[id]?.token !== token) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    Promise.resolve(onStatusChange(id, to)).then(settle, settle); // i18n-ok: code, not text
  };

  useEffect(() => {
    const request = refocusRef.current;
    if (!request) return;
    refocusRef.current = null;
    const card = findCard(request.id);
    if (card?.contains(document.activeElement)) return;
    const buttons = card ? Array.from(card.querySelectorAll<HTMLElement>('button')) : [];
    const target =
      (request.move && card?.querySelector<HTMLElement>(`[data-move="${request.move}"]`)) ||
      (request.move && card?.querySelector<HTMLElement>('[data-move]')) ||
      buttons.find((b) => request.title && b.getAttribute('title') === request.title) ||
      buttons[0] ||
      // The card left the view (a status filter shows one column) → its old column
      boardRef.current?.querySelector<HTMLElement>(`[data-column="${request.from}"]`);
    target?.focus();
  }, [pending]);

  /* ---------- Drag and drop ---------- */

  const isTaskDrag = (e: React.DragEvent) =>
    !!dragRef.current && Array.from(e.dataTransfer.types).includes(DRAG_TYPE);

  const endDrag = () => {
    cancelAnimationFrame(dimFrameRef.current);
    dragRef.current = null;
    setDragging(null);
    setOverStatus(null);
  };

  // Where the pointer went down decides whether the card may be dragged: not from a button, pill,
  // input or a (portaled) popup — React bubbles portal events here although they're outside the card
  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as Element;
    pointerOnControlRef.current = !e.currentTarget.contains(target) || !!target.closest(INTERACTIVE);
  };

  const handleDragStart = (task: Task) => (e: React.DragEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return; // a native drag inside a popup (e.g. date text) — not ours
    if (pointerOnControlRef.current) {
      e.preventDefault();
      return;
    }
    const drag = { id: task._id, status: statusOf(task) };
    dragRef.current = drag;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(DRAG_TYPE, task._id);
    // Dim on the next frame: the browser takes the drag image right after dragstart
    dimFrameRef.current = requestAnimationFrame(() => setDragging(drag));
  };

  const columnDropHandlers = (status: Status) => ({
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!isTaskDrag(e)) return;
      e.preventDefault(); // accept the drop
      e.dataTransfer.dropEffect = 'move';
      // The card's own column takes the drop too (no "not allowed" cursor) but isn't highlighted
      const over = dragRef.current.status === status ? null : status;
      setOverStatus((prev) => (prev === over ? prev : over));
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (!isTaskDrag(e)) return;
      const next = e.relatedTarget as Node | null;
      if (next && e.currentTarget.contains(next)) return; // moving between the column's own children
      setOverStatus((prev) => (prev === status ? null : prev));
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || !isTaskDrag(e)) return;
      e.preventDefault();
      // Cleared here as well: the source card re-mounts in the new column, so its dragend may never arrive
      endDrag();
      moveTask(drag.id, status, false);
    },
  });

  /* ---------- Render ---------- */

  const columns = onlyStatus ? [onlyStatus] : COLUMNS;
  const single = columns.length === 1;
  const dragActive = dragging !== null;

  return (
    <div
      ref={boardRef}
      className={`${
        single
          ? ''
          : // Phones: columns side by side at ~85% width, swiped with scroll-snap. From 768px: 3 equal columns.
            'flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 scrollbar-hide -mx-4 px-4 -my-1 py-1 md:grid md:grid-cols-3 md:overflow-visible md:mx-0 md:px-0 md:my-0 md:py-0'
      } ${className}`}
    >
      {columns.map((status) => {
        const columnTasks = tasks.filter((task) => statusOf(task) === status).sort(compareTasks);
        const count = columnTasks.length;
        const label = t.common.status[status];
        const style = COLUMN_STYLE[status];
        const isOver = overStatus === status;
        const tone = isOver
          ? style.over
          : dragActive && dragging.status !== status
          ? 'border-dashed border-line-strong'
          : 'border-line';

        return (
          <section
            key={status}
            role="region"
            aria-label={t.dashboard.kanban.column(label, count)}
            data-column={status}
            tabIndex={-1}
            {...columnDropHandlers(status)}
            className={`flex flex-col min-w-0 rounded-tm-lg border bg-surface outline-none transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none ${tone} ${
              single ? 'w-full' : 'flex-none w-[85%] snap-start md:w-auto'
            }`}
          >
            <header className="flex items-center gap-2 px-3.5 pt-3 pb-2">
              <Icon name={style.icon} className={`w-4 h-4 ${style.iconColor}`} />
              <h2 className="text-xs uppercase tracking-[0.08em] rtl:tracking-normal font-semibold text-ink-muted">{label}</h2>
              <span aria-hidden="true" className={`${PILL} ${TASK_STATUS[status].pill} ms-auto min-w-[24px] justify-center tabular-nums`}>
                {count}
              </span>
            </header>

            {count === 0 ? (
              <div
                className={`flex-1 grid place-items-center min-h-[96px] m-2.5 mt-1 rounded-tm border border-dashed text-sm ${
                  isOver ? 'border-transparent text-ink' : 'border-line text-ink-faint'
                }`}
              >
                {dragActive ? t.dashboard.kanban.dropHere : t.dashboard.kanban.empty}
              </div>
            ) : (
              <ul
                className={`flex-1 px-2.5 pt-1 pb-2.5 ${
                  single
                    ? 'grid grid-cols-1 gap-2.5 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] md:gap-3'
                    : 'flex flex-col gap-2.5 max-h-[70vh] overflow-y-auto [scrollbar-width:thin]'
                }`}
              >
                {columnTasks.map((task) => {
                  const shown = pending[task._id] ? { ...task, status } : task;
                  const meta = metaFor?.(task) ?? {};
                  const movable = (meta.access ?? FULL_ACCESS).status;
                  return (
                    <li
                      key={task._id}
                      data-task-id={task._id}
                      draggable={movable}
                      onPointerDown={movable ? handlePointerDown : undefined}
                      onDragStart={movable ? handleDragStart(task) : undefined}
                      onDragEnd={movable ? endDrag : undefined}
                      aria-busy={pending[task._id] ? true : undefined}
                      className={`rounded-tm transition-opacity duration-150 motion-reduce:transition-none ${
                        movable ? 'cursor-grab' : ''
                      } ${dragging?.id === task._id ? 'opacity-40' : ''}`}
                    >
                      <TaskCard
                        task={shown}
                        compact
                        {...meta}
                        animateIn={() => !shownRef.current.has(task._id)}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onStatusChange={(id, next) => moveTask(id, next, true)}
                        onQuickUpdate={onQuickUpdate}
                        footer={
                          movable ? (
                            <MoveBackButton status={status} onMove={(to) => moveTask(task._id, to, true)} />
                          ) : undefined
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default KanbanBoard;
