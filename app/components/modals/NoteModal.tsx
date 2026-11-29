'use client';

import React, { useState, useEffect } from 'react';
import Modal from 'react-modal';
import { Note } from '@/types/types';
import { formatLocalDate, toDateKey } from '@/utils/date';
import { Icon } from '@/components/ui/Icon';

interface NoteModalProps {
    isOpen: boolean;
    closeModal: () => void;
    onSave: (note: {
        title: string;
        content?: string;
        pinned?: boolean;
        date?: string | null; // null = clear the note's date (edit only)
    }) => void | Promise<void>; // reject with Error(message) → modal stays open and shows it
    prefillDate?: Date;
    noteToEdit?: Note | null;
    /** Resolve `false` when the user cancels a confirm, so the modal stays open */
    onDelete?: (noteId: string) => void | boolean | Promise<void | boolean>;
}

const NoteModal: React.FC<NoteModalProps> = ({
    isOpen,
    closeModal,
    onSave,
    prefillDate,
    noteToEdit,
    onDelete
}) => {
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [date, setDate] = useState('');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [saveError, setSaveError] = useState('');

    useEffect(() => {
        setSaveError('');
        if (isOpen && noteToEdit) {
            setTitle(noteToEdit.title);
            setContent(noteToEdit.content || '');
            setDate(toDateKey(noteToEdit.date));
        } else if (isOpen) {
            setDate(prefillDate ? formatLocalDate(prefillDate) : '');
        } else {
            setTitle('');
            setContent('');
            setDate('');
        }
    }, [isOpen, noteToEdit, prefillDate]);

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
        } catch (err: any) {
            setSaveError(err?.message || 'Failed to save note');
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
        } catch (err: any) {
            setSaveError(err?.message || 'Failed to delete note');
        } finally {
            setDeleting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onRequestClose={closeModal}
            contentLabel={noteToEdit ? 'Edit Note' : 'New Note'}
            className="ReactModal__Content"
            overlayClassName="ReactModal__Overlay"
            ariaHideApp={false}
            closeTimeoutMS={300}
            shouldCloseOnOverlayClick={true}
            shouldCloseOnEsc={true}
        >
            <div className="pro-card-gradient pro-rounded-lg p-4 md:p-6 w-full max-w-md mx-auto relative pro-shadow-lg">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center space-x-2">
                        <Icon name="note" className="w-5 h-5 text-white/80" />
                        <h2 className="text-xl font-semibold text-white">{noteToEdit ? 'Edit Note' : 'New Note'}</h2>
                    </div>
                    <button type="button" onClick={closeModal} aria-label="Close" className="focus-ring text-white/60 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors">
                        <Icon name="x" className="w-5 h-5" />
                    </button>
                </div>

                <div className="space-y-4">
                    {/* Title */}
                    <div>
                        <label htmlFor="note-title" className="block text-white/70 text-sm font-medium mb-2">Title *</label>
                        <input
                            id="note-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full px-3 py-2 bg-transparent border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70 hover:border-white/50 transition-colors"
                            placeholder="Note title..."
                        />
                    </div>

                    {/* Date — optional; a dated note shows on that day in the calendar */}
                    <div>
                        <label htmlFor="note-date" className="block text-white/70 text-sm font-medium mb-2">Date</label>
                        <div className="flex items-center gap-2">
                            <input
                                id="note-date"
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                className="flex-1 px-3 py-2 bg-transparent border border-white/30 rounded-lg text-white focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70 hover:border-white/50 transition-colors"
                            />
                            {date && (
                                <button
                                    type="button"
                                    onClick={() => setDate('')}
                                    className="focus-ring px-3 py-2 text-white/70 border border-white/30 rounded-lg hover:border-white/50 hover:text-white transition-colors text-sm"
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    <div>
                        <label htmlFor="note-content" className="block text-white/70 text-sm font-medium mb-2">Content</label>
                        <textarea
                            id="note-content"
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            rows={4}
                            className="w-full px-3 py-2 bg-transparent border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70 hover:border-white/50 transition-colors resize-none"
                            placeholder="Note content..."
                        />
                    </div>
                </div>

                {saveError && (
                    <p className="mt-4 text-red-300 text-sm" role="alert">{saveError}</p>
                )}

                {/* Footer */}
                <div className={`flex ${noteToEdit ? 'justify-between' : 'justify-end'} mt-6 pt-4 border-t border-white/10`}>
                    {noteToEdit && onDelete && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={saving || deleting}
                            className="focus-ring px-4 py-2 text-red-400 border border-red-400/30 rounded-lg hover:bg-red-500/10 hover:border-red-400/50 transition-colors flex items-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Icon name="trash" className="w-4 h-4" />
                            <span>{deleting ? 'Deleting…' : 'Delete'}</span>
                        </button>
                    )}
                    <div className="flex space-x-3">
                        <button
                            type="button"
                            onClick={closeModal}
                            className="focus-ring px-4 py-2 text-white/70 border border-white/30 rounded-lg hover:border-white/50 hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={!title.trim() || saving || deleting}
                            className="focus-ring px-4 py-2 pro-button-gradient text-white font-medium rounded-lg hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center space-x-2"
                        >
                            <Icon name="save" className="w-4 h-4" />
                            <span>{saving ? 'Saving…' : noteToEdit ? 'Update Note' : 'Save Note'}</span>
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default NoteModal;
