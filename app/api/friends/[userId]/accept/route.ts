import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { acceptFriendRequest } from '@/lib/services/friendService';
import type { FriendshipResponse } from '@/types/social';

/** POST /api/friends/[userId]/accept → { friendship: 'friends' } — 404 when they have no request waiting */
export async function POST(request: NextRequest, { params }: { params: { userId: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body: FriendshipResponse = { friendship: await acceptFriendRequest(session.id, params.userId) };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.friends.acceptFailed);
  }
}
