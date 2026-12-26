import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import Meeting from '@/models/mongoDB/Meeting';
import { editMeeting, deleteMeeting } from '@/models/MeetingAccessDataService';
import { extractRrulePart, buildRrule } from '@/utils/rruleExpander';
import { v4 as uuidv4 } from 'uuid';

// Virtual instance ids from expandInRange: `${baseId}_YYYY-MM-DD`
const VIRTUAL_ID = /^(.+)_(\d{4}-\d{2}-\d{2})$/;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}/;

// PATCH /api/meetings/[id]/recurring
// [id] = base _id or a virtual instance id. Body: { scope: 'this'|'following'|'all',
// action: 'edit'|'delete', date?: 'YYYY-MM-DD' (defaults to the virtual id's date), data? }
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const body = await request.json();
    const { scope, action, data } = body;

    const virtual = params.id.match(VIRTUAL_ID);
    const baseId = virtual ? virtual[1] : params.id;
    const rawDate = body.date || (virtual ? virtual[2] : '');

    if (!scope || !action || !rawDate) {
      return NextResponse.json(
        { error: messagesFor(request).server.meetings.recurringFieldsRequired },
        { status: 400 }
      );
    }

    if (action !== 'edit' && action !== 'delete') {
      return NextResponse.json({ error: messagesFor(request).server.meetings.badAction }, { status: 400 });
    }

    if (typeof rawDate !== 'string' || !DATE_PREFIX.test(rawDate)) {
      return NextResponse.json({ error: messagesFor(request).server.meetings.badDate }, { status: 400 });
    }
    const date = rawDate.slice(0, 10);

    const base = await Meeting.findOne({ _id: baseId, userId: user.id });
    if (!base) {
      return NextResponse.json({ error: messagesFor(request).server.meetings.notFound }, { status: 404 });
    }

    const occurrenceDate = new Date(date + 'T00:00:00.000Z');

    // scope: 'this'
    if (scope === 'this') {
      // data.date moves just this occurrence (e.g. "+1 day" reschedule)
      const exceptionDate = data?.date ? new Date(data.date) : occurrenceDate;
      if (isNaN(exceptionDate.getTime())) {
        return NextResponse.json({ error: messagesFor(request).server.meetings.badDataDate }, { status: 400 });
      }

      if (!base.exceptedDates.includes(date)) {
        base.exceptedDates.push(date);
        await base.save();
      }

      if (action === 'edit') {
        const exception = await Meeting.create({
          _id: uuidv4(),
          userId: user.id,
          title: (data?.title || base.title).trim(),
          description: data?.description ?? base.description,
          date: exceptionDate,
          startTime: data?.startTime ?? base.startTime,
          endTime: data?.endTime ?? base.endTime,
          recurringId: base._id,
          isRecurringBase: false,
        });
        return NextResponse.json({ exception, base }, { status: 201 });
      }
      return NextResponse.json({ base }, { status: 200 });
    }

    // scope: 'following'
    if (scope === 'following') {
      const dayBefore = new Date(occurrenceDate.getTime() - 24 * 60 * 60 * 1000);
      const untilStr = dayBefore.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      const rrulePart = base.rrule || '';
      const stripped = rrulePart.replace(/;?UNTIL=[^;\n\r]+/g, '');

      if (stripped.includes('RRULE:')) {
        // multiline: RRULE is on the line after DTSTART
        base.rrule = stripped.replace(/^(RRULE:[^\n]*)/m, `$1;UNTIL=${untilStr}`);
      } else if (stripped) {
        base.rrule = stripped + `;UNTIL=${untilStr}`;
      }
      await base.save();

      if (action === 'edit') {
        const baseFreq = extractRrulePart(base.rrule);
        const newFreq = data?.rruleFreq || baseFreq;
        const newRrule = buildRrule(newFreq, occurrenceDate);

        const newBase = await Meeting.create({
          _id: uuidv4(),
          userId: user.id,
          title: (data?.title || base.title).trim(),
          description: data?.description ?? base.description,
          date: occurrenceDate,
          startTime: data?.startTime ?? base.startTime,
          endTime: data?.endTime ?? base.endTime,
          rrule: newRrule,
          isRecurringBase: true,
          recurringId: base._id,
        });
        return NextResponse.json({ truncated: base, newBase }, { status: 201 });
      }
      return NextResponse.json({ truncated: base }, { status: 200 });
    }

    // scope: 'all' — the whole series, same as PATCH/DELETE /api/meetings/[baseId]
    if (scope === 'all') {
      if (action === 'edit') {
        const updated = await editMeeting(base._id, data || {}, user.id);
        return NextResponse.json({ base: updated }, { status: 200 });
      }
      const deleted = await deleteMeeting(base._id, user.id);
      return NextResponse.json({ deleted }, { status: 200 });
    }

    return NextResponse.json(
      { error: messagesFor(request).server.meetings.badScope },
      { status: 400 }
    );
  } catch (error) {
    return errorResponse(error, request);
  }
}
