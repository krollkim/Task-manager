'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import PageContainer from '@/components/layout/PageContainer';
import PageHeader from '@/components/dashboard/PageHeader';
import MeetingModal from '@/components/modals/MeetingModal';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useMeetingActions } from '@/hooks/useMeetingActions';
import { useT } from '@/i18n/LocaleContext';
import type { Meeting } from '@/types/types';
import { formatLocalDate, parseLocalDate, toDateKey } from '@/utils/date';
import UpcomingList, { type ListRange } from './UpcomingList';
import MeetingsCalendar from './MeetingsCalendar';
import { MeetingsError, MeetingsSkeleton } from './MeetingsStates';
import { useMeetingMonths } from './useMeetingMonths';
import { isRecurring, monthKeyOf, monthsBetween, pastRange, upcomingRange } from './meetingDays';

type MeetingsViewMode = 'upcoming' | 'calendar';

const VIEWS: { id: MeetingsViewMode; icon: IconName }[] = [
  { id: 'upcoming', icon: 'menu' },
  { id: 'calendar', icon: 'calendar' },
];

const SEG = 'inline-flex gap-0.5 rounded-xl border border-line bg-white/[0.04] p-1';
const segButton = (pressed: boolean) =>
  `focus-ring touch-hit inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-sm font-medium transition-colors ${
    pressed ? 'bg-tone-primary text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]' : 'text-ink-muted hover:text-ink'
  }`;
const PRIMARY_BTN =
  'focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white transition-[filter] hover:brightness-110';

/** The clock, re-read every minute: "Now" / "Ended" chips and the day boundaries roll over by themselves */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** Moves the selected day a month: today when that month has it, else the 1st */
function shiftMonthKey(selectedKey: string, delta: number, todayKey: string) {
  const selected = parseLocalDate(selectedKey);
  const first = formatLocalDate(new Date(selected.getFullYear(), selected.getMonth() + delta, 1));
  return monthKeyOf(first) === monthKeyOf(todayKey) ? todayKey : first;
}

interface SheetState {
  open: boolean;
  /** null = a new meeting */
  meeting: Meeting | null;
  /** The new meeting's day */
  day: string;
}

/**
 * /meetings — every meeting, beyond the dashboard's rail: Upcoming (the next 30 days by day, or the past 30)
 * and Calendar (month grid + the selected day). The view and the range live in the URL (?view=calendar,
 * ?range=past) so a reload or a shared link opens the same thing. Edits go through the same meeting sheet and
 * actions as the dashboard (useMeetingActions), so recurring scopes, confirms and toasts are identical.
 */
export default function MeetingsView() {
  const searchParams = useSearchParams();
  const t = useT();
  const view: MeetingsViewMode = searchParams.get('view') === 'calendar' ? 'calendar' : 'upcoming';
  const range: ListRange = searchParams.get('range') === 'past' ? 'past' : 'next';

  // window.history (not router.replace): no server round trip; Next 14 syncs useSearchParams with it.
  // Defaults are dropped, so the plain /meetings stays canonical.
  const setParam = (name: 'view' | 'range', value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(name, value);
    else params.delete(name);
    const query = params.toString();
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  };

  const now = useMinuteClock();
  const todayKey = formatLocalDate(now);
  const [selectedKey, setSelectedKey] = useState(todayKey);

  // Upcoming loads both lists at once (2–3 months), so the Past toggle is instant and both counts show
  const monthKeys = useMemo(
    () =>
      view === 'calendar'
        ? [monthKeyOf(selectedKey)]
        : monthsBetween(pastRange(todayKey).start, upcomingRange(todayKey).end),
    [view, selectedKey, todayKey]
  );
  const { byDay, loading, error, reload } = useMeetingMonths(monthKeys);
  const { saveMeeting, deleteMeeting, rescheduleMeeting } = useMeetingActions({ onChanged: reload });

  const [sheet, setSheet] = useState<SheetState>({ open: false, meeting: null, day: todayKey });
  const openNew = (day: string) => setSheet({ open: true, meeting: null, day });
  const openMeeting = (meeting: Meeting) => setSheet({ open: true, meeting, day: toDateKey(meeting.date) });
  // The meeting stays in state while the sheet fades out (its title doesn't flip to "New meeting")
  const closeSheet = () => setSheet((current) => ({ ...current, open: false }));

  // A row's +1d / +7d / delete: its buttons wait until the request is done (no double moves)
  const [busyId, setBusyId] = useState<string | null>(null);
  const runFor = async (meeting: Meeting, action: () => Promise<unknown>) => {
    setBusyId(meeting._id);
    try {
      await action();
    } finally {
      setBusyId(null);
    }
  };
  const handleReschedule = (meeting: Meeting, newDate: string) =>
    runFor(meeting, () => rescheduleMeeting(meeting._id, newDate, meeting));
  // A row has no scope picker: deleting an occurrence there deletes only it (the confirm says so) —
  // the whole series is deleted from the sheet, which has the picker
  const handleDelete = (meeting: Meeting) =>
    runFor(meeting, () => deleteMeeting(meeting._id, isRecurring(meeting) ? 'this' : undefined, meeting));

  const newMeetingDay = view === 'calendar' ? selectedKey : todayKey;
  const newMeetingButton = (
    <button type="button" onClick={() => openNew(newMeetingDay)} className={PRIMARY_BTN}>
      <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} />
      {t.meetings.newMeeting}
    </button>
  );

  return (
    <PageContainer>
      <PageHeader
        title={t.shell.nav.meetings}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className={SEG} role="group" aria-label={t.meetings.views.label}>
              {VIEWS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setParam('view', option.id === 'upcoming' ? null : option.id)}
                  aria-pressed={view === option.id}
                  className={segButton(view === option.id)}
                >
                  {/* Icons from 640px: on a phone the switch and "New meeting" then fit on one row */}
                  <Icon name={option.icon} className="hidden h-4 w-4 sm:inline-block" />
                  {t.meetings.views[option.id]}
                </button>
              ))}
            </div>
            {newMeetingButton}
          </div>
        }
      />

      {error && <MeetingsError message={error} onRetry={reload} />}

      {view === 'calendar' ? (
        <MeetingsCalendar
          byDay={byDay}
          selectedKey={selectedKey}
          todayKey={todayKey}
          now={now}
          loading={loading}
          onSelectDay={setSelectedKey}
          onShiftMonth={(delta) => setSelectedKey((key) => shiftMonthKey(key, delta, todayKey))}
          onToday={() => setSelectedKey(todayKey)}
          busyId={busyId}
          onOpen={openMeeting}
          onReschedule={handleReschedule}
          onDelete={handleDelete}
          onNew={openNew}
        />
      ) : loading ? (
        <MeetingsSkeleton />
      ) : error ? null : (
        <UpcomingList
          byDay={byDay}
          todayKey={todayKey}
          now={now}
          range={range}
          onRangeChange={(next) => setParam('range', next === 'past' ? 'past' : null)}
          busyId={busyId}
          onOpen={openMeeting}
          onReschedule={handleReschedule}
          onDelete={handleDelete}
          newMeetingButton={newMeetingButton}
        />
      )}

      <MeetingModal
        isOpen={sheet.open}
        closeModal={closeSheet}
        onSave={(data, scope) => saveMeeting(data, scope, sheet.meeting)}
        prefillDate={parseLocalDate(sheet.day)}
        meetingToEdit={sheet.meeting}
        onDelete={(id, scope) => deleteMeeting(id, scope, sheet.meeting)}
      />
    </PageContainer>
  );
}
