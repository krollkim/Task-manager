'use client';

import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';
import { viewTransition } from '@/lib/animations';
import { addDays, formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
import { Icon } from '@/components/ui/Icon';

// Event color language: meeting = purple, task = blue, note = yellow (same hues as the month-grid dots)
const ROW_TINT = {
  meeting: 'bg-purple-500/20 border-purple-400/30 hover:bg-purple-500/30',
  task: 'bg-blue-500/20 border-blue-400/30 hover:bg-blue-500/30',
  note: 'bg-yellow-500/10 border-yellow-400/30 hover:bg-yellow-500/20',
};

interface CalendarWidgetProps {
  selectedDate?: Date;
  onDateSelect?: (date: Date) => void;
  className?: string;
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
  /** `meeting` is passed so recurring instances (`<baseId>_YYYY-MM-DD`) can be routed to the series API */
  onMeetingReschedule?: (meetingId: string, newDate: string, meeting?: Meeting) => void;
  /** Called with the month the grid displays (0-based month) so event dots can load for it */
  onMonthChange?: (year: number, month: number) => void;
  /** Called after "Select" (e.g. the Calendar modal closes itself) */
  onSelect?: () => void;
}

const CalendarWidget: React.FC<CalendarWidgetProps> = ({
  selectedDate = new Date(),
  onDateSelect,
  className = '',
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
  onSelect
}) => {

  // +1d / +7d move the meeting relative to its own date, not today
  const getRescheduleDate = (meeting: Meeting, days: number): string =>
    formatLocalDate(addDays(parseLocalDate(toDateKey(meeting.date)), days));
  const agendaRef = useRef<HTMLDivElement>(null);
  const [dateInputOpen, setDateInputOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(selectedDate.getMonth());
  const [currentYear, setCurrentYear] = useState(selectedDate.getFullYear());

  // Sync grid display when selectedDate crosses a month boundary (e.g. via Prev/Next nav)
  useEffect(() => {
    setCurrentMonth(selectedDate.getMonth());
    setCurrentYear(selectedDate.getFullYear());
  }, [selectedDate]);

  // Load event dots for whichever month the grid displays (prev/next arrows, Today, or a new selectedDate)
  useEffect(() => {
    onMonthChange?.(currentYear, currentMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentYear, currentMonth]);

  // Animate agenda content area when date or view changes
  useEffect(() => {
    if (agendaRef.current) viewTransition(agendaRef.current);
    return () => { gsap.killTweensOf(agendaRef.current); };
  }, [selectedDate, agendaView]);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayAbbreviations = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const getDaysInMonth = (month: number, year: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (month: number, year: number) => {
    return new Date(year, month, 1).getDay();
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const handleDateClick = (day: number) => {
    const newDate = new Date(currentYear, currentMonth, day);
    onDateSelect?.(newDate);
  };

  const handleCancel = () => {
    const today = new Date();
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    onDateSelect?.(today);
  };

  const handleOK = () => {
    onDateSelect?.(selectedDate);
    onSelect?.();
  };

  const handlePrev = () => {
    const d = new Date(selectedDate);
    if (agendaView === 'month') d.setMonth(d.getMonth() - 1);
    else d.setDate(d.getDate() + (agendaView === 'week' ? -7 : -1));
    onDateSelect?.(d);
  };

  const handleNext = () => {
    const d = new Date(selectedDate);
    if (agendaView === 'month') d.setMonth(d.getMonth() + 1);
    else d.setDate(d.getDate() + (agendaView === 'week' ? 7 : 1));
    onDateSelect?.(d);
  };

  const handleToday = () => {
    onDateSelect?.(new Date());
  };

  const isToday = (day: number) => {
    const today = new Date();
    return (
      day === today.getDate() &&
      currentMonth === today.getMonth() &&
      currentYear === today.getFullYear()
    );
  };

  const isSelectedDate = (day: number) => {
    return (
      day === selectedDate.getDate() &&
      currentMonth === selectedDate.getMonth() &&
      currentYear === selectedDate.getFullYear()
    );
  };

  const buildMonthMap = (): Record<number, AgendaData> => {
    const map: Record<number, AgendaData> = {};
    monthAgenda.forEach(({ date, agenda }) => {
      if (date.getMonth() === currentMonth && date.getFullYear() === currentYear)
        map[date.getDate()] = agenda;
    });
    return map;
  };

  const renderCalendarDays = () => {
    const daysInMonth = getDaysInMonth(currentMonth, currentYear);
    const firstDay = getFirstDayOfMonth(currentMonth, currentYear);
    const days = [];
    const monthMap = buildMonthMap();

    for (let i = 0; i < firstDay; i++) {
      days.push(
        <div key={`empty-${i}`} className="h-10 w-8"></div>
      );
    }

    for (let day = 1; day <= daysInMonth; day++) {
      days.push(
        <button
          key={day}
          type="button"
          onClick={() => handleDateClick(day)}
          onDoubleClick={() => { handleDateClick(day); onAgendaViewChange?.('day'); }}
          aria-label={new Date(currentYear, currentMonth, day).toLocaleDateString('en-US', {
            weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
          })}
          aria-pressed={isSelectedDate(day)}
          aria-current={isToday(day) ? 'date' : undefined}
          className={`
            focus-ring h-11 px-0.5 pt-2 pb-1 md:h-16 md:px-2 md:py-2 flex flex-col items-center justify-start rounded border text-sm font-medium transition-all duration-200
            hover:bg-white/10 hover:border-white/40
            border-white/20
            ${isToday(day)
              ? 'bg-white/20 text-white font-bold border-white/40'
              : isSelectedDate(day)
              ? 'pro-button-gradient text-white border-white/60'
              : 'text-white/80 hover:text-white'
            }
          `}
        >
          <span className="text-sm font-medium leading-none">{day}</span>
          {monthMap[day] && (
            <div
              className="flex justify-center gap-0.5 mt-1"
              onClick={(e) => { e.stopPropagation(); handleDateClick(day); onAgendaViewChange?.('day'); }}
            >
              {monthMap[day].meetings.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shadow-[0_0_5px_rgba(168,85,247,0.9)]" />
              )}
              {monthMap[day].tasks.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shadow-[0_0_5px_rgba(96,165,250,0.9)]" />
              )}
              {monthMap[day].notes.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 shadow-[0_0_5px_rgba(250,204,21,0.9)]" />
              )}
            </div>
          )}
        </button>
      );
    }

    return days;
  };

  // Agenda rows are real buttons so they are reachable by keyboard and show a focus ring.
  const renderMeetingRow = (meeting: Meeting) => (
    <div key={meeting._id} className={`group flex items-center p-2 pro-rounded text-sm cursor-pointer border transition-colors ${ROW_TINT.meeting}`}>
      <button
        type="button"
        onClick={() => onMeetingClick?.(meeting)}
        className="focus-ring flex items-center flex-1 min-w-0 text-left rounded"
      >
        <Icon name="meeting" className="w-3.5 h-3.5 text-purple-300 mr-2" />
        <span className="text-white/70 text-xs mr-2 whitespace-nowrap flex-shrink-0">{meeting.startTime || '--:--'}</span>
        <span className="text-white text-xs truncate">{meeting.title}</span>
        {(meeting.isRecurringBase || meeting.isRecurringInstance) && (
          <Icon name="repeat" title="Recurring" className="w-3.5 h-3.5 ml-1.5 text-purple-300/80" />
        )}
      </button>
      {onMeetingReschedule && (
        // Hover-revealed only with a mouse at desktop width; always visible on touch / small screens / keyboard focus
        <div className="hover-reveal flex items-center space-x-0.5 ml-1 transition-opacity duration-200 flex-shrink-0">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onMeetingReschedule(meeting._id, getRescheduleDate(meeting, 1), meeting); }}
            title="Move 1 day later"
            aria-label={`Move ${meeting.title} 1 day later`}
            className="focus-ring touch-hit px-1.5 py-0.5 text-xs text-purple-300/80 hover:text-purple-200 hover:bg-purple-500/20 rounded transition-colors"
          >+1d</button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onMeetingReschedule(meeting._id, getRescheduleDate(meeting, 7), meeting); }}
            title="Move 1 week later"
            aria-label={`Move ${meeting.title} 1 week later`}
            className="focus-ring touch-hit px-1.5 py-0.5 text-xs text-purple-300/80 hover:text-purple-200 hover:bg-purple-500/20 rounded transition-colors"
          >+7d</button>
        </div>
      )}
    </div>
  );

  const renderTaskRow = (task: Task) => (
    <button
      key={task._id}
      type="button"
      onClick={() => onTaskClick?.(task)}
      className={`focus-ring w-full text-left flex items-center justify-between p-2 pro-rounded text-sm cursor-pointer border transition-colors ${ROW_TINT.task}`}
    >
      <div className="flex items-center min-w-0">
        <Icon
          name={task.status === 'done' ? 'status-done' : task.status === 'in-progress' ? 'status-progress' : 'tasks'}
          className="w-3.5 h-3.5 text-blue-300 mr-2"
        />
        <span className="text-white text-xs truncate">{task.task}</span>
      </div>
      {task.priority && (
        <span className={`text-xs ml-2 px-1.5 py-0.5 rounded-full whitespace-nowrap ${
          task.priority === 'urgent' ? 'bg-red-600/20 text-red-400' :
          task.priority === 'high' ? 'bg-orange-600/20 text-orange-400' :
          task.priority === 'medium' ? 'bg-yellow-600/20 text-yellow-400' :
          'bg-green-600/20 text-green-400'
        }`}>
          {task.priority}
        </span>
      )}
    </button>
  );

  const renderNoteRow = (note: Note) => (
    <button
      key={note._id}
      type="button"
      onClick={() => onNoteClick?.(note)}
      className={`focus-ring w-full text-left flex items-center p-2 pro-rounded text-sm cursor-pointer border transition-colors ${ROW_TINT.note}`}
    >
      <Icon name="note" className="w-3.5 h-3.5 text-yellow-300 mr-2" />
      <span className="text-white text-xs truncate">{note.title}</span>
    </button>
  );

  const renderAgendaItems = (dayAgenda: AgendaData) => (
    <div className="space-y-1">
      {dayAgenda.meetings.map(renderMeetingRow)}
      {dayAgenda.tasks.map(renderTaskRow)}
      {dayAgenda.notes.map(renderNoteRow)}
    </div>
  );

  const CategoryDivider = ({ label, color }: { label: string; color: 'purple' | 'blue' | 'yellow' }) => {
    const styles = {
      purple: { line: 'bg-purple-500/40 shadow-[0_0_6px_rgba(168,85,247,0.5)]', text: 'text-purple-400/80' },
      blue:   { line: 'bg-blue-500/40 shadow-[0_0_6px_rgba(96,165,250,0.5)]',   text: 'text-blue-400/80' },
      yellow: { line: 'bg-yellow-500/40 shadow-[0_0_6px_rgba(250,204,21,0.5)]', text: 'text-yellow-400/80' },
    }[color];
    return (
      <div className="flex items-center gap-2 my-2">
        <div className={`flex-1 h-px ${styles.line}`} />
        <span className={`${styles.text} text-xs tracking-[0.2em] font-semibold uppercase`}>{label}</span>
        <div className={`flex-1 h-px ${styles.line}`} />
      </div>
    );
  };

  const renderGroupedAgendaItems = (dayAgenda: AgendaData) => (
    <div className="space-y-1">
      {dayAgenda.meetings.length > 0 && (
        <>
          <CategoryDivider label="Meetings" color="purple" />
          {dayAgenda.meetings.map(renderMeetingRow)}
        </>
      )}
      {dayAgenda.tasks.length > 0 && (
        <>
          <CategoryDivider label="Tasks" color="blue" />
          {dayAgenda.tasks.map(renderTaskRow)}
        </>
      )}
      {dayAgenda.notes.length > 0 && (
        <>
          <CategoryDivider label="Notes" color="yellow" />
          {dayAgenda.notes.map(renderNoteRow)}
        </>
      )}
    </div>
  );

  return (
    <div className={`pro-glass pro-rounded-lg pro-shadow p-4 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Icon name="calendar" className="w-5 h-5 text-white/80" />
          <span className="text-white font-medium text-sm">Select date</span>
        </div>
        {/* Pencil = type a date directly instead of browsing the grid */}
        <button
          type="button"
          onClick={() => setDateInputOpen((open) => !open)}
          aria-expanded={dateInputOpen}
          aria-label="Type a date"
          title="Type a date"
          className="focus-ring touch-hit p-1 text-white/60 hover:text-white transition-colors duration-200 rounded"
        >
          <Icon name="pencil" className="w-5 h-5" />
        </button>
      </div>

      {dateInputOpen && (
        <div className="mb-4">
          <input
            type="date"
            aria-label="Go to date"
            value={formatLocalDate(selectedDate)}
            onChange={(e) => {
              // Ignore partial years while typing (e.g. "0002-…"); new Date(y<100) would map to 19xx
              const value = e.target.value;
              if (value && Number(value.slice(0, 4)) >= 1970) onDateSelect?.(parseLocalDate(value));
            }}
            onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') setDateInputOpen(false); }}
            autoFocus
            className="w-full px-3 py-2 bg-white/10 border border-white/30 rounded-lg text-white text-sm focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70"
          />
        </div>
      )}

      {/* Month/Year Navigation */}
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label="Previous month"
          className="focus-ring p-2 text-white/60 hover:text-white transition-colors duration-200 rounded"
        >
          <Icon name="chevron-left" className="w-5 h-5" />
        </button>

        <h3 className="text-white font-semibold" aria-live="polite">
          {monthNames[currentMonth]} {currentYear}
        </h3>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label="Next month"
          className="focus-ring p-2 text-white/60 hover:text-white transition-colors duration-200 rounded"
        >
          <Icon name="chevron-right" className="w-5 h-5" />
        </button>
      </div>

      {/* Day Headers */}
      <div className="grid grid-cols-7 gap-1 mb-2">
        {dayNames.map((_, index) => (
          <div key={`day-${index}`} className="h-8 flex items-center justify-center">
            <span className="text-white/60 text-xs font-medium">{dayAbbreviations[index]}</span>
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {renderCalendarDays()}
      </div>

      {/* Selected Date Display */}
      <div className="mt-4 p-3 pro-card-gradient pro-rounded text-center">
        <p className="text-white text-sm font-medium">
          {selectedDate.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
          })}
        </p>
      </div>

      {/* Quick-Add Row */}
      <div className="flex items-center justify-between mt-3 p-2 pro-card-gradient pro-rounded">
        <span className="text-white/60 text-xs font-medium ml-1">Quick add:</span>
        <div className="flex space-x-2">
          <button
            onClick={onAddTask}
            aria-label="Add task"
            className="focus-ring touch-hit inline-flex items-center gap-1 px-2 py-1 text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5 text-blue-300" />
            Task
          </button>
          <button
            onClick={onAddNote}
            aria-label="Add note"
            className="focus-ring touch-hit inline-flex items-center gap-1 px-2 py-1 text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5 text-yellow-300" />
            Note
          </button>
          <button
            onClick={onAddMeeting}
            aria-label="Add meeting"
            className="focus-ring touch-hit inline-flex items-center gap-1 px-2 py-1 text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
          >
            <Icon name="plus" className="w-3.5 h-3.5 text-purple-300" />
            Meeting
          </button>
        </div>
      </div>

      {/* Prev / Today / Next Navigation */}
      <div className="flex items-center justify-between mt-3">
        <button
          onClick={handlePrev}
          className="focus-ring touch-hit inline-flex items-center gap-0.5 px-2 py-1 text-xs text-white/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
        >
          <Icon name="chevron-left" className="w-3.5 h-3.5" />
          {agendaView === 'month' ? 'Prev Month' : agendaView === 'week' ? 'Prev Week' : 'Prev Day'}
        </button>
        <button
          onClick={handleToday}
          className="focus-ring touch-hit px-3 py-1 text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors font-medium"
        >
          Today
        </button>
        <button
          onClick={handleNext}
          className="focus-ring touch-hit inline-flex items-center gap-0.5 px-2 py-1 text-xs text-white/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
        >
          {agendaView === 'month' ? 'Next Month' : agendaView === 'week' ? 'Next Week' : 'Next Day'}
          <Icon name="chevron-right" className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Day / Week Toggle */}
      <div className="flex items-center space-x-1 mt-2 mb-1">
        <button
          onClick={() => onAgendaViewChange?.('day')}
          aria-pressed={agendaView === 'day'}
          className={`focus-ring touch-hit px-3 py-1 text-xs rounded-lg transition-colors ${
            agendaView === 'day'
              ? 'bg-white/20 text-white font-medium'
              : 'text-white/60 hover:text-white hover:bg-white/10'
          }`}
        >
          Day
        </button>
        <button
          onClick={() => onAgendaViewChange?.('week')}
          aria-pressed={agendaView === 'week'}
          className={`focus-ring touch-hit px-3 py-1 text-xs rounded-lg transition-colors ${
            agendaView === 'week'
              ? 'bg-white/20 text-white font-medium'
              : 'text-white/60 hover:text-white hover:bg-white/10'
          }`}
        >
          Week
        </button>
        <button
          onClick={() => onAgendaViewChange?.('month')}
          aria-pressed={agendaView === 'month'}
          className={`focus-ring touch-hit px-3 py-1 text-xs rounded-lg transition-colors ${
            agendaView === 'month'
              ? 'bg-white/20 text-white font-medium'
              : 'text-white/60 hover:text-white hover:bg-white/10'
          }`}
        >
          Month
        </button>
      </div>

      {/* Agenda List */}
      <div ref={agendaRef} className="mt-1 max-h-48 overflow-y-auto scrollbar-hide pb-3">
        {agendaLoading ? (
          <div className="text-center py-4">
            <span className="text-white/60 text-sm">Loading...</span>
          </div>
        ) : agendaEmpty ? (
          <div className="text-center py-4">
            <p className="text-white/60 text-sm">Nothing scheduled</p>
            <p className="text-white/60 text-xs mt-1">Use the buttons above to add items</p>
          </div>
        ) : agendaView === 'month' ? (
          (() => {
            const monthMap = buildMonthMap();
            const selectedDayData = selectedDate.getMonth() === currentMonth && selectedDate.getFullYear() === currentYear
              ? monthMap[selectedDate.getDate()]
              : undefined;
            const isEmpty = !selectedDayData || (
              selectedDayData.meetings.length === 0 &&
              selectedDayData.tasks.length === 0 &&
              selectedDayData.notes.length === 0
            );
            return (
              <div>
                <p className="text-white/60 text-xs mb-2">
                  {selectedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  {' · '}double-click a day or press Day to open Day view
                </p>
                {isEmpty ? (
                  <p className="text-white/60 text-sm text-center py-2">Nothing scheduled</p>
                ) : (
                  renderGroupedAgendaItems(selectedDayData!)
                )}
              </div>
            );
          })()
        ) : agendaView === 'week' ? (
          <div className="space-y-3">
            {weekAgenda.map((day) => {
              const dayEmpty =
                day.agenda.meetings.length === 0 &&
                day.agenda.tasks.length === 0 &&
                day.agenda.notes.length === 0;
              if (dayEmpty) return null;
              return (
                <div key={day.label}>
                  <p className="text-white/60 text-xs font-medium mb-1 uppercase tracking-wide">{day.label}</p>
                  {renderAgendaItems(day.agenda)}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            {renderGroupedAgendaItems(agenda ?? { meetings: [], tasks: [], notes: [] })}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex space-x-2 mt-4">
        <button
          onClick={handleCancel}
          className="focus-ring flex-1 py-2 text-white/60 text-sm hover:text-white rounded-lg transition-colors duration-200"
        >
          Today
        </button>
        <button
          onClick={handleOK}
          className="focus-ring flex-1 py-2 pro-button-gradient pro-rounded text-white text-sm font-medium hover:scale-105 transition-transform duration-200"
        >
          Select
        </button>
      </div>
    </div>
  );
};

export default CalendarWidget;
