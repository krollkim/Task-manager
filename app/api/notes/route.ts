import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import { getNotes, createNote } from '@/models/NoteAccessDataService';

// GET /api/notes
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const notes = await getNotes(user.id);
    return NextResponse.json(notes, { status: 200 });
  } catch (error) {
    return errorResponse(error, request);
  }
}

// POST /api/notes
export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json();
    const { title, content, pinned, date } = body;

    if (!title || typeof title !== 'string' || title.trim() === '') {
      return NextResponse.json(
        { error: messagesFor(request).server.notes.titleRequired },
        { status: 400 }
      );
    }

    const noteData = {
      title: title.trim(),
      content: content || '',
      pinned: pinned || false,
      userId: user.id,
      ...(date && { date }),
    };

    const newNote = await createNote(noteData);
    return NextResponse.json(newNote, { status: 201 });
  } catch (error) {
    return errorResponse(error, request);
  }
}
