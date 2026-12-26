import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError, messagesFor } from '@/lib/httpError';
import { createGroup, listConversations, openDm } from '@/lib/services/chatService';
import type { ConversationResponse, ConversationsResponse } from '@/types/chat';

export const dynamic = 'force-dynamic';

/**
 * GET /api/chat/conversations → ConversationsResponse: my DMs, my groups and the conversation of each of my
 * teams (created on first need), newest activity first, with the last message and my unread count.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body: ConversationsResponse = { conversations: await listConversations(session.id, messagesFor(request)) };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.loadConversationsFailed);
  }
}

/**
 * POST /api/chat/conversations
 * - { type: 'dm', userId } → the DM with a friend / teammate: 201 when it was just created, 200 when it
 *   already existed (also after the friendship / team ended — the history stays readable). Anyone else → 404.
 * - { type: 'group', name, memberIds } → 201; members must be your friends / teammates (anyone else → 404).
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') throw httpError((m) => m.server.invalidBody, 400);

    if (body.type === 'dm') {
      const { conversation, created } = await openDm(session.id, body.userId, messagesFor(request));
      const result: ConversationResponse = { conversation };
      return NextResponse.json(result, { status: created ? 201 : 200 });
    }
    if (body.type === 'group') {
      const result: ConversationResponse = { conversation: await createGroup(session.id, body.name, body.memberIds, messagesFor(request)) };
      return NextResponse.json(result, { status: 201 });
    }
    throw httpError((m) => m.server.chat.badType, 400);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.startFailed);
  }
}
