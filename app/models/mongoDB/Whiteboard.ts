import mongoose, { Schema, Document, Model } from 'mongoose';

// A team's whiteboard (CLAUDE.md Stage 3, wave 4). One per team: _id = the team's workspace id, created by the
// first write. The elements live in WhiteboardElement; this row only holds the sync clock.
//
// `seq` is the board's sequence number: every write batch takes the next one and stamps it on the elements
// it touches, so "what changed since N" is one indexed query. `pending` lists the batches that have taken a
// number but haven't finished writing — a reader never moves its cursor past the oldest of them, otherwise a
// slow batch with a lower number could land after a reader already went past it and be missed for good.
// The data layer (lib/services/whiteboardService.ts) updates both with atomic native updates.

export interface PendingBatch {
  seq: number;
  /** When the batch took its number — an entry older than a few seconds is a crashed batch and is ignored */
  at: Date;
}

export interface IWhiteboard extends Document<string> {
  /** = the team's workspace id */
  _id: string;
  seq: number;
  pending: PendingBatch[];
  createdAt: Date;
  updatedAt: Date;
}

const whiteboardSchema = new Schema<IWhiteboard>({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
  pending: { type: [{ _id: false, seq: Number, at: Date }], default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export default (mongoose.models.Whiteboard as Model<IWhiteboard>) ||
  mongoose.model<IWhiteboard>('Whiteboard', whiteboardSchema);
