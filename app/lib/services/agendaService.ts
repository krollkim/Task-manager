import Task from '@/models/mongoDB/Task';
import Note from '@/models/mongoDB/Note';
import Meeting from '@/models/mongoDB/Meeting';
import { expandInRange, toDateStr } from '@/utils/rruleExpander';
import { myWorkTaskFilter } from '@/models/TaskAccessDataService';
import { daysIntoWeek, type WeekStart } from '@/lib/weekStart';

const PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

// Generic, so each list keeps its own item type (documents, or plain series occurrences)
function sortAgenda<
  T extends { priority?: string },
  N extends { createdAt: Date },
  M extends { startTime?: string },
>(tasks: T[], notes: N[], meetings: M[]) {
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
// Tasks = "my work" (wave 2): personal tasks + team tasks assigned to me.
async function fetchAgendaInRange(userId: string, start: Date, end: Date) {
  const myWork = await myWorkTaskFilter(userId);
  const [tasks, notes, baseMeetings] = await Promise.all([
    // Stage 4: no ticket content in agenda answers (it can be large; the drawer loads a task in full)
    Task.find({
      ...myWork,
      dueDate: { $gte: start, $lte: end },
    }).select('-content'),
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

  // Expand recurring meetings: one-off meetings first, then each series' occurrences
  const single = baseMeetings.filter((m) => !m.isRecurringBase);
  const occurrences = baseMeetings
    .filter((m) => m.isRecurringBase)
    .flatMap((base) => expandInRange(base.toObject(), start, end));
  const meetings = [...single, ...occurrences];

  return { tasks, notes, meetings };
}

export async function getAgendaForDay(userId: string, date: string) {
  const startOfDay = new Date(date + 'T00:00:00.000Z');
  const endOfDay = new Date(date + 'T23:59:59.999Z');

  const { tasks, notes, meetings } = await fetchAgendaInRange(userId, startOfDay, endOfDay);

  return sortAgenda(tasks, notes, meetings);
}

// Mon–Sun (or Sun–Sat with weekStart 0) week containing `date` (YYYY-MM-DD) → 7 × { date, label, agenda }
export async function getAgendaForWeek(userId: string, date: string, weekStart: WeekStart = 1, labelLocale = 'en-US') {
  const anchor = new Date(date + 'T00:00:00.000Z');
  // The week's first day: Monday (weekStart 1, the default) or Sunday (0 — Hebrew)
  const firstDay = new Date(anchor.getTime() - daysIntoWeek(anchor.getUTCDay(), weekStart) * DAY_MS);
  const days = Array.from({ length: 7 }, (_, i) => new Date(firstDay.getTime() + i * DAY_MS));
  const endOfWeek = new Date(days[6].getTime() + DAY_MS - 1);

  const { tasks, notes, meetings } = await fetchAgendaInRange(userId, firstDay, endOfWeek);
  const dayOf = (value: Date | string) => toDateStr(new Date(value));

  return days.map((day) => {
    const key = toDateStr(day);
    return {
      date: day,
      label: day.toLocaleDateString(labelLocale, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }),
      agenda: sortAgenda(
        tasks.filter((t) => dayOf(t.dueDate) === key),
        notes.filter((n) => dayOf(n.date) === key),
        meetings.filter((m) => dayOf(m.date) === key)
      ),
    };
  });
}
