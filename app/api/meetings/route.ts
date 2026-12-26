import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { getMeetings, createMeeting } from '@/models/MeetingAccessDataService';

// GET /api/meetings
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const meetings = await getMeetings(user.id);
    return NextResponse.json(meetings, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

// POST /api/meetings
export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json();
    const { title, description, date, startTime, endTime, rrule } = body;

    if (!title || typeof title !== 'string' || title.trim() === '') {
      return NextResponse.json(
        { error: messagesFor(request).server.meetings.titleRequired },
        { status: 400 }
      );
    }

    if (!date) {
      return NextResponse.json(
        { error: messagesFor(request).server.meetings.dateRequired },
        { status: 400 }
      );
    }

    const meetingData = {
      title: title.trim(),
      description: description || '',
      date,
      userId: user.id,
      ...(startTime && { startTime }),
      ...(endTime && { endTime }),
      ...(rrule && { rrule, isRecurringBase: true }),
    };

    const newMeeting = await createMeeting(meetingData);
    return NextResponse.json(newMeeting, { status: 201 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
