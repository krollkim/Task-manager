import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

export type FriendshipStatus = 'pending' | 'accepted';

export interface IFriendship extends Document<string> {
  _id: string;
  /** Both user ids, sorted, joined by ':' — one row per pair whoever asked first */
  pairKey: string;
  requester: string;
  recipient: string;
  status: FriendshipStatus;
  createdAt: Date;
  /** When the recipient accepted (declined / cancelled / unfriended rows are deleted, not kept) */
  respondedAt?: Date;
}

/** The pair's key, the same whichever of the two asks */
export const friendshipPairKey = (a: string, b: string) => [a, b].sort().join(':');

const friendshipSchema = new Schema<IFriendship>({
  _id: { type: String, default: () => uuidv4() },
  pairKey: { type: String, required: true, unique: true },
  requester: { type: String, required: true },
  recipient: { type: String, required: true },
  status: { type: String, enum: ['pending', 'accepted'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
  respondedAt: { type: Date },
});

// Lists and the pulse look rows up from either side
friendshipSchema.index({ requester: 1, status: 1 });
friendshipSchema.index({ recipient: 1, status: 1 });

export default (mongoose.models.Friendship as Model<IFriendship>) ||
  mongoose.model<IFriendship>('Friendship', friendshipSchema);
