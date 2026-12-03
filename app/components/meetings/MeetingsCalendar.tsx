'use client';

import React, { useId, useMemo } from 'react';
import type { Meeting, WeekAgendaDay } from '@/types/types';
import { MonthGrid } from '@/components/modals/CalendarSidebar';
import { Icon } from '@/components/ui/Icon';
import { useMediaQuery } from '@/hooks/useBrowser';
import { formatLocalDate, parseLocalDate } from '@/utils/date';
import MeetingRow from './MeetingRow';
import { MeetingRowsSkeleton } from './MeetingsStates';
import { dayDate, dayLabel, longDayLabel, pluralMeetings, sortMeetings, type MeetingsByDay } from './meetingDays';

interface MeetingsCalendarProps {
  byDay: MeetingsByDay;
  /** The selected day; the grid shows its month */
  selectedKey: string;
  todayKey: string;
  now: Date;
  /** The displayed month hasn't loaded yet */
  loading: boolean;
  onSelectDay: (dayKey: string) => void;
  /** ‹ › — one month back / forward */
  onShiftMonth: (delta: number) => void;
  onToday: () => void;
  busyId: string | null;
  onOpen: (meeting: Meeting) => void;
  onReschedule: (meeting: Meeting, newDate: string) => void;
  onDelete: (meeting: Meeting) => void;
  onNew: (dayKey: string) => void;
}

const PANEL = 'rounded-tm-lg border border-line bg-surface p-4 md:p-5';
const ICON_BTN =
  'focus-ring touch-hit grid h-9 w-9 place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink';
const EMPTY_LISTS = { tasks: [], notes: [] };

/**
 * The Calendar view: the month grid shared with the dashboard rail (MonthGrid — meetings only, so every
 * marker is a meeting dot) and the selected day's meetings beside it (desktop) or below it (phone, tablet).
 */
export default function MeetingsCalendar({
  byDay,
  selectedKey,
  todayKey,
  now,
  loading,
  onSelectDay,
  onShiftMonth,
  onToday,
  busyId,
  onOpen,
  onReschedule,
  onDelete,
  onNew,
}: MeetingsCalendarProps) {
  const dayHeadingId = useId();
  // Beside the grid (≥1280px) the panel is narrow → one-column rows; stacked below it, the rows get a time column
  const besideGrid = useMediaQuery('(min-width: 1280px)');
  const selectedDate = parseLocalDate(selectedKey);
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  const monthLabel = selectedDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // MonthGrid reads the dashboard's agenda shape; only meetings here, so its markers and labels say "meeting"
  const monthAgenda = useMemo<WeekAgendaDay[]>(
    () =>
      Object.entries(byDay).map(([key, meetings]) => ({
        date: parseLocalDate(key),
        label: key,
        agenda: { meetings, ...EMPTY_LISTS },
      })),
    [byDay]
  );

  const meetings = sortMeetings(byDay[selectedKey] ?? []);
  const label = dayLabel(selectedKey, todayKey);
  const date = dayDate(selectedKey, todayKey);
  const viewingThisMonth = selectedKey.slice(0, 7) === todayKey.slice(0, 7);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
      <section aria-label="Month" className={PANEL}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ink md:text-xl" aria-live="polite">
            {monthLabel}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToday}
              disabled={selectedKey === todayKey}
              className="focus-ring touch-hit mr-1 h-9 rounded-tm-sm border border-line px-3 text-sm font-medium text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-default disabled:opacity-50"
            >
              Today
            </button>
            <button type="button" onClick={() => onShiftMonth(-1)} aria-label="Previous month" className={ICON_BTN}>
              <Icon name="chevron-left" className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => onShiftMonth(1)} aria-label="Next month" className={ICON_BTN}>
              <Icon name="chevron-right" className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div aria-busy={loading}>
          <MonthGrid
            year={year}
            month={month}
            selectedDate={selectedDate}
            monthAgenda={monthAgenda}
            onDayClick={(day) => onSelectDay(formatLocalDate(day))}
            size="large"
          />
        </div>
        {!viewingThisMonth && (
          <p className="mt-3 text-xs text-ink-faint">Showing {monthLabel}. “Today” jumps back.</p>
        )}
      </section>

      <section aria-labelledby={dayHeadingId} className={PANEL}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={dayHeadingId}
              aria-label={date ? `${label}, ${longDayLabel(selectedKey)}` : longDayLabel(selectedKey)}
              className={`font-display text-lg font-bold ${selectedKey === todayKey ? 'text-pink-300' : 'text-ink'}`}
            >
              {label}
            </h2>
            <p className="text-[13px] text-ink-muted" aria-live="polite">
              {[date, loading ? null : meetings.length === 0 ? 'No meetings' : pluralMeetings(meetings.length)]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNew(selectedKey)}
            aria-label={`New meeting on ${longDayLabel(selectedKey)}`}
            className="focus-ring touch-hit inline-flex h-9 shrink-0 items-center gap-1.5 rounded-tm-sm border border-type-meeting/30 bg-type-meeting/15 px-3 text-sm font-semibold text-purple-300 transition-colors hover:bg-type-meeting/25"
          >
            <Icon name="plus" className="h-4 w-4" />
            Add
          </button>
        </div>

        {loading ? (
          <MeetingRowsSkeleton />
        ) : meetings.length === 0 ? (
          <p className="rounded-tm border border-dashed border-line px-3 py-6 text-center text-sm text-ink-faint">
            Nothing scheduled{selectedKey === todayKey ? ' today' : ' on this day'}.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {meetings.map((meeting) => (
              <MeetingRow
                key={meeting._id}
                meeting={meeting}
                dayKey={selectedKey}
                now={now}
                compact={besideGrid}
                busy={busyId === meeting._id}
                onOpen={onOpen}
                onReschedule={onReschedule}
                onDelete={onDelete}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
