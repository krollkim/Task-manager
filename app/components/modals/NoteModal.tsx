'use client';

import React, { useState, useEffect } from 'react';
import Modal from 'react-modal';
import { Note } from '@/types/types';
import { formatLocalDate, toDateKey } from '@/utils/date';

interface NoteModalProps {
    isOpen: boolean;
    closeModal: () => void;
    onSave: (note: {
        title: string;
        content?: string;
        pinned?: boolean;
        date?: string | null; // null = clear the note's date (edit only)
    }) => void;
    prefillDate?: Date;
    noteToEdit?: Note | null;
    onDelete?: (noteId: string) => void;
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

    useEffect(() => {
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

    const handleSave = () => {
        if (!title.trim()) return;
        onSave(noteToEdit
            // Edit: send the full editable state so cleared fields are cleared; keep pinned as is
            ? { title: title.trim(), content: content.trim(), date: date || null }
            : { title: title.trim(), content: content.trim() || undefined, pinned: false, date: date || undefined });
        closeModal();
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
                        <span className="text-white/80 text-xl">📝</span>
                        <h2 className="text-xl font-semibold text-white">{noteToEdit ? 'Edit Note' : 'New Note'}</h2>
                    </div>
                    <button onClick={closeModal} className="text-white/60 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors">
                        <span className="text-xl">✕</span>
                    </button>
                </div>

                <div className="space-y-4">
                    {/* Title */}
                    <div>
                        <label className="block text-white/70 text-sm font-medium mb-2">Title *</label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full px-3 py-2 bg-transparent border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70 hover:border-white/50 transition-colors"
                            placeholder="Note title..."
                        />
                    </div>

                    {/* Date — optional; a dated note shows on that day in the calendar */}
                    <div>
                        <label className="block text-white/70 text-sm font-medium mb-2">Date</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                className="flex-1 px-3 py-2 bg-transparent border border-white/30 rounded-lg text-white focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70 hover:border-white/50 transition-colors"
                            />
                            {date && (
                                <button
                                    type="button"
                                    onClick={() => setDate('')}
                                    className="px-3 py-2 text-white/70 border border-white/30 rounded-lg hover:border-white/50 hover:text-white transition-colors text-sm"
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Content */}
                    <div>
                        <label className="block text-white/70 text-sm font-medium mb-2">Content</label>
                        <textarea
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            rows={4}
                            className="w-full px-3 py-2 bg-transparent border border-white/30 rounded-lg text-white placeholder-white/50 focus:outline-none focus:border-white/70 focus:ring-1 focus:ring-white/70 hover:border-white/50 transition-colors resize-none"
                            placeholder="Note content..."
                        />
                    </div>
                </div>

                {/* Footer */}
                <div className={`flex ${noteToEdit ? 'justify-between' : 'justify-end'} mt-6 pt-4 border-t border-white/10`}>
                    {noteToEdit && onDelete && (
                        <button
                            onClick={() => { onDelete(noteToEdit._id); closeModal(); }}
                            className="px-4 py-2 text-red-400 border border-red-400/30 rounded-lg hover:bg-red-500/10 hover:border-red-400/50 transition-colors flex items-center space-x-2"
                        >
                            <span>🗑️</span>
                            <span>Delete</span>
                        </button>
                    )}
                    <div className="flex space-x-3">
                        <button
                            onClick={closeModal}
                            className="px-4 py-2 text-white/70 border border-white/30 rounded-lg hover:border-white/50 hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={!title.trim()}
                            className="px-4 py-2 pro-button-gradient text-white font-medium rounded-lg hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center space-x-2"
                        >
                            <span>📝</span>
                            <span>{noteToEdit ? 'Update Note' : 'Save Note'}</span>
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default NoteModal;
