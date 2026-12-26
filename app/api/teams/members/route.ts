import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError, messagesFor } from '@/lib/httpError';
import { ensureOwnTeam, getTeamsForUser, isTeamMember } from '@/lib/services/teamService';
import type { TeamsResponse } from '@/types/social';

export const dynamic = 'force-dynamic';

/**
 * GET /api/teams/members[?workspaceId=…]
 * The signed-in user's teams (always at least their own — same rule as GET /api/teams), each with its
 * members: public profile, role, online (seen in the last 60 s), joinedAt. Derived from the session; a
 * workspaceId from the query must be one of the user's teams.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    await ensureOwnTeam(session.id);
    const workspaceId = request.nextUrl.searchParams.get('workspaceId') || undefined;
    if (workspaceId && !(await isTeamMember(session.id, workspaceId))) throw httpError((m) => m.server.teams.notFound, 404);

    const body: TeamsResponse = { teams: await getTeamsForUser(session.id, workspaceId, messagesFor(request)) };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.loadTeamFailed);
  }
}
