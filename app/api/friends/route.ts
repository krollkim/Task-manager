import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { listFriends, sendFriendRequest } from '@/lib/services/friendService';
import type { FriendshipResponse, FriendsResponse } from '@/types/social';

export const dynamic = 'force-dynamic';

/** GET /api/friends → { friends, incoming, outgoing } (public profiles) */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body: FriendsResponse = await listFriends(session.id);
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.friends.loadFailed);
  }
}

/**
 * POST /api/friends { userId } → { friendship } — send a request ('outgoing'), or accept theirs if they
 * already asked ('friends'). Only to someone you share a team with; anyone else → 404 "Profile not found".
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === 'string' ? body.userId : '';
    const result: FriendshipResponse = { friendship: await sendFriendRequest(session.id, userId) };
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.friends.requestFailed);
  }
}
