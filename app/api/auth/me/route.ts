import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import { ACCOUNT_USER_FIELDS, toAccountUser } from '@/lib/publicUser';
import User from '@/models/mongoDB/User';

// Reads the auth cookie — never prerender at build time
export const dynamic = 'force-dynamic';

/** The signed-in user's own account (lib/publicUser.ts AccountUser) — what AuthContext keeps */
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) {
      return respondUnauthorized(request);
    }

    const userData = await User.findById(user.id).select(ACCOUNT_USER_FIELDS).lean();
    if (!userData) {
      return respondUnauthorized(request);
    }

    return NextResponse.json({ user: toAccountUser(userData) }, { status: 200 });
  } catch (error) {
    console.error('Auth check error:', error);
    return errorResponse(error, request, (m) => m.server.serverError);
  }
}
