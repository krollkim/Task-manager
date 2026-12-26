import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { markConversationRead } from '@/lib/services/chatService';

export const dynamic = 'force-dynamic';

/** POST /api/chat/conversations/[id]/read → { unreadCount } — everything up to now is read */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    return NextResponse.json(await markConversationRead(session.id, params.id));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.markReadFailed);
  }
}
