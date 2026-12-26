import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { signToken, setAuthCookie } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { toAccountUser } from '@/lib/publicUser';
import User from '@/models/mongoDB/User';
import { passwordProblem } from '@/utils/passwordRules';
import { localeFromRequest } from '@/i18n/server';

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const { name, email, password } = await request.json();

    // Validation
    if (!name || !email || !password) {
      return NextResponse.json(
        { error: messagesFor(request).server.auth.registerRequired },
        { status: 400 }
      );
    }
    const weak = passwordProblem(password, undefined, messagesFor(request));
    if (weak) return NextResponse.json({ error: weak }, { status: 400 });

    // Check if user already exists
    // One account per address regardless of case ("Kim@x.com" == "kim@x.com")
    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail }).collation({ locale: 'en', strength: 2 });
    if (existing) {
      return NextResponse.json(
        { error: messagesFor(request).server.auth.emailExists },
        { status: 400 }
      );
    }

    // Create user (the User model's pre-save hook hashes the password)
    const user = await User.create({
      name,
      email: normalizedEmail,
      password,
      // The language the sign-up page was shown in (its cookie, else the browser's languages)
      locale: localeFromRequest(request),
    });

    // Generate JWT token
    const token = signToken(user._id.toString());

    // Create response and set cookie
    const response = NextResponse.json(
      // The whole account (same shape as /api/auth/me): the photo, color and sign-in methods show at once
      { user: toAccountUser(user) },
      { status: 201 }
    );

    await setAuthCookie(token, response);
    return response;
  } catch (error) {
    console.error('Register error:', error);
    return errorResponse(error, request, (m) => m.server.serverError);
  }
}
