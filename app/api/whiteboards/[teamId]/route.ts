import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { checkSince, readBoard } from '@/lib/services/whiteboardService';

export const dynamic = 'force-dynamic';

/**
 * GET /api/whiteboards/[teamId][?since=<seq>] → WhiteboardSyncResponse
 * No since: every live element (full: true). since: the elements changed after it, tombstones included.
 * [teamId] = the team's workspace id. Not in the team (or no such team): 404. A bad since: 400.
 */
export async function GET(request: NextRequest, { params }: { params: { teamId: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    const since = checkSince(request.nextUrl.searchParams.get('since'));
    await connectDB();

    return NextResponse.json(await readBoard(session.id, params.teamId, since, messagesFor(request)), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.whiteboard.loadFailed);
  }
}
