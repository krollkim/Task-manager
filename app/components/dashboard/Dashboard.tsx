'use client';

import React, { useState, useEffect } from 'react';
import Sidebar from '@/components/common/Sidebar';
import Header from '@/components/common/Navbar';
import TaskCard from '@/components/dashboard/TaskCard';
import TaskListItem from '@/components/dashboard/TaskListItem';
import CalendarWidget from '@/components/dashboard/CalendarWidget';
import CalendarSidebar from '@/components/modals/CalendarSidebar';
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
import { parseLocalDate, toDateKey } from '@/utils/date';
import { Icon } from '@/components/ui/Icon';

// "Tue, Dec 8" for a YYYY-MM-DD day key
const formatDay = (dateKey: string) =>
  parseLocalDate(dateKey).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

const STATUS_LABEL: Record<Task['status'], string> = {
  todo: 'To Do',
  'in-progress': 'In Progress',
  done: 'Done',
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

interface DashboardProps {
  isMobile?: boolean;
}

const Dashboard: React.FC<DashboardProps> = () => {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);

    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const router = useRouter();
  const { user: currentUser, logout } = useAuth();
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
  const toastError = (prefix: string, error: any) => {
    if (error?.status === 401) return;
    toast.error(`${prefix}: ${error?.message || 'Something went wrong'}`);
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

  // Close sidebar when switching to mobile
  useEffect(() => {
    if (isMobile) {
      setSidebarOpen(false);
    } else {
      setSidebarOpen(true);
    }
  }, [isMobile]);

  // Filter tasks based on search
  const filteredTasks = (Array.isArray(tasks) ? tasks : []).filter(
    (task) =>
      (task.task ?? '').toLowerCase().includes(searchValue.toLowerCase()) ||
      (task.description ?? '').toLowerCase().includes(searchValue.toLowerCase())
  );

  // Group tasks by status
  const tasksByStatus = {
    todo: filteredTasks.filter((task) => task.status === 'todo'),
    'in-progress': filteredTasks.filter(
      (task) => task.status === 'in-progress'
    ),
    done: filteredTasks.filter((task) => task.status === 'done'),
  };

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
    } catch (error: any) {
      toastError(failurePrefix, error);
    }
  };

  const handleTaskStatusChange = (id: string, status: Task['status']) => {
    runTaskAction(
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
    openModal(null as any, 'edit');
  };

  // Logout waits for the server to clear the cookie; on failure the user stays logged in
  const handleLogout = async () => {
    try {
      await logout();
    } catch (error: any) {
      toast.error(`Couldn't log out: ${error?.message || 'Something went wrong'}`);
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
    }
    refetchAgenda();
  };

  const handleQuickAddTask = () => {
    openModal(null as any, 'edit');
  };

  const handleQuickAddNote = () => {
    setNoteToEdit(null);
    setNoteModalOpen(true);
  };

  const handleQuickAddMeeting = () => {
    setMeetingToEdit(null);
    setMeetingModalOpen(true);
  };

  const formatLocalDate = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate()
    )}`;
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
        await editMeeting(id, meetingData);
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
    } catch (error: any) {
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
    } catch (error: any) {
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
    } catch (error: any) {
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

  return (
    <SocketProvider>
      <div
        className={`${
          isMobile ? 'min-h-screen' : 'h-screen'
        } bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 ${
          isMobile ? '' : 'overflow-hidden'
        }`}
      >
        <div
          className={`max-w-[1800px] mx-auto ${
            isMobile ? '' : 'h-full'
          } p-4 pb-20 md:pb-4 box-border`}
        >
          <div className={`flex gap-6 ${isMobile ? 'min-h-screen' : 'h-full'}`}>
            {/* Desktop/Tablet Sidebar */}
            {(!isMobile || sidebarOpen) && (
              <div
                className={`
              ${isMobile ? 'fixed inset-y-0 left-0 z-50 w-64' : 'w-64'}
              ${isMobile && !sidebarOpen ? '-translate-x-full' : 'translate-x-0'}
              transition-transform duration-300 ease-in-out
            `}
              >
                <Sidebar
                  activeItem={activeSection}
                  onItemClick={handleSectionChange}
                  onClose={handleSidebarClose}
                  isMobile={isMobile}
                  currentUser={currentUser || undefined}
                  onLogout={handleLogout}
                />
              </div>
            )}

            {/* Main Content */}
            <div
              className={`flex-1 flex flex-col min-w-0 ${
                isMobile ? '' : 'h-full overflow-hidden'
              }`}
            >
              {/* Header */}
              <Header
                userName={currentUser?.name}
                searchValue={searchValue}
                onSearchChange={setSearchValue}
                onMenuClick={handleMenuClick}
                onOpenPalette={() => setPaletteOpen(true)}
                isMobile={isMobile}
              />

              {/* Dashboard Content (mt-6: breathing room under the floating header) */}
              <div
                className={`mt-6 flex-1 ${
                  isMobile ? 'flex flex-col' : 'flex flex-col lg:grid lg:grid-cols-12'
                } gap-6 ${isMobile ? '' : 'min-h-0'}`}
              >
                {/* Tasks Section */}
                <div
                  className={`${
                    isMobile ? 'w-full' : 'lg:col-span-8'
                  } flex flex-col ${isMobile ? '' : 'min-h-0'}`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-white text-2xl font-bold">
                      {activeSection === 'dashboard'
                        ? 'Dashboard Overview'
                        : activeSection === 'tasks'
                        ? 'My Tasks'
                        : activeSection === 'mail'
                        ? 'Mail & Messages'
                        : activeSection === 'chat'
                        ? 'Team Chat'
                        : activeSection === 'spaces'
                        ? 'Shared Spaces'
                        : activeSection === 'meet'
                        ? 'Meetings'
                        : 'My Tasks'}
                    </h2>
                    <div className="flex items-center gap-4">
                      {(activeSection === 'tasks' ||
                        activeSection === 'dashboard') && (
                        <TaskViewToggle
                          viewMode={viewMode}
                          onViewChange={setViewMode}
                          listDensity={listDensity}
                          onDensityChange={setListDensity}
                          isMobile={isMobile}
                        />
                      )}
                      <span className="text-white/60 text-sm">
                        {activeSection === 'tasks' || activeSection === 'dashboard'
                          ? `${filteredTasks.length} ${filteredTasks.length === 1 ? 'task' : 'tasks'}`
                          : 'Coming Soon'}
                      </span>
                    </div>
                  </div>

                  {/* Failed initial load stays inline (a toast would vanish and leave a misleading
                      empty list); action errors are toasts. */}
                  {tasksLoadError && (
                    <div
                      role="alert"
                      className="mb-4 pro-rounded bg-red-600/20 border border-red-500 text-red-200 px-4 py-3 rounded flex items-start justify-between gap-3"
                    >
                      <span>Couldn&apos;t load your tasks: {tasksLoadError}</span>
                      <button
                        onClick={handleRetryLoad}
                        disabled={retryingLoad}
                        className="shrink-0 font-medium text-red-100 hover:text-white underline-offset-2 hover:underline disabled:opacity-60"
                      >
                        {retryingLoad ? 'Retrying…' : 'Retry'}
                      </button>
                    </div>
                  )}

                  {/* Task Stats */}
                  <div className="grid grid-cols-3 gap-2 md:gap-4 mb-6">
                    <div className="pro-glass pro-rounded p-3 md:p-4 text-center">
                      <div className="text-blue-400 text-xl md:text-2xl font-bold">
                        {tasksByStatus.todo.length}
                      </div>
                      <div className="text-white/60 text-xs md:text-sm">To Do</div>
                    </div>
                    <div className="pro-glass pro-rounded p-3 md:p-4 text-center">
                      <div className="text-yellow-400 text-xl md:text-2xl font-bold">
                        {tasksByStatus['in-progress'].length}
                      </div>
                      <div className="text-white/60 text-xs md:text-sm">
                        In Progress
                      </div>
                    </div>
                    <div className="pro-glass pro-rounded p-3 md:p-4 text-center">
                      <div className="text-green-400 text-xl md:text-2xl font-bold">
                        {tasksByStatus.done.length}
                      </div>
                      <div className="text-white/60 text-xs md:text-sm">
                        Completed
                      </div>
                    </div>
                  </div>

                  {/* Content based on active section */}
                  <div className="flex-1 overflow-y-auto scrollbar-hide pb-4">
                    {activeSection === 'tasks' || activeSection === 'dashboard' ? (
                      <>
                        {filteredTasks.length === 0 ? (
                          !tasksLoadError && (
                          <div className="pro-glass pro-rounded-lg p-8 text-center">
                            <p className="text-white/60 text-lg mb-2">
                              No tasks found
                            </p>
                            <p className="text-white/40 text-sm">
                              {searchValue
                                ? 'Try adjusting your search'
                                : 'Create your first task to get started'}
                            </p>
                          </div>
                          )
                        ) : (
                          <div
                            key={viewMode}
                            className="animate-fadeIn motion-reduce:animate-none"
                          >
                            {viewMode === 'cards' ? (
                              <div
                                className={`grid gap-4 ${
                                  isMobile
                                    ? 'grid-cols-1'
                                    : 'grid-cols-1 md:grid-cols-2'
                                }`}
                              >
                                {filteredTasks.map((task) => (
                                  <TaskCard
                                    key={task._id}
                                    task={task}
                                    onEdit={handleTaskEdit}
                                    onDelete={handleTaskDelete}
                                    onStatusChange={handleTaskStatusChange}
                                    onQuickUpdate={handleTaskQuickUpdate}
                                  />
                                ))}
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {filteredTasks.map((task) => (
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
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="pro-glass pro-rounded-lg p-8 text-center">
                        <p className="text-white/60 text-lg mb-2">
                          {activeSection.charAt(0).toUpperCase() +
                            activeSection.slice(1)}{' '}
                          Feature
                        </p>
                        <p className="text-white/40 text-sm">
                          This feature is coming soon! We&apos;re working hard to bring
                          you the best experience.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Desktop: Right Sidebar - Calendar & Notes */}
                {!isMobile && (
                  <div className="lg:col-span-4 flex flex-col space-y-6 min-h-0 overflow-y-auto scrollbar-hide">
                    <TeamPanel onOpenChat={() => setChatOpen(true)} />
                    <CalendarSidebar
                      selectedDate={selectedDate}
                      onOpenCalendarModal={() => setCalendarModalOpen(true)}
                      agendaView={agendaView}
                      onAgendaViewChange={setAgendaView}
                      onAddTask={handleQuickAddTask}
                      onAddNote={handleQuickAddNote}
                      onAddMeeting={handleQuickAddMeeting}
                      agenda={agenda}
                      weekAgenda={weekAgenda}
                      monthAgenda={monthAgenda}
                      agendaLoading={agendaLoading}
                      onMeetingClick={handleAgendaMeetingClick}
                      onTaskClick={handleAgendaTaskClick}
                      onNoteClick={handleAgendaNoteClick}
                    />
                    <NotesWidget
                      className="flex-1"
                      refreshKey={notesRefreshKey}
                      onNotesChange={refetchAgenda}
                      recentTasks={tasks}
                      onTaskClick={handleAgendaTaskClick}
                    />
                  </div>
                )}
              </div>

              {/* Mobile Widgets - ALWAYS RENDERED outside main grid */}
              {isMobile && (
                <div className="flex flex-col space-y-6 mt-6">
                  <TeamPanel onOpenChat={() => setChatOpen(true)} />
                  <CalendarWidget
                    selectedDate={selectedDate}
                    onDateSelect={setSelectedDate}
                    className="w-full"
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
                  <NotesWidget
                    className="w-full min-h-[300px]"
                    refreshKey={notesRefreshKey}
                    onNotesChange={refetchAgenda}
                    recentTasks={tasks}
                    onTaskClick={handleAgendaTaskClick}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Floating Action Button */}
          <button
            type="button"
            aria-label="Add task"
            onClick={handleAddNewTask}
            className={`focus-ring fixed ${
              isMobile ? 'bottom-20 right-6' : 'bottom-6 right-6'
            } w-14 h-14 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full flex items-center justify-center text-white shadow-lg hover:scale-110 transition-transform duration-200 z-50`}
          >
            <Icon name="plus" className="w-6 h-6" strokeWidth={2.25} />
          </button>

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

          {/* Mobile Sidebar Overlay */}
          {isMobile && sidebarOpen && (
            <div
              className="fixed inset-0 bg-black/50 z-40"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          {/* Mobile Bottom Navigation */}
          {isMobile && (
            <MobileBottomNav
              activeItem={activeSection}
              onItemClick={handleSectionChange}
            />
          )}
        </div>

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
