import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { getTeamConversation } from '@/lib/services/chatService';
import type { ConversationResponse } from '@/types/chat';

export const dynamic = 'force-dynamic';

/** GET /api/chat/team/[teamId] → ConversationResponse — the team's conversation (created on first need); not in the team → 404 */
export async function GET(request: NextRequest, { params }: { params: { teamId: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    const body: ConversationResponse = { conversation: await getTeamConversation(session.id, params.teamId, messagesFor(request)) };
    return NextResponse.json(body);
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.chat.openTeamFailed);
  }
}
