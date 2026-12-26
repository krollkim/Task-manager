import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { canonicalTimeZone, getTaskStats } from '@/lib/services/statsService';
import { weekStartParam } from '@/lib/weekStart';

// Reads the auth cookie → rendered per request, never cached
export const dynamic = 'force-dynamic';

/**
 * GET /api/stats?tz=<IANA zone>[&weekStart=0|1]
 * Everything the Charts page shows, for the signed-in user's own tasks, in one answer.
 * `tz` is the browser's zone (Intl…resolvedOptions().timeZone) so days split at the user's
 * midnight; left out → UTC days; not a zone → 400. `weekStart` = the first day of the weekly buckets:
 * 0 Sunday (Hebrew), 1 Monday (the default; anything else counts as 1).
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const requested = request.nextUrl.searchParams.get('tz');
    const timeZone = requested ? canonicalTimeZone(requested) : 'UTC';
    if (!timeZone) {
      return NextResponse.json({ error: messagesFor(request).server.stats.unknownZone }, { status: 400 });
    }

    await connectDB();
    const weekStart = weekStartParam(request.nextUrl.searchParams.get('weekStart'));
    const stats = await getTaskStats(user.id, timeZone, new Date(), weekStart);
    return NextResponse.json(stats, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.serverError);
  }
}
