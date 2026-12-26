// The Charts page (/charts): tiles, "Over time" (Completed, Created vs completed), "Right now" (Status, Open by
// priority). English is the source: ../he/charts.ts is typed against it. Status and priority names come from
// common.status / common.priority. `unit` = the bucket size of the chosen range.
type Unit = 'day' | 'week';
type RangeId = '7d' | '30d' | '12w';

const tasks = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

const charts = {
  /** The browser tab title of /charts */
  metaTitle: 'Charts · Task Manager',
  loading: 'Loading your stats…',
  loadFailed: 'Couldn’t load your stats: ',
  refreshFailed: 'Couldn’t refresh your stats — showing the last ones: ',
  retry: 'Retry',
  retrying: 'Retrying…',
  empty: {
    title: 'Complete a task to see your stats',
    body: 'What you finish, your streak and how often you’re on time show up here.',
    goToTasks: 'Go to your tasks',
  },
  /** The range switch: its button, the card caption, and the period inside a sentence */
  ranges: {
    label: 'Time range',
    button: { '7d': '7 days', '30d': '30 days', '12w': '12 weeks' } as Record<RangeId, string>,
    caption: { '7d': 'Last 7 days', '30d': 'Last 30 days', '12w': 'Last 12 weeks' } as Record<RangeId, string>,
    period: { '7d': 'last 7 days', '30d': 'last 30 days', '12w': 'last 12 weeks' } as Record<RangeId, string>,
  },
  /** Axis labels, tooltip / table headings and in-sentence names of one bucket */
  bucket: {
    today: 'Today',
    todayWith: (day: string) => `Today, ${day}`,
    onDay: (day: string) => `on ${day}`,
    todayPhrase: 'today',
    thisWeek: 'This week',
    thisWeekFrom: (day: string) => `This week so far, from ${day}`,
    weekOf: (day: string) => `Week of ${day}`,
    thisWeekPhrase: 'this week',
    inWeekOf: (day: string) => `in the week of ${day}`,
  },
  overTime: 'Over time',
  rightNow: 'Right now',
  /** The series names after a number ("5 completed") and as table columns */
  series: { completed: 'completed', created: 'created' },
  columns: { completed: 'Completed', created: 'Created' },
  rowHeader: { day: 'Day', week: 'Week' } as Record<Unit, string>,
  completed: {
    title: 'Completed',
    unit: (n: number): string => (n === 1 ? 'task completed' : 'tasks completed'),
    average: (average: string, unit: Unit, most: number, when: string) =>
      `${average} a ${unit} on average · most: ${most} ${when}`,
    chartTitle: (unit: Unit, period: string) => `Tasks completed per ${unit}, ${period}`,
    description: (total: number, unit: Unit, most: number, when: string) =>
      `${total} in total; the most in one ${unit} was ${most}, ${when}.`,
    none: (period: string) => `No tasks completed in the ${period}.`,
  },
  createdVsCompleted: {
    title: 'Created vs completed',
    moreCreated: (n: number) => `${n} more created than completed`,
    moreCompleted: (n: number) => `${n} more completed than created`,
    even: 'As many completed as created',
    chartTitle: (unit: Unit, period: string) => `Tasks created and completed per ${unit}, ${period}`,
    description: (created: number, completed: number) => `${created} created and ${completed} completed in total.`,
    none: (period: string) => `Nothing created or completed in the ${period}.`,
  },
  /** The plot's keyboard hint (its accessible name) */
  plotHint: (title: string, unit: Unit) => `${title}. Use the left and right arrow keys to read each ${unit}.`,
  chart: 'Chart',
  table: 'Table',
  status: {
    title: 'Status',
    caption: 'All tasks',
    unit: (n: number): string => (n === 1 ? 'task' : 'tasks'),
    summary: (parts: string) => `Tasks by status: ${parts}`,
  },
  priority: {
    title: 'Open by priority',
    caption: 'Open tasks',
    /** One word for any count in English; Hebrew agrees with the count (פתוחה / פתוחות) */
    unit: (n: number): string => (n === 1 ? 'open' : 'open'),
    overdue: (n: number) => `${n} overdue`,
    dueToday: (n: number) => `${n} due today`,
    nothingOverdue: 'Nothing overdue',
    none: 'No open tasks — everything is done.',
    summary: (parts: string) => `Open tasks by priority: ${parts}`,
  },
  tiles: {
    label: 'Highlights',
    week: 'Completed this week',
    lastWeek: (n: number) => `${n} last week`,
    rate: 'Completion rate',
    noTasks: 'No tasks',
    rateDetail: (completed: number, all: number) => `${completed} of ${tasks(all)}`,
    onTime: 'On time',
    noData: 'No data yet',
    onTimeDetail: (onTime: number, withDue: number) => `${onTime} of ${withDue} done by the due date`,
    onTimeNone: 'No completed tasks with a due date yet',
    streak: 'Streak',
    days,
    streakStart: 'Complete a task to start one',
    streakKeep: 'Complete a task today to keep it',
    best: (n: number) => `Best: ${days(n)}`,
    yourBest: 'Your best so far',
  },
  /** Under the page when some done tasks have no completion date */
  footnote: (n: number) =>
    n === 1
      ? '1 completed task was finished before completion dates were recorded. It counts in the status counts and the completion rate, not in the charts over time, the on-time rate or the streak.'
      : `${n} completed tasks were finished before completion dates were recorded. They count in the status counts and the completion rate, not in the charts over time, the on-time rate or the streak.`,
};

export type ChartsMessages = typeof charts;
export type ChartRangeId = RangeId;
export default charts;
