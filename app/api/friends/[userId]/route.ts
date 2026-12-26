import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { removeFriendship } from '@/lib/services/friendService';

/**
 * DELETE /api/friends/[userId] → { removed: 'declined' | 'cancelled' | 'unfriended' | null, friendship: 'none' }
 * Declines their request, cancels mine, or unfriends — whatever exists between us. Nothing → a no-op 200.
 */
export async function DELETE(request: NextRequest, { params }: { params: { userId: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    return NextResponse.json(await removeFriendship(session.id, params.userId));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.friends.updateFailed);
  }
}
