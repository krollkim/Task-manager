import { NextRequest, NextResponse } from 'next/server';
import { errorText, messagesFor } from '@/lib/httpError';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { getAgendaForWeek } from '@/lib/services/agendaService';
import { weekStartParam } from '@/lib/weekStart';

/**
 * GET /api/agenda/week?date=YYYY-MM-DD[&weekStart=0|1]
 *
 * Fetch agenda (tasks, notes, meetings) for the week containing the given date.
 * Returns an array of 7 days (Mon–Sun; Sun–Sat with weekStart=0 — Hebrew) with grouped agenda items.
 * weekStart missing / anything but 0 → Monday. Labels follow the request's language.
 *
 * Response format: WeekAgendaDay[]
 *   {
 *     date: Date,
 *     label: string, // e.g., "Mon 15"
 *     agenda: {
 *       tasks: Task[],
 *       notes: Note[],
 *       meetings: Meeting[]
 *     }
 *   }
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

    const weekStart = weekStartParam(request.nextUrl.searchParams.get('weekStart'));
    const weekAgenda = await getAgendaForWeek(user.id, date, weekStart, messagesFor(request).server.dateLocale);

    return NextResponse.json(
      {
        success: true,
        data: weekAgenda,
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
