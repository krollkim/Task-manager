import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { changeMemberRole, getTeamResponse, removeMember } from '@/lib/services/teamService';
import type { RemoveMemberResponse } from '@/types/social';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string; userId: string } };

/**
 * PATCH /api/teams/[id]/members/[userId] { role: 'admin' | 'member' } → TeamResponse
 * lib/teamPermissions.canChangeRole: the owner and admins; the owner's role never changes (403); same role
 * again = no change; not in the team / no such member: 404; another role: 400. The person is notified.
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body = await request.json().catch(() => null);
    await changeMemberRole(session.id, params.id, params.userId, body?.role);
    return NextResponse.json(await getTeamResponse(session.id, params.id, messagesFor(request)));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.changeRoleFailed);
  }
}

/**
 * DELETE /api/teams/[id]/members/[userId] → RemoveMemberResponse
 * Remove someone (owner / admins) or leave ([userId] = yourself, anyone but the owner). The owner can't be
 * removed (403). Their tasks in this team that were assigned to them become unassigned.
 */
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const result = await removeMember(session.id, params.id, params.userId);
    const body: RemoveMemberResponse = { removed: true, ...result };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.removeFailed);
  }
}
