import Meeting from './mongoDB/Meeting';

// Unknown id → status 404 (routes answer with error.status || 500). A malformed id
// (Mongoose CastError, e.g. a virtual recurring instance id `<baseId>_YYYY-MM-DD`) maps to the same 404.
const notFound = (message = 'Meeting not found') => Object.assign(new Error(message), { status: 404 });
const withNotFound = (error: any) =>
  error?.name === 'CastError' && error?.path === '_id' ? notFound() : error;

const getMeetings = async (userId: string) => {
  try {
    const meetings = await Meeting.find({ userId });
    return meetings;
  } catch (error: any) {
    error.status = 404;
    throw error;
  }
};

const getMeeting = async (meetingId: string, userId: string) => {
  try {
    const meeting = await Meeting.findOne({ _id: meetingId, userId });
    if (!meeting) throw notFound('Could not find this meeting in the database');
    return meeting;
  } catch (error: any) {
    throw withNotFound(error);
  }
};

const createMeeting = async (meetingData: any) => {
  try {
    const meeting = new Meeting(meetingData);
    await meeting.save();
    return meeting;
  } catch (error: any) {
    error.status = 400;
    throw error;
  }
};

const deleteMeeting = async (id: string, userId: string) => {
  try {
    const deletedMeeting = await Meeting.findOneAndDelete({ _id: id, userId });
    if (!deletedMeeting) throw notFound();
    // Deleting a series also removes its single-occurrence exceptions ("this" edits)
    if ((deletedMeeting as any).isRecurringBase) {
      await Meeting.deleteMany({ userId, recurringId: id, isRecurringBase: { $ne: true } });
    }
    return deletedMeeting;
  } catch (error) {
    throw withNotFound(error);
  }
};

const editMeeting = async (meetingId: string, updatedData: any, userId: string) => {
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
