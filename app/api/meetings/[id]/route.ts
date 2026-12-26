import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { getMeeting, editMeeting, deleteMeeting } from '@/models/MeetingAccessDataService';

// GET /api/meetings/[id]
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const meeting = await getMeeting(params.id, user.id);
    return NextResponse.json(meeting, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

// PATCH /api/meetings/[id]
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const updatedData = await request.json();
    const editedMeeting = await editMeeting(params.id, updatedData, user.id);

    return NextResponse.json(editedMeeting, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

// DELETE /api/meetings/[id]
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    if (!params.id) {
      return NextResponse.json({ error: messagesFor(request).server.meetings.idRequired }, { status: 400 });
    }

    const deletedMeeting = await deleteMeeting(params.id, user.id);
    return NextResponse.json(
      {
        message: messagesFor(request).server.meetings.deleted,
        meeting: deletedMeeting,
      },
      { status: 200 }
    );
  } catch (error) {
    return errorResponse(error, request);
  }
}
