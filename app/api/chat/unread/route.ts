import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { getUnread } from '@/lib/services/chatService';
import type { UnreadResponse } from '@/types/chat';

export const dynamic = 'force-dynamic';

/** GET /api/chat/unread → UnreadResponse — the Chat badge: conversations with unread messages + their total */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body: UnreadResponse = await getUnread(session.id);
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.loadUnreadFailed);
  }
}
