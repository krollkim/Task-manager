import Meeting, { type IMeeting } from './mongoDB/Meeting';
import { httpError, type ErrorText } from '@/lib/httpError';

// Unknown id → httpError 404 (the route answers with its status). A malformed id
// (Mongoose CastError, e.g. a virtual recurring instance id `<baseId>_YYYY-MM-DD`) maps to the same 404.
const notFound = (message: ErrorText = (m) => m.server.meetings.notFound) => httpError(message, 404);
const withNotFound = (error: unknown) =>
  error instanceof Error && error.name === 'CastError' && 'path' in error && error.path === '_id' ? notFound() : error;

/** A new meeting: the route has checked `title` and `date`; fields left out get the schema defaults */
type NewMeeting = Pick<IMeeting, 'title' | 'date' | 'userId'> &
  Partial<Pick<IMeeting, 'description' | 'startTime' | 'endTime' | 'rrule' | 'isRecurringBase'>>;
/** A PATCH body: fields left out keep their value. `date` arrives as 'YYYY-MM-DD' (Mongoose casts it). */
type MeetingUpdate = Partial<
  Pick<IMeeting, 'title' | 'description' | 'date' | 'startTime' | 'endTime' | 'rrule' | 'exceptedDates'>
>;

const getMeetings = async (userId: string) => {
  const meetings = await Meeting.find({ userId });
  return meetings;
};

const getMeeting = async (meetingId: string, userId: string) => {
  try {
    const meeting = await Meeting.findOne({ _id: meetingId, userId });
    if (!meeting) throw notFound((m) => m.server.meetings.notInDatabase);
    return meeting;
  } catch (error) {
    throw withNotFound(error);
  }
};

const createMeeting = async (meetingData: NewMeeting) => {
  const meeting = new Meeting(meetingData);
  await meeting.save();
  return meeting;
};

const deleteMeeting = async (id: string, userId: string) => {
  try {
    const deletedMeeting = await Meeting.findOneAndDelete({ _id: id, userId });
    if (!deletedMeeting) throw notFound();
    // Deleting a series also removes its single-occurrence exceptions ("this" edits)
    if (deletedMeeting.isRecurringBase) {
      await Meeting.deleteMany({ userId, recurringId: id, isRecurringBase: { $ne: true } });
    }
    return deletedMeeting;
  } catch (error) {
    throw withNotFound(error);
  }
};

const editMeeting = async (meetingId: string, updatedData: MeetingUpdate, userId: string) => {
  try {
    const editedMeeting = await Meeting.findOne({ _id: meetingId, userId });
    if (!editedMeeting) throw notFound();

    editedMeeting.title = updatedData.title || editedMeeting.title;
    if (updatedData.description !== undefined) editedMeeting.description = updatedData.description;
    if (updatedData.date !== undefined) editedMeeting.date = updatedData.date;
    if (updatedData.startTime !== undefined) editedMeeting.startTime = updatedData.startTime;
    if (updatedData.endTime !== undefined) editedMeeting.endTime = updatedData.endTime;
    if (updatedData.rrule !== undefined) {
      editedMeeting.rrule = updatedData.rrule;
      editedMeeting.isRecurringBase = !!updatedData.rrule;
    }
    if (updatedData.exceptedDates !== undefined) editedMeeting.exceptedDates = updatedData.exceptedDates;

    await editedMeeting.save();
    return editedMeeting.toObject();
  } catch (error) {
    throw withNotFound(error);
  }
};

export { getMeetings, getMeeting, createMeeting, deleteMeeting, editMeeting };
