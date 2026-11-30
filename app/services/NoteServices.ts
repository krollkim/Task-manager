// Same-origin Next.js API routes (relative /api) — no external base URL.
// Errors are ApiError with the server's own message (see services/http.ts).
import { apiFetch } from '@/services/http';

/** A note as the API sends it (dates are ISO strings) */
export interface NoteRecord {
  _id: string;
  title: string;
  content: string;
  pinned: boolean;
  date?: string | null;
  userId: string;
  createdAt: string;
}

export const NoteServices = {
  async getAllNotes() {
    return apiFetch<NoteRecord[]>(`/api/notes`, {}, 'Failed to fetch notes');
  },

  async createNote(noteData: {
    title: string;
    content?: string;
    pinned?: boolean;
    date?: string | null;
  }) {
    return apiFetch<NoteRecord>(`/api/notes`, { method: 'POST', body: noteData }, 'Failed to create note');
  },

  async updateNote(
    noteId: string,
    updates: Partial<{
      title: string;
      content: string;
      pinned: boolean;
      date: string | null; // null clears the note's calendar date
    }>
  ) {
    return apiFetch<NoteRecord>(`/api/notes/${noteId}`, { method: 'PATCH', body: updates }, 'Failed to update note');
  },

  async deleteNote(noteId: string) {
    return apiFetch(`/api/notes/${noteId}`, { method: 'DELETE' }, 'Failed to delete note');
  },
};
