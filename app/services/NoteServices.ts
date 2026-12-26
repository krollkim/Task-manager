// Same-origin Next.js API routes (relative /api) — no external base URL.
// Errors are ApiError with the server's own message (see services/http.ts).
import { apiFetch, uiMessages } from '@/services/http';

/** Fallback sentences (the server's own text wins), in the UI language at the time of the request */
const errorWords = () => uiMessages().calendar.errors.notes;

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
    return apiFetch<NoteRecord[]>(`/api/notes`, {}, errorWords().load);
  },

  async createNote(noteData: {
    title: string;
    content?: string;
    pinned?: boolean;
    date?: string | null;
  }) {
    return apiFetch<NoteRecord>(`/api/notes`, { method: 'POST', body: noteData }, errorWords().create);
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
    return apiFetch<NoteRecord>(`/api/notes/${noteId}`, { method: 'PATCH', body: updates }, errorWords().update);
  },

  async deleteNote(noteId: string) {
    return apiFetch(`/api/notes/${noteId}`, { method: 'DELETE' }, errorWords().delete);
  },
};
