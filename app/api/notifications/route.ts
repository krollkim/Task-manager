import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { listNotifications } from '@/lib/services/notificationService';

export const dynamic = 'force-dynamic';

/** GET /api/notifications → { notifications (latest 30, actor as public profile), unreadCount } */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);
    await connectDB();

    return NextResponse.json(await listNotifications(session.id));
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.notifications.loadFailed);
  }
}
