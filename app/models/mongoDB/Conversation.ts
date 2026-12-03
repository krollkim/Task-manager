import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { GROUP_NAME_MAX, type ConversationType } from '@/types/chat';

// A conversation (CLAUDE.md Stage 3, wave 3):
// - dm: two people, one per pair (pairKey unique); memberIds = both
// - group: named; memberIds in the order people joined (creator first — $addToSet appends), adminIds ⊆ memberIds
// - team: one per team (teamId unique); NO member list — its members are the team's TeamMember rows right
//   now, so joining / leaving a team needs no sync here
// Read state lives in ConversationRead (per user), so it works for team conversations too.

export interface IConversation extends Document<string> {
  _id: string;
  type: ConversationType;
  /** dm only: both user ids sorted, joined by ':' */
  pairKey?: string;
  /** team only: the team (workspace) id */
  teamId?: string;
  /** group only */
  name?: string;
  /** dm + group (join order); team: empty */
  memberIds: string[];
  /** group only */
  adminIds: string[];
  createdBy: string;
  createdAt: Date;
  /** Last rename / membership change (or creation) — part of the chat pulse */
  changedAt: Date;
}

/** The DM's key, the same whichever of the two starts it */
export const dmPairKey = (a: string, b: string) => [a, b].sort().join(':');

const conversationSchema = new Schema<IConversation>({
  _id: { type: String, default: () => uuidv4() },
  type: { type: String, enum: ['dm', 'group', 'team'], required: true },
  // No defaults on pairKey / teamId: absent on the other types, so the partial unique indexes skip them
  pairKey: { type: String },
  teamId: { type: String },
  name: { type: String, trim: true, maxlength: GROUP_NAME_MAX },
  memberIds: { type: [String], default: [] },
  adminIds: { type: [String], default: [] },
  createdBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  changedAt: { type: Date, default: Date.now },
});

// One DM per pair, one conversation per team — two concurrent creates end with one row (the loser re-reads)
conversationSchema.index({ pairKey: 1 }, { unique: true, partialFilterExpression: { pairKey: { $type: 'string' } } });
conversationSchema.index({ teamId: 1 }, { unique: true, partialFilterExpression: { teamId: { $type: 'string' } } });
// "My DMs and groups" (multikey)
conversationSchema.index({ memberIds: 1 });

export default (mongoose.models.Conversation as Model<IConversation>) ||
  mongoose.model<IConversation>('Conversation', conversationSchema);
