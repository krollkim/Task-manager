'use client';

import React from 'react';
import Modal from 'react-modal';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';
import CalendarWidget from '../dashboard/CalendarWidget';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

interface CalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: Date;
  onDateSelect: (date: Date) => void;
  agenda?: AgendaData;
  agendaLoading?: boolean;
  agendaEmpty?: boolean;
  agendaView?: AgendaView;
  onAgendaViewChange?: (view: AgendaView) => void;
  weekAgenda?: WeekAgendaDay[];
  monthAgenda?: WeekAgendaDay[];
  onAddTask?: () => void;
  onAddNote?: () => void;
  onAddMeeting?: () => void;
  onMeetingClick?: (meeting: Meeting) => void;
  onTaskClick?: (task: Task) => void;
  onNoteClick?: (note: Note) => void;
  onMeetingReschedule?: (meetingId: string, newDate: string, meeting?: Meeting) => void;
  onMonthChange?: (year: number, month: number) => void;
}

const CalendarModal: React.FC<CalendarModalProps> = ({
  isOpen,
  onClose,
  selectedDate,
  onDateSelect,
  agenda,
  agendaLoading,
  agendaEmpty,
  agendaView = 'day',
  onAgendaViewChange,
  weekAgenda = [],
  monthAgenda = [],
  onAddTask,
  onAddNote,
  onAddMeeting,
  onMeetingClick,
  onTaskClick,
  onNoteClick,
  onMeetingReschedule,
  onMonthChange,
}) => {
  const t = useT();
  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onClose}
      contentLabel={t.calendar.calendar}
      // Object form = no default `ReactModal__Content` class, so the global 500px cap doesn't apply
      className={{
        base: 'relative flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-tm-lg border border-line-strong bg-canvas-2 text-ink shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] outline-none transition duration-200 ease-out',
        afterOpen: 'opacity-100 scale-100',
        beforeClose: 'opacity-0 scale-[0.98]',
      }}
      // calendar-overlay sits below the edit sheets, so a meeting/task/note opened from the calendar shows on top
      overlayClassName="ReactModal__Overlay calendar-overlay"
      ariaHideApp={false}
      shouldCloseOnOverlayClick={true}
      shouldCloseOnEsc={true}
    >
      <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-5">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Icon name="calendar" className="h-5 w-5 text-ink-muted" />
          {t.calendar.calendar}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.calendar.close}
          className="focus-ring grid h-9 w-9 place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>

      {/* Full calendar: month grid + agenda + quick add */}
      <div className="pro-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="p-3 md:p-5">
            <CalendarWidget
              selectedDate={selectedDate}
              onDateSelect={onDateSelect}
              className="w-full"
              agenda={agenda}
              agendaLoading={agendaLoading}
              agendaEmpty={agendaEmpty}
              agendaView={agendaView}
              onAgendaViewChange={onAgendaViewChange}
              weekAgenda={weekAgenda}
              monthAgenda={monthAgenda}
              onAddTask={onAddTask}
              onAddNote={onAddNote}
              onAddMeeting={onAddMeeting}
              onMeetingClick={onMeetingClick}
              onTaskClick={onTaskClick}
              onNoteClick={onNoteClick}
              onMeetingReschedule={onMeetingReschedule}
              onMonthChange={onMonthChange}
              onSelect={onClose}
            />
        </div>
      </div>
    </Modal>
  );
};

export default CalendarModal;
