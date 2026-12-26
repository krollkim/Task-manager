import { NextRequest, NextResponse } from 'next/server';
import { errorText, messagesFor } from '@/lib/httpError';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { getAgendaForDay } from '@/lib/services/agendaService';

/**
 * GET /api/agenda/day?date=YYYY-MM-DD
 *
 * Fetch agenda (tasks, notes, meetings) for a specific day.
 * Returns items sorted by category and relevance:
 *   - Meetings: by startTime
 *   - Tasks: by priority
 *   - Notes: by createdAt (descending)
 */
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const date = request.nextUrl.searchParams.get('date');

    if (!date) {
      return NextResponse.json(
        { error: messagesFor(request).server.agenda.dateRequired },
        { status: 400 }
      );
    }

    // Validate date format
    const parsed = new Date(date + 'T00:00:00.000Z');
    if (isNaN(parsed.getTime())) {
      return NextResponse.json(
        { error: messagesFor(request).server.agenda.badDate },
        { status: 400 }
      );
    }

    const agenda = await getAgendaForDay(user.id, date);

    return NextResponse.json(
      {
        success: true,
        data: {
          ...agenda,
          date,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    const m = messagesFor(request);
    const message = error instanceof Error ? errorText(error, m) : m.server.unknownError;
    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
