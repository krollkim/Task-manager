import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { canonicalTimeZone, getTaskStats } from '@/lib/services/statsService';

// Reads the auth cookie → rendered per request, never cached
export const dynamic = 'force-dynamic';

/**
 * GET /api/stats?tz=<IANA zone>
 * Everything the Charts page shows, for the signed-in user's own tasks, in one answer.
 * `tz` is the browser's zone (Intl…resolvedOptions().timeZone) so days split at the user's
 * midnight; left out → UTC days; not a zone → 400.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized();

    const requested = request.nextUrl.searchParams.get('tz');
    const timeZone = requested ? canonicalTimeZone(requested) : 'UTC';
    if (!timeZone) {
      return NextResponse.json({ error: 'Unknown time zone' }, { status: 400 });
    }

    await connectDB();
    const stats = await getTaskStats(user.id, timeZone);
    return NextResponse.json(stats, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error, 'Server error');
  }
}
