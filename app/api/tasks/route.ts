import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import type { Messages } from '@/i18n/messages';
import { getTasks, getLinkedTasks, createTask, taskAnswer, type TaskScope } from '@/models/TaskAccessDataService';

// Reads the auth cookie → rendered per request, never cached
export const dynamic = 'force-dynamic';

/** ?scope= → a TaskScope, or the 400 message (in `m`'s language) */
function scopeOf(params: URLSearchParams, m: Messages): TaskScope | string {
  const scope = params.get('scope') || 'mine';
  if (scope === 'mine' || scope === 'personal') return { kind: scope };
  if (scope === 'team') {
    const teamId = params.get('teamId');
    return teamId ? { kind: 'team', teamId } : m.server.tasks.teamScopeNeedsId;
  }
  if (scope === 'project') {
    const projectId = params.get('projectId');
    return projectId ? { kind: 'project', projectId } : m.server.tasks.projectScopeNeedsId;
  }
  return m.server.tasks.badScope;
}

/**
 * GET /api/tasks[?scope=mine|personal|team|project&teamId=…&projectId=…] → Task[] (same shape for every scope)
 *   mine (default): personal tasks + team tasks assigned to me · personal: personal tasks only ·
 *   team: every task of that team (I must be a member — 404 otherwise) · project (Stage 4): every task of
 *   that project (a member of its team — 404 "Project not found" otherwise; archived projects too)
 *   List answers never carry `content`; each task has `hasContent` instead (GET /api/tasks/[id] has it all)
 * GET /api/tasks?linkedNote=<noteId> | ?linkedMeeting=<meetingId> → my personal tasks linking to it (wave 7,
 *   the note / meeting sheets' "Linked tasks"); newest first, same Task shape
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const params = request.nextUrl.searchParams;
    const linkedNote = params.get('linkedNote');
    const linkedMeeting = params.get('linkedMeeting');
    if (linkedNote !== null || linkedMeeting !== null) {
      const id = (linkedNote ?? linkedMeeting ?? '').trim();
      if (!id) return NextResponse.json({ error: messagesFor(request).server.tasks.linkIdRequired }, { status: 400 });
      const tasks = await getLinkedTasks(user.id, linkedNote !== null ? { noteId: id } : { meetingId: id });
      return NextResponse.json(tasks, { status: 200 });
    }

    const scope = scopeOf(params, messagesFor(request));
    if (typeof scope === 'string') return NextResponse.json({ error: scope }, { status: 400 });

    const tasks = await getTasks(user.id, scope);
    return NextResponse.json(tasks, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

/**
 * POST /api/tasks { task, description?, status?, priority?, dueDate?, estimateMinutes?, teamId?, assigneeId?,
 *                   tags?, linkedNoteIds?, linkedMeetingId? }
 * teamId → a team task (member with 'create' rights: 403 otherwise, not a member: 404); assigneeId must be a
 * member of that team (400), personal tasks can't have one (400). tags: ≤ 10 labels of 1–30 characters, no
 * commas (cleaned, case-insensitive duplicates dropped). linkedNoteIds / linkedMeetingId: personal tasks only
 * (400 on a team task), each one of your own notes / meetings (400 otherwise; an occurrence of a recurring
 * meeting links the series).
 * Stage 4: projectId (a team task, a project of that team: 400; archived: 403), milestoneId / stageId of that
 * project (400; stageId sets status to its group, none → the stage for the status), taskType, effort,
 * startDate ('YYYY-MM-DD'), content (lib/projectRules.checkContent). The answer includes content + hasContent.
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: messagesFor(request).server.tasks.titleRequired }, { status: 400 });
    }
    const {
      task,
      description,
      status,
      priority,
      dueDate,
      estimateMinutes,
      teamId,
      assigneeId,
      tags,
      linkedNoteIds,
      linkedMeetingId,
      projectId,
      milestoneId,
      stageId,
      taskType,
      effort,
      startDate,
      content,
    } = body;

    if (!task || typeof task !== 'string' || task.trim() === '') {
      return NextResponse.json(
        { error: messagesFor(request).server.tasks.titleRequired },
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
      // Checked by createTask (shape, limits, ownership) — anything wrong answers 400 with the reason
      tags,
      linkedNoteIds,
      linkedMeetingId,
      // Stage 4 — checked by createTask (lib/projectRules + the project's team / stages / milestones)
      projectId,
      milestoneId,
      stageId,
      taskType,
      effort,
      startDate,
      content,
    };

    const newTask = await createTask(taskData);
    return NextResponse.json(taskAnswer(newTask), { status: 201 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
