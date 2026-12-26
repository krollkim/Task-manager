import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import Avatar from '@/models/mongoDB/Avatar';
import { canSeeProfile } from '@/lib/services/friendService';
import { isUserId } from '@/lib/services/peopleService';

export const dynamic = 'force-dynamic';

/**
 * A user's uploaded photo (signed-in users only). Linked from User.avatar as ?v=<upload time>: every
 * upload gets a new URL, so the bytes behind one URL never change and browsers may keep them a year.
 * `private`: the answer depends on the session cookie, so shared caches must not store it.
 */
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized(request);

    await connectDB();
    // The profile's rule: a photo only for someone whose profile you may see — otherwise the same 404 as
    // "no photo", so the route can't be used to find out which ids are accounts
    const targetId = String(params.id);
    if (!isUserId(targetId) || !(await canSeeProfile(session.id, targetId))) {
      return NextResponse.json({ error: messagesFor(request).server.users.noPhoto }, { status: 404 });
    }
    const avatar = await Avatar.findOne({ userId: targetId });
    if (!avatar) return NextResponse.json({ error: messagesFor(request).server.users.noPhoto }, { status: 404 });

    return new NextResponse(new Uint8Array(avatar.data), {
      status: 200,
      headers: {
        // The type stored at upload, which came from the file's bytes
        'Content-Type': avatar.mime,
        'Content-Length': String(avatar.data.length),
        // Never let a browser second-guess the type (e.g. render bytes as HTML)
        'X-Content-Type-Options': 'nosniff',
        // Opened directly, the response is an image document that may load nothing and run nothing
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Cache-Control': 'private, max-age=31536000, immutable',
        'Last-Modified': avatar.updatedAt.toUTCString(),
      },
    });
  } catch (error) {
    console.error('Avatar read error:', error);
    return errorResponse(error, request, (m) => m.server.users.loadPhotoFailed);
  }
}
