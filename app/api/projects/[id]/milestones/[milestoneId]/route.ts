import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { deleteMilestone, updateMilestone } from '@/lib/services/projectService';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string; milestoneId: string } };

/** PATCH /api/projects/[id]/milestones/[milestoneId] { name?, description?, startDate?, endDate? } → { milestone } */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: messagesFor(request).server.nothingToChange }, { status: 400 });
    }

    const milestone = await updateMilestone(user.id, params.id, params.milestoneId, body, messagesFor(request));
    return NextResponse.json({ milestone }, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

/**
 * DELETE /api/projects/[id]/milestones/[milestoneId] → { ok, unassignedTasks } — its tasks stay in the project
 * without a milestone; the remaining milestones are numbered 0..n-1 again
 */
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    return NextResponse.json(await deleteMilestone(user.id, params.id, params.milestoneId), { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
