import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import Task from '@/models/mongoDB/Task';
import Note from '@/models/mongoDB/Note';
import Meeting from '@/models/mongoDB/Meeting';
import { expandInRange } from '@/utils/rruleExpander';
import { myWorkTaskFilter } from '@/models/TaskAccessDataService';

// GET /api/agenda?date=YYYY-MM-DD — tasks = my work (personal + team tasks assigned to me)
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');

    if (!date) {
      return NextResponse.json(
        { error: messagesFor(request).server.agenda.dateRequired },
        { status: 400 }
      );
    }

    const parsed = new Date(date + 'T00:00:00.000Z');
    if (isNaN(parsed.getTime())) {
      return NextResponse.json(
        { error: messagesFor(request).server.agenda.badDate },
        { status: 400 }
      );
    }

    const startOfDay = new Date(date + 'T00:00:00.000Z');
    const endOfDay = new Date(date + 'T23:59:59.999Z');
    const userId = user.id;
    const dayRange = { $gte: startOfDay, $lte: endOfDay };

    const [tasks, notes, regularMeetings, recurringBases] = await Promise.all([
      Task.find({ ...(await myWorkTaskFilter(userId)), dueDate: dayRange }).select('-content'),
      Note.find({ userId, date: dayRange }),
      Meeting.find({ userId, date: dayRange, isRecurringBase: { $ne: true } }),
      Meeting.find({ userId, isRecurringBase: true }),
    ]);

    const virtualMeetings = recurringBases.flatMap(m => expandInRange(m.toObject(), startOfDay, endOfDay));
    const meetings = [...regularMeetings, ...virtualMeetings];

    return NextResponse.json({ tasks, notes, meetings }, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
