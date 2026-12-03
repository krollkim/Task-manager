import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

// How far one user has read one conversation. Kept apart from Conversation so team conversations (which
// store no member list) have read state too. No row yet = nothing read — except a team conversation, where
// the reader's joinedAt in the team counts as the start (chatService), so joining a team with a long history
// doesn't light up hundreds of unread messages.

export interface IConversationRead extends Document<string> {
  _id: string;
  conversationId: string;
  userId: string;
  /** Messages from others created after this are unread; only ever moves forward ($max) */
  lastReadAt: Date;
}

const conversationReadSchema = new Schema<IConversationRead>({
  _id: { type: String, default: () => uuidv4() },
  conversationId: { type: String, required: true },
  userId: { type: String, required: true },
  lastReadAt: { type: Date, required: true },
});

// One row per user per conversation; "my read markers" (userId prefix)
conversationReadSchema.index({ userId: 1, conversationId: 1 }, { unique: true });
// Removing a deleted group's markers
conversationReadSchema.index({ conversationId: 1 });

export default (mongoose.models.ConversationRead as Model<IConversationRead>) ||
  mongoose.model<IConversationRead>('ConversationRead', conversationReadSchema);
