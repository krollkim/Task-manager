'use client';

import React, { useId } from 'react';
import type { Meeting } from '@/types/types';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';
import { meetingStatus, meetingTime, recurrenceKind, shiftDay, snippet } from './meetingDays';

interface MeetingRowProps {
  meeting: Meeting;
  /** The local day this row is listed under (an occurrence's own day) */
  dayKey: string;
  now: Date;
  /**
   * One column of text with the time inline — for a narrow panel. Without it the row is narrow on
   * phones and gets a separate time column from 768px.
   */
  compact?: boolean;
  /** An action of this row is running — its buttons wait */
  busy?: boolean;
  onOpen: (meeting: Meeting) => void;
  onReschedule: (meeting: Meeting, newDate: string) => void;
  onDelete: (meeting: Meeting) => void;
}

const ACTION =
  'focus-ring touch-hit grid h-8 min-w-8 place-items-center rounded-md px-1.5 text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50';

/** One meeting: time, title, repeat badge, description; opens the meeting sheet; +1d / +7d / delete */
export default function MeetingRow({
  meeting,
  dayKey,
  now,
  compact = false,
  busy = false,
  onOpen,
  onReschedule,
  onDelete,
}: MeetingRowProps) {
  const descriptionId = useId();
  const t = useT();
  const time = meetingTime(meeting, t);
  const repeatKind = recurrenceKind(meeting);
  const repeat = repeatKind && t.meetings.repeat[repeatKind];
  const status = meetingStatus(meeting, dayKey, now);
  const description = snippet(meeting.description);
  const title = meeting.title || t.meetings.untitled;
  const ended = status === 'ended';

  // The button's name: what a screen reader announces before the description
  const label = [
    title,
    time.inline,
    repeatKind && t.meetings.repeatSpoken[repeatKind],
    status === 'now' ? t.meetings.spokenNow : ended && t.meetings.spokenEnded,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <li
      className={`group flex items-stretch gap-3 rounded-tm border border-line py-3 ps-3 pe-2 transition-colors ${
        ended ? 'bg-transparent' : 'bg-white/[0.03] hover:bg-white/[0.06]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-1 shrink-0 self-stretch rounded ${ended ? 'bg-type-meeting/40' : 'bg-type-meeting'}`}
      />
      <button
        type="button"
        onClick={() => onOpen(meeting)}
        aria-label={t.meetings.row.openToEdit(label)}
        aria-describedby={description ? descriptionId : undefined}
        className="focus-ring flex min-w-0 flex-1 gap-4 rounded text-start"
      >
        {!compact && (
          <span className="hidden w-[84px] shrink-0 flex-col tabular-nums md:flex">
            <span className={`text-sm font-semibold ${ended ? 'text-ink-faint' : 'text-ink'}`}>{time.primary}</span>
            {time.secondary && <span className="text-xs text-ink-faint">{time.secondary}</span>}
          </span>
        )}
        <span className="min-w-0 flex-1">
          {/* Narrow row (phone, or `compact`): time on its own line, with the repeat label after it — beside a
              long title the badge would wrap onto a line of its own */}
          <span
            className={`${compact ? 'flex' : 'flex md:hidden'} items-center gap-1.5 text-xs tabular-nums ${
              ended ? 'text-ink-faint' : 'text-ink-muted'
            }`}
          >
            {time.inline}
            {repeat && (
              <span className="inline-flex items-center gap-1 font-semibold text-purple-300">
                <span aria-hidden="true">·</span>
                <Icon name="repeat" className="h-3 w-3" />
                {repeat}
              </span>
            )}
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span
              dir="auto"
              className={`min-w-0 max-w-full truncate text-[15px] font-semibold ${ended ? 'text-ink-muted' : 'text-ink'}`}
            >
              {title}
            </span>
            {repeat && !compact && (
              <span className="hidden h-[22px] shrink-0 items-center gap-1 rounded-full border border-type-meeting/30 bg-type-meeting/15 px-2 text-xs font-semibold text-purple-300 md:inline-flex">
                <Icon name="repeat" className="h-3 w-3" />
                {repeat}
              </span>
            )}
            {status === 'now' && (
              <span className="inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full border border-tone-green/30 bg-tone-green/10 px-2 text-xs font-semibold text-emerald-300">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tone-green" />
                {t.meetings.now}
              </span>
            )}
            {ended && (
              <span className="inline-flex h-[22px] shrink-0 items-center rounded-full border border-line px-2 text-xs font-medium text-ink-faint">
                {t.meetings.ended}
              </span>
            )}
          </span>
          {description && (
            <span
              id={descriptionId}
              // No `block` here: it would override line-clamp's -webkit-box and the clamp stops working. The text's own
              // direction lives in <bdi>, not on this element: line-clamp loses its “…” when the alignment is opposite
              // to the element's direction
              className={`mt-0.5 text-start text-[13px] leading-snug ${compact ? 'line-clamp-1' : 'line-clamp-2'} ${
                ended ? 'text-ink-faint' : 'text-ink-muted'
              }`}
            >
              <bdi>{description}</bdi>
            </span>
          )}
        </span>
      </button>

      <div className="flex shrink-0 items-start gap-0.5" role="group" aria-label={t.meetings.row.actions(title)}>
        {[1, 7].map((days) => (
          <button
            key={days}
            type="button"
            disabled={busy}
            onClick={() => onReschedule(meeting, shiftDay(dayKey, days))}
            title={t.meetings.row.moveLater(days)}
            aria-label={t.meetings.row.moveLaterLabel(title, days)}
            className={`${ACTION} text-purple-300 hover:bg-type-meeting/20 hover:text-purple-200`}
          >
            {t.meetings.row.plusDays(days)}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => onDelete(meeting)}
          title={repeat ? t.meetings.row.deleteOccurrence : t.meetings.row.deleteMeeting}
          aria-label={repeat ? t.meetings.row.deleteOccurrenceLabel(title) : t.meetings.row.deleteLabel(title)}
          className={`${ACTION} text-ink-muted hover:bg-tone-rose/10 hover:text-rose-300`}
        >
          <Icon name="trash" className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}
