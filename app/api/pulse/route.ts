import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { pulseFingerprint, touchLastSeen } from '@/lib/services/pulseService';
import type { PulseResponse } from '@/types/social';

export const dynamic = 'force-dynamic';

const answer = (body: PulseResponse) => NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });

/**
 * GET /api/pulse → { signedIn: false } | { signedIn: true, fingerprint }
 * Always 200 when signed out (no cookie, a bad token, a deleted account): a 401 would start the client's
 * session-expiry flow every 5 s from a background poll. Also records lastSeenAt (online status).
 */
export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return answer({ signedIn: false });
    await connectDB();

    const now = new Date();
    const [exists, fingerprint] = await Promise.all([touchLastSeen(session.id, now), pulseFingerprint(session.id, now)]);
    if (!exists) return answer({ signedIn: false });
    return answer({ signedIn: true, fingerprint });
  } catch (error) {
    // The client keeps its last fingerprint on any failure — nothing refetches because of an error
    return errorResponse(error, request, (m) => m.server.pulse.failed);
  }
}
