import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { acceptInvite } from '@/lib/services/teamService';
import type { AcceptInviteResponse } from '@/types/social';

/**
 * POST /api/teams/invite/[token]/accept — join the team behind the link (teamService.acceptInvite)
 *   200 { success, data: { workspaceId, role } }   joined
 *   409 { error, code: 'already_member' }          already in that team — the invite stays unused
 *   404 unknown or already used · 410 expired · 401 signed out
 */
export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);

    const { token } = params;
    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: messagesFor(request).server.teams.badToken }, { status: 400 });
    }

    await connectDB();
    const result = await acceptInvite(token, session.id);

    if (result.outcome === 'already-member') {
      return NextResponse.json(
        { error: messagesFor(request).server.teams.alreadyMember, code: 'already_member', workspaceId: result.workspaceId },
        { status: 409 }
      );
    }

    const body: AcceptInviteResponse = { success: true, data: { workspaceId: result.workspaceId, role: result.role } };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.acceptFailed);
  }
}
