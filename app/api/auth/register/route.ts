import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { signToken, setAuthCookie } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';
import User from '@/models/mongoDB/User';
import { passwordProblem } from '@/utils/passwordRules';

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const { name, email, password } = await request.json();

    // Validation
    if (!name || !email || !password) {
      return NextResponse.json(
        { error: 'Name, email, and password are required' },
        { status: 400 }
      );
    }
    const weak = passwordProblem(password);
    if (weak) return NextResponse.json({ error: weak }, { status: 400 });

    // Check if user already exists
    // One account per address regardless of case ("Kim@x.com" == "kim@x.com")
    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail }).collation({ locale: 'en', strength: 2 });
    if (existing) {
      return NextResponse.json(
        { error: 'Email already exists' },
        { status: 400 }
      );
    }

    // Create user (the User model's pre-save hook hashes the password)
    const user = await User.create({
      name,
      email: normalizedEmail,
      password,
    });

    // Generate JWT token
    const token = signToken(user._id.toString());

    // Create response and set cookie
    const response = NextResponse.json(
      { user: { id: user._id, name: user.name, email: user.email } },
      { status: 201 }
    );

    await setAuthCookie(token, response);
    return response;
  } catch (error) {
    console.error('Register error:', error);
    return errorResponse(error, 'Server error');
  }
}
