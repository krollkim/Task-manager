'use client';

import React, { useMemo, useState } from 'react';
import TaskCard, { type TaskCardMeta } from '@/components/dashboard/TaskCard';
import { TASK_STATUS } from '@/components/tasks/taskVisuals';
import {
  activeTagFilter,
  collectBoardTags,
  matchesBoardSearch,
  matchesTagFilter,
  tagNames,
} from '@/components/tasks/taskFilters';
import TaskListItem from '@/components/dashboard/TaskListItem';
import KanbanBoard from '@/components/dashboard/KanbanBoard';
import StatCards from '@/components/dashboard/StatCards';
import FilterChips, { type BoardFilter } from '@/components/dashboard/FilterChips';
import TaskViewToggle from '@/components/dashboard/TaskViewToggle';
import ModalComponent from '@/components/modals/ModalComponent';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Icon } from '@/components/ui/Icon';
import { ApiError } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
import type { TasksBoard } from '@/hooks/useTasks';
import type { ListDensity, ViewMode } from '@/hooks/useViewPreference';
import type { Meeting, Note, Task } from '@/types/types';
import type { TeamView } from '@/types/social';
import { assigneeOf, taskAccess, teamDisplayName } from '@/components/dashboard/taskScope';

// "Tue, Dec 8" for a YYYY-MM-DD day key
const formatDay = (dateKey: string) =>
  parseLocalDate(dateKey).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const PRIORITY_LABEL: Record<NonNullable<Task['priority']>, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

// Success copy for inline card/list edits (priority picker, due-date picker)
const describeQuickUpdate = (updates: Partial<Task>) => {
  if ('dueDate' in updates) {
    return updates.dueDate ? `Due date moved to ${formatDay(updates.dueDate)}` : 'Due date cleared';
  }
  if (updates.priority) return `Priority set to ${PRIORITY_LABEL[updates.priority] ?? updates.priority}`;
  if (updates.status) return `Task moved to ${TASK_STATUS[updates.status].label}`;
  return 'Task updated';
};

// Empty-board headline when a filter (without a search) matches nothing
const FILTER_EMPTY_TITLE: Record<Exclude<BoardFilter, 'all'>, string> = {
  todo: 'No tasks to do',
  'in-progress': 'Nothing in progress',
  done: 'No completed tasks yet',
  today: 'Nothing due today',
};

const PRIMARY_BTN =
  'focus-ring inline-flex items-center gap-2 h-9 px-4 rounded-tm-sm bg-grad text-white text-sm font-semibold hover:brightness-110 transition-[filter]';
const GHOST_BTN =
  'focus-ring inline-flex items-center gap-2 h-9 px-4 rounded-tm-sm border border-line-strong text-ink text-sm font-medium hover:bg-white/[0.05] transition-colors';

export interface BoardView {
  viewMode: ViewMode;
  listDensity: ListDensity;
  setViewMode: (mode: ViewMode) => void;
  setListDensity: (density: ListDensity) => void;
}

interface TaskBoardProps {
  /** useTasks(scope): the list, its CRUD and the task sheet's open state (the parent may open the sheet too) */
  board: TasksBoard;
  /** useViewPreference() — the parent owns it so the dashboard can put the toggle in its header */
  view: BoardView;
  isMobile: boolean;
  /** The Cards / List / Board control in the board's own toolbar row (team page) */
  showViewToggle?: boolean;
  /** That toolbar's left side (team page: the board heading) and extra buttons before the toggle */
  toolbarStart?: React.ReactNode;
  toolbarEnd?: React.ReactNode;
  /** The top bar's search (dashboard); applied together with the chip filter */
  search?: string;
  onClearSearch?: () => void;
  /** The signed-in user's teams by workspace id — names, roles, permissions, members */
  teamsById: ReadonlyMap<string, TeamView>;
  myId?: string;
  /** Where a new task goes: a team (team task + assignee picker) or null (a personal task) */
  newTaskTeam: TeamView | null;
  /** The empty board's "New task" button (absent → no button, e.g. a read-only member) */
  onNewTask?: () => void;
  /** Boards that mix personal and team tasks ("My tasks"): team tasks show their team's name */
  showTeamBadge?: boolean;
  /** Team boards: every team task shows who it's assigned to */
  showAssignee?: boolean;
  /** The task sheet's due date for a new task (the dashboard: the day picked in the calendar) */
  defaultDueDate?: string;
  /** After any change that saved (the dashboard refreshes its agenda) */
  onChange?: () => void;
  /** After a new task was added (the dashboard clears its search so the task is visible) */
  onCreated?: () => void;
  /** First-run copy when the board has no tasks at all */
  emptyTitle?: string;
  emptyBody?: string;
  /**
   * Where the page can show a note / meeting sheet (the dashboard): the task sheet's linked notes / meeting
   * open there. Absent (team page) → the links show their titles only.
   */
  onOpenNote?: (note: Note) => void;
  onOpenMeeting?: (meeting: Meeting) => void;
}

/**
 * The task board shared by the dashboard and the team page (Spaces): stat cards + filter chips, the
 * Cards / List / Board views, the empty states, the task sheet, and the actions with their toasts.
 * What a user may do with each task comes from lib/teamPermissions (via taskAccess) — personal tasks allow
 * everything; on team tasks the board hides what the server would refuse, and a 403 still shows its message.
 */
export default function TaskBoard({
  board,
  view,
  isMobile,
  showViewToggle = false,
  toolbarStart,
  toolbarEnd,
  search = '',
  onClearSearch,
  teamsById,
  myId,
  newTaskTeam,
  onNewTask,
  showTeamBadge = false,
  showAssignee = false,
  defaultDueDate,
  onChange,
  onCreated,
  emptyTitle = 'Nothing here yet',
  emptyBody = 'Add your first task to get started.',
  onOpenNote,
  onOpenMeeting,
}: TaskBoardProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const { viewMode, listDensity, setViewMode, setListDensity } = view;

  // Stat cards + filter chips share this; applied together with the search and the tag filter
  const [filter, setFilter] = useState<BoardFilter>('all');
  // Picked tags (wave 7): tasks having any of them. Only tags still on the board count (see activeTagFilter).
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [retrying, setRetrying] = useState(false);

  const { tasks: allTasks, loading, loadError } = board;
  const todayKey = formatLocalDate(new Date());

  // Stats count the whole board (not the search/filter result), like the design
  const statusCounts = {
    todo: allTasks.filter((task) => task.status === 'todo').length,
    'in-progress': allTasks.filter((task) => task.status === 'in-progress').length,
    done: allTasks.filter((task) => task.status === 'done').length,
  };

  // Tags used on this board (the tag filter's choices, the sheet's suggestions)
  const boardTags = useMemo(() => collectBoardTags(allTasks), [allTasks]);
  const selectedTags = activeTagFilter(tagFilter, boardTags);

  const searchTerm = search.trim().toLowerCase();
  const matchesFilter = (task: Task) => {
    if (filter === 'all') return true;
    if (filter === 'today') {
      // Board view shows every status as columns, so "Due today" keeps done tasks there
      // (otherwise Completed is always empty and a card dropped into it vanishes)
      return (viewMode === 'board' || task.status !== 'done') && toDateKey(task.dueDate) === todayKey;
    }
    return task.status === filter;
  };
  const filteredTasks = allTasks.filter(
    (task) => matchesFilter(task) && matchesBoardSearch(task, searchTerm) && matchesTagFilter(task, selectedTags)
  );

  /** Status chip back to All and no tags picked */
  const showAll = () => {
    setFilter('all');
    setTagFilter([]);
  };

  const teamOf = (task: Pick<Task, 'teamId'> | null | undefined) =>
    task?.teamId ? teamsById.get(task.teamId) ?? null : null;

  const metaFor = (task: Task): TaskCardMeta => {
    const team = teamOf(task);
    return {
      access: taskAccess(task, team, myId),
      teamLabel: showTeamBadge && task.teamId ? (team ? teamDisplayName(team) : 'Team') : null,
      assignee: showAssignee && task.teamId ? assigneeOf(task, team?.members, myId) : null,
    };
  };

  /* ---------- Actions (no sheet): toast the outcome ---------- */

  // A 401 is skipped: AuthContext already shows "session expired" and redirects.
  const toastError = (prefix: string, error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return;
    toast.error(`${prefix}: ${errorMessage(error, 'Something went wrong')}`);
  };

  const runTaskAction = async (id: string, action: () => Promise<unknown>, successMessage: string, failurePrefix: string) => {
    try {
      await action();
      toast.success(successMessage);
      onChange?.();
    } catch (error) {
      // Gone (deleted by a teammate, or you left the team): drop it here instead of failing again later
      if (error instanceof ApiError && error.status === 404) {
        board.forgetTask(id);
        toast.info('That task no longer exists');
        onChange?.();
        return;
      }
      toastError(failurePrefix, error);
    }
  };

  // Returns the action so the board view can keep a moved card in its new column until the save settles
  const handleStatusChange = (id: string, status: Task['status']) =>
    runTaskAction(
      id,
      () => board.handleEdit(id, { status }),
      status === 'done' ? 'Task marked done' : `Task moved to ${TASK_STATUS[status].label}`,
      "Couldn't update task"
    );

  const handleQuickUpdate = (id: string, updates: Partial<Task>) => {
    runTaskAction(id, () => board.handleEdit(id, updates), describeQuickUpdate(updates), "Couldn't update task");
  };

  const handleDelete = async (id: string) => {
    const title = allTasks.find((t) => t._id === id)?.task;
    const confirmed = await confirm({
      title: 'Delete task?',
      message: title ? `"${title}" will be permanently deleted.` : 'This task will be permanently deleted.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return;
    await runTaskAction(id, () => board.handleDelete(id), 'Task deleted', "Couldn't delete task");
  };

  const handleEdit = (task: Task) => board.openModal(task, 'edit');

  /* ---------- Task sheet ---------- */

  const editing = board.taskToEdit;
  const sheetTeam = editing ? teamOf(editing) : newTaskTeam;

  // Sheet save contract: errors propagate (rejected promise) so the sheet shows them inline and stays open —
  // only success is toasted here
  const handleSave = async (data: Partial<Task>) => {
    if (editing) {
      await board.handleEdit(editing._id, data);
      toast.success('Task updated');
    } else {
      await board.handleAddTask(data as Parameters<TasksBoard['handleAddTask']>[0]);
      toast.success(newTaskTeam ? `Task added to ${teamDisplayName(newTaskTeam)}` : 'Task created');
      // Make sure the new task is visible on the board (no filter; the parent clears its search)
      showAll();
      onCreated?.();
    }
    onChange?.();
  };

  const handleRetry = async () => {
    setRetrying(true);
    await board.reloadTasks();
    setRetrying(false);
  };

  /* ---------- Render ---------- */

  const renderEmpty = () => {
    const empty =
      allTasks.length === 0
        ? {
            title: emptyTitle,
            body: emptyBody,
            action: onNewTask ? { label: 'New task', onClick: onNewTask, primary: true } : null,
          }
        : searchTerm
        ? {
            title: 'No tasks match your search',
            body: filter === 'all' && selectedTags.length === 0 ? 'Try another word.' : 'Try another word or another filter.',
            action: onClearSearch ? { label: 'Clear search', onClick: onClearSearch, primary: false } : null,
          }
        : {
            title:
              filter === 'all' && selectedTags.length > 0
                ? selectedTags.length === 1
                  ? `No tasks tagged “${selectedTags[0]}”`
                  : 'No tasks with these tags'
                : FILTER_EMPTY_TITLE[filter as Exclude<BoardFilter, 'all'>] ?? 'Nothing here',
            body:
              selectedTags.length > 0 && filter !== 'all'
                ? 'Nothing matches this filter and these tags together.'
                : 'Pick another filter to see the rest.',
            action: { label: 'Show all tasks', onClick: showAll, primary: false },
          };
    return (
      <div className="text-center px-4 py-10 rounded-tm border border-dashed border-line-strong text-ink-muted">
        <p className="text-ink text-[15px] font-semibold mb-1">{empty.title}</p>
        <p className="text-sm">{empty.body}</p>
        {empty.action && (
          <button
            type="button"
            onClick={empty.action.onClick}
            className={`mt-4 ${empty.action.primary ? PRIMARY_BTN : GHOST_BTN}`}
          >
            {empty.action.primary && <Icon name="plus" className="w-4 h-4" strokeWidth={2.2} />}
            {empty.action.label}
          </button>
        )}
      </div>
    );
  };

  const renderTasks = () => {
    if (filteredTasks.length === 0) return !loadError && renderEmpty();
    if (viewMode === 'board') {
      // Search + "Due today" filter every column; a status filter shows only its column
      return (
        <KanbanBoard
          tasks={filteredTasks}
          onlyStatus={filter === 'all' || filter === 'today' ? null : filter}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onStatusChange={handleStatusChange}
          onQuickUpdate={handleQuickUpdate}
          metaFor={metaFor}
          className="motion-safe:animate-[fadeIn_0.3s_ease-out]"
        />
      );
    }
    return (
      <div
        key={viewMode}
        className={`grid grid-cols-1 motion-safe:animate-[fadeIn_0.3s_ease-out] ${
          viewMode === 'cards' ? 'gap-3.5 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]' : 'gap-2'
        }`}
      >
        {filteredTasks.map((task) =>
          viewMode === 'cards' ? (
            <TaskCard
              key={task._id}
              task={task}
              {...metaFor(task)}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onStatusChange={handleStatusChange}
              onQuickUpdate={handleQuickUpdate}
            />
          ) : (
            <TaskListItem
              key={task._id}
              task={task}
              {...metaFor(task)}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onStatusChange={handleStatusChange}
              onQuickUpdate={handleQuickUpdate}
              density={isMobile ? 'compact' : listDensity}
            />
          )
        )}
      </div>
    );
  };

  return (
    <>
      {(showViewToggle || toolbarStart || toolbarEnd) && (
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <div className="min-w-0 flex-1">{toolbarStart}</div>
          <div className="flex flex-wrap items-center gap-2">
            {toolbarEnd}
            {showViewToggle && (
              <TaskViewToggle
                viewMode={viewMode}
                onViewChange={setViewMode}
                listDensity={listDensity}
                onDensityChange={setListDensity}
                isMobile={isMobile}
              />
            )}
          </div>
        </div>
      )}

      {/* Failed first load stays inline (a toast would vanish and leave a misleading empty board);
          action errors are toasts. */}
      {loadError && (
        <div
          role="alert"
          className="mb-4 rounded-tm border border-tone-red/40 bg-tone-red/10 text-ink px-4 py-3 flex items-start justify-between gap-3"
        >
          <span className="flex items-start gap-2 min-w-0">
            <Icon name="alert" className="w-[18px] h-[18px] text-tone-red mt-0.5" />
            <span>Couldn&apos;t load the tasks: {loadError}</span>
          </span>
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="focus-ring touch-hit shrink-0 rounded font-medium text-ink underline-offset-2 hover:underline disabled:opacity-60"
          >
            {retrying ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}

      {loading ? (
        <div role="status" aria-busy="true" aria-label="Loading tasks" className="flex flex-col gap-3.5">
          <div className="grid grid-cols-3 gap-2 md:gap-3.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-[92px] rounded-tm border border-line bg-surface motion-safe:animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-[118px] rounded-tm border border-line bg-surface-2 motion-safe:animate-pulse" />
            ))}
          </div>
        </div>
      ) : (
        <>
          <StatCards
            counts={statusCounts}
            total={allTasks.length}
            activeFilter={filter}
            onToggle={(status) => setFilter((prev) => (prev === status ? 'all' : status))}
          />

          <div className="mb-3.5">
            <FilterChips
              value={filter}
              onChange={setFilter}
              totalCount={allTasks.length}
              tags={boardTags}
              selectedTags={selectedTags}
              onTagsChange={setTagFilter}
            />
          </div>

          <section aria-label="Tasks">
            <p className="sr-only" aria-live="polite">
              {`${filteredTasks.length} ${filteredTasks.length === 1 ? 'task' : 'tasks'} shown`}
            </p>
            {renderTasks()}
          </section>
        </>
      )}

      <ModalComponent
        isOpen={board.isOpen}
        taskToEdit={editing}
        closeModal={board.closeModal}
        modalMode={board.modalMode}
        onSave={handleSave}
        defaultDueDate={defaultDueDate}
        team={sheetTeam}
        myId={myId}
        access={editing ? taskAccess(editing, sheetTeam, myId) : undefined}
        tagSuggestions={tagNames(boardTags)}
        onOpenNote={onOpenNote}
        onOpenMeeting={onOpenMeeting}
      />
    </>
  );
}
