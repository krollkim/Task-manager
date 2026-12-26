// The Meetings page (/meetings: Upcoming | Calendar) and the meeting actions every surface shares
// (hooks/useMeetingActions: toasts + delete confirms). English is the source: ../he/meetings.ts is typed
// against it. Meeting titles are user content.
const meetingCount = (n: number) => `${n} ${n === 1 ? 'meeting' : 'meetings'}`;

/** How a series repeats (the FREQ of its rule; `other` = a rule we don't name) */
type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'other';

const meetings = {
  /** The browser tab title of /meetings */
  metaTitle: 'Meetings · Task Manager',
  views: { label: 'View', upcoming: 'Upcoming', calendar: 'Calendar' },
  newMeeting: 'New meeting',
  /** "3 meetings" */
  meetingCount,
  day: { today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday' },
  untitled: 'Untitled meeting',
  time: { until: (time: string) => `Until ${time}`, allDay: 'All day' },
  repeat: { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly', YEARLY: 'Yearly', other: 'Recurring' } as Record<
    Freq,
    string
  >,
  /** The same, inside a row's spoken name ("Standup, 09:00, repeats weekly") */
  repeatSpoken: {
    DAILY: 'repeats daily',
    WEEKLY: 'repeats weekly',
    MONTHLY: 'repeats monthly',
    YEARLY: 'repeats yearly',
    other: 'repeats recurring',
  } as Record<Freq, string>,
  now: 'Now',
  ended: 'Ended',
  spokenNow: 'happening now',
  spokenEnded: 'ended',
  row: {
    openToEdit: (label: string) => `${label}. Open to edit`,
    actions: (title: string) => `Actions for ${title}`,
    /** The +1d / +7d buttons */
    plusDays: (days: number) => `+${days}d`,
    moveLater: (days: number) => (days === 1 ? 'Move 1 day later' : days === 7 ? 'Move 1 week later' : `Move ${days} days later`),
    moveLaterLabel: (title: string, days: number) =>
      `Move ${title} ${days === 1 ? '1 day' : days === 7 ? '1 week' : `${days} days`} later`,
    deleteOccurrence: 'Delete this occurrence',
    deleteMeeting: 'Delete meeting',
    deleteOccurrenceLabel: (title: string) => `Delete this occurrence of ${title}`,
    deleteLabel: (title: string) => `Delete ${title}`,
  },
  list: {
    which: 'Which meetings',
    next: (days: number) => `Next ${days} days`,
    past: (days: number) => `Past ${days} days`,
    summaryNext: (n: number, days: number) => `${meetingCount(n)} in the next ${days} days`,
    summaryPast: (n: number, days: number) => `${meetingCount(n)} in the past ${days} days`,
    emptyNextTitle: 'No meetings coming up',
    emptyNextBody: (days: number) => `Nothing in the next ${days} days.`,
    emptyPastTitle: (days: number) => `No meetings in the past ${days} days`,
  },
  calendar: {
    month: 'Month',
    today: 'Today',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    showing: (month: string) => `Showing ${month}. “Today” jumps back.`,
    noMeetings: 'No meetings',
    newOn: (day: string) => `New meeting on ${day}`,
    add: 'Add',
    nothingToday: 'Nothing scheduled today.',
    nothingOnDay: 'Nothing scheduled on this day.',
  },
  loading: 'Loading meetings…',
  loadFailed: 'Failed to load meetings',
  loadError: (message: string) => `Couldn’t load your meetings: ${message}`,
  retry: 'Retry',
  /** Toasts of hooks/useMeetingActions */
  actions: {
    occurrenceUpdated: 'Occurrence updated',
    followingUpdated: 'This and following occurrences updated',
    seriesUpdated: 'Series updated',
    movedTo: (day: string) => `Meeting moved to ${day}`,
    updated: 'Meeting updated',
    recurringCreated: 'Recurring meeting created',
    created: 'Meeting created',
    deleteFailed: 'Couldn’t delete meeting',
    moveFailed: 'Couldn’t move meeting',
    /** "Couldn’t move meeting: <the server's reason>" */
    failedWith: (prefix: string, reason: string) => `${prefix}: ${reason}`,
  },
  /** The delete confirm + its toast, by recurring scope. `name` comes quoted; `day` is null without a date */
  deleteCopy: {
    thisTitle: 'Delete this occurrence?',
    thisMessage: (name: string, day: string | null) =>
      `Only the ${day ?? 'this date'} occurrence of ${name} will be deleted. The rest of the series stays.`,
    thisDone: 'Occurrence deleted',
    followingTitle: 'Delete this and following occurrences?',
    followingMessage: (name: string, day: string | null) =>
      `${name} will be deleted from ${day ?? 'this date'} onward. Earlier occurrences stay.`,
    followingDone: 'This and following occurrences deleted',
    allTitle: 'Delete the whole series?',
    allMessage: (name: string) => `Every occurrence of ${name} will be deleted.`,
    allDone: 'Series deleted',
    oneTitle: 'Delete meeting?',
    oneMessage: (name: string) => `${name} will be permanently deleted.`,
    oneDone: 'Meeting deleted',
  },
};

export type MeetingsMessages = typeof meetings;
export type MeetingFreq = Freq;
export default meetings;
