import Note, { type INote } from './mongoDB/Note';
import { httpError, type ErrorText } from '@/lib/httpError';

// Unknown id → httpError 404 (the route answers with its status)
const notFound = (message: ErrorText = (m) => m.server.notes.notFound) => httpError(message, 404);

type NoteFields = Pick<INote, 'title' | 'content' | 'pinned' | 'date'>;
/** A new note: the route has checked `title`; fields left out get the schema defaults */
type NewNote = Pick<INote, 'title' | 'userId'> & Partial<NoteFields>;
/** A PATCH body: fields left out keep their value. `date` arrives as 'YYYY-MM-DD' (Mongoose casts it). */
type NoteUpdate = Partial<NoteFields>;

const getNotes = async (userId: string) => {
  const notes = await Note.find({ userId });
  return notes;
};

const getNote = async (noteId: string, userId: string) => {
  const note = await Note.findOne({ _id: noteId, userId });
  if (!note) throw notFound((m) => m.server.notes.notInDatabase);
  return note;
};

const createNote = async (noteData: NewNote) => {
  const note = new Note(noteData);
  await note.save();
  return note;
};

const deleteNote = async (id: string, userId: string) => {
  try {
    const deletedNote = await Note.findOneAndDelete({ _id: id, userId });
    if (!deletedNote) throw notFound();
    return deletedNote;
  } catch (error) {
    throw error;
  }
};

const editNote = async (noteId: string, updatedData: NoteUpdate, userId: string) => {
  try {
    const editedNote = await Note.findOne({ _id: noteId, userId });
    if (!editedNote) throw notFound();

    // title is required — an empty title keeps the current one
    if (typeof updatedData.title === 'string' && updatedData.title.trim() !== '') {
      editedNote.title = updatedData.title.trim();
    }
    if (updatedData.content !== undefined) editedNote.content = updatedData.content ?? '';
    editedNote.pinned = updatedData.pinned !== undefined ? updatedData.pinned : editedNote.pinned;
    // 'YYYY-MM-DD' sets it (UTC midnight); null or '' clears it (Mongoose casts both to null)
    if (updatedData.date !== undefined) editedNote.date = updatedData.date;

    await editedNote.save();
    return editedNote.toObject();
  } catch (error) {
    throw error;
  }
};

export { getNotes, getNote, createNote, deleteNote, editNote };
