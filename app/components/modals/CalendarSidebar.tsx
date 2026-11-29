'use client';

import React from 'react';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';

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
          className="focus-ring w-full text-left flex items-center p-2 pro-card-gradient pro-rounded text-sm cursor-pointer hover:bg-white/10 transition-colors"
          onClick={() => onMeetingClick?.(meeting)}
        >
          <span className="text-purple-300 mr-2 text-xs flex-shrink-0" aria-hidden="true">📅</span>
          <span className="text-white/70 text-xs mr-2 whitespace-nowrap flex-shrink-0">{meeting.startTime || '--:--'}</span>
          <span className="text-white text-xs truncate">{meeting.title}</span>
          {(meeting.isRecurringBase || meeting.isRecurringInstance) && (
            <span className="ml-1.5 text-purple-300/80 text-xs flex-shrink-0" title="Recurring" aria-label="Recurring">↻</span>
          )}
        </button>
      ))}
      {dayAgenda.tasks.map((task) => (
        <button
          key={task._id}
          type="button"
          className="focus-ring w-full text-left flex items-center p-2 pro-card-gradient pro-rounded text-sm cursor-pointer hover:bg-white/10 transition-colors"
          onClick={() => onTaskClick?.(task)}
        >
          <span className="text-blue-300 mr-2 text-xs" aria-hidden="true">
            {task.status === 'done' ? '✅' : task.status === 'in-progress' ? '⏳' : '📋'}
          </span>
          <span className="text-white text-xs truncate">{task.task}</span>
        </button>
      ))}
      {dayAgenda.notes.map((note) => (
        <button
          key={note._id}
          type="button"
          className="focus-ring w-full text-left flex items-center p-2 pro-card-gradient pro-rounded text-sm cursor-pointer hover:bg-white/10 transition-colors"
          onClick={() => onNoteClick?.(note)}
        >
          <span className="text-yellow-300 mr-2 text-xs" aria-hidden="true">📝</span>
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
        <span className="text-lg">📅</span>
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
            className="focus-ring flex-1 py-2 px-3 bg-purple-600/30 hover:bg-purple-600/50 text-purple-300 hover:text-purple-100 text-xs font-medium rounded transition-colors"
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
