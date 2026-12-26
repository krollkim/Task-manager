// Same-origin Next.js API routes (relative /api) — no external base URL.
// Errors are ApiError with the server's own message (see services/http.ts).
import { Meeting } from '@/types/types';
import { toDateKey } from '@/utils/date';
import { apiFetch, uiMessages } from '@/services/http';

/** Fallback sentences (the server's own text wins), in the UI language at the time of the request */
const errorWords = () => uiMessages().calendar.errors.meetings;

export const getMeetings = async () =>
  apiFetch(`/api/meetings`, {}, errorWords().load);

export const getMeeting = async (id: string) =>
  apiFetch(`/api/meetings/${id}`, {}, errorWords().loadOne);

export const addMeeting = async (meeting: {
  title: string;
  date: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  rrule?: string | null;
}) => apiFetch(`/api/meetings`, { method: 'POST', body: meeting }, errorWords().add);

export const editMeeting = async (
  id: string,
  updatedMeeting: {
    title?: string;
    date?: string;
    description?: string;
    startTime?: string;
    endTime?: string;
    rrule?: string | null;
  }
) => apiFetch(`/api/meetings/${id}`, { method: 'PATCH', body: updatedMeeting }, errorWords().edit);

export const deleteMeeting = async (id: string) =>
  apiFetch(`/api/meetings/${id}`, { method: 'DELETE' }, errorWords().delete);

/**
 * Scoped edit/delete for recurring meetings.
 * @param {string} baseId   - The _id of the isRecurringBase meeting
 * @param {{ scope: 'this'|'following', action: 'edit'|'delete', date: string, data?: object }} params
 */
export const editRecurringMeeting = async (
  baseId: string,
  params: {
    scope: 'this' | 'following' | 'all';
    action: 'edit' | 'delete';
    date: string;
    data?: {
      title?: string;
      description?: string;
      startTime?: string;
      endTime?: string;
      rrule?: string | null;
      date?: string;
    };
  }
) =>
  apiFetch(
    `/api/meetings/${baseId}/recurring`,
    { method: 'PATCH', body: params },
    errorWords().recurring
  );

/**
 * Move a meeting to `newDate` (YYYY-MM-DD).
 * A virtual recurring instance (_id `<baseId>_YYYY-MM-DD`) has no document of its own:
 * a scope-'this' edit with `data.date` creates the moved occurrence as an exception
 * that stays linked to the series (deleted with it) and excludes the original date.
 */
export const rescheduleMeeting = async (meeting: Meeting, newDate: string) => {
  if (meeting.isRecurringInstance && meeting.recurringId) {
    return editRecurringMeeting(meeting.recurringId, {
      scope: 'this',
      action: 'edit',
      date: toDateKey(meeting.date),
      data: { date: newDate },
    });
  }
  return editMeeting(meeting._id, { date: newDate });
};
