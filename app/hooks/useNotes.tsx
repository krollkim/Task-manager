import { useState, useEffect, useCallback } from 'react';
import { NoteServices, type NoteRecord } from '@/services/NoteServices';
import { uiMessages } from '@/services/http';

export interface Note {
  _id: string;
  title: string;
  content: string;
  pinned: boolean;
  date?: string | null;
  userId: string;
  createdAt: Date;
}

const toNote = (note: NoteRecord): Note => ({ ...note, createdAt: new Date(note.createdAt) });

export const useNotes = () => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  // Load error only — create/update/delete failures are thrown to the caller (NotesWidget toasts them)
  const [error, setError] = useState<string | null>(null);

  // Applies a load to state (mount and refetch). State only changes in the callbacks, after the answer.
  const applyLoad = useCallback(
    (request: Promise<NoteRecord[]>) =>
      request
        .then(
          (data) => {
            setNotes(data.map(toNote));
            setError(null);
          },
          (err) => {
            console.error('Error fetching notes:', err);
            setError(err instanceof Error ? err.message : uiMessages().calendar.errors.notes.load);
          }
        )
        .finally(() => setLoading(false)),
    []
  );

  // Refetch (Retry button, NotesWidget's refreshKey) shows the spinner again.
  // Stable identity: NotesWidget lists `refetch` as an effect dependency.
  const fetchNotes = useCallback(() => {
    setLoading(true);
    setError(null);
    return applyLoad(NoteServices.getAllNotes());
  }, [applyLoad]);

  // Create a new note
  const createNote = async (noteData: { title: string; content?: string; pinned?: boolean; date?: string | null }) => {
    try {
      const formattedNote = toNote(await NoteServices.createNote(noteData));
      setNotes(prev => [formattedNote, ...prev]);
      return formattedNote;
    } catch (error) {
      console.error('Error creating note:', error);
      throw error;
    }
  };

  // Update an existing note
  const updateNote = async (noteId: string, updates: Partial<{ title: string; content: string; pinned: boolean; date: string | null }>) => {
    try {
      const formattedNote = toNote(await NoteServices.updateNote(noteId, updates));
      setNotes(prev => prev.map(note =>
        note._id === noteId ? formattedNote : note
      ));
      return formattedNote;
    } catch (error) {
      console.error('Error updating note:', error);
      throw error;
    }
  };

  // Delete a note
  const deleteNote = async (noteId: string) => {
    try {
      await NoteServices.deleteNote(noteId);
      setNotes(prev => prev.filter(note => note._id !== noteId));
    } catch (error) {
      console.error('Error deleting note:', error);
      throw error;
    }
  };

  // Pin/unpin a note
  const togglePin = async (noteId: string) => {
    const note = notes.find(n => n._id === noteId);
    if (note) {
      await updateNote(noteId, { pinned: !note.pinned });
    }
  };

  // Load on mount (`loading` starts true, so no spinner state to set here)
  useEffect(() => {
    applyLoad(NoteServices.getAllNotes());
  }, [applyLoad]);

  return {
    notes,
    loading,
    error,
    createNote,
    updateNote,
    deleteNote,
    togglePin,
    refetch: fetchNotes
  };
};
