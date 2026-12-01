'use client';

import React, { useState, useEffect, useRef } from 'react';
import Sidebar from '@/components/common/Sidebar';
import Header from '@/components/common/Navbar';
import TaskCard from '@/components/dashboard/TaskCard';
import TaskListItem from '@/components/dashboard/TaskListItem';
import KanbanBoard from '@/components/dashboard/KanbanBoard';
import CalendarSidebar from '@/components/modals/CalendarSidebar';
import PageHeader from '@/components/dashboard/PageHeader';
import StatCards from '@/components/dashboard/StatCards';
import FilterChips, { type BoardFilter } from '@/components/dashboard/FilterChips';
import NotesWidget from '@/components/dashboard/NotesWidget';
import TeamPanel from '@/components/chat/TeamPanel';
import ModalComponent from '@/components/modals/ModalComponent';
import MeetingModal from '@/components/modals/MeetingModal';
import NoteModal from '@/components/modals/NoteModal';
import CalendarModal from '@/components/modals/CalendarModal';
import ChatPanel from '@/components/chat/ChatPanel';
import CommandPalette from '@/components/modals/CommandPalette';
import { SocketProvider } from '@/contexts/SocketContext';
import TaskViewToggle from '@/components/dashboard/TaskViewToggle';
import MobileBottomNav from '@/components/dashboard/MobileBottomNav';
import { useTasks } from '@/hooks/useTasks';
import { useViewPreference } from '@/hooks/useViewPreference';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useMediaQuery } from '@/hooks/useBrowser';
import { useAgenda } from '@/hooks/useAgenda';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { Task, Meeting, Note, AgendaView, RecurringEditScope } from '@/types';
import {
  addMeeting,
  editMeeting,
  deleteMeeting,
  editRecurringMeeting,
  rescheduleMeeting,
} from '@/services/MeetingServices';
import { NoteServices } from '@/services/NoteServices';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
import { formatDisplayName } from '@/utils/name';
import { omit } from '@/utils/object';
import { errorMessage } from '@/utils/error';
import { ApiError } from '@/services/http';
import { Icon } from '@/components/ui/Icon';

// "Tue, Dec 8" for a YYYY-MM-DD day key
const formatDay = (dateKey: string) =>
  parseLocalDate(dateKey).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

// A series edit must keep the series' own start: swap the DTSTART line of the (possibly rebuilt)
// rule for the original one. null/undefined (no repeat / not sent) pass through unchanged.
const DTSTART_LINE = /^DTSTART[^:\n]*:[^\n]*$/m;
const keepSeriesStart = (rule: string | null | undefined, original: string | null | undefined) => {
  const start = original?.match(DTSTART_LINE)?.[0];
  if (!rule || !start) return rule;
  return DTSTART_LINE.test(rule) ? rule.replace(DTSTART_LINE, start) : `${start}\n${rule}`;
};

const STATUS_LABEL: Record<Task['status'], string> = {
  todo: 'To do',
  'in-progress': 'In progress',
  done: 'Completed',
};

const PRIORITY_LABEL: Record<NonNullable<Task['priority']>, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

// Success copy for inline card/list edits (priority picker, due-date picker, calendar-icon reschedule)
const describeQuickUpdate = (updates: Partial<Task>) => {
  if ('dueDate' in updates) {
    return updates.dueDate ? `Due date moved to ${formatDay(updates.dueDate)}` : 'Due date cleared';
  }
  if (updates.priority) return `Priority set to ${PRIORITY_LABEL[updates.priority] ?? updates.priority}`;
  if (updates.status) return `Task moved to ${STATUS_LABEL[updates.status]}`;
  return 'Task updated';
};

// Titles of the sections that don't show the task board yet (sidebar keeps them visible)
const SECTION_TITLE: Record<string, string> = {
  mail: 'Mail & Messages',
  chat: 'Team Chat',
  spaces: 'Shared Spaces',
  meet: 'Meetings',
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

interface DashboardProps {
  isMobile?: boolean;
}

const Dashboard: React.FC<DashboardProps> = () => {
  // Phone layout = below Tailwind's md (768px), the same breakpoint the CSS uses
  const isMobile = useMediaQuery('(max-width: 767.98px)');

  const router = useRouter();
  const { user: currentUser, logout } = useAuth();
  // Shown name: "kim" → "Kim" (display only; the stored name is unchanged)
  const userName = formatDisplayName(currentUser?.name);
  const sidebarUser = currentUser ? { ...currentUser, name: userName } : undefined;
  const toast = useToast();
  const confirm = useConfirm();

  const {
    tasks,
    loadError: tasksLoadError,
    reloadTasks,
    handleAddTask,
    handleDelete,
    handleEdit,
    isOpen,
    taskToEdit,
    closeModal,
    openModal,
    modalMode,
  } = useTasks();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('tasks');
  const [searchValue, setSearchValue] = useState('');
  // Stat cards + filter chips share this; applied together with the search
  const [boardFilter, setBoardFilter] = useState<BoardFilter>('all');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [notesRefreshKey, setNotesRefreshKey] = useState(0);
  const [meetingToEdit, setMeetingToEdit] = useState<Meeting | null>(null);
  const [noteToEdit, setNoteToEdit] = useState<Note | null>(null);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);

  const [agendaView, setAgendaView] = useState<AgendaView>('day');
  const [chatOpen, setChatOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [retryingLoad, setRetryingLoad] = useState(false);

  const handleRetryLoad = async () => {
    setRetryingLoad(true);
    await reloadTasks();
    setRetryingLoad(false);
  };

  // Non-modal action failed → error toast with the server's message.
  // A 401 is skipped: AuthContext already shows "session expired" and redirects.
  const toastError = (prefix: string, error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return;
    toast.error(`${prefix}: ${errorMessage(error, 'Something went wrong')}`);
  };

  const {
    agenda,
    weekAgenda,
    monthAgenda,
    loading: agendaLoading,
    isEmpty: agendaEmpty,
    refetch: refetchAgenda,
    loadMonth,
  } = useAgenda(selectedDate, agendaView);

  // Command palette shortcuts: Cmd/Ctrl+K toggles it from anywhere; "/" opens it when the
  // user isn't typing in a field and no other dialog is open. e.code keeps both working on a
  // Hebrew layout (there Ctrl+K reports e.key "ל" and the physical "/" key reports ".").
  const otherDialogOpen =
    isOpen || meetingModalOpen || noteModalOpen || calendarModalOpen || chatOpen;
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.isContentEditable) return true;
      return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      // A confirm dialog (ConfirmProvider) owns the keyboard while it is open
      if (document.querySelector('[role="alertdialog"]')) return;
      const isK = e.key.toLowerCase() === 'k' || e.code === 'KeyK';
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && isK) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      // "/" on English; on Hebrew the same physical key types "." — don't match other layouts' characters
      const isSlash = e.key === '/' || (e.code === 'Slash' && e.key === '.');
      if (
        isSlash &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !paletteOpen &&
        !otherDialogOpen &&
        !isTypingTarget(e.target)
      ) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [paletteOpen, otherDialogOpen]);

  // View preferences (widget-ready)
  const { viewMode, listDensity, setViewMode, setListDensity } =
    useViewPreference();

  // sidebarOpen only drives the phone slide-in menu; from 768px the sidebar is part of the grid →
  // leaving the phone layout closes it (adjusted during render, not in an effect)
  const [layoutWasMobile, setLayoutWasMobile] = useState(isMobile);
  if (layoutWasMobile !== isMobile) {
    setLayoutWasMobile(isMobile);
    if (!isMobile) setSidebarOpen(false);
  }

  // Phone menu is modal: focus stays inside while open, back on the menu button when it closes
  const drawerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(drawerRef, isMobile && sidebarOpen);

  // Escape closes the phone menu
  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const allTasks = Array.isArray(tasks) ? tasks : [];
  const todayKey = formatLocalDate(new Date());

  // Stats count the whole board (not the search/filter result), like the design
  const statusCounts = {
    todo: allTasks.filter((task) => task.status === 'todo').length,
    'in-progress': allTasks.filter((task) => task.status === 'in-progress').length,
    done: allTasks.filter((task) => task.status === 'done').length,
  };
  const openTaskCount = allTasks.filter((task) => task.status !== 'done').length;

  // Board = status/due-today filter AND search
  const searchTerm = searchValue.trim().toLowerCase();
  const matchesFilter = (task: Task) => {
    if (boardFilter === 'all') return true;
    if (boardFilter === 'today') {
      // Board view shows every status as columns, so "Due today" keeps done tasks there
      // (otherwise Completed is always empty and a card dropped into it vanishes)
      return (viewMode === 'board' || task.status !== 'done') && toDateKey(task.dueDate) === todayKey;
    }
    return task.status === boardFilter;
  };
  const matchesSearch = (task: Task) =>
    !searchTerm ||
    (task.task ?? '').toLowerCase().includes(searchTerm) ||
    (task.description ?? '').toLowerCase().includes(searchTerm);
  const filteredTasks = allTasks.filter((task) => matchesFilter(task) && matchesSearch(task));

  // Stat card: filter to its status, or clear when it's already the active filter
  const handleStatToggle = (status: Exclude<BoardFilter, 'all' | 'today'>) => {
    setBoardFilter((prev) => (prev === status ? 'all' : status));
  };

  const isBoardSection = activeSection === 'tasks' || activeSection === 'dashboard';

  const handleMenuClick = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const handleSidebarClose = () => {
    setSidebarOpen(false);
  };

  const handleSectionChange = (section: string) => {
    setActiveSection(section);
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleTaskEdit = (task: Task) => {
    openModal(task, 'edit');
  };

  // Card/list actions (no modal): toast the outcome, refresh the agenda on success
  const runTaskAction = async (
    action: () => Promise<void>,
    successMessage: string,
    failurePrefix: string
  ) => {
    try {
      await action();
      toast.success(successMessage);
      refetchAgenda();
    } catch (error) {
      toastError(failurePrefix, error);
    }
  };

  // Returns the action so the board can keep a moved card in its new column until the save settles
  const handleTaskStatusChange = (id: string, status: Task['status']) => {
    return runTaskAction(
      () => handleEdit(id, { status }),
      status === 'done' ? 'Task marked done' : `Task moved to ${STATUS_LABEL[status]}`,
      "Couldn't update task"
    );
  };

  const handleTaskQuickUpdate = (id: string, updates: Partial<Task>) => {
    runTaskAction(
      () => handleEdit(id, updates),
      describeQuickUpdate(updates),
      "Couldn't update task"
    );
  };

  const handleTaskDelete = async (id: string) => {
    const title = tasks.find((t) => t._id === id)?.task;
    const confirmed = await confirm({
      title: 'Delete task?',
      message: title
        ? `"${title}" will be permanently deleted.`
        : 'This task will be permanently deleted.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return;
    await runTaskAction(() => handleDelete(id), 'Task deleted', "Couldn't delete task");
  };

  const handleAddNewTask = () => {
    openModal(null, 'edit');
  };

  // Logout waits for the server to clear the cookie; on failure the user stays logged in
  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      toast.error(`Couldn't log out: ${errorMessage(error, 'Something went wrong')}`);
      return;
    }
    toast.success('Logged out');
    router.replace('/login');
  };

  // Modal save: errors propagate (rejected promise) so ModalComponent shows them inline
  // and stays open — only success is toasted here.
  const handleModalSave = async (updatedTask: Partial<Task>) => {
    if (taskToEdit) {
      await handleEdit(taskToEdit._id, updatedTask);
      toast.success('Task updated');
    } else {
      await handleAddTask(updatedTask as Omit<Task, '_id' | 'createdAt'>);
      toast.success('Task created');
      // Make sure the new task is visible on the board (no filter, no leftover search)
      setBoardFilter('all');
      setSearchValue('');
    }
    refetchAgenda();
  };

  const handleQuickAddTask = () => {
    openModal(null, 'edit');
  };

  const handleQuickAddNote = () => {
    setNoteToEdit(null);
    setNoteModalOpen(true);
  };

  const handleQuickAddMeeting = () => {
    setMeetingToEdit(null);
    setMeetingModalOpen(true);
  };

  const handleMeetingSave = async (
    meetingData: {
      title: string;
      date: string;
      description?: string;
      startTime?: string;
      endTime?: string;
      rrule?: string | null;
    },
    editScope?: RecurringEditScope
  ) => {
    // Modal save contract: resolve on success, reject with Error(<server message>) on failure
    // (MeetingModal shows it inline and stays open) — only success is toasted here.
    if (meetingToEdit) {
      const isRecurring =
        meetingToEdit.isRecurringInstance ||
        meetingToEdit.isRecurringBase;
      if (isRecurring && editScope && editScope !== 'all') {
        const baseId = meetingToEdit.recurringId || meetingToEdit._id;
        const occurrenceDate = meetingToEdit.date.split('T')[0];
        await editRecurringMeeting(baseId, {
          scope: editScope,
          action: 'edit',
          date: occurrenceDate,
          data: meetingData,
        });
        toast.success(
          editScope === 'this'
            ? 'Occurrence updated'
            : 'This and following occurrences updated'
        );
      } else {
        // 'all' or non-recurring: patch base directly
        const id = meetingToEdit.isRecurringInstance
          ? meetingToEdit.recurringId || meetingToEdit._id
          : meetingToEdit._id;
        // Whole series: the modal's date is the occurrence that was opened, not the series start —
        // never send it, and keep the series' original DTSTART even if the repeat days changed
        // (otherwise every occurrence before the opened one disappears).
        const payload = isRecurring
          ? { ...omit(meetingData, 'date'), rrule: keepSeriesStart(meetingData.rrule, meetingToEdit.rrule) }
          : meetingData;
        await editMeeting(id, payload);
        const moved = toDateKey(meetingToEdit.date) !== meetingData.date;
        toast.success(
          isRecurring
            ? 'Series updated'
            : moved
            ? `Meeting moved to ${formatDay(meetingData.date)}`
            : 'Meeting updated'
        );
      }
      // meetingToEdit is cleared by the modal's closeModal — clearing it here flips the title mid-close
    } else {
      await addMeeting(meetingData);
      toast.success(meetingData.rrule ? 'Recurring meeting created' : 'Meeting created');
    }
    refetchAgenda();
  };

  // Confirms first (wording follows the recurring scope), toasts the outcome.
  // Resolves true when deleted, false when cancelled or failed (the modal may stay open on false).
  const handleMeetingDelete = async (
    meetingId: string,
    editScope?: RecurringEditScope
  ): Promise<boolean> => {
    const meeting = meetingToEdit;
    const isRecurring = !!(meeting?.isRecurringInstance || meeting?.isRecurringBase);
    const scope: RecurringEditScope | null = isRecurring ? editScope || 'all' : null;
    const name = `"${meeting?.title || 'Untitled meeting'}"`;
    const occurrenceDate = toDateKey(meeting?.date);
    const day = occurrenceDate ? formatDay(occurrenceDate) : 'this date';

    const copy =
      scope === 'this'
        ? {
            title: 'Delete this occurrence?',
            message: `Only the ${day} occurrence of ${name} will be deleted. The rest of the series stays.`,
            done: 'Occurrence deleted',
          }
        : scope === 'following'
        ? {
            title: 'Delete this and following occurrences?',
            message: `${name} will be deleted from ${day} onward. Earlier occurrences stay.`,
            done: 'This and following occurrences deleted',
          }
        : scope === 'all'
        ? {
            title: 'Delete the whole series?',
            message: `Every occurrence of ${name} will be deleted.`,
            done: 'Series deleted',
          }
        : {
            title: 'Delete meeting?',
            message: `${name} will be permanently deleted.`,
            done: 'Meeting deleted',
          };

    const confirmed = await confirm({
      title: copy.title,
      message: copy.message,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return false;

    try {
      if (scope === 'this' || scope === 'following') {
        const baseId = meeting?.recurringId || meetingId;
        await editRecurringMeeting(baseId, {
          scope,
          action: 'delete',
          date: occurrenceDate,
        });
      } else {
        // 'all' / non-recurring: delete the base document
        const idToDelete = meeting?.isRecurringInstance
          ? meeting.recurringId || meetingId
          : meetingId;
        await deleteMeeting(idToDelete);
      }
      toast.success(copy.done);
      refetchAgenda();
      return true;
    } catch (error) {
      toastError("Couldn't delete meeting", error);
      return false;
    }
  };

  // Modal save contract (see handleMeetingSave): reject on failure, toast success only
  const handleNoteSave = async (noteData: {
    title: string;
    content?: string;
    pinned?: boolean;
    date?: string | null;
  }) => {
    if (noteToEdit) {
      await NoteServices.updateNote(noteToEdit._id, noteData);
      toast.success('Note updated');
    } else {
      await NoteServices.createNote(noteData);
      toast.success('Note created');
    }
    refetchAgenda();
    setNotesRefreshKey((k) => k + 1);
  };

  // Resolves true when deleted, false when cancelled or failed
  const handleNoteDelete = async (noteId: string): Promise<boolean> => {
    const title = noteToEdit?._id === noteId ? noteToEdit.title : undefined;
    const confirmed = await confirm({
      title: 'Delete note?',
      message: title
        ? `"${title}" will be permanently deleted.`
        : 'This note will be permanently deleted.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return false;

    try {
      await NoteServices.deleteNote(noteId);
      toast.success('Note deleted');
      refetchAgenda();
      setNotesRefreshKey((k) => k + 1);
      return true;
    } catch (error) {
      toastError("Couldn't delete note", error);
      return false;
    }
  };

  const handleAgendaMeetingClick = (meeting: Meeting) => {
    setMeetingToEdit(meeting);
    setMeetingModalOpen(true);
  };

  const handleMeetingReschedule = async (meetingId: string, newDate: string, meeting?: Meeting) => {
    try {
      // rescheduleMeeting handles virtual recurring instances (<baseId>_YYYY-MM-DD)
      if (meeting) await rescheduleMeeting(meeting, newDate);
      else await editMeeting(meetingId, { date: newDate });
      toast.success(`Meeting moved to ${formatDay(newDate)}`);
      refetchAgenda();
    } catch (error) {
      toastError("Couldn't move meeting", error);
    }
  };

  const handleAgendaTaskClick = (task: Task) => {
    openModal(task, 'edit');
  };

  const handleAgendaNoteClick = (note: Note) => {
    setNoteToEdit(note);
    setNoteModalOpen(true);
  };

  // Empty board: no tasks at all vs. the search/filter matching nothing
  const renderEmptyBoard = () => {
    const empty =
      allTasks.length === 0
        ? {
            title: 'Nothing here yet',
            body: 'Add your first task to get started.',
            action: { label: 'New task', onClick: handleAddNewTask, primary: true },
          }
        : searchTerm
        ? {
            title: 'No tasks match your search',
            body: boardFilter === 'all' ? 'Try another word.' : 'Try another word or another filter.',
            action: { label: 'Clear search', onClick: () => setSearchValue(''), primary: false },
          }
        : {
            title: FILTER_EMPTY_TITLE[boardFilter as Exclude<BoardFilter, 'all'>] ?? 'Nothing here',
            body: 'Pick another filter to see the rest.',
            action: { label: 'Show all tasks', onClick: () => setBoardFilter('all'), primary: false },
          };
    return (
      <div className="text-center px-4 py-10 rounded-tm border border-dashed border-line-strong text-ink-muted">
        <p className="text-ink text-[15px] font-semibold mb-1">{empty.title}</p>
        <p className="text-sm">{empty.body}</p>
        <button
          type="button"
          onClick={empty.action.onClick}
          className={`mt-4 ${empty.action.primary ? PRIMARY_BTN : GHOST_BTN}`}
        >
          {empty.action.primary && <Icon name="plus" className="w-4 h-4" strokeWidth={2.2} />}
          {empty.action.label}
        </button>
      </div>
    );
  };

  return (
    <SocketProvider>
      <div className="text-ink font-body">
        {/* Shell. Phone: one column + bottom nav. Tablet (768–1279): 76px icon sidebar | board,
            planning rail below the board as 2 columns. Desktop (≥1280): sidebar | board | rail. */}
        {/* Phone bottom padding = bottom nav (76) + FAB (56) + gap, so the end of the page scrolls clear of both */}
        <div className="min-h-screen pb-[calc(150px+env(safe-area-inset-bottom,0px))] md:pb-0 md:grid md:grid-cols-[76px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)_340px]">
          <Sidebar
            variant="rail"
            className="md:row-span-2 xl:row-span-1"
            activeItem={activeSection}
            onItemClick={handleSectionChange}
            onNewTask={handleAddNewTask}
            openTaskCount={openTaskCount}
            currentUser={sidebarUser}
            onLogout={handleLogout}
          />

          <main className="min-w-0 px-4 pt-3 pb-2 md:px-7 md:pt-[22px] md:pb-6 xl:pb-10">
            <Header
              userName={userName}
              searchValue={searchValue}
              onSearchChange={setSearchValue}
              onMenuClick={handleMenuClick}
              onOpenPalette={() => setPaletteOpen(true)}
            />

            <PageHeader
              userName={userName}
              title={isBoardSection ? undefined : SECTION_TITLE[activeSection] ?? 'Coming soon'}
              actions={
                isBoardSection ? (
                  <TaskViewToggle
                    viewMode={viewMode}
                    onViewChange={setViewMode}
                    listDensity={listDensity}
                    onDensityChange={setListDensity}
                    isMobile={isMobile}
                  />
                ) : (
                  <span className="h-8 px-3 rounded-full border border-line text-ink-muted text-xs font-medium inline-flex items-center">
                    Coming soon
                  </span>
                )
              }
            />

            {/* Failed initial load stays inline (a toast would vanish and leave a misleading
                empty list); action errors are toasts. */}
            {tasksLoadError && (
              <div
                role="alert"
                className="mb-4 rounded-tm border border-tone-red/40 bg-tone-red/10 text-ink px-4 py-3 flex items-start justify-between gap-3"
              >
                <span className="flex items-start gap-2 min-w-0">
                  <Icon name="alert" className="w-[18px] h-[18px] text-tone-red mt-0.5" />
                  <span>Couldn&apos;t load your tasks: {tasksLoadError}</span>
                </span>
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  disabled={retryingLoad}
                  className="focus-ring touch-hit shrink-0 rounded font-medium text-ink underline-offset-2 hover:underline disabled:opacity-60"
                >
                  {retryingLoad ? 'Retrying…' : 'Retry'}
                </button>
              </div>
            )}

            {isBoardSection ? (
              <>
                <StatCards
                  counts={statusCounts}
                  total={allTasks.length}
                  activeFilter={boardFilter}
                  onToggle={handleStatToggle}
                />

                <div className="mb-3.5">
                  <FilterChips
                    value={boardFilter}
                    onChange={setBoardFilter}
                    totalCount={allTasks.length}
                  />
                </div>

                <section aria-label="Tasks">
                  <p className="sr-only" aria-live="polite">
                    {`${filteredTasks.length} ${filteredTasks.length === 1 ? 'task' : 'tasks'} shown`}
                  </p>
                  {filteredTasks.length === 0 ? (
                    !tasksLoadError && renderEmptyBoard()
                  ) : viewMode === 'board' ? (
                    // Search + "Due today" filter every column; a status filter shows only its column
                    <KanbanBoard
                      tasks={filteredTasks}
                      onlyStatus={boardFilter === 'all' || boardFilter === 'today' ? null : boardFilter}
                      onEdit={handleTaskEdit}
                      onDelete={handleTaskDelete}
                      onStatusChange={handleTaskStatusChange}
                      onQuickUpdate={handleTaskQuickUpdate}
                      className="motion-safe:animate-[fadeIn_0.3s_ease-out]"
                    />
                  ) : (
                    <div
                      key={viewMode}
                      className={`grid grid-cols-1 motion-safe:animate-[fadeIn_0.3s_ease-out] ${
                        viewMode === 'cards'
                          ? 'gap-3.5 md:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]'
                          : 'gap-2'
                      }`}
                    >
                      {viewMode === 'cards'
                        ? filteredTasks.map((task) => (
                            <TaskCard
                              key={task._id}
                              task={task}
                              onEdit={handleTaskEdit}
                              onDelete={handleTaskDelete}
                              onStatusChange={handleTaskStatusChange}
                              onQuickUpdate={handleTaskQuickUpdate}
                            />
                          ))
                        : filteredTasks.map((task) => (
                            <TaskListItem
                              key={task._id}
                              task={task}
                              onEdit={handleTaskEdit}
                              onDelete={handleTaskDelete}
                              onStatusChange={handleTaskStatusChange}
                              onQuickUpdate={handleTaskQuickUpdate}
                              density={isMobile ? 'compact' : listDensity}
                            />
                          ))}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <div className="rounded-tm-lg border border-dashed border-line-strong px-4 py-10 text-center text-ink-muted">
                <p className="text-ink text-[15px] font-semibold mb-1">
                  {SECTION_TITLE[activeSection] ?? 'This section'} is coming soon
                </p>
                <p className="text-sm">
                  We&apos;re working hard to bring you the best experience.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {activeSection === 'chat' && (
                    <button type="button" onClick={() => setChatOpen(true)} className={PRIMARY_BTN}>
                      <Icon name="chat" className="w-4 h-4" />
                      Open team chat
                    </button>
                  )}
                  {activeSection === 'meet' && (
                    <button type="button" onClick={() => setCalendarModalOpen(true)} className={PRIMARY_BTN}>
                      <Icon name="calendar" className="w-4 h-4" />
                      Open calendar
                    </button>
                  )}
                  <button type="button" onClick={() => handleSectionChange('tasks')} className={GHOST_BTN}>
                    Back to tasks
                  </button>
                </div>
              </div>
            )}
          </main>

          {/* Planning rail (calendar, agenda, quick add, team, notes) — every breakpoint */}
          <aside
            aria-label="Planning"
            className="min-w-0 flex flex-col gap-4 px-4 pt-2 pb-6 md:row-start-2 md:col-start-2 md:grid md:grid-cols-2 md:items-start md:px-7 md:pt-0 md:pb-10 xl:row-start-auto xl:col-start-auto xl:flex xl:items-stretch xl:pt-[22px] xl:pl-0 xl:pr-[22px]"
          >
            <CalendarSidebar
              selectedDate={selectedDate}
              onDateSelect={setSelectedDate}
              agenda={agenda}
              weekAgenda={weekAgenda}
              monthAgenda={monthAgenda}
              agendaView={agendaView}
              onAgendaViewChange={setAgendaView}
              agendaLoading={agendaLoading}
              onOpenCalendarModal={() => setCalendarModalOpen(true)}
              onAddTask={handleQuickAddTask}
              onAddNote={handleQuickAddNote}
              onAddMeeting={handleQuickAddMeeting}
              onMeetingClick={handleAgendaMeetingClick}
              onTaskClick={handleAgendaTaskClick}
              onNoteClick={handleAgendaNoteClick}
              onMonthChange={loadMonth}
              onMeetingReschedule={handleMeetingReschedule}
            />
            {/* One column for Team + Notes: on tablet (2-col rail) they stack on the right next to the
                tall calendar/agenda column instead of leaving an empty grid cell under Team */}
            <div className="flex min-w-0 flex-col gap-4">
              <TeamPanel onOpenChat={() => setChatOpen(true)} />
              <NotesWidget
                className="min-w-0"
                refreshKey={notesRefreshKey}
                onNotesChange={refetchAgenda}
                recentTasks={tasks}
                onTaskClick={handleAgendaTaskClick}
              />
            </div>
          </aside>
        </div>

        {/* Modal for editing/adding tasks */}
        <ModalComponent
          isOpen={isOpen}
          taskToEdit={taskToEdit}
          closeModal={closeModal}
          modalMode={modalMode}
          onSave={handleModalSave}
          defaultDueDate={formatLocalDate(selectedDate)}
        />

        {/* Meeting Modal */}
        <MeetingModal
          isOpen={meetingModalOpen}
          closeModal={() => {
            setMeetingModalOpen(false);
            setMeetingToEdit(null);
          }}
          onSave={handleMeetingSave}
          prefillDate={selectedDate}
          meetingToEdit={meetingToEdit}
          onDelete={handleMeetingDelete}
        />

        {/* Note Modal */}
        <NoteModal
          isOpen={noteModalOpen}
          closeModal={() => {
            setNoteModalOpen(false);
            setNoteToEdit(null);
          }}
          onSave={handleNoteSave}
          prefillDate={selectedDate}
          noteToEdit={noteToEdit}
          onDelete={handleNoteDelete}
        />

        {/* Calendar Modal */}
        <CalendarModal
          isOpen={calendarModalOpen}
          onClose={() => setCalendarModalOpen(false)}
          selectedDate={selectedDate}
          onDateSelect={setSelectedDate}
          agenda={agenda}
          agendaLoading={agendaLoading}
          agendaEmpty={agendaEmpty}
          agendaView={agendaView}
          onAgendaViewChange={setAgendaView}
          weekAgenda={weekAgenda}
          monthAgenda={monthAgenda}
          onAddTask={handleQuickAddTask}
          onAddNote={handleQuickAddNote}
          onAddMeeting={handleQuickAddMeeting}
          onMeetingClick={handleAgendaMeetingClick}
          onTaskClick={handleAgendaTaskClick}
          onNoteClick={handleAgendaNoteClick}
          onMeetingReschedule={handleMeetingReschedule}
          onMonthChange={loadMonth}
        />

        {/* Phone slide-in menu (full sidebar) */}
        {isMobile && sidebarOpen && (
          <div ref={drawerRef} className="md:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
            <div
              className="absolute inset-0 bg-black/50"
              aria-hidden="true"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 w-[248px] max-w-[85vw] shadow-card">
              <Sidebar
                variant="drawer"
                activeItem={activeSection}
                onItemClick={handleSectionChange}
                onClose={handleSidebarClose}
                onNewTask={handleAddNewTask}
                openTaskCount={openTaskCount}
                currentUser={sidebarUser}
                onLogout={handleLogout}
              />
            </div>
          </div>
        )}

        {/* Phone bottom navigation + FAB (tablet/desktop use the sidebar's "New task") */}
        <MobileBottomNav activeItem={activeSection} onItemClick={handleSectionChange} />
        <button
          type="button"
          aria-label="New task"
          title="New task"
          onClick={handleAddNewTask}
          className="md:hidden focus-ring fixed right-[18px] bottom-[calc(86px+env(safe-area-inset-bottom,0px))] z-[31] w-14 h-14 rounded-[18px] bg-grad text-white grid place-items-center shadow-[0_14px_30px_-10px_rgba(150,42,234,0.9)] active:scale-95 transition-transform motion-reduce:transition-none"
        >
          <Icon name="plus" className="w-6 h-6" strokeWidth={2.4} />
        </button>

        <ChatPanel isOpen={chatOpen} onClose={() => setChatOpen(false)} />

        <CommandPalette
          isOpen={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onOpenTask={(task) => {
            setPaletteOpen(false);
            openModal(task, 'edit');
          }}
          onOpenNote={(note) => {
            setPaletteOpen(false);
            setNoteToEdit(note);
            setNoteModalOpen(true);
          }}
          onOpenMeeting={(meeting) => {
            setPaletteOpen(false);
            setMeetingToEdit(meeting);
            setMeetingModalOpen(true);
          }}
          onOpenChat={() => {
            setPaletteOpen(false);
            setChatOpen(true);
          }}
          onNewTask={handleQuickAddTask}
          onNewNote={handleQuickAddNote}
          onNewMeeting={handleQuickAddMeeting}
          onGoToday={() => setSelectedDate(new Date())}
          onSetAgendaView={setAgendaView}
          currentAgendaView={agendaView}
          onSetTaskView={setViewMode}
          currentTaskView={viewMode}
          onLogout={handleLogout}
        />
      </div>
    </SocketProvider>
  );
};

export default Dashboard;
