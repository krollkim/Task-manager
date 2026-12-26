import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, httpError } from '@/lib/httpError';
import { applyOps, checkOps } from '@/lib/services/whiteboardService';
import { WB_LIMITS } from '@/types/whiteboard';

export const dynamic = 'force-dynamic';

/** The body as JSON, refusing anything over the cap (413) before parsing it — and unreadable JSON (400) */
async function readBody(request: NextRequest): Promise<unknown> {
  const declared = Number(request.headers.get('content-length'));
  if (declared > WB_LIMITS.bodyMaxBytes) throw httpError((m) => m.server.whiteboard.tooManyChanges, 413);
  const text = await request.text();
  // Length in UTF-16 units ≤ bytes for anything that matters here (a chunked body has no Content-Length)
  if (text.length > WB_LIMITS.bodyMaxBytes) throw httpError((m) => m.server.whiteboard.tooManyChanges, 413);
  try {
    return JSON.parse(text);
  } catch {
    throw httpError((m) => m.server.whiteboard.badJson, 400);
  }
}

/**
 * POST /api/whiteboards/[teamId]/ops { upserts: WbElementData[], deletes: string[] } → WhiteboardOpsResponse
 * Applies the batch (last write wins per element) and answers the sequence number it was stamped with.
 * Not in the team: 404; may not edit (members while the team doesn't let members edit): 403; an invalid
 * op, more than 200 ops or a full board: 400; a body over 4 MB: 413.
 */
export async function POST(request: NextRequest, { params }: { params: { teamId: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    const ops = checkOps(await readBody(request));
    await connectDB();

    return NextResponse.json(await applyOps(session.id, params.teamId, ops));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.whiteboard.saveFailed);
  }
}
