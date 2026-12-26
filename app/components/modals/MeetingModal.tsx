'use client';

import React, { useState } from 'react';
import Modal from 'react-modal';
import { Meeting, RecurringEditScope } from '@/types/types';
import RecurrenceSelector from './RecurrenceSelector';
import { formatLocalDate, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/error';
import { Icon } from '@/components/ui/Icon';
import LinkedTasks from '@/components/tasks/LinkedTasks';
import { useT } from '@/i18n/LocaleContext';

interface MeetingModalProps {
    isOpen: boolean;
    closeModal: () => void;
    onSave: (
        meeting: {
            title: string;
            date: string;
            description?: string;
            startTime?: string;
            endTime?: string;
            rrule?: string | null;
        },
        editScope?: RecurringEditScope
    ) => void | Promise<void>; // i18n-ok: a type — reject with Error(message) → modal stays open and shows it
    prefillDate?: Date;
    meetingToEdit?: Meeting | null;
    /** Resolve `false` when the user cancels a confirm, so the modal stays open */
    onDelete?: (meetingId: string, editScope?: RecurringEditScope) => void | boolean | Promise<void | boolean>; // i18n-ok: a type
}

const SCOPE_OPTIONS: RecurringEditScope[] = ['this', 'following', 'all'];

// Redesign `.sheet` dialog look (shared with NoteModal / the task modal)
const SHEET = 'mx-auto w-full max-w-[460px] rounded-tm-lg border border-line-strong bg-surface p-5 text-ink shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)]';
const FIELD_WRAP = 'mb-3 flex flex-col gap-1.5';
const LABEL = 'text-xs font-medium text-ink-muted';
const INPUT = 'h-[42px] w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none transition-colors [color-scheme:dark] placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary';
const TEXTAREA = 'h-[72px] w-full resize-y rounded-tm-sm border border-line bg-white/[0.04] px-3 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary';
const CLOSE_BTN = 'focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink';
const BTN_GHOST = 'focus-ring h-10 rounded-tm-sm px-4 font-semibold text-ink-muted transition-colors hover:bg-white/[0.05] hover:text-ink';
const BTN_PRIMARY = 'focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm bg-grad px-4 font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50';
const BTN_DANGER = 'focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm px-3 font-semibold text-rose-300 transition-colors hover:bg-tone-rose/10 disabled:cursor-not-allowed disabled:opacity-50';
const ERROR_BOX = 'mb-3 flex items-start gap-2 rounded-tm-sm border border-tone-rose/30 bg-tone-rose/10 px-3 py-2 text-sm text-rose-300';

const MeetingModal: React.FC<MeetingModalProps> = ({
    isOpen,
    closeModal,
    onSave,
    prefillDate,
    meetingToEdit,
    onDelete
}) => {
    const t = useT();
    const words = t.calendar.meetingSheet;
    const [title, setTitle]           = useState('');
    const [date, setDate]             = useState('');
    const [description, setDescription] = useState('');
    const [startTime, setStartTime]   = useState('');
    const [endTime, setEndTime]       = useState('');
    const [rrule, setRrule]           = useState<string | null>(null);
    const [editScope, setEditScope]   = useState<RecurringEditScope>('this');
    const [saving, setSaving]         = useState(false);
    const [deleting, setDeleting]     = useState(false);
    const [saveError, setSaveError]   = useState('');

    const isRecurring = !!(meetingToEdit?.isRecurringBase || meetingToEdit?.isRecurringInstance);

    // Load the form when the sheet opens (or opens for another meeting / day) — during render, so the first
    // frame already shows the right values. Closing leaves the fields alone (nothing changes while it fades out).
    const formKey = !isOpen
        ? null
        : meetingToEdit
            ? `edit:${meetingToEdit._id}:${toDateKey(meetingToEdit.date)}`
            : `new:${prefillDate ? formatLocalDate(prefillDate) : ''}`;
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    if (formKey !== loadedKey) {
        setLoadedKey(formKey);
        if (formKey) {
            setSaveError('');
            if (meetingToEdit) {
                setTitle(meetingToEdit.title);
                setDate(toDateKey(meetingToEdit.date));
                setDescription(meetingToEdit.description || '');
                setStartTime(meetingToEdit.startTime || '');
                setEndTime(meetingToEdit.endTime || '');
                setRrule(meetingToEdit.rrule ?? null);
                // Default scope: 'this' for instances, 'all' for base
                setEditScope(meetingToEdit.isRecurringInstance ? 'this' : 'all');
            } else {
                // New meeting (on the selected day, when there is one)
                setTitle('');
                setDate(prefillDate ? formatLocalDate(prefillDate) : '');
                setDescription('');
                setStartTime('');
                setEndTime('');
                setRrule(null);
                setEditScope('this');
            }
        }
    }

    // Wait for the server: close only on success, keep the modal open with the error otherwise
    const handleSave = async () => {
        if (!title.trim() || !date || saving || deleting) return;
        setSaving(true);
        setSaveError('');
        try {
            await onSave(
                {
                    title: title.trim(),
                    date,
                    description: description.trim() || undefined,
                    startTime: startTime || undefined,
                    endTime: endTime || undefined,
                    rrule: isRecurring ? (editScope === 'all' ? rrule : undefined) : rrule,
                },
                isRecurring ? editScope : undefined
            );
            closeModal();
        } catch (err) {
            setSaveError(errorMessage(err, words.saveFailed));
        } finally {
            setSaving(false);
        }
    };

    // The delete confirm lives in the parent's onDelete; `false` = cancelled → stay open
    const handleDelete = async () => {
        if (!meetingToEdit || !onDelete || saving || deleting) return;
        setDeleting(true);
        setSaveError('');
        try {
            const result = await onDelete(meetingToEdit._id, isRecurring ? editScope : undefined);
            if (result !== false) closeModal();
        } catch (err) {
            setSaveError(errorMessage(err, words.deleteFailed));
        } finally {
            setDeleting(false);
        }
    };

    // Show RecurrenceSelector only for new meetings or when editing all occurrences
    const showRecurrenceSelector = !meetingToEdit || (isRecurring && editScope === 'all') || !isRecurring;

    return (
        <Modal
            isOpen={isOpen}
            onRequestClose={closeModal}
            contentLabel={meetingToEdit ? words.edit : words.new}
            className="ReactModal__Content"
            overlayClassName="ReactModal__Overlay"
            ariaHideApp={false}
            closeTimeoutMS={300}
            shouldCloseOnOverlayClick={true}
            shouldCloseOnEsc={true}
        >
            <div className={SHEET}>
                {/* Header */}
                <div className="mb-3.5 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h2 className="font-display text-xl font-bold text-ink">
                            {meetingToEdit ? words.edit : words.new}
                        </h2>
                        {isRecurring && (
                            <span className="inline-flex h-6 items-center gap-1 rounded-full border border-type-meeting/30 bg-type-meeting/15 px-2 text-xs font-semibold text-purple-300">
                                <Icon name="repeat" className="h-3.5 w-3.5" />
                                {words.recurring}
                            </span>
                        )}
                    </div>
                    <button type="button" onClick={closeModal} aria-label={t.common.close} className={CLOSE_BTN}>
                        <Icon name="x" className="h-5 w-5" />
                    </button>
                </div>

                {/* Edit scope picker — only shown when editing recurring meetings */}
                {isRecurring && meetingToEdit && (
                    <div className={FIELD_WRAP}>
                        <span className={LABEL} id="meeting-scope-label">{words.applyTo}</span>
                        <div className="flex gap-1.5" role="group" aria-labelledby="meeting-scope-label">
                            {SCOPE_OPTIONS.map((opt) => (
                                <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setEditScope(opt)}
                                    aria-pressed={editScope === opt}
                                    className={`focus-ring h-[38px] flex-1 rounded-tm-sm border px-2 text-[13px] font-medium transition-colors ${
                                        editScope === opt
                                            ? 'border-tone-primary/60 bg-tone-primary/15 text-ink'
                                            : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'
                                    }`}
                                >
                                    {words.scope[opt]}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Title */}
                <div className={FIELD_WRAP}>
                    <label htmlFor="meeting-title" className={LABEL}>{words.title}</label>
                    <input
                        id="meeting-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                        aria-required="true"
                        autoFocus={!meetingToEdit}
                        className={INPUT}
                        placeholder={words.titlePlaceholder}
                    />
                </div>

                {/* Date — locked to occurrence date when editing 'this' or 'following' */}
                <div className={FIELD_WRAP}>
                    <label htmlFor="meeting-date" className={LABEL}>{words.date}</label>
                    <input
                        id="meeting-date"
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        required
                        aria-required="true"
                        disabled={isRecurring}
                        className={`${INPUT} disabled:cursor-not-allowed disabled:opacity-50`}
                    />
                </div>

                {/* Time Row */}
                <div className="grid grid-cols-2 gap-2.5">
                    <div className={FIELD_WRAP}>
                        <label htmlFor="meeting-start" className={LABEL}>{words.start}</label>
                        <input
                            id="meeting-start"
                            type="time"
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className={INPUT}
                        />
                    </div>
                    <div className={FIELD_WRAP}>
                        <label htmlFor="meeting-end" className={LABEL}>{words.end}</label>
                        <input
                            id="meeting-end"
                            type="time"
                            value={endTime}
                            onChange={(e) => setEndTime(e.target.value)}
                            className={INPUT}
                        />
                    </div>
                </div>

                {/* Description */}
                <div className={FIELD_WRAP}>
                    <label htmlFor="meeting-description" className={LABEL}>{words.description}</label>
                    <textarea
                        id="meeting-description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className={TEXTAREA}
                        placeholder={words.descriptionPlaceholder}
                    />
                </div>

                {/* Recurrence Selector */}
                {showRecurrenceSelector && (
                    <div className="mb-3">
                        <RecurrenceSelector
                            value={rrule}
                            onChange={setRrule}
                            baseDate={date}
                        />
                    </div>
                )}

                {/* Personal tasks linking to this meeting (wave 7) — a series is linked as a whole, so an
                    occurrence asks for its series */}
                {meetingToEdit && (
                    <LinkedTasks kind="meeting" id={meetingToEdit.recurringId || meetingToEdit._id} open={isOpen} />
                )}

                {saveError && (
                    <p className={ERROR_BOX} role="alert">
                        <Icon name="alert" className="mt-0.5 h-4 w-4" />
                        <span>{saveError}</span>
                    </p>
                )}

                {/* Footer */}
                <div className={`mt-1.5 flex items-center gap-2 ${meetingToEdit && onDelete ? 'justify-between' : 'justify-end'}`}>
                    {meetingToEdit && onDelete && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={saving || deleting}
                            className={BTN_DANGER}
                        >
                            <Icon name="trash" className="h-4 w-4" />
                            <span>{deleting ? words.deleting : t.common.delete}</span>
                        </button>
                    )}
                    <div className="flex gap-2">
                        <button type="button" onClick={closeModal} className={BTN_GHOST}>
                            {t.common.cancel}
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={!title.trim() || !date || saving || deleting}
                            className={BTN_PRIMARY}
                        >
                            <Icon name="save" className="h-4 w-4" />
                            <span>{saving ? words.saving : meetingToEdit ? words.update : words.save}</span>
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default MeetingModal;
