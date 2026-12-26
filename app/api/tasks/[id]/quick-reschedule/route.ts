import { NextRequest, NextResponse } from 'next/server';
import { errorText, messagesFor } from '@/lib/httpError';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser } from '@/lib/auth';
import { rescheduleTask } from '@/models/TaskAccessDataService';

/** The status a thrown httpError carries (404 not yours / missing, 403 not allowed, 400 bad date) */
const statusOf = (error: unknown) =>
  error instanceof Error && 'status' in error && typeof error.status === 'number' ? error.status : 500;

/**
 * PATCH /api/tasks/[id]/quick-reschedule { dueDate: 'YYYY-MM-DD' | ISO }
 * Quickly reschedule a task (Tomorrow +1d or Next Week +7d). Wave 2: the same access rules as any edit —
 * a team task needs the 'edit' right (403), a task you can't see is a 404. Response shape unchanged:
 * { success, message, data } / { success: false, error }.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const taskId = params.id;
    const body = await request.json().catch(() => null);

    if (!taskId) {
      return NextResponse.json({ success: false, error: messagesFor(request).server.tasks.idRequired }, { status: 400 });
    }

    if (!body || !body.dueDate || typeof body.dueDate !== 'string') {
      return NextResponse.json(
        { success: false, error: messagesFor(request).server.tasks.dueDateRequired },
        { status: 400 }
      );
    }

    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: messagesFor(request).server.tasks.unauthorizedToken },
        { status: 401 }
      );
    }

    const rescheduledTask = await rescheduleTask(taskId, user.id, body.dueDate);

    return NextResponse.json(
      { success: true, message: messagesFor(request).server.tasks.rescheduled, data: rescheduledTask },
      { status: 200 }
    );
  } catch (error) {
    const m = messagesFor(request);
    const errorMessage = error instanceof Error ? errorText(error, m) : m.server.tasks.rescheduleFailed;
    return NextResponse.json({ success: false, error: errorMessage }, { status: statusOf(error) });
  }
}
