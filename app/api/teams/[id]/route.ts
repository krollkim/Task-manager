import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { checkTeamSettings, getTeamResponse, updateTeamSettings } from '@/lib/services/teamService';

export const dynamic = 'force-dynamic';

/**
 * GET /api/teams/[id] → TeamResponse { team, pendingInvites } — [id] = the workspace id. Not in the team: 404.
 */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    return NextResponse.json(await getTeamResponse(session.id, params.id, messagesFor(request)));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.loadFailed);
  }
}

/**
 * PATCH /api/teams/[id] { name?, permissions?: { membersCanEdit?, membersCanDelete? } } → TeamResponse
 * Owner and admins only (403); not in the team: 404; a bad body: 400. name '' = back to the default name.
 */
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const patch = checkTeamSettings(await request.json().catch(() => null));
    await updateTeamSettings(session.id, params.id, patch);
    return NextResponse.json(await getTeamResponse(session.id, params.id, messagesFor(request)));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.saveSettingsFailed);
  }
}
