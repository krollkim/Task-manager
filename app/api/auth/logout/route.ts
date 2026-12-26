import { NextResponse } from 'next/server';
import { clearAuthCookie } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';

export async function POST(request: Request) {
  try {
    const response = NextResponse.json(
      { msg: messagesFor(request).server.auth.loggedOut },
      { status: 200 }
    );

    await clearAuthCookie(response);
    return response;
  } catch (error) {
    console.error('Logout error:', error);
    return errorResponse(error, request, (m) => m.server.serverError);
  }
}
