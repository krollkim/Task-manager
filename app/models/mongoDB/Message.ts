import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { MESSAGE_MAX } from '@/types/chat';

// A chat message (CLAUDE.md Stage 3, wave 3): text only, in one conversation. The sender's name / photo
// are not copied in — they're read from the User when the message is shown, so a rename shows everywhere.
//
// Documents from the removed socket stub (roomId 'general', senderName, no conversationId) may still sit in
// the same collection; every query here filters by conversationId, so they never match and are never touched.

export interface IMessage extends Document<string> {
  _id: string;
  conversationId: string;
  senderId: string;
  text: string;
  /** The sender's own id for an optimistic message — a retried send with the same id returns the first one */
  clientId?: string;
  createdAt: Date;
}

const messageSchema = new Schema<IMessage>({
  _id: { type: String, default: () => uuidv4() },
  conversationId: { type: String, required: true },
  senderId: { type: String, required: true },
  text: { type: String, required: true, trim: true, maxlength: MESSAGE_MAX },
  // No default: absent unless the client sent one (the unique index below only covers strings)
  clientId: { type: String },
  createdAt: { type: Date, default: Date.now },
});

// A thread in order (createdAt, then _id as the tie-break), paging both ways, the newest message per
// conversation, unread counts (createdAt after the reader's lastReadAt)
messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });
// Unread counts (every pulse): conversation + after the marker + not mine — answerable from the index alone
messageSchema.index({ conversationId: 1, createdAt: 1, senderId: 1 });
// One message per (sender, clientId) per conversation: a send retried after a lost answer is not doubled
messageSchema.index(
  { conversationId: 1, senderId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
);

// Registered as 'ChatMessage' (same 'messages' collection) rather than 'Message': a running dev server keeps
// the old compiled 'Message' model (roomId / senderName required, no conversationId) until it restarts, and
// `mongoose.models.Message || model()` would hand that stale schema to this code. A new name compiles fresh.
export default (mongoose.models.ChatMessage as Model<IMessage>) ||
  mongoose.model<IMessage>('ChatMessage', messageSchema, 'messages');
