import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { errorResponse, messagesFor } from '@/lib/httpError';
import Invite from '@/models/mongoDB/Invite';

export const dynamic = 'force-dynamic';

/** "dana.levi@gmail.com" → "d***@gmail.com" */
const maskEmail = (email: string) => {
  const at = email.lastIndexOf('@');
  return at > 0 ? `${email[0]}***${email.slice(at)}` : '***';
};

/**
 * GET /api/teams/invite/[token] — public: the join page checks a link before asking a signed-out visitor
 * to sign in, and names the address it was sent to. Accepting is POST …/[token]/accept (the duplicate,
 * unchecked POST that used to live here was removed — nothing called it).
 */
export async function GET(request: NextRequest, { params }: { params: { token: string } }) {
  try {
    await connectDB();

    const invite = await Invite.findOne({ token: params.token, status: 'pending' }).select('email expiresAt').lean();
    if (!invite || !(invite.expiresAt > new Date())) {
      return NextResponse.json({ error: messagesFor(request).server.teams.inviteInvalid }, { status: 404 });
    }

    // Masked: anyone holding the link may open it (decision 3), so it shows enough to recognise your own
    // address, not enough to learn someone else's
    return NextResponse.json({ email: maskEmail(invite.email) });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.teams.checkFailed);
  }
}
