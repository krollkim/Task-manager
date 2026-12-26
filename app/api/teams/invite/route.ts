import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { createInvite } from '@/lib/services/teamService';
import { toIso } from '@/lib/services/peopleService';
import type { InviteResponse } from '@/types/social';

// Base of the /join link: an explicit NEXT_PUBLIC_APP_URL wins, otherwise the address this request came
// in on (dev: http://localhost:3002, production: the deployed domain)
const appUrlFor = (request: NextRequest) =>
  (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '');

/**
 * POST /api/teams/invite { email, teamId? }
 * An invite into the signed-in user's own team (teamId left out), or into a team they are the owner / an
 * admin of (another role: 403, not their team: 404 — teamService.createInvite checks it against TeamMember).
 * 201 new link, 200 the live link this address already has in that team.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body = await request.json().catch(() => null);
    const email = body?.email;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json({ error: messagesFor(request).server.teams.validEmailRequired }, { status: 400 });
    }

    const teamId = body?.teamId;
    if (teamId !== undefined && teamId !== null && (typeof teamId !== 'string' || !teamId)) {
      return NextResponse.json({ error: messagesFor(request).server.teams.teamIdNotId }, { status: 400 });
    }

    const { invite, created } = await createInvite(session.id, email, teamId || session.id);
    const response: InviteResponse = {
      inviteUrl: `${appUrlFor(request)}/join/${invite.token}`,
      invite: { email: invite.email, expiresAt: toIso(invite.expiresAt) ?? '', workspaceId: invite.workspaceId },
    };
    return NextResponse.json(response, { status: created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.inviteFailed);
  }
}
