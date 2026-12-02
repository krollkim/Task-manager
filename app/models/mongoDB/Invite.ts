import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

export interface IInvite extends Document<string> {
  _id: string;
  email: string;
  token: string;
  invitedBy: string;
  /** The team the link joins = the inviter's own workspace (their user id). Older rows say 'default'. */
  workspaceId: string;
  status: 'pending' | 'accepted' | 'expired';
  expiresAt: Date;
  createdAt: Date;
  acceptedAt?: Date;
  acceptedBy?: string;
}

const inviteSchema = new Schema<IInvite>({
  _id: { type: String, default: () => uuidv4() },
  email: { type: String, required: true, lowercase: true, trim: true },
  token: { type: String, required: true, default: () => uuidv4(), unique: true },
  invitedBy: { type: String, required: true },
  // No default: the server always sets it from the session (teamService.createInvite)
  workspaceId: { type: String, required: true },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'expired'],
    default: 'pending',
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  },
  createdAt: { type: Date, default: Date.now },
  acceptedAt: { type: Date },
  acceptedBy: { type: String },
});

// "Is there already a live invite for this address in my team?" (createInvite reuses it)
inviteSchema.index({ workspaceId: 1, email: 1, status: 1 });

export default (mongoose.models.Invite as Model<IInvite>) || mongoose.model<IInvite>('Invite', inviteSchema);
