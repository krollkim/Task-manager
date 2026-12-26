'use client';

import React, { useState, useEffect, useRef, useId } from 'react';
import gsap from 'gsap';
import { AgendaData, AgendaView, WeekAgendaDay, Meeting, Task, Note } from '@/types/types';
import { viewTransition } from '@/lib/animations';
import { formatLocalDate, parseLocalDate } from '@/utils/date';
import { Icon } from '@/components/ui/Icon';
import { AgendaList, AgendaSkeleton, MonthGrid, QuickAddTiles, ViewSegmented } from '@/components/modals/CalendarSidebar';
import { agendaDays, agendaHeading } from '@/components/modals/calendarAgenda';
import { useLocale } from '@/i18n/LocaleContext';
import { formatDate } from '@/utils/format';

// Full calendar (rendered inside CalendarModal). Same building blocks as the rail
// (CalendarSidebar) so both read the same: type-colored dots and bars, feature row, tiles.

interface CalendarWidgetProps {
  selectedDate?: Date;
  onDateSelect?: (date: Date) => void;
  className?: string;
  agenda?: AgendaData;
  agendaLoading?: boolean;
  /** Kept for compatibility; emptiness is derived from the data shown */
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

const PANEL = 'rounded-tm-lg border border-line bg-surface p-4';
const PANEL_TITLE =
  'flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] rtl:tracking-normal text-ink-muted';
const ICON_BTN =
  'focus-ring touch-hit grid h-[30px] w-[30px] place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink';

const CalendarWidget: React.FC<CalendarWidgetProps> = ({
  selectedDate = new Date(),
  onDateSelect,
  className = '',
  agenda,
  agendaLoading,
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
  onSelect,
}) => {
  const { t, locale } = useLocale();
  const words = t.calendar;
  const ids = useId();
  const agendaRef = useRef<HTMLDivElement>(null);
  const [dateInputOpen, setDateInputOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(selectedDate.getMonth());
  const [currentYear, setCurrentYear] = useState(selectedDate.getFullYear());
  const selectedKey = formatLocalDate(selectedDate);

  // The grid follows the selected day (Prev/Next, Today, typed date, a day in another month) —
  // adjusted during render when the day changes, not in an effect (no extra render)
  const [gridForKey, setGridForKey] = useState(selectedKey);
  if (gridForKey !== selectedKey) {
    setGridForKey(selectedKey);
    setCurrentMonth(selectedDate.getMonth());
    setCurrentYear(selectedDate.getFullYear());
  }

  // Load event dots for whichever month the grid displays (prev/next arrows, Today, or a new selectedDate)
  useEffect(() => {
    onMonthChange?.(currentYear, currentMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentYear, currentMonth]);

  // The rail's mini calendar shares the same month data. When this calendar goes away (modal closed),
  // hand the month back: the newly selected day's month, or — if no day was picked — the month that
  // was loaded when it opened, so the rail's dots match the month it displays again.
  const session = useRef({ selectedKey, month: monthAgenda[0]?.date ?? null });
  const latestSelected = useRef(selectedDate);
  // Once the selection changes during the session the rail re-centres on the selected day's month
  // (even if the user later picks the original day again) — so hand back that month, not the old one.
  const selectionChanged = useRef(false);
  // Recorded after every commit (refs aren't touched during render); the unmount cleanup below reads them
  useEffect(() => {
    latestSelected.current = selectedDate;
    if (selectedKey !== session.current.selectedKey) selectionChanged.current = true;
  });
  useEffect(
    () => () => {
      const sel = latestSelected.current;
      const d = selectionChanged.current ? sel : (session.current.month ?? sel);
      if (d) onMonthChange?.(d.getFullYear(), d.getMonth());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Animate agenda content area when date or view changes
  useEffect(() => {
    const el = agendaRef.current;
    if (el) viewTransition(el);
    return () => {
      gsap.killTweensOf(el);
    };
  }, [selectedKey, agendaView]);

  const shiftGridMonth = (delta: number) => {
    const d = new Date(currentYear, currentMonth + delta, 1);
    setCurrentMonth(d.getMonth());
    setCurrentYear(d.getFullYear());
  };

  const openDay = (date: Date) => {
    onDateSelect?.(date);
    onAgendaViewChange?.('day');
  };

  // Prev / Next move the agenda range: ±1 day, ±7 days or ±1 month
  const step = (direction: 1 | -1) => {
    const d = new Date(selectedDate);
    if (agendaView === 'month') d.setMonth(d.getMonth() + direction);
    else d.setDate(d.getDate() + direction * (agendaView === 'week' ? 7 : 1));
    onDateSelect?.(d);
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    onDateSelect?.(today);
  };

  const handleOK = () => {
    onDateSelect?.(selectedDate);
    onSelect?.();
  };

  const unit = agendaView === 'month' ? 'month' : agendaView === 'week' ? 'week' : 'day';
  const monthLabel = formatDate(new Date(currentYear, currentMonth, 1), locale, { month: 'long', year: 'numeric' });

  // Month view previews the selected day (the big grid already shows the month);
  // Day / Week show their range like the rail.
  const monthPreview = agendaView === 'month';
  const previewDay = monthAgenda.find((d) => formatLocalDate(d.date) === selectedKey);
  const days = monthPreview
    ? [{ key: selectedKey, agenda: previewDay?.agenda ?? { meetings: [], tasks: [], notes: [] } }]
    : agendaDays(agendaView, selectedDate, agenda, weekAgenda, monthAgenda);
  const total = days.reduce((n, d) => n + d.agenda.meetings.length + d.agenda.tasks.length + d.agenda.notes.length, 0);
  const heading = monthPreview
    ? formatDate(selectedDate, locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    : agendaHeading(agendaView, selectedDate, weekAgenda, monthAgenda, locale, t);

  return (
    <div className={`grid items-start gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] ${className}`}>
      {/* Month grid */}
      <section aria-label={words.month} className={PANEL}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <b className="font-display text-lg font-bold" aria-live="polite">
            {monthLabel}
          </b>
          <div className="flex items-center gap-0.5">
            {/* Pencil = type a date directly instead of browsing the grid */}
            <button
              type="button"
              onClick={() => setDateInputOpen((open) => !open)}
              aria-expanded={dateInputOpen}
              aria-label={words.typeDate}
              title={words.typeDate}
              className={ICON_BTN}
            >
              <Icon name="pencil" className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => shiftGridMonth(-1)} aria-label={words.prevMonth} className={ICON_BTN}>
              <Icon name="chevron-left" className="h-[18px] w-[18px] rtl:-scale-x-100" />
            </button>
            <button type="button" onClick={() => shiftGridMonth(1)} aria-label={words.nextMonth} className={ICON_BTN}>
              <Icon name="chevron-right" className="h-[18px] w-[18px] rtl:-scale-x-100" />
            </button>
          </div>
        </div>

        {dateInputOpen && (
          <div className="mb-3">
            <label htmlFor={`${ids}-goto`} className="mb-1.5 block text-xs font-medium text-ink-muted">
              {words.goToDate}
            </label>
            <input
              id={`${ids}-goto`}
              type="date"
              value={selectedKey}
              onChange={(e) => {
                // Ignore partial years while typing (e.g. "0002-…"); new Date(y<100) would map to 19xx
                const value = e.target.value;
                if (value && Number(value.slice(0, 4)) >= 1970) onDateSelect?.(parseLocalDate(value));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape' || e.key === 'Enter') setDateInputOpen(false);
              }}
              autoFocus
              className="h-[42px] w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none [color-scheme:dark] focus:border-tone-primary"
            />
          </div>
        )}

        <MonthGrid
          size="large"
          year={currentYear}
          month={currentMonth}
          selectedDate={selectedDate}
          monthAgenda={monthAgenda}
          onDayClick={(d) => onDateSelect?.(d)}
          onDayDoubleClick={openDay}
          onDotsClick={openDay}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <ViewSegmented value={agendaView} onChange={onAgendaViewChange} />
          <button
            type="button"
            onClick={handleOK}
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm bg-grad px-4 font-semibold text-white"
          >
            <Icon name="check" className="h-4 w-4" />
            {words.select}
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-faint">{words.doubleClickHint}</p>
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        {/* Agenda */}
        <section aria-labelledby={`${ids}-agenda`} className={PANEL}>
          <div className="mb-3 flex items-center justify-between gap-2.5">
            <h2 id={`${ids}-agenda`} className={PANEL_TITLE}>
              <Icon name="today" className="h-[15px] w-[15px]" />
              {words.agenda}
            </h2>
            {!agendaLoading && (
              <span className="inline-flex h-6 items-center whitespace-nowrap rounded-full border border-line bg-white/[0.04] px-[9px] text-xs font-medium tabular-nums text-ink-muted">
                {words.items(total)}
              </span>
            )}
          </div>

          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="min-w-0 font-display text-base font-bold">{heading}</p>
            <div className="flex shrink-0 items-center gap-0.5">
              <button type="button" onClick={() => step(-1)} aria-label={words.prev[unit]} className={ICON_BTN}>
                <Icon name="chevron-left" className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="focus-ring touch-hit h-[30px] rounded-full border border-line px-3 text-[13px] font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                {words.today}
              </button>
              <button type="button" onClick={() => step(1)} aria-label={words.next[unit]} className={ICON_BTN}>
                <Icon name="chevron-right" className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </button>
            </div>
          </div>

          <div ref={agendaRef} className="pro-scrollbar -me-1 max-h-[22rem] overflow-y-auto pe-1">
            {agendaLoading ? (
              <AgendaSkeleton />
            ) : (
              <AgendaList
                days={days}
                showDayLabels={agendaView === 'week'}
                categoryLabels={agendaView !== 'week'}
                onMeetingClick={onMeetingClick}
                onTaskClick={onTaskClick}
                onNoteClick={onNoteClick}
                onMeetingReschedule={onMeetingReschedule}
              />
            )}
          </div>
        </section>

        {/* Quick add */}
        <section aria-labelledby={`${ids}-quick`} className={PANEL}>
          <h2 id={`${ids}-quick`} className={`${PANEL_TITLE} mb-3`}>
            {words.quickAdd}
          </h2>
          <QuickAddTiles onAddTask={onAddTask} onAddNote={onAddNote} onAddMeeting={onAddMeeting} />
        </section>
      </div>
    </div>
  );
};

export default CalendarWidget;
