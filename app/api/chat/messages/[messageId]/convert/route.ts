import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError, messagesFor } from '@/lib/httpError';
import { convertMessage } from '@/lib/services/chatService';

export const dynamic = 'force-dynamic';

/**
 * POST /api/chat/messages/[messageId]/convert { to: 'task' | 'note', tz? } → 201 { task } | { note }
 * (types/chat.ts ConvertMessageResponse — the same task / note shape the task and note routes answer with).
 * A personal item of the caller; only from a message of a conversation they're in (otherwise 404).
 */
export async function POST(request: NextRequest, { params }: { params: { messageId: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw httpError((m) => m.server.invalidBody, 400);
    return NextResponse.json(await convertMessage(session.id, params.messageId, body, messagesFor(request)), { status: 201 });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.convertFailed);
  }
}
