'use client';

import React, { useEffect, useId, useState } from 'react';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';
import { Icon, IconName } from '@/components/ui/Icon';
import { addDays, formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';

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

const PANEL = 'rounded-tm-lg border border-line bg-surface p-4';
const PANEL_TITLE =
  'flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted';
const PILL =
  'inline-flex h-6 items-center whitespace-nowrap rounded-full border border-line bg-white/[0.04] px-[9px] text-xs font-medium tabular-nums text-ink-muted';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const EMPTY_AGENDA: AgendaData = { meetings: [], tasks: [], notes: [] };

const PRIORITY_LABEL: Record<NonNullable<Task['priority']>, string> = {
  urgent: 'Urgent',
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
};

const pad = (n: number) => String(n).padStart(2, '0');
const isAgendaEmpty = (a?: AgendaData) =>
  !a || (a.meetings.length === 0 && a.tasks.length === 0 && a.notes.length === 0);
const countItems = (a?: AgendaData) => (a ? a.meetings.length + a.tasks.length + a.notes.length : 0);
const plural = (n: number, word: string) => (n > 0 ? `${n} ${word}${n === 1 ? '' : 's'}` : '');

const meetingTime = (m: Meeting) =>
  m.startTime && m.endTime ? `${m.startTime}–${m.endTime}` : m.startTime || (m.endTime ? `Until ${m.endTime}` : 'All day');

const taskSub = (t: Task) =>
  [
    'Task',
    t.priority ? PRIORITY_LABEL[t.priority] : '',
    t.status === 'done' ? 'Done' : t.status === 'in-progress' ? 'In progress' : '',
  ]
    .filter(Boolean)
    .join(' · ');

// +1d / +7d move the meeting relative to its own date, not today
const rescheduleDate = (meeting: Meeting, days: number) =>
  formatLocalDate(addDays(parseLocalDate(toDateKey(meeting.date)), days));

// ==================== Day / Week / Month segmented control ====================

const VIEWS: { value: AgendaView; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export const ViewSegmented: React.FC<{
  value: AgendaView;
  onChange?: (view: AgendaView) => void;
  className?: string;
}> = ({ value, onChange, className = '' }) => (
  <div
    role="group"
    aria-label="Calendar range"
    className={`inline-flex gap-0.5 rounded-xl border border-line bg-white/[0.04] p-1 ${className}`}
  >
    {VIEWS.map((v) => (
      <button
        key={v.value}
        type="button"
        onClick={() => onChange?.(v.value)}
        aria-pressed={value === v.value}
        className={`focus-ring touch-hit h-7 rounded-[9px] px-2.5 text-[13px] font-medium transition-colors ${
          value === v.value
            ? 'bg-grad text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]'
            : 'text-ink-muted hover:text-ink'
        }`}
      >
        {v.label}
      </button>
    ))}
  </div>
);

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
  const large = size === 'large';
  const byDay = new Map<string, AgendaData>();
  monthAgenda?.forEach((d) => byDay.set(formatLocalDate(d.date), d.agenda));

  const todayKey = formatLocalDate(new Date());
  const selectedKey = formatLocalDate(selectedDate);
  const first = new Date(year, month, 1);
  const start = addDays(first, -first.getDay()); // Sunday on/before the 1st
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i >= 35 && d.getMonth() !== month) break; // 5 rows when the month fits
    cells.push(d);
  }

  return (
    <div
      role="group"
      aria-label={first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
      className={`grid grid-cols-7 text-center ${large ? 'gap-1.5' : 'gap-0.5'}`}
    >
      {DOW.map((d, i) => (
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
          (t) => (dayAgenda?.[COLLECTION[t]].length ?? 0) > 0
        );
        const summary = dayAgenda
          ? [
              plural(dayAgenda.meetings.length, 'meeting'),
              plural(dayAgenda.tasks.length, 'task'),
              plural(dayAgenda.notes.length, 'note'),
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
            aria-label={`${d.toLocaleDateString('en-US', {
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
                className={`absolute left-1/2 flex -translate-x-1/2 ${
                  large ? 'bottom-2 gap-1' : 'bottom-[5px] gap-[3px]'
                }`}
              >
                {types.map((t) => (
                  <span
                    key={t}
                    className={`rounded-full ${large ? 'h-1.5 w-1.5' : 'h-1 w-1'} ${
                      isSelected ? 'bg-white' : TYPE_BG[t]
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

export interface AgendaDayInput {
  /** Local YYYY-MM-DD */
  key: string;
  /** Shown above the day's rows when `showDayLabels` (Week / Month) */
  label?: string;
  agenda: AgendaData;
}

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

const AgendaRow: React.FC<AgendaRowProps> = ({ type, title, sub, done, recurring, feature, onOpen, children }) => (
  <li
    className={`group flex items-center gap-2.5 rounded-xl border py-2.5 pl-3 pr-2 transition-colors ${
      feature
        ? 'border-transparent bg-[linear-gradient(90deg,rgba(112,118,227,0.9),rgba(121,77,168,0.9))]'
        : 'border-line bg-white/[0.03] hover:bg-white/[0.06]'
    }`}
  >
    <span aria-hidden="true" className={`w-1 self-stretch rounded ${feature ? 'bg-white' : TYPE_BG[type]}`} />
    <button type="button" onClick={onOpen} className="focus-ring min-w-0 flex-1 rounded text-left">
      <span
        className={`block truncate text-[13.5px] font-semibold ${
          done ? 'text-ink-faint line-through' : feature ? 'text-white' : 'text-ink'
        }`}
      >
        {title}
      </span>
      <span className={`flex items-center gap-1 text-xs ${feature ? 'text-white/75' : 'text-ink-faint'}`}>
        <span className="truncate">{sub}</span>
        {recurring && <Icon name="repeat" title="Recurring" className="h-3 w-3" />}
      </span>
    </button>
    {children}
  </li>
);

const CategoryLabel: React.FC<{ type: EventType; label: string }> = ({ type, label }) => (
  <li aria-hidden="true" className={`mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] ${TYPE_TEXT[type]}`}>
    {label}
  </li>
);

export const AgendaList: React.FC<AgendaListProps> = ({
  days,
  showDayLabels = false,
  categoryLabels = false,
  emptyText = 'Nothing scheduled. Enjoy the free time.',
  onMeetingClick,
  onTaskClick,
  onNoteClick,
  onMeetingReschedule,
}) => {
  const filled = days.filter((d) => !isAgendaEmpty(d.agenda));
  if (filled.length === 0) {
    return <p className="px-0.5 py-1.5 text-[13px] text-ink-faint">{emptyText}</p>;
  }
  const featured = findFeatured(filled);

  return (
    <div className="flex flex-col gap-3">
      {filled.map((day) => {
        const { meetings, tasks, notes } = day.agenda;
        return (
          <div key={day.key}>
            {showDayLabels && day.label && (
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
                {day.label}
              </p>
            )}
            <ul className="flex flex-col gap-2">
              {categoryLabels && meetings.length > 0 && <CategoryLabel type="meeting" label="Meetings" />}
              {meetings.map((m) => {
                const feature = featured === rowKey(day.key, 'meeting', m._id);
                return (
                  <AgendaRow
                    key={m._id}
                    type="meeting"
                    title={m.title}
                    sub={`Meeting · ${meetingTime(m)}`}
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
                            title={n === 1 ? 'Move 1 day later' : 'Move 1 week later'}
                            aria-label={`Move ${m.title} ${n === 1 ? '1 day' : '1 week'} later`}
                            className={`focus-ring touch-hit rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums transition-colors ${
                              feature
                                ? 'text-white/80 hover:bg-white/15 hover:text-white'
                                : 'text-purple-300 hover:bg-type-meeting/20 hover:text-purple-200'
                            }`}
                          >
                            +{n}d
                          </button>
                        ))}
                      </div>
                    )}
                  </AgendaRow>
                );
              })}
              {categoryLabels && tasks.length > 0 && <CategoryLabel type="task" label="Tasks" />}
              {tasks.map((t) => (
                <AgendaRow
                  key={t._id}
                  type="task"
                  title={t.task}
                  sub={taskSub(t)}
                  done={t.status === 'done'}
                  feature={featured === rowKey(day.key, 'task', t._id)}
                  onOpen={() => onTaskClick?.(t)}
                />
              ))}
              {categoryLabels && notes.length > 0 && <CategoryLabel type="note" label="Notes" />}
              {notes.map((n) => (
                <AgendaRow key={n._id} type="note" title={n.title} sub="Note" onOpen={() => onNoteClick?.(n)} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

export const AgendaSkeleton: React.FC = () => (
  <div aria-busy="true" className="flex flex-col gap-2">
    <span className="sr-only" role="status">Loading agenda…</span>
    {[0, 1, 2].map((i) => (
      <div key={i} className="h-[52px] animate-pulse rounded-xl border border-line bg-white/[0.03]" />
    ))}
  </div>
);

const shortDate = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** "Sun, Nov 29, 2026" (Day) · "Nov 23 – Nov 29, 2026" (Week) · "November 2026" (Month) */
export const agendaHeading = (
  view: AgendaView,
  selectedDate: Date,
  weekAgenda?: WeekAgendaDay[],
  monthAgenda?: WeekAgendaDay[]
) => {
  if (view === 'week' && weekAgenda && weekAgenda.length > 0) {
    const last = weekAgenda[weekAgenda.length - 1].date;
    return `${shortDate(weekAgenda[0].date)} – ${shortDate(last)}, ${last.getFullYear()}`;
  }
  if (view === 'month') {
    const first = monthAgenda?.[0]?.date ?? selectedDate;
    return first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }
  return selectedDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/** Day → the selected day; Week / Month → their days (falls back to the selected day without data) */
export const agendaDays = (
  view: AgendaView,
  selectedDate: Date,
  agenda?: AgendaData,
  weekAgenda?: WeekAgendaDay[],
  monthAgenda?: WeekAgendaDay[]
): AgendaDayInput[] => {
  const grouped = view === 'week' ? weekAgenda : view === 'month' ? monthAgenda : undefined;
  if (grouped) {
    return grouped.map((d) => ({ key: formatLocalDate(d.date), label: d.label, agenda: d.agenda }));
  }
  return [{ key: formatLocalDate(selectedDate), agenda: agenda ?? EMPTY_AGENDA }];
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
  const tiles: { type: EventType; label: string; icon: IconName; onClick?: () => void }[] = [
    { type: 'task', label: 'Task', icon: 'tasks', onClick: onAddTask },
    { type: 'note', label: 'Note', icon: 'note', onClick: onAddNote },
    { type: 'meeting', label: 'Meeting', icon: 'meeting', onClick: onAddMeeting },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map((t) => (
        <button
          key={t.type}
          type="button"
          onClick={t.onClick}
          aria-label={`Add ${t.label.toLowerCase()}`}
          className={`focus-ring flex flex-col items-start gap-2.5 rounded-tm border p-3 text-left text-[13px] font-semibold transition-colors ${QA_TONE[t.type].tile} ${TYPE_TEXT[t.type]}`}
        >
          <span className={`grid h-[30px] w-[30px] place-items-center rounded-[9px] ${QA_TONE[t.type].icon}`}>
            <Icon name={t.icon} className="h-4 w-4" />
          </span>
          {t.label}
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
  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      {/* Calendar */}
      <section aria-label="Calendar" className={PANEL}>
        <div className="mb-2.5 flex items-center justify-between">
          <b className="font-display text-base font-bold" aria-live="polite">
            {monthLabel}
          </b>
          <div className="flex gap-0.5">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="focus-ring touch-hit grid h-[30px] w-[30px] place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <Icon name="chevron-left" className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="focus-ring touch-hit grid h-[30px] w-[30px] place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
            >
              <Icon name="chevron-right" className="h-[18px] w-[18px]" />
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
            Open calendar
            <Icon name="chevron-right" className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Agenda */}
      <section aria-labelledby={`${ids}-agenda`} className={PANEL}>
        <div className="mb-3 flex items-center justify-between gap-2.5">
          <h2 id={`${ids}-agenda`} className={PANEL_TITLE}>
            <Icon name="today" className="h-[15px] w-[15px]" />
            Agenda
          </h2>
          {!agendaLoading && (
            <span className={PILL}>
              {total} {total === 1 ? 'item' : 'items'}
            </span>
          )}
        </div>
        <p className="mb-2.5 flex items-center gap-2 font-display text-base font-bold">
          {agendaHeading(agendaView, selectedDate, weekAgenda, monthAgenda)}
          {isToday && (
            <span className="inline-flex h-5 items-center rounded-full border border-tone-pink/30 bg-tone-pink/10 px-2 font-body text-xs font-semibold text-pink-300">
              Today
            </span>
          )}
        </p>
        {agendaLoading ? (
          <AgendaSkeleton />
        ) : (
          <div className={grouped ? 'pro-scrollbar -mr-1 max-h-[26rem] overflow-y-auto pr-1' : ''}>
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
            Quick add
          </h2>
        </div>
        <QuickAddTiles onAddTask={onAddTask} onAddNote={onAddNote} onAddMeeting={onAddMeeting} />
      </section>
    </div>
  );
};

export default CalendarSidebar;
