'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Task } from '@/types/types';
import type { ProjectStage } from '@/types/project';
import { Icon } from '@/components/ui/Icon';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { assigneeOf } from '@/components/dashboard/taskScope';
import { groupOfTask, stageOfTask } from '@/lib/projectRules';
import { PROJECT_COLOR_HEX } from '@/components/projects/projectVisuals';
import { dueInfo, groupByStage, milestoneKeyOf } from '@/components/projects/board/boardModel';
import { AssigneeMark, DueMark, PriorityPill, StageIcon, TypeMark } from '@/components/projects/board/BoardPieces';
import MoveToMenu from '@/components/projects/board/MoveToMenu';
import { ICON_BUTTON } from '@/components/projects/board/boardVisuals';
import { useLocale } from '@/i18n/LocaleContext';

// Only drags that carry this type (started on a card of this board) are accepted by a column
const DRAG_TYPE = 'application/x-project-task-id';
// Starting a drag on one of these moves nothing — they keep their own click / typing behaviour. The card's
// title button may start one (it only opens the ticket on a click).
const INTERACTIVE = 'button:not([data-drag-ok]), a, input, select, textarea, label, [role="menu"], [role="dialog"]';

interface StageBoardViewProps {
  /** The project's tasks after the toolbar's filters */
  tasks: Task[];
  /** Saves the new stage (optimistic in the workspace); toasts a failure */
  /** Settles (never rejects) once the move is saved or put back */
  onMoveTask: (task: Task, stage: ProjectStage) => void | Promise<unknown>; // i18n-ok: a type, not text
}

/**
 * Board view: the Kanban generalized to the project's stages — one column per stage in order. Drag a card
 * to another column (native HTML5 drag and drop) or use its "Move to…" menu (keyboard / touch); both only
 * when the user may change that task's status. "+" on a column opens a new ticket in that stage. Phones:
 * columns side by side at ~85% width, swiped with scroll-snap.
 */
export default function StageBoardView({ tasks, onMoveTask }: StageBoardViewProps) {
  const ws = useProjectWorkspace();
  const { t, locale } = useLocale();
  const words = t.projects.board.stageBoard;
  const { project, milestones, todayKey, team, myId } = ws;
  const stages = project.stages;
  const columns = groupByStage(tasks, stages);
  const milestoneName = new Map(milestones.map((m) => [m._id, m.name]));
  const knownMilestones = new Set(milestones.map((m) => m._id));

  // Drag: the ref is read by the event handlers (synchronous), the state drives the visuals
  const dragRef = useRef<{ id: string; stageId: string } | null>(null);
  const [dragging, setDragging] = useState<{ id: string; stageId: string } | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const dimFrameRef = useRef(0);
  const pointerOnControlRef = useRef(false);
  const boardRef = useRef<HTMLDivElement>(null);

  // A move from the menu re-mounts the card in its new column → focus goes back to its "Move to…" there
  const refocusRef = useRef<string | null>(null);
  useEffect(() => {
    const id = refocusRef.current;
    if (!id) return;
    refocusRef.current = null;
    const card = boardRef.current?.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"]`);
    if (card?.contains(document.activeElement)) return;
    card?.querySelector<HTMLElement>('[data-move-menu]')?.focus();
  }, [ws.tasks]);

  useEffect(() => () => cancelAnimationFrame(dimFrameRef.current), []);

  const move = (task: Task, stageId: string, restoreFocus: boolean) => {
    const stage = stages.find((s) => s.id === stageId);
    if (!stage || stageOfTask(task, stages)?.id === stageId) return;
    if (!ws.taskAccess(task).status) return;
    if (restoreFocus) refocusRef.current = task._id;
    const settled = onMoveTask(task, stage);
    if (!restoreFocus || !settled) return;
    void settled.then(() => {
      // A failed move puts the card back: focus was on its "Move to…" in the column it left (gone now) →
      // the same button where the card is again, not <body>
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        const card = boardRef.current?.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(task._id)}"]`);
        card?.querySelector<HTMLElement>('[data-move-menu]')?.focus();
      });
    });
  };

  /* ---------- Drag and drop ---------- */

  const isTaskDrag = (e: React.DragEvent) => !!dragRef.current && Array.from(e.dataTransfer.types).includes(DRAG_TYPE);

  const endDrag = () => {
    cancelAnimationFrame(dimFrameRef.current);
    dragRef.current = null;
    setDragging(null);
    setOverStage(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as Element;
    pointerOnControlRef.current = !e.currentTarget.contains(target) || !!target.closest(INTERACTIVE);
  };

  const handleDragStart = (task: Task, stageId: string) => (e: React.DragEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || pointerOnControlRef.current) {
      if (e.target === e.currentTarget) e.preventDefault();
      return;
    }
    const drag = { id: task._id, stageId };
    dragRef.current = drag;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(DRAG_TYPE, task._id);
    // Dim on the next frame: the browser takes the drag image right after dragstart
    dimFrameRef.current = requestAnimationFrame(() => setDragging(drag));
  };

  const columnDropHandlers = (stageId: string) => ({
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!isTaskDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const over = dragRef.current?.stageId === stageId ? null : stageId;
      setOverStage((prev) => (prev === over ? prev : over));
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (!isTaskDrag(e)) return;
      const next = e.relatedTarget as Node | null;
      if (next && e.currentTarget.contains(next)) return;
      setOverStage((prev) => (prev === stageId ? null : prev));
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || !isTaskDrag(e)) return;
      e.preventDefault();
      // Cleared here too: the card re-mounts in the new column, so its dragend may never arrive
      endDrag();
      const task = tasks.find((t) => t._id === drag.id);
      if (task) move(task, stageId, false);
    },
  });

  /* ---------- Render ---------- */

  const dragActive = dragging !== null;

  return (
    <div
      ref={boardRef}
      className="relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:thin] md:mx-0 md:grid md:snap-none md:auto-cols-[minmax(248px,1fr)] md:grid-flow-col md:px-0"
    >
      {columns.map(({ stage, tasks: columnTasks }) => {
        const count = columnTasks.length;
        const hex = PROJECT_COLOR_HEX[stage.color];
        const isOver = overStage === stage.id;
        const style: React.CSSProperties | undefined = isOver
          ? { borderColor: `${hex}99`, boxShadow: `0 0 0 3px ${hex}24`, background: `linear-gradient(to bottom, ${hex}1a, ${hex}08)` }
          : undefined;
        return (
          <section
            key={stage.id}
            role="region"
            aria-label={words.column(stage.name, count)}
            data-stage={stage.id}
            {...columnDropHandlers(stage.id)}
            style={style}
            className={`flex w-[85%] flex-none snap-start flex-col rounded-tm-lg border bg-surface transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none md:w-auto ${
              isOver ? '' : dragActive && dragging.stageId !== stage.id ? 'border-dashed border-line-strong' : 'border-line'
            }`}
          >
            <header className="flex items-center gap-2 px-3.5 pb-2 pt-3">
              <StageIcon stage={stage} />
              <h3 dir="auto" className="min-w-0 truncate text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal">
                {stage.name}
              </h3>
              <span className="ms-auto grid h-6 min-w-6 place-items-center rounded-full border border-line bg-white/[0.04] px-2 text-xs font-semibold tabular-nums text-ink-muted">
                {count}
                <span className="sr-only"> {t.projects.board.taskWord(count)}</span>
              </span>
              {ws.can.createTask && (
                <button
                  type="button"
                  onClick={() => ws.openNewTicket({ stageId: stage.id })}
                  aria-label={words.addTo(stage.name)}
                  title={words.addTo(stage.name)}
                  className={`${ICON_BUTTON} -me-1.5`}
                >
                  <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
                </button>
              )}
            </header>

            {count === 0 ? (
              <div
                className={`m-2.5 mt-1 grid min-h-[96px] flex-1 place-items-center rounded-tm border border-dashed text-sm ${
                  isOver ? 'border-transparent text-ink' : 'border-line text-ink-faint'
                }`}
              >
                {dragActive ? words.dropHere : words.noTasks}
              </div>
            ) : (
              <ul className="flex max-h-[70vh] flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-2.5 pt-1 [scrollbar-width:thin]">
                {columnTasks.map((task) => {
                  const movable = ws.taskAccess(task).status;
                  const done = groupOfTask(task, stages) === 'done';
                  const msKey = milestoneKeyOf(task, knownMilestones);
                  const due = dueInfo(task, stages, todayKey, locale, t);
                  return (
                    <li
                      key={task._id}
                      data-task-id={task._id}
                      draggable={movable}
                      onPointerDown={movable ? handlePointerDown : undefined}
                      onDragStart={movable ? handleDragStart(task, stage.id) : undefined}
                      onDragEnd={movable ? endDrag : undefined}
                      onClick={(e) => {
                        // A click on the card's empty parts opens it too (its controls handle their own)
                        if (!e.currentTarget.contains(e.target as Node) || (e.target as Element).closest('button, a, [role="menu"]')) return;
                        ws.openTicket(task._id);
                      }}
                      className={`group relative flex cursor-pointer flex-col gap-2 rounded-tm border border-line bg-surface-2 p-3 shadow-card transition-[border-color,opacity] duration-150 hover:border-line-strong motion-reduce:transition-none ${
                        movable ? 'active:cursor-grabbing' : ''
                      } ${dragging?.id === task._id ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        <TypeMark task={task} showLabel />
                        <PriorityPill task={task} className="ms-auto" />
                      </div>
                      <button
                        type="button"
                        data-drag-ok
                        onClick={() => ws.openTicket(task._id)}
                        className={`focus-ring -mx-1 rounded-md px-1 text-start text-[15px] font-semibold leading-[1.35] [overflow-wrap:anywhere] ${
                          done ? 'text-ink-faint line-through' : 'text-ink'
                        }`}
                      >
                        <span dir="auto">{task.task}</span>
                      </button>
                      {(due || msKey) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <DueMark due={due} />
                          {msKey && (
                            <span className="inline-flex min-w-0 items-center gap-1 text-xs text-ink-muted">
                              <Icon name="flag" className="h-3.5 w-3.5 flex-none" />
                              <span className="sr-only">{t.projects.board.pieces.milestonePrefix}</span>
                              <span dir="auto" className="truncate">
                                {milestoneName.get(msKey)}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                      <div className="-mb-1 -mx-1 flex items-center gap-1 border-t border-line pt-2">
                        {movable && (
                          <MoveToMenu
                            title={task.task}
                            stages={stages}
                            currentId={stageOfTask(task, stages)?.id}
                            onMove={(stageId) => move(task, stageId, true)}
                          />
                        )}
                        <span className="ms-auto flex min-w-0 items-center pe-1">
                          <AssigneeMark info={assigneeOf(task, team.members, myId, t)} />
                        </span>
                      </div>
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
}
