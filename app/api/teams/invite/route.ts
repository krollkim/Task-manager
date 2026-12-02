import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { createInvite } from '@/lib/services/teamService';
import { toIso } from '@/lib/services/peopleService';
import type { InviteResponse } from '@/types/social';

// Base of the /join link: an explicit NEXT_PUBLIC_APP_URL wins, otherwise the address this request came
// in on (dev: http://localhost:3002, production: the deployed domain)
const appUrlFor = (request: NextRequest) =>
  (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '');

/**
 * POST /api/teams/invite { email }
 * An invite into the signed-in user's own team (the team id comes from the session, never the body).
 * 201 new link, 200 the live link this address already has.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();
    await connectDB();

    const body = await request.json().catch(() => null);
    const email = body?.email;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 });
    }

    const { invite, created } = await createInvite(session.id, email);
    const response: InviteResponse = {
      inviteUrl: `${appUrlFor(request)}/join/${invite.token}`,
      invite: { email: invite.email, expiresAt: toIso(invite.expiresAt) ?? '' },
    };
    return NextResponse.json(response, { status: created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error, 'Invite failed');
  }
}
