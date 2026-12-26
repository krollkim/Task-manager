import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError, messagesFor } from '@/lib/httpError';
import { PROFILE_NOT_FOUND, getProfile } from '@/lib/services/friendService';

export const dynamic = 'force-dynamic';

/**
 * GET /api/users/[id] → ProfileResponse (types/social.ts): public profile + online, member since, friendship
 * state and shared teams. Visible to yourself, teammates, friends and pending requests either way; for
 * anyone else — and for an id that doesn't exist — the same 404, so the answer never reveals an account.
 */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const profile = await getProfile(session.id, params.id, messagesFor(request));
    if (!profile) throw httpError(PROFILE_NOT_FOUND, 404);
    return NextResponse.json(profile);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.users.loadProfileFailed);
  }
}
