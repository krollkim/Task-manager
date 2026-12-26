'use client';

import React, { useState } from 'react';
import Modal from 'react-modal';
import { Note } from '@/types/types';
import { formatLocalDate, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/error';
import { Icon } from '@/components/ui/Icon';
import LinkedTasks from '@/components/tasks/LinkedTasks';
import { useT } from '@/i18n/LocaleContext';

interface NoteModalProps {
    isOpen: boolean;
    closeModal: () => void;
    onSave: (note: {
        title: string;
        content?: string;
        pinned?: boolean;
        date?: string | null; // null = clear the note's date (edit only)
    }) => void | Promise<void>; // i18n-ok: a type — reject with Error(message) → modal stays open and shows it
    prefillDate?: Date;
    noteToEdit?: Note | null;
    /** Resolve `false` when the user cancels a confirm, so the modal stays open */
    onDelete?: (noteId: string) => void | boolean | Promise<void | boolean>; // i18n-ok: a type
}

// Redesign `.sheet` dialog look (same as MeetingModal)
const SHEET = 'mx-auto w-full max-w-[460px] rounded-tm-lg border border-line-strong bg-surface p-5 text-ink shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)]';
const FIELD_WRAP = 'mb-3 flex flex-col gap-1.5';
const LABEL = 'text-xs font-medium text-ink-muted';
const INPUT = 'h-[42px] w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none transition-colors [color-scheme:dark] placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary';
const TEXTAREA = 'h-[96px] w-full resize-y rounded-tm-sm border border-line bg-white/[0.04] px-3 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary';
const CLOSE_BTN = 'focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink';
const BTN_GHOST = 'focus-ring h-10 rounded-tm-sm px-4 font-semibold text-ink-muted transition-colors hover:bg-white/[0.05] hover:text-ink';
const BTN_PRIMARY = 'focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm bg-grad px-4 font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50';
const BTN_DANGER = 'focus-ring inline-flex h-10 items-center gap-2 rounded-tm-sm px-3 font-semibold text-rose-300 transition-colors hover:bg-tone-rose/10 disabled:cursor-not-allowed disabled:opacity-50';
const ERROR_BOX = 'mb-3 flex items-start gap-2 rounded-tm-sm border border-tone-rose/30 bg-tone-rose/10 px-3 py-2 text-sm text-rose-300';

const NoteModal: React.FC<NoteModalProps> = ({
    isOpen,
    closeModal,
    onSave,
    prefillDate,
    noteToEdit,
    onDelete
}) => {
    const t = useT();
    const words = t.calendar.noteSheet;
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [date, setDate] = useState('');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [saveError, setSaveError] = useState('');

    // Load the form when the sheet opens (or opens for another note / day) — during render, so the first
    // frame already shows the right values. Closing leaves the fields alone (nothing changes while it fades out).
    const formKey = !isOpen
        ? null
        : noteToEdit
            ? `edit:${noteToEdit._id}`
            : `new:${prefillDate ? formatLocalDate(prefillDate) : ''}`;
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    if (formKey !== loadedKey) {
        setLoadedKey(formKey);
        if (formKey) {
            setSaveError('');
            if (noteToEdit) {
                setTitle(noteToEdit.title);
                setContent(noteToEdit.content || '');
                setDate(toDateKey(noteToEdit.date));
            } else {
                // New note (on the selected day, when there is one)
                setTitle('');
                setContent('');
                setDate(prefillDate ? formatLocalDate(prefillDate) : '');
            }
        }
    }

    // Wait for the server: close only on success, keep the modal open with the error otherwise
    const handleSave = async () => {
        if (!title.trim() || saving || deleting) return;
        setSaving(true);
        setSaveError('');
        try {
            await onSave(noteToEdit
                // Edit: send the full editable state so cleared fields are cleared; keep pinned as is
                ? { title: title.trim(), content: content.trim(), date: date || null }
                : { title: title.trim(), content: content.trim() || undefined, pinned: false, date: date || undefined });
            closeModal();
        } catch (err) {
            setSaveError(errorMessage(err, words.saveFailed));
        } finally {
            setSaving(false);
        }
    };

    // The delete confirm lives in the parent's onDelete; `false` = cancelled → stay open
    const handleDelete = async () => {
        if (!noteToEdit || !onDelete || saving || deleting) return;
        setDeleting(true);
        setSaveError('');
        try {
            const result = await onDelete(noteToEdit._id);
            if (result !== false) closeModal();
        } catch (err) {
            setSaveError(errorMessage(err, words.deleteFailed));
        } finally {
            setDeleting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onRequestClose={closeModal}
            contentLabel={noteToEdit ? words.edit : words.new}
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
                    <h2 className="font-display text-xl font-bold text-ink">{noteToEdit ? words.edit : words.new}</h2>
                    <button type="button" onClick={closeModal} aria-label={t.common.close} className={CLOSE_BTN}>
                        <Icon name="x" className="h-5 w-5" />
                    </button>
                </div>

                {/* Title */}
                <div className={FIELD_WRAP}>
                    <label htmlFor="note-title" className={LABEL}>{words.title}</label>
                    <input
                        id="note-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                        aria-required="true"
                        autoFocus={!noteToEdit}
                        className={INPUT}
                        placeholder={words.titlePlaceholder}
                    />
                </div>

                {/* Date — optional; a dated note shows on that day in the calendar */}
                <div className={FIELD_WRAP}>
                    <label htmlFor="note-date" className={LABEL}>{words.date}</label>
                    <div className="flex items-center gap-2">
                        <input
                            id="note-date"
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            aria-describedby="note-date-hint"
                            className={`${INPUT} min-w-0 flex-1`}
                        />
                        {date && (
                            <button type="button" onClick={() => setDate('')} className={`${BTN_GHOST} h-[42px]`}>
                                {words.clear}
                            </button>
                        )}
                    </div>
                    <span id="note-date-hint" className="text-xs text-ink-faint">
                        {words.dateHint}
                    </span>
                </div>

                {/* Content */}
                <div className={FIELD_WRAP}>
                    <label htmlFor="note-content" className={LABEL}>{words.details}</label>
                    <textarea
                        id="note-content"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        rows={4}
                        className={TEXTAREA}
                        placeholder={words.detailsPlaceholder}
                    />
                </div>

                {/* Personal tasks linking to this note (wave 7) */}
                {noteToEdit && <LinkedTasks kind="note" id={noteToEdit._id} open={isOpen} />}

                {saveError && (
                    <p className={ERROR_BOX} role="alert">
                        <Icon name="alert" className="mt-0.5 h-4 w-4" />
                        <span>{saveError}</span>
                    </p>
                )}

                {/* Footer */}
                <div className={`mt-1.5 flex items-center gap-2 ${noteToEdit && onDelete ? 'justify-between' : 'justify-end'}`}>
                    {noteToEdit && onDelete && (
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
                            disabled={!title.trim() || saving || deleting}
                            className={BTN_PRIMARY}
                        >
                            <Icon name="save" className="h-4 w-4" />
                            <span>{saving ? words.saving : noteToEdit ? words.update : words.save}</span>
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default NoteModal;
