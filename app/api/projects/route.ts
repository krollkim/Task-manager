import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { createProject, listProjects } from '@/lib/services/projectService';
import type { ProjectListResponse } from '@/types/project';

// Reads the auth cookie → rendered per request, never cached
export const dynamic = 'force-dynamic';

/**
 * GET /api/projects?teamId=<id>[&archived=1] → { projects } (types/project.ProjectListResponse) — the team's
 * projects, newest first, with task counts and the current milestone; archived ones only with archived=1
 * (then included with the rest). Not a member of the team → 404 "Team not found".
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const params = request.nextUrl.searchParams;
    const teamId = params.get('teamId');
    if (!teamId) return NextResponse.json({ error: messagesFor(request).server.projects.teamIdRequired }, { status: 400 });
    const archived = params.get('archived');

    const body: ProjectListResponse = {
      projects: await listProjects(user.id, teamId, archived === '1' || archived === 'true'),
    };
    return NextResponse.json(body, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

/**
 * POST /api/projects { teamId, name, description?, color?, leadId?, startDate?, targetDate?, details?, links? }
 * → 201 { project } with the default stages. The team's 'create' right (403), a member (404 otherwise);
 * every field per lib/projectRules (400 with its sentence); leadId must be a member of the team (400).
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: messagesFor(request).server.projects.nameEmpty }, { status: 400 });
    }
    if (typeof body.teamId !== 'string' || !body.teamId) {
      return NextResponse.json({ error: messagesFor(request).server.projects.teamIdRequired }, { status: 400 });
    }

    const project = await createProject(user.id, body, messagesFor(request));
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
