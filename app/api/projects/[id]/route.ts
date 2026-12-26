import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { deleteProject, getProject, updateProject } from '@/lib/services/projectService';
import type { ProjectResponse } from '@/types/project';

export const dynamic = 'force-dynamic';

// A project of a team you're not in answers 404 "Project not found", exactly like a missing one; one you see
// but may not change answers 403 (lib/services/projectService).

/** GET /api/projects/[id] → { project, milestones } (archived projects are readable) */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body: ProjectResponse = await getProject(user.id, params.id);
    return NextResponse.json(body, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

/**
 * PATCH /api/projects/[id] (types/project.ProjectUpdateInput) → { project }. Details / links / dates / lead:
 * 'edit'; stages, { archived }: 'manage' (owner / admins). A changed stage list moves the tasks of deleted /
 * regrouped stages. An archived project accepts only { archived: false } → 403 "This project is archived".
 */
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: messagesFor(request).server.nothingToChange }, { status: 400 });
    }

    const project = await updateProject(user.id, params.id, body, messagesFor(request));
    return NextResponse.json({ project }, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

/** DELETE /api/projects/[id] (owner / admins) → { ok, movedTasks } — its tasks go to the team board */
export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    return NextResponse.json(await deleteProject(user.id, params.id), { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
