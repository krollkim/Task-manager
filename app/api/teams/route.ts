import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { isTeamAdmin } from '@/lib/teamPermissions';
import {
  ensureOwnTeam,
  getPendingInviteViews,
  getTeamsForUser,
  requireTeamAccess,
} from '@/lib/services/teamService';
import type { TeamsWithInvitesResponse } from '@/types/social';

export const dynamic = 'force-dynamic';

/**
 * GET /api/teams[?workspaceId=…]
 * The signed-in user's teams (members as public profiles) — always at least their own team, created here on
 * first need, so Spaces shows "your team" even before anyone was invited. pendingInvites: the live invites of
 * the user's own team, or (with workspaceId) of that team when the user is its owner / an admin — invites
 * hold other people's addresses. A workspaceId from the query must be one of the user's teams (404 otherwise).
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    await ensureOwnTeam(session.id);
    const workspaceId = request.nextUrl.searchParams.get('workspaceId') || undefined;
    const access = workspaceId ? await requireTeamAccess(session.id, workspaceId) : null;
    const invitesOf = access ? (isTeamAdmin(access.role) ? access.workspaceId : null) : session.id;

    const [teams, pendingInvites] = await Promise.all([
      getTeamsForUser(session.id, workspaceId, messagesFor(request)),
      invitesOf ? getPendingInviteViews(invitesOf) : Promise.resolve([]),
    ]);

    const body: TeamsWithInvitesResponse = { teams, pendingInvites };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.loadTeamsFailed);
  }
}
