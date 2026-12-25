import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { getTask, editTask, deleteTask } from '@/models/TaskAccessDataService';

// Access (TaskAccessDataService): a task you may not see answers 404, exactly like a missing one; one you
// see but may not change answers 403 "You don’t have permission to …".

// GET /api/tasks/[id] — the whole task, content included (+ hasContent)
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized();

    const task = await getTask(params.id, user.id);
    return NextResponse.json(task, { status: 200 });
  } catch (error) {
    return errorResponse(error);
  }
}

// PATCH /api/tasks/[id] — only the status changing = the 'status' action (an assignee may always do it),
// anything else = 'edit' (tags too); changing teamId → 400; a new assignee must be a member and gets notified;
// tags / linkedNoteIds / linkedMeetingId follow the same rules as POST /api/tasks (links: personal tasks only).
// Stage 4: projectId (another project of the same team, or null), milestoneId, stageId (→ status), taskType,
// effort, startDate, content — 'edit', except stageId which counts as 'status'; a task in an archived project
// can't change (403). The answer is the whole task with content + hasContent.
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized();

    const updatedData = await request.json().catch(() => null);
    if (!updatedData || typeof updatedData !== 'object' || Array.isArray(updatedData)) {
      return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
    }
    const editedTask = await editTask(params.id, updatedData, user.id);

    return NextResponse.json(editedTask, { status: 200 });
  } catch (error) {
    return errorResponse(error);
  }
}

// DELETE /api/tasks/[id]
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized();

    if (!params.id) {
      return NextResponse.json({ error: 'Task ID is required' }, { status: 400 });
    }

    const deletedTask = await deleteTask(params.id, user.id);
    return NextResponse.json(
      {
        message: 'Task deleted successfully',
        task: deletedTask,
      },
      { status: 200 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
