import Task from '@/models/mongoDB/Task';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// dueDate is stored as UTC midnight of its calendar day (what `new Date('YYYY-MM-DD')`
// gives), which is how the agenda routes match a task to a YYYY-MM-DD day.
function toStoredDueDate(value: string): Date {
  const parsed = new Date(DATE_ONLY.test(value) ? value + 'T00:00:00.000Z' : value);
  if (isNaN(parsed.getTime())) {
    throw new Error('dueDate is required and must be a valid date (YYYY-MM-DD)');
  }
  return parsed;
}

export async function quickReschedule(taskId: string, userId: string, dueDate: string) {
  const task = await Task.findOne({ _id: taskId, userId });
  if (!task) {
    throw new Error('Task not found');
  }

  task.dueDate = toStoredDueDate(dueDate);
  await task.save();
  return task.toObject();
}

export async function quickRescheduleTask(
  userId: string,
  taskId: string,
  daysFromNow: number
) {
  // Count days on the local calendar; toISOString() would take the UTC date,
  // which is still "yesterday" in Israel between local midnight and 02:00/03:00.
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  return quickReschedule(taskId, userId, dateStr);
}
