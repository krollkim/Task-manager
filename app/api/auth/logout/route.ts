import { NextResponse } from 'next/server';
import { clearAuthCookie } from '@/lib/auth';
import { errorResponse } from '@/lib/httpError';

export async function POST() {
  try {
    const response = NextResponse.json(
      { msg: 'Logged out successfully' },
      { status: 200 }
    );

    await clearAuthCookie(response);
    return response;
  } catch (error) {
    console.error('Logout error:', error);
    return errorResponse(error, 'Server error');
  }
}
