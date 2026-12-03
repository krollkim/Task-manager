'use client';

import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/common/Navbar';
import CalendarSidebar from '@/components/modals/CalendarSidebar';
import PageHeader from '@/components/dashboard/PageHeader';
import TaskBoard from '@/components/dashboard/TaskBoard';
import TaskScopeSelect from '@/components/dashboard/TaskScopeSelect';
import NotesWidget from '@/components/dashboard/NotesWidget';
import TeamPanel from '@/components/chat/TeamPanel';
import TaskViewToggle from '@/components/dashboard/TaskViewToggle';
import { useAppShell } from '@/components/layout/AppShell';
import { useLiveResource } from '@/components/people/useLiveResource';
import { useTasks } from '@/hooks/useTasks';
import { useViewPreference } from '@/hooks/useViewPreference';
import { useMediaQuery } from '@/hooks/useBrowser';
import { useAgenda } from '@/hooks/useAgenda';
import { useAuth } from '@/hooks/useAuth';
import { useMeetingActions } from '@/hooks/useMeetingActions';
import { Task, Meeting, Note, AgendaView } from '@/types';
import type { TeamView, TeamsResponse } from '@/types/social';
import { NoteServices } from '@/services/NoteServices';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { formatLocalDate } from '@/utils/date';
import { formatDisplayName } from '@/utils/name';
import { errorMessage } from '@/utils/error';
import { ApiError } from '@/services/http';
import { Icon } from '@/components/ui/Icon';
import { MY_TASKS, canCreateIn, teamDisplayName, type TaskScope } from '@/components/dashboard/taskScope';

// ── Dialogs loaded on demand ──────────────────────────────────────────────────────────────────────────────
// The meeting / note sheets, the calendar and the command palette are their own chunks: none of them is on
// screen when the dashboard first paints. Each loader is the one place its import() appears, so the idle
// prefetch and the lazy component share one chunk (webpack keeps a loaded module; a second import() is instant).
const DIALOGS = {
  meeting: () => import('@/components/modals/MeetingModal'),
  note: () => import('@/components/modals/NoteModal'),
  calendar: () => import('@/components/modals/CalendarModal'),
  palette: () => import('@/components/modals/CommandPalette'),
};

/** Runs `task` once the browser is idle after the first paint; Safari has no requestIdleCallback → a timeout */
function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(task, 1500);
  return () => window.clearTimeout(timer);
}

/** Catches a lazy dialog that couldn't load (its chunk failed — offline, a new deploy) so the page stays up */
class DialogErrorBoundary extends React.Component<
  { onError: (error: unknown) => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Calls `onMount` once its children have committed — inside a Suspense boundary: once the lazy content is in */
function AfterMount({ onMount, children }: { onMount: () => void; children: React.ReactNode }) {
  useEffect(() => onMount(), [onMount]);
  return <>{children}</>;
}

/**
 * A dialog that loads on demand. Its chunk is prefetched once the dashboard is idle; the dialog mounts the
 * first time it's wanted — prefetched, or opened — and stays mounted after that.
 *
 * It always mounts CLOSED and gets the real `isOpen` from the next render on, so every open is an
 * `isOpen` false → true change, exactly as before the split: react-modal's open animation, focus into the
 * sheet and its return to the opener on close (react-modal registers the opener on that change; mounting a
 * react-modal already open makes React's dev double-mount register it twice). Opened before its chunk
 * arrived: nothing shows until it does (a Suspense fallback of null — the dialogs are overlays, so nothing
 * on the page moves), then it mounts closed and opens one render later. Being mounted later than the task
 * sheet (TaskBoard), its react-modal portal comes later in <body>, so a note / meeting opened from the task
 * sheet shows on top of it (same z-index: the later portal wins).
 *
 * A chunk that fails to load: nothing renders, `onFailed` tells the user (and closes the dialog), the next
 * open tries again. The prefetch state lives here, not in the dashboard, so a finished prefetch re-renders
 * only this dialog.
 */
function LazyDialog<P extends object>({
  load,
  open,
  onFailed,
  render,
}: {
  load: () => Promise<{ default: React.ComponentType<P> }>;
  open: boolean;
  onFailed: () => void;
  render: (Dialog: React.ComponentType<P>) => React.ReactElement<{ isOpen: boolean }>;
}) {
  const [Dialog, setDialog] = useState(() => lazy(load));
  const [preloaded, setPreloaded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The dialog has committed once (closed); from then on it gets the real isOpen */
  const [live, setLive] = useState(false);
  const markLive = useCallback(() => setLive(true), []);

  // A failed prefetch is silent: opening the dialog requests the chunk again (and says so if that fails too)
  useEffect(() => {
    let active = true;
    const cancel = whenIdle(() => {
      load().then(
        () => {
          if (active) setPreloaded(true);
        },
        () => {}
      );
    });
    return () => {
      active = false;
      cancel();
    };
  }, [load]);

  // Adjusted during render: a new open after a failure retries with a fresh lazy component (React.lazy keeps
  // a rejected load forever; webpack forgets a failed chunk, so a new import() requests it again)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && failed) {
      setFailed(false);
      setDialog(() => lazy(load));
    }
  }
  if ((open || preloaded) && !mounted && !failed) setMounted(true);
  if (!mounted || failed) return null;

  const dialog = render(Dialog);
  return (
    <DialogErrorBoundary
      onError={() => {
        setFailed(true);
        setMounted(false);
        setLive(false);
        onFailed();
      }}
    >
      <Suspense fallback={null}>
        <AfterMount onMount={markLive}>{live ? dialog : React.cloneElement(dialog, { isOpen: false })}</AfterMount>
      </Suspense>
    </DialogErrorBoundary>
  );
}

interface DashboardProps {
  isMobile?: boolean;
}

const Dashboard: React.FC<DashboardProps> = () => {
  const router = useRouter();
  // Phone layout = below Tailwind's md (768px), the same breakpoint the CSS uses
  const isMobile = useMediaQuery('(max-width: 767.98px)');

  const { user: currentUser } = useAuth();
  const myId = currentUser?.id;
  // Sidebar, phone menu, bottom nav and log out belong to the app shell (app/(app)/layout.tsx)
  const { registerNewTask, takePendingNewTask, setOpenTaskCount, logout } = useAppShell();
  // Shown name: "kim" → "Kim" (display only; the stored name is unchanged)
  const userName = formatDisplayName(currentUser?.name);
  const toast = useToast();
  const confirm = useConfirm();

  // My teams: the scope filter, and each team task's name / role / permissions / members (refetched on pulse)
  const teamsResource = useLiveResource<TeamsResponse>('/api/teams', 'Could not load your teams');
  const teams = useMemo<TeamView[]>(() => teamsResource.data?.teams ?? [], [teamsResource.data]);
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.workspaceId, team])), [teams]);

  // Which tasks the board shows: "My tasks" (personal + team tasks assigned to me) by default
  const [scope, setScope] = useState<TaskScope>(MY_TASKS);
  // A team that's gone from my list (I left, or was removed) → back to "My tasks" (adjusted during render)
  const scopeTeam = scope.kind === 'team' ? teamsById.get(scope.teamId) ?? null : null;
  if (scope.kind === 'team' && teamsResource.data && !scopeTeam) setScope(MY_TASKS);

  const board = useTasks(scope);
  const { tasks, openModal } = board;

  // New tasks go where the board looks: a team scope → that team (when I may add tasks there), else personal
  const newTaskTeam = scopeTeam;
  const canAddHere = canCreateIn(scopeTeam);
  const openNewTask = () => {
    if (!canAddHere && scopeTeam) {
      toast.error(`Only admins can add tasks to ${teamDisplayName(scopeTeam)}`);
      return;
    }
    openModal(null, 'edit');
  };

  const [searchValue, setSearchValue] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [notesRefreshKey, setNotesRefreshKey] = useState(0);
  const [meetingToEdit, setMeetingToEdit] = useState<Meeting | null>(null);
  const [noteToEdit, setNoteToEdit] = useState<Note | null>(null);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);

  const [agendaView, setAgendaView] = useState<AgendaView>('day');
  const [paletteOpen, setPaletteOpen] = useState(false);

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

  // Save / delete / +1d / +7d for meetings — the same actions as the Meetings page (recurring scopes, a series
  // edit keeps its start, confirm wording per scope, toasts). Each change reloads the agenda + the month grid.
  const { saveMeeting, deleteMeeting, rescheduleMeeting } = useMeetingActions({ onChanged: refetchAgenda });

  // An on-demand dialog whose chunk couldn't load (LazyDialog): close it and say so
  const dialogFailed = (what: string, close: () => void) => () => {
    close();
    toast.error(`Couldn’t open ${what}. Check your connection and try again.`);
  };

  // Command palette shortcuts: Cmd/Ctrl+K toggles it from anywhere; "/" opens it when the
  // user isn't typing in a field and no other dialog is open. e.code keeps both working on a
  // Hebrew layout (there Ctrl+K reports e.key "ל" and the physical "/" key reports ".").
  const otherDialogOpen = board.isOpen || meetingModalOpen || noteModalOpen || calendarModalOpen;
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
  const view = useViewPreference();
  const { viewMode, listDensity, setViewMode, setListDensity } = view;

  // The sidebar's open-task badge = my open work, so only "My tasks" publishes it (a team scope would
  // count the whole team's tasks); the shell keeps the last value meanwhile
  const openTaskCount = tasks.filter((task) => task.status !== 'done').length;
  const publishCount = scope.kind === 'mine' && !board.loading;
  useEffect(() => {
    if (publishCount) setOpenTaskCount(openTaskCount);
  }, [publishCount, openTaskCount, setOpenTaskCount]);

  // Sidebar "New task" (the shell's button) opens the sheet here; pressed on another page, it lands
  // here and the sheet opens on arrival. Re-registered each render, so it always sees the current scope.
  useEffect(() => registerNewTask(openNewTask));
  useEffect(() => {
    if (takePendingNewTask()) openModal(null, 'edit');
  }, [takePendingNewTask, openModal]);

  const handleQuickAddTask = openNewTask;

  const handleQuickAddNote = () => {
    setNoteToEdit(null);
    setNoteModalOpen(true);
  };

  const handleQuickAddMeeting = () => {
    setMeetingToEdit(null);
    setMeetingModalOpen(true);
  };

  // Modal save contract (as for meetings): resolve on success, reject with Error(<server message>) on failure
  // (the sheet shows it inline and stays open) — only success is toasted here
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

  const handleAgendaTaskClick = (task: Task) => {
    openModal(task, 'edit');
  };

  const handleAgendaNoteClick = (note: Note) => {
    setNoteToEdit(note);
    setNoteModalOpen(true);
  };

  return (
    <div>
      {/* Inside the app shell's page column. Phone: one column. Tablet (768–1279): the board, then the
          planning rail below it as 2 columns. Desktop (≥1280): board | 340px rail. */}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_340px]">
        <main className="min-w-0 px-4 pt-3 pb-2 md:px-7 md:pt-[22px] md:pb-6 xl:pb-10">
          <Header
            searchValue={searchValue}
            onSearchChange={setSearchValue}
            onOpenPalette={() => setPaletteOpen(true)}
          />

          <PageHeader
            userName={userName}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <TaskScopeSelect value={scope} onChange={setScope} teams={teams} />
                <TaskViewToggle
                  viewMode={viewMode}
                  onViewChange={setViewMode}
                  listDensity={listDensity}
                  onDensityChange={setListDensity}
                  isMobile={isMobile}
                />
              </div>
            }
          />

          <TaskBoard
            board={board}
            view={view}
            isMobile={isMobile}
            search={searchValue}
            onClearSearch={() => setSearchValue('')}
            teamsById={teamsById}
            myId={myId}
            newTaskTeam={newTaskTeam}
            onNewTask={canAddHere ? openNewTask : undefined}
            // "My tasks" mixes personal and team tasks → name the team; a team scope → who has each task
            showTeamBadge={scope.kind === 'mine'}
            showAssignee={scope.kind === 'team'}
            defaultDueDate={formatLocalDate(selectedDate)}
            onChange={refetchAgenda}
            onCreated={() => setSearchValue('')}
            // A linked note / meeting title in the task sheet opens its own sheet on top of the task sheet
            onOpenNote={handleAgendaNoteClick}
            onOpenMeeting={handleAgendaMeetingClick}
            emptyTitle={scopeTeam ? `No tasks in ${teamDisplayName(scopeTeam)} yet` : 'Nothing here yet'}
            emptyBody={
              scopeTeam
                ? canAddHere
                  ? 'Add the first task for the team.'
                  : 'When an admin adds tasks, they show up here.'
                : scope.kind === 'mine'
                ? 'Add your first task to get started. Team tasks assigned to you show up here too.'
                : 'Add your first task to get started.'
            }
          />
        </main>

        {/* Planning rail (calendar, agenda, quick add, team, notes) — every breakpoint */}
        <aside
          aria-label="Planning"
          className="min-w-0 flex flex-col gap-4 px-4 pt-2 pb-6 md:grid md:grid-cols-2 md:items-start md:px-7 md:pt-0 md:pb-10 xl:flex xl:items-stretch xl:pt-[22px] xl:pl-0 xl:pr-[22px]"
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
            onMeetingReschedule={rescheduleMeeting}
          />
          {/* One column for Team + Notes: on tablet (2-col rail) they stack on the right next to the
              tall calendar/agenda column instead of leaving an empty grid cell under Team */}
          <div className="flex min-w-0 flex-col gap-4">
            <TeamPanel />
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

      {/* Meeting Modal (loaded on demand) */}
      <LazyDialog
        load={DIALOGS.meeting}
        open={meetingModalOpen}
        onFailed={dialogFailed('the meeting', () => setMeetingModalOpen(false))}
        render={(MeetingModal) => (
          <MeetingModal
            isOpen={meetingModalOpen}
            // The meeting stays in state while the sheet fades out, so its title doesn't flip to "New meeting"
            // (every open sets meetingToEdit: quick add → null, the agenda / palette / a task's link → that one)
            closeModal={() => setMeetingModalOpen(false)}
            onSave={(data, scope) => saveMeeting(data, scope, meetingToEdit)}
            prefillDate={selectedDate}
            meetingToEdit={meetingToEdit}
            onDelete={(id, scope) => deleteMeeting(id, scope, meetingToEdit)}
          />
        )}
      />

      {/* Note Modal (loaded on demand) */}
      <LazyDialog
        load={DIALOGS.note}
        open={noteModalOpen}
        onFailed={dialogFailed('the note', () => setNoteModalOpen(false))}
        render={(NoteModal) => (
          <NoteModal
            isOpen={noteModalOpen}
            // Same for the note (its title doesn't flip to "New note" while it fades out)
            closeModal={() => setNoteModalOpen(false)}
            onSave={handleNoteSave}
            prefillDate={selectedDate}
            noteToEdit={noteToEdit}
            onDelete={handleNoteDelete}
          />
        )}
      />

      {/* Calendar Modal (loaded on demand) */}
      <LazyDialog
        load={DIALOGS.calendar}
        open={calendarModalOpen}
        onFailed={dialogFailed('the calendar', () => setCalendarModalOpen(false))}
        render={(CalendarModal) => (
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
            onMeetingReschedule={rescheduleMeeting}
            onMonthChange={loadMonth}
          />
        )}
      />

      {/* Phone FAB above the shell's bottom nav (tablet/desktop use the sidebar's "New task") */}
      <button
        type="button"
        aria-label={scopeTeam ? `New task in ${teamDisplayName(scopeTeam)}` : 'New task'}
        title="New task"
        onClick={openNewTask}
        className="md:hidden focus-ring fixed right-[18px] bottom-[calc(var(--bottom-nav-h)+16px+env(safe-area-inset-bottom,0px))] z-[31] w-14 h-14 rounded-[18px] bg-grad text-white grid place-items-center shadow-[0_14px_30px_-10px_rgba(150,42,234,0.9)] active:scale-95 transition-transform motion-reduce:transition-none"
      >
        <Icon name="plus" className="w-6 h-6" strokeWidth={2.4} />
      </button>

      {/* Command palette (loaded on demand — the first Ctrl K opens it as soon as its chunk is in) */}
      <LazyDialog
        load={DIALOGS.palette}
        open={paletteOpen}
        onFailed={dialogFailed('the command palette', () => setPaletteOpen(false))}
        render={(CommandPalette) => (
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
              router.push('/chat');
            }}
            onNewTask={handleQuickAddTask}
            onNewNote={handleQuickAddNote}
            onNewMeeting={handleQuickAddMeeting}
            onGoToday={() => setSelectedDate(new Date())}
            onSetAgendaView={setAgendaView}
            currentAgendaView={agendaView}
            onSetTaskView={setViewMode}
            currentTaskView={viewMode}
            onLogout={logout}
          />
        )}
      />
    </div>
  );
};

export default Dashboard;
