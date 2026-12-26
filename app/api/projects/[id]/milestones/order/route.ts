import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { reorderMilestones } from '@/lib/services/projectService';
import type { MilestoneListResponse } from '@/types/project';

export const dynamic = 'force-dynamic';

/**
 * POST /api/projects/[id]/milestones/order { ids } → { milestones } in the new order. `ids` = every milestone
 * of the project exactly once (400 otherwise); the project's 'edit' right.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json().catch(() => null);
    const response: MilestoneListResponse = {
      milestones: await reorderMilestones(user.id, params.id, body && typeof body === 'object' ? body.ids : undefined),
    };
    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
