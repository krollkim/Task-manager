import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError } from '@/lib/httpError';
import { getPendingInvites, getTeamsForUser, isTeamMember } from '@/lib/services/teamService';
import { toIso } from '@/lib/services/peopleService';

export const dynamic = 'force-dynamic';

/**
 * GET /api/teams[?workspaceId=…]
 * The signed-in user's teams (members as public profiles) + the live invites of their own team.
 * A workspaceId from the query must be one of the user's teams (404 otherwise).
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();
    await connectDB();

    const workspaceId = request.nextUrl.searchParams.get('workspaceId') || undefined;
    if (workspaceId && !(await isTeamMember(session.id, workspaceId))) throw httpError('Team not found', 404);

    const [teams, invites] = await Promise.all([
      getTeamsForUser(session.id, workspaceId),
      // Only the owner sees their team's invites (they hold other people's addresses)
      !workspaceId || workspaceId === session.id ? getPendingInvites(session.id) : Promise.resolve([]),
    ]);

    return NextResponse.json({
      teams,
      pendingInvites: invites.map((invite) => ({
        id: invite._id,
        email: invite.email,
        createdAt: toIso(invite.createdAt),
        expiresAt: toIso(invite.expiresAt),
      })),
    });
  } catch (error) {
    return errorResponse(error, 'Could not load your teams');
  }
}
