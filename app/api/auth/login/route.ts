import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { signToken, setAuthCookie } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { toAccountUser } from '@/lib/publicUser';
import User from '@/models/mongoDB/User';
import bcrypt from 'bcryptjs';

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: messagesFor(request).server.auth.credentialsRequired },
        { status: 400 }
      );
    }

    // Emails are case-insensitive: normalize, and match case-insensitively so accounts saved
    // before normalization (e.g. "Kim@x.com") still sign in with "kim@x.com"
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).collation({ locale: 'en', strength: 2 });
    if (!user) {
      return NextResponse.json(
        { error: messagesFor(request).server.auth.invalidCredentials },
        { status: 400 }
      );
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return NextResponse.json(
        { error: messagesFor(request).server.auth.invalidCredentials },
        { status: 400 }
      );
    }

    const token = signToken(user._id.toString());

    const response = NextResponse.json(
      // The whole account (same shape as /api/auth/me): the photo, color and sign-in methods show at once
      { user: toAccountUser(user) },
      { status: 200 }
    );

    await setAuthCookie(token, response);
    return response;
  } catch (error) {
    console.error('Login error:', error);
    return errorResponse(error, request, (m) => m.server.serverError);
  }
}
