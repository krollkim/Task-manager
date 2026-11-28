// Same-origin Next.js API routes (relative /api) — no external base URL.
export const NoteServices = {
  async getAllNotes() {
    const response = await fetch(`/api/notes`, {
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Failed to fetch notes');
    return response.json();
  },

  async createNote(noteData: {
    title: string;
    content?: string;
    pinned?: boolean;
    date?: string | null;
  }) {
    const response = await fetch(`/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(noteData),
    });
    if (!response.ok) throw new Error('Failed to create note');
    return response.json();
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
    const response = await fetch(`/api/notes/${noteId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates),
    });
    if (!response.ok) throw new Error('Failed to update note');
    return response.json();
  },

  async deleteNote(noteId: string) {
    const response = await fetch(`/api/notes/${noteId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Failed to delete note');
    return response.json();
  },
};
