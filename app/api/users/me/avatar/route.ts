import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { ACCOUNT_USER_FIELDS, toAccountUser } from '@/lib/publicUser';
import Avatar, { type AvatarMime } from '@/models/mongoDB/Avatar';
import User from '@/models/mongoDB/User';

export const dynamic = 'force-dynamic';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
// Room for the multipart boundaries and part headers around the file
const MAX_BODY_BYTES = MAX_PHOTO_BYTES + 64 * 1024;

const TOO_LARGE = 'Photos can be at most 5 MB.';
const WRONG_TYPE = 'Upload a JPEG, PNG or WebP image.';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * The image type from the file's first bytes (magic numbers). The file name and the Content-Type the
 * browser sends are whatever the sender says, so neither is looked at. SVG is not accepted on purpose:
 * it can carry script.
 */
function sniffImageType(bytes: Uint8Array): AvatarMime | null {
  const startsWith = (sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // RIFF....WEBP
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

/**
 * The request body, or null when it's larger than `limit`. Route handlers have no body size limit of
 * their own and formData() would buffer whatever arrives, so the body is read here with a cap first.
 *
 * The stream is never cancelled: cancelling a request body mid-read made undici (Node 24) throw an
 * uncaught "ReadableStream is already closed" in testing, and in the server that would end the process.
 * - Content-Length over the limit (browsers always send it with a file) → refused without reading a byte;
 *   Node discards the unread body after the answer.
 * - No Content-Length (chunked) → read on, keeping nothing past the limit, and refused at the end; past
 *   DRAIN_LIMIT the rest is simply left unread.
 */
const DRAIN_LIMIT = 32 * 1024 * 1024;

async function readBodyCapped(request: NextRequest, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      chunks.length = 0;
      if (total > DRAIN_LIMIT) break;
      continue;
    }
    chunks.push(value);
  }
  reader.releaseLock();
  if (total > limit) return null;

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/**
 * Upload or replace your photo: multipart form data with the image in the field "file". The Settings page
 * sends a 256×256 JPEG / WebP it has already cropped; the server only checks and stores it.
 * Answers { user } with User.avatar = /api/users/<id>/avatar?v=<ms> — a new URL for every upload, so
 * browsers that cached the old photo (cached for a year) fetch the new one.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();

    const body = await readBodyCapped(request, MAX_BODY_BYTES);
    if (!body) return fail(TOO_LARGE, 413);

    let form: FormData;
    try {
      form = await new Response(body, {
        headers: { 'content-type': request.headers.get('content-type') ?? '' },
      }).formData();
    } catch {
      return fail('Send the photo as multipart form data in the field "file".', 400);
    }

    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return fail('Send the photo as multipart form data in the field "file".', 400);
    }
    if (file.size === 0) return fail('That file is empty.', 400);
    if (file.size > MAX_PHOTO_BYTES) return fail(TOO_LARGE, 413);

    const data = Buffer.from(await file.arrayBuffer());
    const mime = sniffImageType(data);
    if (!mime) return fail(WRONG_TYPE, 415);

    await connectDB();
    const updatedAt = new Date();
    await Avatar.findOneAndUpdate(
      { userId: session.id },
      { $set: { mime, data, size: data.length, updatedAt } },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    const user = await User.findByIdAndUpdate(
      session.id,
      { $set: { avatar: `/api/users/${session.id}/avatar?v=${updatedAt.getTime()}` } },
      { returnDocument: 'after' }
    )
      .select(ACCOUNT_USER_FIELDS)
      .lean();
    if (!user) {
      // The account is gone (deleted while signed in) — don't keep its photo
      await Avatar.deleteOne({ userId: session.id });
      return respondUnauthorized();
    }

    return NextResponse.json({ user: toAccountUser(user) });
  } catch (error) {
    console.error('Avatar upload error:', error);
    return errorResponse(error, 'Could not save your photo');
  }
}

/**
 * Remove your photo: deletes the uploaded one and clears User.avatar — also a Google picture, so after
 * this you're shown as your first letter on your color everywhere. Answers { user }; removing when there
 * is no photo is not an error.
 */
export async function DELETE(request: NextRequest) {
  try {
    const session = await getAuthenticatedUser(request);
    if (!session) return respondUnauthorized();

    await connectDB();
    await Avatar.deleteOne({ userId: session.id });
    const user = await User.findByIdAndUpdate(session.id, { $unset: { avatar: '' } }, { returnDocument: 'after' })
      .select(ACCOUNT_USER_FIELDS)
      .lean();
    if (!user) return respondUnauthorized();

    return NextResponse.json({ user: toAccountUser(user) });
  } catch (error) {
    console.error('Avatar delete error:', error);
    return errorResponse(error, 'Could not remove your photo');
  }
}
