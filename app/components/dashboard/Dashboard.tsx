'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/common/Navbar';
import CalendarSidebar from '@/components/modals/CalendarSidebar';
import PageHeader from '@/components/dashboard/PageHeader';
import TaskBoard from '@/components/dashboard/TaskBoard';
import TaskScopeSelect from '@/components/dashboard/TaskScopeSelect';
import NotesWidget from '@/components/dashboard/NotesWidget';
import TeamPanel from '@/components/chat/TeamPanel';
import MeetingModal from '@/components/modals/MeetingModal';
import NoteModal from '@/components/modals/NoteModal';
import CalendarModal from '@/components/modals/CalendarModal';
import CommandPalette from '@/components/modals/CommandPalette';
import TaskViewToggle from '@/components/dashboard/TaskViewToggle';
import { useAppShell } from '@/components/layout/AppShell';
import { useLiveResource } from '@/components/people/useLiveResource';
import { useTasks } from '@/hooks/useTasks';
import { useViewPreference } from '@/hooks/useViewPreference';
import { useMediaQuery } from '@/hooks/useBrowser';
import { useAgenda } from '@/hooks/useAgenda';
import { useAuth } from '@/hooks/useAuth';
import { Task, Meeting, Note, AgendaView, RecurringEditScope } from '@/types';
import type { TeamView, TeamsResponse } from '@/types/social';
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
import { MY_TASKS, canCreateIn, teamDisplayName, type TaskScope } from '@/components/dashboard/taskScope';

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
            onMeetingReschedule={handleMeetingReschedule}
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

      {/* Phone FAB above the shell's bottom nav (tablet/desktop use the sidebar's "New task") */}
      <button
        type="button"
        aria-label={scopeTeam ? `New task in ${teamDisplayName(scopeTeam)}` : 'New task'}
        title="New task"
        onClick={openNewTask}
        className="md:hidden focus-ring fixed right-[18px] bottom-[calc(86px+env(safe-area-inset-bottom,0px))] z-[31] w-14 h-14 rounded-[18px] bg-grad text-white grid place-items-center shadow-[0_14px_30px_-10px_rgba(150,42,234,0.9)] active:scale-95 transition-transform motion-reduce:transition-none"
      >
        <Icon name="plus" className="w-6 h-6" strokeWidth={2.4} />
      </button>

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
    </div>
  );
};

export default Dashboard;
