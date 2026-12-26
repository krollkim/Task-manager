'use client';

import React, { useId, useRef, useState } from 'react';
import type { Task } from '@/types/types';
import {
  STAGE_GROUPS,
  TASK_EFFORTS,
  TASK_EFFORT_LABEL,
  isTaskEffort,
  type TaskEffort,
} from '@/types/project';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { assigneeOf } from '@/components/dashboard/taskScope';
import { PRIORITY_ORDER, type TaskPriority } from '@/components/tasks/taskVisuals';
import { useLocale } from '@/i18n/LocaleContext';
import { groupOfTask, sortMilestones, stageOfTask, taskDayKey } from '@/lib/projectRules';
import { ApiError } from '@/services/http';
import { errorMessage } from '@/utils/error';
import {
  bulkSummary,
  dueInfo,
  formatDayLabel,
  milestoneKeyOf,
  nextSort,
  priorityOf,
  sortTableTasks,
  type BulkOutcome,
  type TableSort,
  type TableSortKey,
} from '@/components/projects/board/boardModel';
import { csvFileName, downloadTextFile, tasksCsv } from '@/components/projects/board/boardCsv';
import { AssigneeMark, DueMark, PriorityPill, StagePill, TypeMark } from '@/components/projects/board/BoardPieces';
import { CELL_CONTROL, GHOST_BUTTON } from '@/components/projects/board/boardVisuals';

const NONE = '';
// Priority select: most urgent first (the order people pick in)
const PRIORITY_CHOICES: TaskPriority[] = [...PRIORITY_ORDER].reverse();

interface TableViewProps {
  /** The project's tasks after the toolbar's filters */
  tasks: Task[];
  /** One cell edit: optimistic in the workspace; announces success, toasts a failure */
  onSaveTask: (task: Task, patch: Partial<Task>, done: string) => void;
  /** Polite screen reader message (bulk progress, export) */
  announce: (message: string) => void;
}

// A fixed layout: every column but Ticket has its width; Ticket takes the rest (≥ 220 px — the table's min width
// is the fixed columns' 908 px + 220). Fits the board at 1440 without scrolling; narrower screens scroll sideways.
// The header words: projects.board.fields[key]
const COLUMNS: Array<{ key: TableSortKey; className: string }> = [
  { key: 'ticket', className: '' },
  { key: 'stage', className: 'w-[140px]' },
  { key: 'priority', className: 'w-[112px]' },
  { key: 'effort', className: 'w-[84px]' },
  { key: 'milestone', className: 'w-[150px]' },
  { key: 'assignee', className: 'w-[150px]' },
  { key: 'start', className: 'w-[136px]' },
  { key: 'due', className: 'w-[136px]' },
];

/** A native select styled for a cell, with a chevron */
function CellSelect({
  label,
  value,
  onChange,
  children,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <span className="relative flex min-w-0 items-center">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`${CELL_CONTROL} pe-7 text-ink`}
      >
        {children}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute end-2 h-3.5 w-3.5 text-ink-faint" />
    </span>
  );
}

/**
 * A day in a cell. A day picked in the calendar saves at once; a typed one saves on Enter or when the field
 * is left (an unfinished date goes back to the saved one); Escape undoes the typing.
 */
function DateCell({ label, value, onCommit }: { label: string; value: string; onCommit: (day: string | null) => void }) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  const typedRef = useRef(false);

  const commit = (day: string) => {
    typedRef.current = false;
    if (day === value) return;
    if (day && Number(day.slice(0, 4)) < 1970) {
      setDraft(value);
      return;
    }
    onCommit(day || null);
  };

  return (
    <input
      type="date"
      aria-label={label}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        if (!typedRef.current) commit(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit(e.currentTarget.validity.badInput ? value : draft);
        } else if (e.key === 'Escape') {
          typedRef.current = false;
          setDraft(value);
        } else if (e.key !== 'Tab' && e.key !== 'Shift') {
          typedRef.current = true;
        }
      }}
      onBlur={(e) => {
        if (!typedRef.current) return;
        if (e.currentTarget.validity.badInput) {
          typedRef.current = false;
          setDraft(value);
          return;
        }
        commit(draft);
      }}
      className={`${CELL_CONTROL} [color-scheme:dark] ${draft ? 'text-ink' : 'text-ink-faint'}`}
    />
  );
}

/**
 * Table view: Ticket (type + title), Stage, Priority, Effort, Milestone, Assignee, Start, Due. Sortable
 * headers (aria-sort; ascending → descending → back to the board order). Cells edit in place with native
 * selects / date inputs — Stage needs the right to change the task's status, the rest the right to edit it;
 * without it a cell is plain text. Row checkboxes (+ select all shown) → a bulk bar: set stage / milestone /
 * assignee / priority, delete — run one task at a time, one summary toast. Export CSV = the shown rows in
 * the shown order. Phones: the table scrolls sideways under a sticky Ticket column.
 */
export default function TableView({ tasks, onSaveTask, announce }: TableViewProps) {
  const ws = useProjectWorkspace();
  const { t, locale } = useLocale();
  const words = t.projects.board.table;
  const toast = useToast();
  const confirm = useConfirm();
  const uid = useId();
  const { project, todayKey, team, myId } = ws;
  const stages = project.stages;
  const milestones = sortMilestones(ws.milestones);
  const knownMilestones = new Set(milestones.map((m) => m._id));
  const members = [...team.members].sort((a, b) =>
    a.user.id === myId ? -1 : b.user.id === myId ? 1 : a.user.name.localeCompare(b.user.name, undefined, { sensitivity: 'base' })
  );
  const memberName = new Map(team.members.map((m) => [m.user.id, m.user.name]));

  const [sort, setSort] = useState<TableSort | null>(null);
  const rows = sortTableTasks(tasks, sort, { stages, milestones, nameOf: (id) => memberName.get(id) ?? null });

  // Selection = the checked rows that are still shown (a row that leaves the filter is unchecked)
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const shownIds = new Set(rows.map((t) => t._id));
  if ([...selected].some((id) => !shownIds.has(id))) setSelected(new Set([...selected].filter((id) => shownIds.has(id))));
  const selectedTasks = rows.filter((t) => selected.has(t._id));
  const [busy, setBusy] = useState(false);

  const access = new Map(rows.map((t) => [t._id, ws.taskAccess(t)]));
  const canBulk = rows.some((t) => {
    const a = access.get(t._id);
    return !!a && (a.edit || a.status || a.delete);
  });
  const allChecked = rows.length > 0 && selectedTasks.length === rows.length;
  const someChecked = selectedTasks.length > 0 && !allChecked;

  const toggleRow = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((t) => t._id)));

  /* ---------- Bulk ---------- */

  const runBulk = async (need: 'edit' | 'status', patchFor: (task: Task) => Partial<Task> | null) => {
    const targets = selectedTasks;
    if (targets.length === 0 || busy) return;
    setBusy(true);
    const outcome: BulkOutcome = { done: 0, skipped: 0, failed: [] };
    for (const [i, task] of targets.entries()) {
      if (!ws.taskAccess(task)[need]) {
        outcome.skipped++;
        continue;
      }
      const patch = patchFor(task);
      if (!patch) {
        outcome.done++; // already so
        continue;
      }
      announce(words.updating(i + 1, targets.length));
      try {
        await ws.updateTask(task._id, patch);
        outcome.done++;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) break; // the session-expired toast says it
        outcome.failed.push({ title: task.task, message: errorMessage(error, t.common.somethingWentWrong) });
      }
    }
    setBusy(false);
    const summary = bulkSummary('update', outcome, t);
    toast[summary.kind](summary.message);
    announce(summary.message);
  };

  const bulkDelete = async () => {
    const targets = selectedTasks;
    if (targets.length === 0 || busy) return;
    const deletable = targets.filter((t) => ws.taskAccess(t).delete);
    const skipped = targets.length - deletable.length;
    const ok = await confirm({
      title: words.deleteTitle(deletable.length),
      message: words.deleteMessage(deletable.length, deletable[0]?.task ?? '', skipped),
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    const outcome: BulkOutcome = { done: 0, skipped, failed: [] };
    for (const [i, task] of deletable.entries()) {
      announce(words.deleting(i + 1, deletable.length));
      try {
        await ws.deleteTask(task._id);
        outcome.done++;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) break;
        outcome.failed.push({ title: task.task, message: errorMessage(error, t.common.somethingWentWrong) });
      }
    }
    setBusy(false);
    const summary = bulkSummary('delete', outcome, t);
    toast[summary.kind](summary.message);
    announce(summary.message);
  };

  const bulkStage = (stageId: string) =>
    runBulk('status', (task) => (stageOfTask(task, stages)?.id === stageId ? null : { stageId }));
  const bulkMilestone = (value: string) => {
    const target = value === NONE ? null : value;
    return runBulk('edit', (task) => (milestoneKeyOf(task, knownMilestones) === target ? null : { milestoneId: target }));
  };
  const bulkAssignee = (value: string) => {
    const target = value === NONE ? null : value;
    return runBulk('edit', (task) => ((task.assigneeId ?? null) === target ? null : { assigneeId: target }));
  };
  const bulkPriority = (value: string) =>
    runBulk('edit', (task) => (task.priority === value ? null : { priority: value as TaskPriority }));

  const exportCsv = () => {
    downloadTextFile(csvFileName(project.name, todayKey), tasksCsv(rows, { stages, milestones, members: team.members }, t));
    announce(words.exported(rows.length));
  };

  /* ---------- Render ---------- */

  const anySelectedCan = (need: 'edit' | 'status' | 'delete') => selectedTasks.some((t) => access.get(t._id)?.[need]);

  const stageOptions = STAGE_GROUPS.map((group) => {
    const inGroup = stages.filter((s) => s.group === group);
    return inGroup.length === 0 ? null : (
      <optgroup key={group} label={t.projects.group[group]}>
        {inGroup.map((stage) => (
          <option key={stage.id} value={stage.id}>
            {stage.name}
          </option>
        ))}
      </optgroup>
    );
  });
  const milestoneOptions = milestones.map((m) => (
    <option key={m._id} value={m._id}>
      {m.name}
    </option>
  ));
  const memberOptions = members.map((m) => (
    <option key={m.user.id} value={m.user.id}>
      {m.user.id === myId ? t.projects.you(m.user.name) : m.user.name}
    </option>
  ));

  /** A bulk select: a "Set …" placeholder; picking runs it and the select goes back to the placeholder */
  const bulkSelect = (label: string, onPick: (value: string) => void, options: React.ReactNode) => (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        value="__pick__"
        disabled={busy}
        onChange={(e) => onPick(e.target.value)}
        className="focus-ring h-9 cursor-pointer appearance-none rounded-tm-sm border border-line-strong bg-surface pe-8 ps-3 text-base font-medium text-ink outline-none transition-colors hover:bg-surface-2 disabled:cursor-wait disabled:opacity-60 md:text-sm [&_optgroup]:bg-surface [&_option]:bg-surface"
      >
        <option value="__pick__" disabled>
          {label}…
        </option>
        {options}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute end-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
    </span>
  );

  const ariaSort = (key: TableSortKey): React.AriaAttributes['aria-sort'] =>
    sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="me-auto text-sm text-ink-muted">
          <span className="tabular-nums text-ink">{rows.length}</span> {t.projects.board.taskWord(rows.length)}
          {selectedTasks.length > 0 && (
            <>
              {' · '}
              <span className="tabular-nums text-ink">{words.selectedCount(selectedTasks.length)}</span>
            </>
          )}
        </p>
        <button type="button" onClick={exportCsv} disabled={rows.length === 0} className={GHOST_BUTTON}>
          <Icon name="download" className="h-4 w-4" />
          {words.exportCsv}
        </button>
      </div>

      {selectedTasks.length > 0 && (
        <div
          role="toolbar"
          aria-label={words.bulkLabel(selectedTasks.length)}
          aria-busy={busy || undefined}
          className="flex flex-wrap items-center gap-2 rounded-tm border border-tone-primary/40 bg-tone-primary/[0.08] p-2"
        >
          <span className="px-1.5 text-sm font-semibold text-ink">{words.selectedCount(selectedTasks.length)}</span>
          {anySelectedCan('status') && bulkSelect(words.setStage, bulkStage, stageOptions)}
          {anySelectedCan('edit') &&
            bulkSelect(
              words.setMilestone,
              bulkMilestone,
              <>
                <option value={NONE}>{t.projects.noMilestone}</option>
                {milestoneOptions}
              </>
            )}
          {anySelectedCan('edit') &&
            bulkSelect(
              words.setAssignee,
              bulkAssignee,
              <>
                <option value={NONE}>{t.projects.unassigned}</option>
                {memberOptions}
              </>
            )}
          {anySelectedCan('edit') &&
            bulkSelect(
              words.setPriority,
              bulkPriority,
              PRIORITY_CHOICES.map((p) => (
                <option key={p} value={p}>
                  {t.common.priority[p]}
                </option>
              ))
            )}
          {anySelectedCan('delete') && (
            <button
              type="button"
              onClick={bulkDelete}
              disabled={busy}
              className={`${GHOST_BUTTON} border-tone-red/40 text-red-300 hover:bg-tone-red/10`}
            >
              <Icon name="trash" className="h-4 w-4" />
              {t.common.delete}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            disabled={busy}
            className={`${GHOST_BUTTON} ms-auto border-transparent text-ink-muted hover:text-ink`}
          >
            <Icon name="x" className="h-4 w-4" />
            {words.clearSelection}
          </button>
        </div>
      )}

      <div
        role="region"
        aria-labelledby={`${uid}-caption`}
        tabIndex={0}
        className="focus-ring relative overflow-x-auto rounded-tm-lg border border-line bg-surface [scrollbar-width:thin]"
      >
        <table className="w-full min-w-[1112px] table-fixed border-separate border-spacing-0 text-sm">
          <caption id={`${uid}-caption`} className="sr-only">
            {words.caption(project.name, rows.length)}
          </caption>
          <thead>
            <tr>
              {COLUMNS.map((col, i) => {
                const sorted = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort(col.key)}
                    className={`border-b border-line bg-surface px-2 py-2 text-start text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted rtl:tracking-normal ${col.className} ${
                      i === 0 ? 'sticky start-0 z-[2] ps-3' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {i === 0 && canBulk && (
                        <label className="touch-hit relative grid h-5 w-5 flex-none cursor-pointer place-items-center">
                          <input
                            type="checkbox"
                            checked={allChecked}
                            ref={(el) => {
                              if (el) el.indeterminate = someChecked;
                            }}
                            onChange={toggleAll}
                            disabled={busy || rows.length === 0}
                            aria-label={allChecked ? words.unselectAll : words.selectAll(rows.length)}
                            className="focus-ring h-4 w-4 cursor-pointer accent-tone-primary"
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => setSort(nextSort(sort, col.key))}
                        className={`focus-ring touch-hit -mx-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1 uppercase transition-colors hover:text-ink ${sorted ? 'text-ink' : ''}`}
                      >
                        {t.projects.board.fields[col.key]}
                        <Icon
                          name={sorted ? (sort?.dir === 'asc' ? 'chevron-up' : 'chevron-down') : 'arrow-up-down'}
                          className={`h-3.5 w-3.5 ${sorted ? '' : 'opacity-50'}`}
                        />
                      </button>
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((task) => {
              const a = access.get(task._id) ?? { edit: false, status: false, delete: false };
              const stage = stageOfTask(task, stages);
              const done = groupOfTask(task, stages) === 'done';
              const checked = selected.has(task._id);
              const msKey = milestoneKeyOf(task, knownMilestones);
              const assignee = assigneeOf(task, team.members, myId, t);
              const formerAssignee = !!task.assigneeId && !memberName.has(task.assigneeId);
              const startKey = taskDayKey(task.startDate) ?? '';
              const dueKey = taskDayKey(task.dueDate) ?? '';
              const name = t.projects.quoted(task.task);
              const cell = `border-b border-line px-1.5 py-1 align-middle ${checked ? 'bg-surface-2' : 'bg-surface group-hover:bg-[#283041]'}`;
              const effort: TaskEffort | '' = task.effort && isTaskEffort(task.effort) ? task.effort : '';
              return (
                <tr key={task._id} data-task-id={task._id} className="group">
                  <th scope="row" className={`${cell} sticky start-0 z-[1] ps-3 text-start font-normal`}>
                    <span className="flex min-w-0 items-center gap-2">
                      {canBulk && (
                        <label className="touch-hit relative grid h-5 w-5 flex-none cursor-pointer place-items-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(task._id)}
                            disabled={busy}
                            aria-label={words.selectRow(name)}
                            className="focus-ring h-4 w-4 cursor-pointer accent-tone-primary"
                          />
                        </label>
                      )}
                      <TypeMark task={task} />
                      <button
                        type="button"
                        onClick={() => ws.openTicket(task._id)}
                        title={task.task}
                        className={`focus-ring min-w-0 truncate rounded-md px-1 py-2 text-start font-medium hover:underline ${
                          done ? 'text-ink-faint line-through' : 'text-ink'
                        }`}
                      >
                        <span dir="auto">{task.task}</span>
                      </button>
                    </span>
                  </th>

                  <td className={cell}>
                    {a.status ? (
                      <CellSelect
                        label={words.stageOf(name)}
                        value={stage?.id ?? ''}
                        onChange={(stageId) => {
                          const next = stages.find((s) => s.id === stageId);
                          if (next) onSaveTask(task, { stageId }, words.stageSet(task.task, next.name));
                        }}
                      >
                        {stageOptions}
                      </CellSelect>
                    ) : (
                      <span className="px-2">
                        <StagePill stage={stage} />
                      </span>
                    )}
                  </td>

                  <td className={cell}>
                    {a.edit ? (
                      <CellSelect
                        label={words.priorityOf(name)}
                        value={priorityOf(task)}
                        onChange={(value) =>
                          onSaveTask(task, { priority: value as TaskPriority }, words.prioritySet(task.task, t.common.priority[value as TaskPriority]))
                        }
                      >
                        {PRIORITY_CHOICES.map((p) => (
                          <option key={p} value={p}>
                            {t.common.priority[p]}
                          </option>
                        ))}
                      </CellSelect>
                    ) : (
                      <span className="px-2">
                        <PriorityPill task={task} />
                      </span>
                    )}
                  </td>

                  <td className={cell}>
                    {a.edit ? (
                      <CellSelect
                        label={words.effortOf(name)}
                        value={effort}
                        onChange={(value) =>
                          onSaveTask(
                            task,
                            { effort: value ? (value as TaskEffort) : null },
                            words.effortSet(task.task, value ? TASK_EFFORT_LABEL[value as TaskEffort] : null)
                          )
                        }
                      >
                        <option value="">—</option>
                        {TASK_EFFORTS.map((e) => (
                          <option key={e} value={e}>
                            {TASK_EFFORT_LABEL[e]}
                          </option>
                        ))}
                      </CellSelect>
                    ) : (
                      <span className="px-2 text-ink-muted">{effort ? TASK_EFFORT_LABEL[effort] : '—'}</span>
                    )}
                  </td>

                  <td className={cell}>
                    {a.edit ? (
                      <CellSelect
                        label={words.milestoneOf(name)}
                        value={msKey ?? NONE}
                        onChange={(value) => {
                          const target = value === NONE ? null : value;
                          const label = target ? milestones.find((m) => m._id === target)?.name : null;
                          // A milestone whose name isn't known (yet) gets a sentence without a name
                          const message = target && !label ? words.milestoneChanged(task.task) : words.milestoneSet(task.task, label ?? null);
                          onSaveTask(task, { milestoneId: target }, message);
                        }}
                      >
                        <option value={NONE}>{t.projects.noMilestone}</option>
                        {milestoneOptions}
                      </CellSelect>
                    ) : (
                      <span dir="auto" className="block truncate px-2 text-ink-muted">
                        {msKey ? milestones.find((m) => m._id === msKey)?.name : '—'}
                      </span>
                    )}
                  </td>

                  <td className={cell}>
                    {a.edit ? (
                      <CellSelect
                        label={words.assigneeOf(name)}
                        value={task.assigneeId ?? NONE}
                        onChange={(value) => {
                          const target = value === NONE ? null : value;
                          onSaveTask(task, { assigneeId: target }, words.assigneeSet(task.task, target ? memberName.get(target) ?? words.aMember : null));
                        }}
                      >
                        <option value={NONE}>{t.projects.unassigned}</option>
                        {formerAssignee && (
                          <option value={task.assigneeId ?? ''} disabled>
                            {t.projects.formerMember}
                          </option>
                        )}
                        {memberOptions}
                      </CellSelect>
                    ) : (
                      <span className="flex px-2">
                        <AssigneeMark info={assignee} showName />
                      </span>
                    )}
                  </td>

                  <td className={cell}>
                    {a.edit ? (
                      <DateCell
                        label={words.startOf(name)}
                        value={startKey}
                        onCommit={(day) =>
                          onSaveTask(task, { startDate: day }, words.startSet(task.task, day ? formatDayLabel(day, todayKey, locale) : null))
                        }
                      />
                    ) : (
                      <span className="px-2 text-ink-muted">{startKey ? formatDayLabel(startKey, todayKey, locale) : '—'}</span>
                    )}
                  </td>

                  <td className={cell}>
                    {a.edit ? (
                      <span className="flex min-w-0 flex-col">
                        <DateCell
                          label={words.dueOf(name)}
                          value={dueKey}
                          onCommit={(day) => onSaveTask(task, { dueDate: day }, words.dueSet(task.task, day ? formatDayLabel(day, todayKey, locale) : null))}
                        />
                        {dueInfo(task, stages, todayKey, locale, t)?.tone === 'overdue' && (
                          <span className="px-2 pb-1 text-xs font-semibold text-red-300">{t.projects.overdue}</span>
                        )}
                      </span>
                    ) : (
                      <span className="px-2">
                        {dueKey ? <DueMark due={dueInfo(task, stages, todayKey, locale, t)} /> : <span className="text-ink-muted">—</span>}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
