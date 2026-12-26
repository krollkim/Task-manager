'use client';

import React, { useId } from 'react';
import type { Meeting } from '@/types/types';
import { useLocale } from '@/i18n/LocaleContext';
import MeetingRow from './MeetingRow';
import { MeetingsEmpty } from './MeetingsStates';
import {
  RANGE_DAYS,
  countMeetings,
  dayDate,
  dayLabel,
  groupMeetingsByDay,
  longDayLabel,
  pastRange,
  upcomingRange,
  type MeetingsByDay,
} from './meetingDays';

export type ListRange = 'next' | 'past';

interface UpcomingListProps {
  byDay: MeetingsByDay;
  todayKey: string;
  now: Date;
  range: ListRange;
  onRangeChange: (range: ListRange) => void;
  busyId: string | null;
  onOpen: (meeting: Meeting) => void;
  onReschedule: (meeting: Meeting, newDate: string) => void;
  onDelete: (meeting: Meeting) => void;
  /** The empty state's "New meeting" */
  newMeetingButton: React.ReactNode;
}

const SEG = 'inline-flex gap-0.5 rounded-xl border border-line bg-white/[0.04] p-1';
const segButton = (pressed: boolean) =>
  `focus-ring touch-hit inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-sm font-medium transition-colors ${
    pressed ? 'bg-white/[0.1] text-ink' : 'text-ink-muted hover:text-ink'
  }`;

function DayGroup({
  dayKey,
  todayKey,
  meetings,
  children,
}: {
  dayKey: string;
  todayKey: string;
  meetings: Meeting[];
  children: React.ReactNode;
}) {
  const headingId = useId();
  const { t, locale } = useLocale();
  const label = dayLabel(dayKey, todayKey, t, locale);
  const date = dayDate(dayKey, todayKey, t, locale);
  const longLabel = longDayLabel(dayKey, locale);
  const isToday = dayKey === todayKey;
  return (
    // Phone: the day's name above its meetings. From 768px: a 160px day column beside them (an agenda layout)
    <section aria-labelledby={headingId} className="md:grid md:grid-cols-[160px_minmax(0,1fr)] md:gap-6">
      <div className="mb-2 flex items-baseline justify-between gap-3 md:mb-0 md:block md:pt-2">
        <div className="flex min-w-0 items-baseline gap-2 md:block">
          <h2
            id={headingId}
            // The full date for screen readers ("Today" alone doesn't say which day it is)
            aria-label={date ? `${label}, ${longLabel}` : longLabel}
            className={`font-display text-base font-bold md:text-lg ${isToday ? 'text-pink-300' : 'text-ink'}`}
          >
            {label}
          </h2>
          {date && <p className="text-[13px] text-ink-muted">{date}</p>}
        </div>
        <p className="shrink-0 text-xs text-ink-faint md:mt-1">{t.meetings.meetingCount(meetings.length)}</p>
      </div>
      <ul className="flex min-w-0 flex-col gap-2">{children}</ul>
    </section>
  );
}

/** The Upcoming view: the next 30 days of meetings grouped by day, or the past 30 days (newest first) */
export default function UpcomingList({
  byDay,
  todayKey,
  now,
  range,
  onRangeChange,
  busyId,
  onOpen,
  onReschedule,
  onDelete,
  newMeetingButton,
}: UpcomingListProps) {
  const { t } = useLocale();
  const next = groupMeetingsByDay(byDay, upcomingRange(todayKey), 'asc');
  const past = groupMeetingsByDay(byDay, pastRange(todayKey), 'desc');
  const groups = range === 'next' ? next : past;
  const total = countMeetings(groups);
  const summary =
    total === 0
      ? ''
      : range === 'next'
      ? t.meetings.list.summaryNext(total, RANGE_DAYS)
      : t.meetings.list.summaryPast(total, RANGE_DAYS);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className={SEG} role="group" aria-label={t.meetings.list.which}>
          <button
            type="button"
            onClick={() => onRangeChange('next')}
            aria-pressed={range === 'next'}
            className={segButton(range === 'next')}
          >
            {t.meetings.list.next(RANGE_DAYS)}
            <span className="text-xs tabular-nums text-ink-faint">{countMeetings(next)}</span>
          </button>
          <button
            type="button"
            onClick={() => onRangeChange('past')}
            aria-pressed={range === 'past'}
            className={segButton(range === 'past')}
          >
            {t.meetings.list.past(RANGE_DAYS)}
            <span className="text-xs tabular-nums text-ink-faint">{countMeetings(past)}</span>
          </button>
        </div>
        {/* The toggle already shows both counts — on phones this line is for screen readers only */}
        <p className="sr-only text-sm text-ink-muted md:not-sr-only" aria-live="polite">
          {summary}
        </p>
      </div>

      {groups.length === 0 ? (
        range === 'next' ? (
          <MeetingsEmpty
            title={t.meetings.list.emptyNextTitle}
            body={t.meetings.list.emptyNextBody(RANGE_DAYS)}
            action={newMeetingButton}
          />
        ) : (
          <MeetingsEmpty title={t.meetings.list.emptyPastTitle(RANGE_DAYS)} />
        )
      ) : (
        <div className="flex flex-col gap-6 md:gap-7">
          {groups.map((group) => (
            <DayGroup key={group.key} dayKey={group.key} todayKey={todayKey} meetings={group.meetings}>
              {group.meetings.map((meeting) => (
                <MeetingRow
                  key={meeting._id}
                  meeting={meeting}
                  dayKey={group.key}
                  now={now}
                  busy={busyId === meeting._id}
                  onOpen={onOpen}
                  onReschedule={onReschedule}
                  onDelete={onDelete}
                />
              ))}
            </DayGroup>
          ))}
        </div>
      )}
    </div>
  );
}
