import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { getTasks, createTask, type TaskScope } from '@/models/TaskAccessDataService';

// Reads the auth cookie → rendered per request, never cached
export const dynamic = 'force-dynamic';

/** ?scope= → a TaskScope, or the 400 message */
function scopeOf(params: URLSearchParams): TaskScope | string {
  const scope = params.get('scope') || 'mine';
  if (scope === 'mine' || scope === 'personal') return { kind: scope };
  if (scope === 'team') {
    const teamId = params.get('teamId');
    return teamId ? { kind: 'team', teamId } : 'teamId is required with scope=team';
  }
  return 'scope must be mine, personal or team';
}

/**
 * GET /api/tasks[?scope=mine|personal|team&teamId=…] → Task[] (same shape for every scope)
 *   mine (default): personal tasks + team tasks assigned to me · personal: personal tasks only ·
 *   team: every task of that team (I must be a member — 404 otherwise)
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized();

    const scope = scopeOf(request.nextUrl.searchParams);
    if (typeof scope === 'string') return NextResponse.json({ error: scope }, { status: 400 });

    const tasks = await getTasks(user.id, scope);
    return NextResponse.json(tasks, { status: 200 });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * POST /api/tasks { task, description?, status?, priority?, dueDate?, estimateMinutes?, teamId?, assigneeId? }
 * teamId → a team task (member with 'create' rights: 403 otherwise, not a member: 404); assigneeId must be a
 * member of that team (400), personal tasks can't have one (400).
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Task is required and must be a non-empty string.' }, { status: 400 });
    }
    const { task, description, status, priority, dueDate, estimateMinutes, teamId, assigneeId } = body;

    if (!task || typeof task !== 'string' || task.trim() === '') {
      return NextResponse.json(
        { error: 'Task is required and must be a non-empty string.' },
        { status: 400 }
      );
    }

    const taskData = {
      task: task.trim(),
      description: description || '',
      status: status || 'todo',
      priority: priority || 'medium',
      userId: user.id,
      ...(dueDate && { dueDate }),
      ...(estimateMinutes !== undefined && { estimateMinutes }),
      teamId,
      assigneeId,
    };

    const newTask = await createTask(taskData);
    return NextResponse.json(newTask, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
