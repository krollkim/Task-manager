// Same-origin Next.js API routes (relative /api) — no external base URL.
import { Meeting } from '@/types/types';
import { toDateKey } from '@/utils/date';

export const getMeetings = async () => {
  try {
    const response = await fetch(`/api/meetings`, {
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Error fetching meetings');
    return response.json();
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Error fetching meetings'
    );
  }
};

export const getMeeting = async (id: string) => {
  try {
    const response = await fetch(`/api/meetings/${id}`, {
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Error fetching meeting');
    return response.json();
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Error fetching meeting'
    );
  }
};

export const addMeeting = async (meeting: {
  title: string;
  date: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  rrule?: string | null;
}) => {
  try {
    const response = await fetch(`/api/meetings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(meeting),
    });
    if (!response.ok) throw new Error('Error adding meeting');
    return response.json();
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Error adding meeting'
    );
  }
};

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
) => {
  try {
    const response = await fetch(`/api/meetings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updatedMeeting),
    });
    if (!response.ok) throw new Error('Error editing meeting');
    return response.json();
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Error editing meeting'
    );
  }
};

export const deleteMeeting = async (id: string) => {
  try {
    const response = await fetch(`/api/meetings/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Error deleting meeting');
    return response.json();
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Error deleting meeting'
    );
  }
};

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
) => {
  try {
    const response = await fetch(
      `/api/meetings/${baseId}/recurring`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(params),
      }
    );
    if (!response.ok) throw new Error('Error editing recurring meeting');
    return response.json();
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? error.message
        : 'Error editing recurring meeting'
    );
  }
};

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
