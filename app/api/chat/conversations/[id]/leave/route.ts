import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { leaveGroup } from '@/lib/services/chatService';

export const dynamic = 'force-dynamic';

/**
 * POST /api/chat/conversations/[id]/leave → { left: true }. Groups only (dm / team → 400). The last admin
 * leaving hands the group to the longest-standing member; the last member leaving deletes it.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    return NextResponse.json(await leaveGroup(session.id, params.id));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.leaveFailed);
  }
}
