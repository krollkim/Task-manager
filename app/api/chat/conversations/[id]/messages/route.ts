import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError, messagesFor } from '@/lib/httpError';
import { listMessages, sendMessage } from '@/lib/services/chatService';
import type { ChatMessageView, MessagesResponse } from '@/types/chat';

export const dynamic = 'force-dynamic';

/**
 * GET /api/chat/conversations/[id]/messages[?after=<messageId> | ?before=<messageId>][&limit=50] → MessagesResponse
 * Oldest first. No cursor = the newest page; before = older page; after = newer ones (the open thread's poll).
 * limit 1–100 (default 50). An unknown cursor → 400.
 */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const query = request.nextUrl.searchParams;
    const body: MessagesResponse = await listMessages(session.id, params.id, {
      after: query.get('after'),
      before: query.get('before'),
      limit: query.get('limit'),
    }, messagesFor(request));
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.loadMessagesFailed);
  }
}

/**
 * POST /api/chat/conversations/[id]/messages { text, clientId? } → { message } — 201; 200 with the first
 * message when this clientId was already sent here (a retry). Text 1–4000 characters after trimming.
 * A DM whose people are no longer friends / teammates → 403 "You can no longer message <name>".
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw httpError((m) => m.server.invalidBody, 400);
    const { message, created } = await sendMessage(session.id, params.id, body, messagesFor(request));
    const result: { message: ChatMessageView } = { message };
    return NextResponse.json(result, { status: created ? 201 : 200 });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.sendFailed);
  }
}
