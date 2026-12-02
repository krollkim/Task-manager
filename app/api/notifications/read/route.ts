import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { markNotificationsRead } from '@/lib/services/notificationService';

/**
 * POST /api/notifications/read { ids: string[] } | { all: true } → { updated }
 * Only the signed-in user's own notifications change, whatever ids are sent.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();

    const body = await request.json().catch(() => null);
    const ids = Array.isArray(body?.ids) ? body.ids.filter((id: unknown): id is string => typeof id === 'string') : null;
    if (body?.all !== true && !ids?.length) {
      return NextResponse.json({ error: 'Send { ids: [...] } or { all: true }' }, { status: 400 });
    }

    await connectDB();
    const updated = await markNotificationsRead(session.id, body.all === true ? 'all' : { ids: ids.slice(0, 100) });
    return NextResponse.json({ updated });
  } catch (error) {
    return errorResponse(error, 'Could not update notifications');
  }
}
