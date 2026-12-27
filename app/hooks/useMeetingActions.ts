'use client';

import { useMemo } from 'react';
import type { Meeting, RecurringEditScope } from '@/types/types';
import {
  addMeeting,
  editMeeting,
  deleteMeeting as deleteMeetingRequest,
  editRecurringMeeting,
  rescheduleMeeting as rescheduleMeetingRequest,
} from '@/services/MeetingServices';
import { useToast, type ToastApi } from '@/components/ui/ToastProvider';
import { useConfirm, type ConfirmOptions } from '@/components/ui/ConfirmProvider';
import { ApiError } from '@/services/http';
import { parseLocalDate, toDateKey } from '@/utils/date';
import { omit } from '@/utils/object';
import { errorMessage } from '@/utils/error';
import { formatDate } from '@/utils/format';
import { useLocale } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';
import type { Locale } from '@/i18n/locale';

/**
 * Save / delete / reschedule for meetings, shared by every surface that edits them (the dashboard's rail and
 * calendar, the Meetings page). A faithful copy of the logic that lived in Dashboard.tsx — same requests,
 * same confirm wording per recurring scope, same toasts.
 *
 *   const { saveMeeting, deleteMeeting, rescheduleMeeting } = useMeetingActions({ onChanged: refetch });
 *   <MeetingModal
 *     onSave={(data, scope) => saveMeeting(data, scope, meetingToEdit)}
 *     onDelete={(id, scope) => deleteMeeting(id, scope, meetingToEdit)}
 *   />
 *   <CalendarSidebar onMeetingReschedule={rescheduleMeeting} />
 *
 * The meeting being edited is the last argument (the dashboard kept it in state; here it's passed in).
 */

/** What MeetingModal hands to onSave */
export interface MeetingFormData {
  title: string;
  date: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  rrule?: string | null;
}

/** "Tue, Dec 8" / "יום ג׳, 8 בדצמ׳" for a YYYY-MM-DD day key */
export const formatDay = (dateKey: string, locale: Locale = 'en') =>
  formatDate(parseLocalDate(dateKey), locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

// A series edit must keep the series' own start: swap the DTSTART line of the (possibly rebuilt)
// rule for the original one. null/undefined (no repeat / not sent) pass through unchanged.
const DTSTART_LINE = /^DTSTART[^:\n]*:[^\n]*$/m;
export const keepSeriesStart = (rule: string | null | undefined, original: string | null | undefined) => {
  const start = original?.match(DTSTART_LINE)?.[0];
  if (!rule || !start) return rule;
  return DTSTART_LINE.test(rule) ? rule.replace(DTSTART_LINE, start) : `${start}\n${rule}`;
};

const isRecurringMeeting = (meeting: Meeting | null | undefined) =>
  !!(meeting?.isRecurringInstance || meeting?.isRecurringBase);

/**
 * The confirm dialog and the success toast of a delete, by recurring scope (null = a one-off meeting), in the
 * UI language (English when `t` / `locale` are left out)
 */
export function deleteCopy(
  scope: RecurringEditScope | null,
  meeting: Meeting | null | undefined,
  t: Messages = loadedMessages(),
  locale: Locale = 'en'
) {
  const copy = t.meetings.deleteCopy;
  const name = `"${meeting?.title || t.meetings.untitled}"`;
  const occurrenceDate = toDateKey(meeting?.date);
  const day = occurrenceDate ? formatDay(occurrenceDate, locale) : null;
  if (scope === 'this') {
    return { title: copy.thisTitle, message: copy.thisMessage(name, day), done: copy.thisDone };
  }
  if (scope === 'following') {
    return { title: copy.followingTitle, message: copy.followingMessage(name, day), done: copy.followingDone };
  }
  if (scope === 'all') {
    return { title: copy.allTitle, message: copy.allMessage(name), done: copy.allDone };
  }
  return { title: copy.oneTitle, message: copy.oneMessage(name), done: copy.oneDone };
}

export interface MeetingActionDeps {
  toast: Pick<ToastApi, 'success' | 'error'>;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Called after every successful change (reload what's on screen) */
  onChanged?: () => void;
  /** The UI language's dictionary + locale (toasts, confirms, dates); English when left out */
  t?: Messages;
  locale?: Locale;
}

export interface MeetingActions {
  /**
   * MeetingModal's save contract: resolves on success, rejects with Error(<server message>) on failure
   * (the modal shows it inline and stays open) — only success is toasted.
   */
  saveMeeting: (
    meetingData: MeetingFormData,
    editScope?: RecurringEditScope,
    meetingToEdit?: Meeting | null
  ) => Promise<void>;
  /**
   * Confirms first (wording follows the recurring scope), toasts the outcome.
   * Resolves true when deleted, false when cancelled or failed (the modal may stay open on false).
   */
  deleteMeeting: (
    meetingId: string,
    editScope?: RecurringEditScope,
    meeting?: Meeting | null
  ) => Promise<boolean>;
  /** +1d / +7d and similar moves; a virtual recurring occurrence is moved on its own (stays in the series) */
  rescheduleMeeting: (meetingId: string, newDate: string, meeting?: Meeting) => Promise<void>;
}

/** The actions without React — the hook below binds them to the app's toast / confirm (exported for tests) */
export function createMeetingActions({
  toast,
  confirm,
  onChanged,
  t = loadedMessages(),
  locale = 'en',
}: MeetingActionDeps): MeetingActions {
  const text = t.meetings.actions;
  // Non-modal action failed → error toast with the server's message.
  // A 401 is skipped: AuthContext already shows "session expired" and redirects.
  const toastError = (prefix: string, error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return;
    toast.error(text.failedWith(prefix, errorMessage(error, t.common.somethingWentWrong)));
  };

  const saveMeeting: MeetingActions['saveMeeting'] = async (meetingData, editScope, meetingToEdit) => {
    if (meetingToEdit) {
      const isRecurring = isRecurringMeeting(meetingToEdit);
      if (isRecurring && editScope && editScope !== 'all') {
        const baseId = meetingToEdit.recurringId || meetingToEdit._id;
        const occurrenceDate = meetingToEdit.date.split('T')[0];
        await editRecurringMeeting(baseId, {
          scope: editScope,
          action: 'edit',
          date: occurrenceDate,
          data: meetingData,
        });
        toast.success(editScope === 'this' ? text.occurrenceUpdated : text.followingUpdated);
      } else {
        // 'all' or non-recurring: patch base directly
        const id = meetingToEdit.isRecurringInstance
          ? meetingToEdit.recurringId || meetingToEdit._id
          : meetingToEdit._id;
        // Whole series: the modal's date is the occurrence that was opened, not the series start —
        // never send it, and keep the series' original DTSTART even if the repeat days changed
        // (otherwise every occurrence before the opened one disappears).
        const payload = isRecurring
          ? { ...omit(meetingData, 'date'), rrule: keepSeriesStart(meetingData.rrule, meetingToEdit.rrule) }
          : meetingData;
        await editMeeting(id, payload);
        const moved = toDateKey(meetingToEdit.date) !== meetingData.date;
        toast.success(
          isRecurring ? text.seriesUpdated : moved ? text.movedTo(formatDay(meetingData.date, locale)) : text.updated
        );
      }
    } else {
      await addMeeting(meetingData);
      toast.success(meetingData.rrule ? text.recurringCreated : text.created);
    }
    onChanged?.();
  };

  const deleteMeeting: MeetingActions['deleteMeeting'] = async (meetingId, editScope, meeting) => {
    const isRecurring = isRecurringMeeting(meeting);
    const scope: RecurringEditScope | null = isRecurring ? editScope || 'all' : null;
    const occurrenceDate = toDateKey(meeting?.date);
    const copy = deleteCopy(scope, meeting, t, locale);

    const confirmed = await confirm({
      title: copy.title,
      message: copy.message,
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!confirmed) return false;

    try {
      if (scope === 'this' || scope === 'following') {
        const baseId = meeting?.recurringId || meetingId;
        await editRecurringMeeting(baseId, { scope, action: 'delete', date: occurrenceDate });
      } else {
        // 'all' / non-recurring: delete the base document
        const idToDelete = meeting?.isRecurringInstance ? meeting.recurringId || meetingId : meetingId;
        await deleteMeetingRequest(idToDelete);
      }
      toast.success(copy.done);
      onChanged?.();
      return true;
    } catch (error) {
      toastError(text.deleteFailed, error);
      return false;
    }
  };

  const rescheduleMeeting: MeetingActions['rescheduleMeeting'] = async (meetingId, newDate, meeting) => {
    try {
      // rescheduleMeeting (the service) handles virtual recurring instances (<baseId>_YYYY-MM-DD)
      if (meeting) await rescheduleMeetingRequest(meeting, newDate);
      else await editMeeting(meetingId, { date: newDate });
      toast.success(text.movedTo(formatDay(newDate, locale)));
      onChanged?.();
    } catch (error) {
      toastError(text.moveFailed, error);
    }
  };

  return { saveMeeting, deleteMeeting, rescheduleMeeting };
}

/** The meeting actions bound to the app's toasts, confirm dialog and language */
export function useMeetingActions({ onChanged }: { onChanged?: () => void } = {}): MeetingActions {
  const toast = useToast();
  const confirm = useConfirm();
  const { t, locale } = useLocale();
  return useMemo(
    () => createMeetingActions({ toast, confirm, onChanged, t, locale }),
    [toast, confirm, onChanged, t, locale]
  );
}
