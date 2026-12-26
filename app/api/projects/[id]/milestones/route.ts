import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { createMilestone, listMilestones } from '@/lib/services/projectService';
import type { MilestoneListResponse } from '@/types/project';

export const dynamic = 'force-dynamic';

/** GET /api/projects/[id]/milestones → { milestones } in order */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body: MilestoneListResponse = { milestones: await listMilestones(user.id, params.id) };
    return NextResponse.json(body, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

/**
 * POST /api/projects/[id]/milestones { name, description?, startDate?, endDate? } → 201 { milestone }, added
 * last. The project's 'edit' right (403); an archived project → 403; end before start → 400.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: messagesFor(request).server.projects.milestoneNameEmpty }, { status: 400 });
    }

    const milestone = await createMilestone(user.id, params.id, body, messagesFor(request));
    return NextResponse.json({ milestone }, { status: 201 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
