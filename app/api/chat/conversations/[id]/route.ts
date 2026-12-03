import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError } from '@/lib/httpError';
import { getConversation, updateGroup } from '@/lib/services/chatService';
import type { ConversationDetailResponse } from '@/types/chat';

export const dynamic = 'force-dynamic';

/** GET /api/chat/conversations/[id] → ConversationDetailResponse (not a member → 404, same as missing) */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();
    await connectDB();

    const body: ConversationDetailResponse = await getConversation(session.id, params.id);
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, 'Could not load the conversation');
  }
}

/**
 * PATCH /api/chat/conversations/[id] { name?, addMemberIds?, removeMemberIds? } → ConversationDetailResponse
 * Groups only (dm / team → 400), admins only (a member → 403). Added people must be the admin's friends /
 * teammates (anyone else → 404). Removing yourself → 400 (use …/leave).
 */
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();
    await connectDB();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw httpError('Invalid request body', 400);
    const result: ConversationDetailResponse = await updateGroup(session.id, params.id, body);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'Could not change the group');
  }
}
