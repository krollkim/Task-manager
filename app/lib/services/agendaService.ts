import Task from '@/models/mongoDB/Task';
import Note from '@/models/mongoDB/Note';
import Meeting from '@/models/mongoDB/Meeting';
import { expandInRange, toDateStr } from '@/utils/rruleExpander';

const PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function sortAgenda(tasks: any[], notes: any[], meetings: any[]) {
  const sortedMeetings = [...meetings].sort((a, b) => {
    const aHas = !!a.startTime;
    const bHas = !!b.startTime;
    if (!aHas && !bHas) return 0;
    if (!aHas) return 1;
    if (!bHas) return -1;
    return a.startTime.localeCompare(b.startTime);
  });

  const sortedTasks = [...tasks].sort((a, b) => {
    const aPri = a.priority ? (PRIORITY_ORDER[a.priority] ?? 4) : 4;
    const bPri = b.priority ? (PRIORITY_ORDER[b.priority] ?? 4) : 4;
    return aPri - bPri;
  });

  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return { meetings: sortedMeetings, tasks: sortedTasks, notes: sortedNotes };
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Calendar dates (task.dueDate, note.date, meeting.date, rrule DTSTART) are stored
// as UTC midnight of their YYYY-MM-DD, so a day is the UTC range of that string.
async function fetchAgendaInRange(userId: string, start: Date, end: Date) {
  const [tasks, notes, baseMeetings] = await Promise.all([
    Task.find({
      userId,
      dueDate: { $gte: start, $lte: end },
    }),
    Note.find({
      userId,
      date: { $gte: start, $lte: end },
    }),
    Meeting.find({
      userId,
      $or: [
        { date: { $gte: start, $lte: end } },
        { isRecurringBase: true },
      ],
    }),
  ]);

  // Expand recurring meetings
  let meetings = baseMeetings.filter((m: any) => !m.isRecurringBase);
  for (const base of baseMeetings.filter((m: any) => m.isRecurringBase)) {
    const expanded = expandInRange(base.toObject ? base.toObject() : base, start, end);
    meetings = meetings.concat(expanded);
  }

  return { tasks, notes, meetings };
}

export async function getAgendaForDay(userId: string, date: string) {
  const startOfDay = new Date(date + 'T00:00:00.000Z');
  const endOfDay = new Date(date + 'T23:59:59.999Z');

  const { tasks, notes, meetings } = await fetchAgendaInRange(userId, startOfDay, endOfDay);

  return sortAgenda(tasks, notes, meetings);
}

// Mon–Sun week containing `date` (YYYY-MM-DD) → 7 × { date, label, agenda }
export async function getAgendaForWeek(userId: string, date: string) {
  const anchor = new Date(date + 'T00:00:00.000Z');
  const monday = new Date(anchor.getTime() - ((anchor.getUTCDay() + 6) % 7) * DAY_MS);
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * DAY_MS));
  const endOfWeek = new Date(days[6].getTime() + DAY_MS - 1);

  const { tasks, notes, meetings } = await fetchAgendaInRange(userId, monday, endOfWeek);
  const dayOf = (value: any) => toDateStr(new Date(value));

  return days.map((day) => {
    const key = toDateStr(day);
    return {
      date: day,
      label: day.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }),
      agenda: sortAgenda(
        tasks.filter((t: any) => dayOf(t.dueDate) === key),
        notes.filter((n: any) => dayOf(n.date) === key),
        meetings.filter((m: any) => dayOf(m.date) === key)
      ),
    };
  });
}
