'use client';

import React, { useEffect, useId, useState } from 'react';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';
import { Icon, IconName } from '@/components/ui/Icon';
import { PULSE, Skeleton } from '@/components/ui/Skeleton';
import { addDays, formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
// Plain helpers live in their own module: this file exports only components (so Next can hot-swap it)
import { agendaDays, agendaHeading, type AgendaDayInput } from '@/components/modals/calendarAgenda';
import { useLocale, useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import { weekStartOf } from '@/i18n/locale';
import { formatDate, weekdayNames } from '@/utils/format';

// Event color language (rail + full calendar): meeting = purple, task = blue, note = yellow.
type EventType = 'meeting' | 'task' | 'note';
const TYPE_BG: Record<EventType, string> = {
  meeting: 'bg-type-meeting',
  task: 'bg-type-task',
  note: 'bg-type-note',
};
const TYPE_TEXT: Record<EventType, string> = {
  meeting: 'text-purple-300',
  task: 'text-blue-300',
  note: 'text-tone-yellow',
};

const COLLECTION = { meeting: 'meetings', task: 'tasks', note: 'notes' } as const;

// A day's dots, centred under its number
const DOTS = 'absolute left-1/2 -translate-x-1/2 flex'; // i18n-ok: centring is the same in both directions

const PANEL = 'rounded-tm-lg border border-line bg-surface p-4';
const PANEL_TITLE =
  'flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] rtl:tracking-normal text-ink-muted';
const PILL =
  'inline-flex h-6 items-center whitespace-nowrap rounded-full border border-line bg-white/[0.04] px-[9px] text-xs font-medium tabular-nums text-ink-muted';

const pad = (n: number) => String(n).padStart(2, '0');
const isAgendaEmpty = (a?: AgendaData) =>
  !a || (a.meetings.length === 0 && a.tasks.length === 0 && a.notes.length === 0);
const countItems = (a?: AgendaData) => (a ? a.meetings.length + a.tasks.length + a.notes.length : 0);
const plural = (n: number, say: (count: number) => string) => (n > 0 ? say(n) : '');

const meetingTime = (m: Meeting, t: Messages) =>
  m.startTime && m.endTime
    ? `${m.startTime}–${m.endTime}`
    : m.startTime || (m.endTime ? t.calendar.row.until(m.endTime) : t.calendar.row.allDay);

const taskSub = (task: Task, t: Messages) =>
  [
    t.calendar.row.task,
    task.priority ? t.calendar.row.priority[task.priority] : '',
    task.status === 'done' ? t.calendar.row.done : task.status === 'in-progress' ? t.calendar.row.inProgress : '',
  ]
    .filter(Boolean)
    .join(' · ');

// +1d / +7d move the meeting relative to its own date, not today
const rescheduleDate = (meeting: Meeting, days: number) =>
  formatLocalDate(addDays(parseLocalDate(toDateKey(meeting.date)), days));

// ==================== Day / Week / Month segmented control ====================

const VIEWS: AgendaView[] = ['day', 'week', 'month'];

export const ViewSegmented: React.FC<{
  value: AgendaView;
  onChange?: (view: AgendaView) => void;
  className?: string;
}> = ({ value, onChange, className = '' }) => {
  const t = useT();
  return (
    <div
      role="group"
      aria-label={t.calendar.views.label}
      className={`inline-flex gap-0.5 rounded-xl border border-line bg-white/[0.04] p-1 ${className}`}
    >
      {VIEWS.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange?.(v)}
          aria-pressed={value === v}
          className={`focus-ring touch-hit h-7 rounded-[9px] px-2.5 text-[13px] font-medium transition-colors ${
            value === v
              ? 'bg-grad text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          {t.calendar.views[v]}
        </button>
      ))}
    </div>
  );
};

// ==================== Month grid (mini in the rail, large in the Calendar modal) ====================

export interface MonthGridProps {
  year: number;
  /** 0-based */
  month: number;
  selectedDate: Date;
  /** Days with items get up to 3 dots (meeting / task / note) */
  monthAgenda?: WeekAgendaDay[];
  onDayClick?: (date: Date) => void;
  onDayDoubleClick?: (date: Date) => void;
  /** Clicking a day's dots (mouse shortcut, e.g. "open this day in Day view") */
  onDotsClick?: (date: Date) => void;
  size?: 'compact' | 'large';
}

export const MonthGrid: React.FC<MonthGridProps> = ({
  year,
  month,
  selectedDate,
  monthAgenda,
  onDayClick,
  onDayDoubleClick,
  onDotsClick,
  size = 'compact',
}) => {
  const { t, locale } = useLocale();
  const large = size === 'large';
  const byDay = new Map<string, AgendaData>();
  monthAgenda?.forEach((d) => byDay.set(formatLocalDate(d.date), d.agenda));

  const todayKey = formatLocalDate(new Date());
  const selectedKey = formatLocalDate(selectedDate);
  const first = new Date(year, month, 1);
  // The week's first day on/before the 1st: Sunday in Hebrew, Monday in English
  const start = addDays(first, -((first.getDay() - weekStartOf(locale) + 7) % 7));
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && d.getMonth() !== month) break; // 5 rows when the month fits
    cells.push(d);
  }

  return (
    <div
      role="group"
      aria-label={formatDate(first, locale, { month: 'long', year: 'numeric' })}
      className={`grid grid-cols-7 text-center ${large ? 'gap-1.5' : 'gap-0.5'}`}
    >
      {weekdayNames(locale, 'narrow').map((d, i) => (
        <span key={i} aria-hidden="true" className="py-1 text-[11px] font-semibold text-ink-faint">
          {d}
        </span>
      ))}
      {cells.map((d) => {
        const key = formatLocalDate(d);
        const out = d.getMonth() !== month;
        const isToday = key === todayKey;
        const isSelected = key === selectedKey;
        const dayAgenda = byDay.get(key);
        const types = (['meeting', 'task', 'note'] as const).filter(
          (type) => (dayAgenda?.[COLLECTION[type]].length ?? 0) > 0
        );
        const summary = dayAgenda
          ? [
              plural(dayAgenda.meetings.length, t.calendar.daySummary.meetings),
              plural(dayAgenda.tasks.length, t.calendar.daySummary.tasks),
              plural(dayAgenda.notes.length, t.calendar.daySummary.notes),
            ]
              .filter(Boolean)
              .join(', ')
          : '';

        return (
          <button
            key={key}
            type="button"
            onClick={() => onDayClick?.(d)}
            onDoubleClick={onDayDoubleClick ? () => onDayDoubleClick(d) : undefined}
            aria-label={`${formatDate(d, locale, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}${summary ? `, ${summary}` : ''}`}
            aria-pressed={isSelected}
            aria-current={isToday ? 'date' : undefined}
            className={`focus-ring relative max-w-full rounded-tm-sm text-[13px] tabular-nums transition-colors ${
              // Rail grid: 40px rows on phones (square cells made the month ~430px tall), square from md up
              large ? 'flex h-12 flex-col items-center pt-1.5 md:h-16 md:pt-2 md:text-sm' : 'h-10 md:h-auto md:aspect-square'
            } ${
              isSelected
                ? 'bg-grad font-bold text-white shadow-[0_6px_14px_-6px_rgba(150,42,234,0.9)]'
                : `hover:bg-white/[0.06] ${out ? 'text-ink-faint opacity-50' : 'text-ink'} ${
                    isToday ? 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]' : ''
                  }`
            }`}
          >
            {d.getDate()}
            {types.length > 0 && (
              <span
                aria-hidden="true"
                onClick={
                  onDotsClick
                    ? (e) => {
                        e.stopPropagation();
                        onDotsClick(d);
                      }
                    : undefined
                }
                className={`${DOTS} ${
                  large ? 'bottom-2 gap-1' : 'bottom-[5px] gap-[3px]'
                }`}
              >
                {types.map((type) => (
                  <span
                    key={type}
                    className={`rounded-full ${large ? 'h-1.5 w-1.5' : 'h-1 w-1'} ${
                      isSelected ? 'bg-white' : TYPE_BG[type]
                    }`}
                  />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

// ==================== Agenda list (rows with a type-colored bar) ====================

export interface AgendaListProps {
  days: AgendaDayInput[];
  showDayLabels?: boolean;
  /** Small "Meetings / Tasks / Notes" labels between the type groups */
  categoryLabels?: boolean;
  emptyText?: string;
  onMeetingClick?: (meeting: Meeting) => void;
  onTaskClick?: (task: Task) => void;
  onNoteClick?: (note: Note) => void;
  onMeetingReschedule?: (meetingId: string, newDate: string, meeting?: Meeting) => void;
}

const rowKey = (dayKey: string, type: EventType, id: string) => `${dayKey}:${type}:${id}`;

/** First upcoming item (gets the "feature" gradient): a meeting that hasn't ended yet, else an open task. Notes are never featured. */
function findFeatured(days: AgendaDayInput[]): string | null {
  const now = new Date();
  const todayKey = formatLocalDate(now);
  const nowTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  for (const day of days) {
    if (day.key < todayKey) continue;
    for (const m of day.agenda.meetings) {
      const t = m.endTime || m.startTime;
      if (day.key > todayKey || !t || t > nowTime) return rowKey(day.key, 'meeting', m._id);
    }
    for (const t of day.agenda.tasks) {
      if (t.status !== 'done') return rowKey(day.key, 'task', t._id);
    }
  }
  return null;
}

interface AgendaRowProps {
  type: EventType;
  title: string;
  sub: string;
  done?: boolean;
  recurring?: boolean;
  feature?: boolean;
  onOpen?: () => void;
  children?: React.ReactNode;
}

const AgendaRow: React.FC<AgendaRowProps> = ({ type, title, sub, done, recurring, feature, onOpen, children }) => {
  const t = useT();
  return (
  <li
    className={`group flex items-center gap-2.5 rounded-xl border py-2.5 ps-3 pe-2 transition-colors ${
      feature
        ? 'border-transparent bg-[linear-gradient(90deg,rgba(112,118,227,0.9),rgba(121,77,168,0.9))] rtl:bg-[linear-gradient(270deg,rgba(112,118,227,0.9),rgba(121,77,168,0.9))]'
        : 'border-line bg-white/[0.03] hover:bg-white/[0.06]'
    }`}
  >
    <span aria-hidden="true" className={`w-1 self-stretch rounded ${feature ? 'bg-white' : TYPE_BG[type]}`} />
    <button type="button" onClick={onOpen} className="focus-ring min-w-0 flex-1 rounded text-start">
      <span
        dir="auto"
        // Aligned with the page, not with the title's own direction (an English title in Hebrew stays on the right)
        className={`block truncate ltr:text-left rtl:text-right text-[13.5px] font-semibold ${
          done ? 'text-ink-faint line-through' : feature ? 'text-white' : 'text-ink'
        }`}
      >
        {title}
      </span>
      <span className={`flex items-center gap-1 text-xs ${feature ? 'text-white/75' : 'text-ink-faint'}`}>
        <span className="truncate">{sub}</span>
        {recurring && <Icon name="repeat" title={t.calendar.row.recurring} className="h-3 w-3" />}
      </span>
    </button>
    {children}
  </li>
  );
};

const CategoryLabel: React.FC<{ type: EventType; label: string }> = ({ type, label }) => (
  <li aria-hidden="true" className={`mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] rtl:tracking-normal ${TYPE_TEXT[type]}`}>
    {label}
  </li>
);

export const AgendaList: React.FC<AgendaListProps> = ({
  days,
  showDayLabels = false,
  categoryLabels = false,
  emptyText,
  onMeetingClick,
  onTaskClick,
  onNoteClick,
  onMeetingReschedule,
}) => {
  const t = useT();
  const filled = days.filter((d) => !isAgendaEmpty(d.agenda));
  if (filled.length === 0) {
    return <p className="px-0.5 py-1.5 text-[13px] text-ink-faint">{emptyText ?? t.calendar.row.empty}</p>;
  }
  const featured = findFeatured(filled);

  return (
    <div className="flex flex-col gap-3">
      {filled.map((day) => {
        const { meetings, tasks, notes } = day.agenda;
        return (
          <div key={day.key}>
            {showDayLabels && day.label && (
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] rtl:tracking-normal text-ink-faint">
                {day.label}
              </p>
            )}
            <ul className="flex flex-col gap-2">
              {categoryLabels && meetings.length > 0 && <CategoryLabel type="meeting" label={t.calendar.row.categories.meetings} />}
              {meetings.map((m) => {
                const feature = featured === rowKey(day.key, 'meeting', m._id);
                return (
                  <AgendaRow
                    key={m._id}
                    type="meeting"
                    title={m.title}
                    sub={t.calendar.row.meeting(meetingTime(m, t))}
                    recurring={!!(m.isRecurringBase || m.isRecurringInstance)}
                    feature={feature}
                    onOpen={() => onMeetingClick?.(m)}
                  >
                    {onMeetingReschedule && (
                      // Hover-revealed with a mouse at desktop width; always visible on touch / small screens / focus
                      <div className="hover-reveal flex shrink-0 items-center gap-0.5 transition-opacity">
                        {[1, 7].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => onMeetingReschedule(m._id, rescheduleDate(m, n), m)}
                            title={n === 1 ? t.calendar.row.moveDay : t.calendar.row.moveWeek}
                            aria-label={n === 1 ? t.calendar.row.moveDayLabel(m.title) : t.calendar.row.moveWeekLabel(m.title)}
                            className={`focus-ring touch-hit rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums transition-colors ${
                              feature
                                ? 'text-white/80 hover:bg-white/15 hover:text-white'
                                : 'text-purple-300 hover:bg-type-meeting/20 hover:text-purple-200'
                            }`}
                          >
                            {n === 1 ? t.calendar.row.plusDay : t.calendar.row.plusWeek}
                          </button>
                        ))}
                      </div>
                    )}
                  </AgendaRow>
                );
              })}
              {categoryLabels && tasks.length > 0 && <CategoryLabel type="task" label={t.calendar.row.categories.tasks} />}
              {tasks.map((task) => (
                <AgendaRow
                  key={task._id}
                  type="task"
                  title={task.task}
                  sub={taskSub(task, t)}
                  done={task.status === 'done'}
                  feature={featured === rowKey(day.key, 'task', task._id)}
                  onOpen={() => onTaskClick?.(task)}
                />
              ))}
              {categoryLabels && notes.length > 0 && <CategoryLabel type="note" label={t.calendar.row.categories.notes} />}
              {notes.map((n) => (
                <AgendaRow key={n._id} type="note" title={n.title} sub={t.calendar.row.note} onOpen={() => onNoteClick?.(n)} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

// Same rows as before (52px, bordered); the shared Skeleton gives the one status + the reduced-motion pulse
export const AgendaSkeleton: React.FC = () => {
  const t = useT();
  return (
    <Skeleton label={t.calendar.row.loading} className="flex flex-col gap-2">
      {[0, 1, 2].map((i) => (
        <span key={i} aria-hidden="true" className={`block h-[52px] rounded-xl border border-line bg-white/[0.03] ${PULSE}`} />
      ))}
    </Skeleton>
  );
};

// ==================== Quick add tiles ====================

const QA_TONE: Record<EventType, { tile: string; icon: string }> = {
  task: {
    tile: 'border-type-task/30 bg-type-task/15 hover:bg-type-task/25',
    icon: 'bg-type-task/30',
  },
  note: {
    tile: 'border-type-note/30 bg-type-note/15 hover:bg-type-note/25',
    icon: 'bg-type-note/30',
  },
  meeting: {
    tile: 'border-type-meeting/30 bg-type-meeting/15 hover:bg-type-meeting/25',
    icon: 'bg-type-meeting/30',
  },
};

export const QuickAddTiles: React.FC<{
  onAddTask?: () => void;
  onAddNote?: () => void;
  onAddMeeting?: () => void;
}> = ({ onAddTask, onAddNote, onAddMeeting }) => {
  const t = useT();
  const add = t.calendar.add;
  const tiles: { type: EventType; label: string; name: string; icon: IconName; onClick?: () => void }[] = [
    { type: 'task', label: add.task, name: add.addTask, icon: 'tasks', onClick: onAddTask },
    { type: 'note', label: add.note, name: add.addNote, icon: 'note', onClick: onAddNote },
    { type: 'meeting', label: add.meeting, name: add.addMeeting, icon: 'meeting', onClick: onAddMeeting },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map((tile) => (
        <button
          key={tile.type}
          type="button"
          onClick={tile.onClick}
          aria-label={tile.name}
          className={`focus-ring flex flex-col items-start gap-2.5 rounded-tm border p-3 text-start text-[13px] font-semibold transition-colors ${QA_TONE[tile.type].tile} ${TYPE_TEXT[tile.type]}`}
        >
          <span className={`grid h-[30px] w-[30px] place-items-center rounded-[9px] ${QA_TONE[tile.type].icon}`}>
            <Icon name={tile.icon} className="h-4 w-4" />
          </span>
          {tile.label}
        </button>
      ))}
    </div>
  );
};

// ==================== The rail: Calendar · Agenda · Quick add ====================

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
  /** Month view data (one entry per day) — also feeds the mini calendar's dots. Without it, Month falls back to the selected day. */
  monthAgenda?: WeekAgendaDay[];
  agendaLoading?: boolean;
  onMeetingClick?: (meeting: Meeting) => void;
  onTaskClick?: (task: Task) => void;
  onNoteClick?: (note: Note) => void;
  // Redesign rail contract (lead, 2026-11-29): the rail's mini month calendar selects dates,
  // loads dots for the displayed month, and meeting rows can be rescheduled.
  onDateSelect?: (date: Date) => void;
  /** Called with the month the mini calendar displays (0-based month) so its dots can load */
  onMonthChange?: (year: number, month: number) => void;
  onMeetingReschedule?: (meetingId: string, newDate: string, meeting?: Meeting) => void;
  className?: string;
}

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
  onDateSelect,
  onMonthChange,
  onMeetingReschedule,
  className = '',
}) => {
  const { t, locale } = useLocale();
  const ids = useId();
  const [view, setView] = useState({ year: selectedDate.getFullYear(), month: selectedDate.getMonth() });

  // A new selected day (here, in the Calendar modal, or via Today) brings the grid to its month —
  // adjusted during render when the day changes, not in an effect (no extra render)
  const selectedKey = formatLocalDate(selectedDate);
  const [viewForKey, setViewForKey] = useState(selectedKey);
  if (viewForKey !== selectedKey) {
    setViewForKey(selectedKey);
    setView({ year: selectedDate.getFullYear(), month: selectedDate.getMonth() });
  }

  // Load dots for whichever month the grid displays (arrows, a day in another month, a new selectedDate)
  useEffect(() => {
    onMonthChange?.(view.year, view.month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.year, view.month]);

  const shiftMonth = (delta: number) =>
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const days = agendaDays(agendaView, selectedDate, agenda, weekAgenda, monthAgenda);
  const total = days.reduce((sum, d) => sum + countItems(d.agenda), 0);
  const grouped = days.length > 1;
  const isToday = agendaView === 'day' && selectedKey === formatLocalDate(new Date());
  const monthLabel = formatDate(new Date(view.year, view.month, 1), locale, { month: 'long', year: 'numeric' });

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      {/* Calendar */}
      <section aria-label={t.calendar.calendar} className={PANEL}>
        <div className="mb-2.5 flex items-center justify-between">
          <b className="font-display text-base font-bold" aria-live="polite">
            {monthLabel}
          </b>
          <div className="flex gap-0.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label={t.calendar.prevMonth}
              className="focus-ring touch-hit grid h-[30px] w-[30px] place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <Icon name="chevron-left" className="h-[18px] w-[18px] rtl:-scale-x-100" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label={t.calendar.nextMonth}
              className="focus-ring touch-hit grid h-[30px] w-[30px] place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <Icon name="chevron-right" className="h-[18px] w-[18px] rtl:-scale-x-100" />
            </button>
          </div>
        </div>

        <MonthGrid
          year={view.year}
          month={view.month}
          selectedDate={selectedDate}
          monthAgenda={monthAgenda}
          onDayClick={onDateSelect}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <ViewSegmented value={agendaView} onChange={onAgendaViewChange} />
          <button
            type="button"
            onClick={onOpenCalendarModal}
            className="focus-ring touch-hit inline-flex items-center gap-1 whitespace-nowrap rounded text-[13px] font-medium text-tone-blue hover:underline"
          >
            {t.calendar.openCalendar}
            <Icon name="chevron-right" className="h-3.5 w-3.5 rtl:-scale-x-100" />
          </button>
        </div>
      </section>

      {/* Agenda */}
      <section aria-labelledby={`${ids}-agenda`} className={PANEL}>
        <div className="mb-3 flex items-center justify-between gap-2.5">
          <h2 id={`${ids}-agenda`} className={PANEL_TITLE}>
            <Icon name="today" className="h-[15px] w-[15px]" />
            {t.calendar.agenda}
          </h2>
          {!agendaLoading && (
            <span className={PILL}>{t.calendar.items(total)}</span>
          )}
        </div>
        <p className="mb-2.5 flex items-center gap-2 font-display text-base font-bold">
          {agendaHeading(agendaView, selectedDate, weekAgenda, monthAgenda, locale, t)}
          {isToday && (
            <span className="inline-flex h-5 items-center rounded-full border border-tone-pink/30 bg-tone-pink/10 px-2 font-body text-xs font-semibold text-pink-300">
              {t.calendar.today}
            </span>
          )}
        </p>
        {agendaLoading ? (
          <AgendaSkeleton />
        ) : (
          <div className={grouped ? 'pro-scrollbar -me-1 max-h-[26rem] overflow-y-auto pe-1' : ''}>
            <AgendaList
              days={days}
              showDayLabels={grouped}
              onMeetingClick={onMeetingClick}
              onTaskClick={onTaskClick}
              onNoteClick={onNoteClick}
              onMeetingReschedule={onMeetingReschedule}
            />
          </div>
        )}
      </section>

      {/* Quick add */}
      <section aria-labelledby={`${ids}-quick`} className={PANEL}>
        <div className="mb-3 flex items-center justify-between gap-2.5">
          <h2 id={`${ids}-quick`} className={PANEL_TITLE}>
            {t.calendar.quickAdd}
          </h2>
        </div>
        <QuickAddTiles onAddTask={onAddTask} onAddNote={onAddNote} onAddMeeting={onAddMeeting} />
      </section>
    </div>
  );
};

export default CalendarSidebar;
