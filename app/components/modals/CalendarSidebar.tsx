'use client';

import React from 'react';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';
import { Icon } from '@/components/ui/Icon';

// Event color language: meeting = purple, task = blue, note = yellow (same hues as the calendar dots)
const ROW_BASE = 'focus-ring w-full text-left flex items-center p-2 pro-rounded text-sm cursor-pointer border transition-colors';
const ROW_TINT = {
  meeting: 'bg-purple-500/20 border-purple-400/30 hover:bg-purple-500/30',
  task: 'bg-blue-500/20 border-blue-400/30 hover:bg-blue-500/30',
  note: 'bg-yellow-500/10 border-yellow-400/30 hover:bg-yellow-500/20',
};

interface CalendarSidebarProps {
  selectedDate: Date;
  onOpenCalendarModal: () => void;
  agendaView?: AgendaView;
  onAgendaViewChange?: (view: AgendaView) => void;
  onAddTask?: () => void;
  onAddNote?: () => void;
  onAddMeeting?: () => void;
  agenda?: AgendaData;
  /** Week view data (Mon–Sun). Without it, Week falls back to the selected day's agenda. */
  weekAgenda?: WeekAgendaDay[];
  /** Month view data (one entry per day). Without it, Month falls back to the selected day's agenda. */
  monthAgenda?: WeekAgendaDay[];
  agendaLoading?: boolean;
  onMeetingClick?: (meeting: Meeting) => void;
  onTaskClick?: (task: Task) => void;
  onNoteClick?: (note: Note) => void;
}

const isAgendaEmpty = (a: AgendaData) =>
  a.meetings.length === 0 && a.tasks.length === 0 && a.notes.length === 0;

const CalendarSidebar: React.FC<CalendarSidebarProps> = ({
  selectedDate,
  onOpenCalendarModal,
  agendaView = 'day',
  onAgendaViewChange,
  onAddTask,
  onAddNote,
  onAddMeeting,
  agenda,
  weekAgenda,
  monthAgenda,
  agendaLoading,
  onMeetingClick,
  onTaskClick,
  onNoteClick,
}) => {
  const formatDate = (date: Date) => {
    const options: Intl.DateTimeFormatOptions = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  };

  const shortDate = (date: Date) =>
    date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const renderAgendaItems = (dayAgenda: AgendaData) => (
    <div className="space-y-1">
      {dayAgenda.meetings.map((meeting) => (
        <button
          key={meeting._id}
          type="button"
          className={`${ROW_BASE} ${ROW_TINT.meeting}`}
          onClick={() => onMeetingClick?.(meeting)}
        >
          <Icon name="meeting" className="w-3.5 h-3.5 text-purple-300 mr-2" />
          <span className="text-white/70 text-xs mr-2 whitespace-nowrap flex-shrink-0">{meeting.startTime || '--:--'}</span>
          <span className="text-white text-xs truncate">{meeting.title}</span>
          {(meeting.isRecurringBase || meeting.isRecurringInstance) && (
            <Icon name="repeat" title="Recurring" className="w-3.5 h-3.5 ml-1.5 text-purple-300/80" />
          )}
        </button>
      ))}
      {dayAgenda.tasks.map((task) => (
        <button
          key={task._id}
          type="button"
          className={`${ROW_BASE} ${ROW_TINT.task}`}
          onClick={() => onTaskClick?.(task)}
        >
          <Icon
            name={task.status === 'done' ? 'status-done' : task.status === 'in-progress' ? 'status-progress' : 'tasks'}
            className="w-3.5 h-3.5 text-blue-300 mr-2"
          />
          <span className="text-white text-xs truncate">{task.task}</span>
        </button>
      ))}
      {dayAgenda.notes.map((note) => (
        <button
          key={note._id}
          type="button"
          className={`${ROW_BASE} ${ROW_TINT.note}`}
          onClick={() => onNoteClick?.(note)}
        >
          <Icon name="note" className="w-3.5 h-3.5 text-yellow-300 mr-2" />
          <span className="text-white text-xs truncate">{note.title}</span>
        </button>
      ))}
    </div>
  );

  // Week / Month: only days that have items, each under its own day label
  const renderDayGroups = (days: WeekAgendaDay[]) => (
    <div className="space-y-3 max-h-96 overflow-y-auto pro-scrollbar pr-1">
      {days.filter((d) => !isAgendaEmpty(d.agenda)).map((day) => (
        <div key={day.label}>
          <p className="text-white/60 text-xs font-medium mb-1 uppercase tracking-wide">{day.label}</p>
          {renderAgendaItems(day.agenda)}
        </div>
      ))}
    </div>
  );

  const groupedDays =
    agendaView === 'week' ? weekAgenda : agendaView === 'month' ? monthAgenda : undefined;

  const heading = (() => {
    if (agendaView === 'week') {
      if (weekAgenda && weekAgenda.length > 0) {
        return `Week · ${shortDate(weekAgenda[0].date)} – ${shortDate(weekAgenda[weekAgenda.length - 1].date)}`;
      }
      return 'This Week';
    }
    if (agendaView === 'month') {
      const first = monthAgenda?.[0]?.date;
      return first
        ? first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : 'This Month';
    }
    return isSameDay(selectedDate, new Date()) ? "Today's Items" : `Items · ${shortDate(selectedDate)}`;
  })();

  const listEmpty = groupedDays
    ? groupedDays.every((d) => isAgendaEmpty(d.agenda))
    : !agenda || isAgendaEmpty(agenda);

  return (
    <div className="space-y-4">
      {/* Calendar Button */}
      <button
        type="button"
        onClick={onOpenCalendarModal}
        className="focus-ring w-full py-3 px-4 bg-gradient-to-r from-blue-600/20 to-purple-600/20 border border-blue-500/30 hover:border-blue-500/60 hover:bg-gradient-to-r hover:from-blue-600/30 hover:to-purple-600/30 text-white rounded-lg font-medium transition-all duration-200 flex items-center justify-center gap-2"
      >
        <Icon name="calendar" className="w-5 h-5" />
        <span>Open Calendar</span>
      </button>

      {/* Selected Date Display */}
      <div className="pro-glass pro-rounded p-4">
        <div className="text-white/60 text-xs uppercase tracking-wider mb-2">Selected Date</div>
        <div className="text-white font-semibold">{formatDate(selectedDate)}</div>
      </div>

      {/* Quick Add Buttons */}
      <div className="pro-glass pro-rounded p-4 space-y-3">
        <div className="text-white/60 text-xs uppercase tracking-wider">Quick Add</div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onAddTask}
            className="focus-ring flex-1 py-2 px-3 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 hover:text-blue-100 text-xs font-medium rounded transition-colors"
          >
            + Task
          </button>
          <button
            type="button"
            onClick={onAddNote}
            className="focus-ring flex-1 py-2 px-3 bg-yellow-600/30 hover:bg-yellow-600/50 text-yellow-300 hover:text-yellow-100 text-xs font-medium rounded transition-colors"
          >
            + Note
          </button>
          <button
            type="button"
            onClick={onAddMeeting}
            className="focus-ring flex-1 py-2 px-2 whitespace-nowrap bg-purple-600/30 hover:bg-purple-600/50 text-purple-300 hover:text-purple-100 text-xs font-medium rounded transition-colors"
          >
            + Meeting
          </button>
        </div>
      </div>

      {/* View Toggle */}
      <div className="pro-glass pro-rounded p-4 space-y-3">
        <div className="text-white/60 text-xs uppercase tracking-wider">View</div>
        <div className="flex gap-2">
          {['day', 'week', 'month'].map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => onAgendaViewChange?.(view as AgendaView)}
              aria-pressed={agendaView === view}
              className={`focus-ring flex-1 py-2 px-3 text-xs font-medium rounded transition-all ${
                agendaView === view
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white/70 hover:text-white'
              }`}
            >
              {view.charAt(0).toUpperCase() + view.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Agenda Items for the selected day / week / month */}
      {(agenda || groupedDays) && !agendaLoading && (
        <div className="pro-glass pro-rounded p-4">
          <div className="text-white/60 text-xs uppercase tracking-wider mb-3">
            {heading}
          </div>
          {listEmpty ? (
            <div className="text-white/60 text-xs">No items for this {agendaView}</div>
          ) : groupedDays ? (
            renderDayGroups(groupedDays)
          ) : (
            renderAgendaItems(agenda!)
          )}
        </div>
      )}

      {agendaLoading && (
        <div className="pro-glass pro-rounded p-4 text-center">
          <div className="text-white/60 text-xs">Loading...</div>
        </div>
      )}
    </div>
  );
};

export default CalendarSidebar;
