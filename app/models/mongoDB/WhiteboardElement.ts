import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { WB_COLORS, WB_ELEMENT_TYPES, type WbColor, type WbElementType } from '@/types/whiteboard';

// One element on a team whiteboard (CLAUDE.md Stage 3, wave 4): a sticky, text, shape, line / arrow or
// freehand path. The element id comes from the client (optimistic creation), so it is unique per board —
// (boardId, elementId) — not globally: a client can't touch another board's element by reusing its id.
// Deletion is soft (deletedAt) so viewers polling "changes since N" learn about it.
// Writes go through lib/services/whiteboardService.ts, which validates every field first.

export interface IWhiteboardElement extends Document<string> {
  _id: string;
  /** = the team's workspace id (Whiteboard._id) */
  boardId: string;
  elementId: string;
  type: WbElementType;
  x: number;
  y: number;
  w: number;
  h: number;
  points: number[];
  text: string;
  color: WbColor;
  strokeWidth: number;
  fontSize: number;
  z: number;
  version: number;
  /** The board seq of the batch that last wrote this element */
  seq: number;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

const whiteboardElementSchema = new Schema<IWhiteboardElement>({
  _id: { type: String, default: () => uuidv4() },
  boardId: { type: String, required: true },
  elementId: { type: String, required: true },
  type: { type: String, enum: [...WB_ELEMENT_TYPES], required: true },
  x: { type: Number, default: 0 },
  y: { type: Number, default: 0 },
  w: { type: Number, default: 0 },
  h: { type: Number, default: 0 },
  points: { type: [Number], default: [] },
  text: { type: String, default: '' },
  color: { type: String, enum: [...WB_COLORS], default: 'ink' },
  strokeWidth: { type: Number, default: 2 },
  fontSize: { type: Number, default: 16 },
  z: { type: Number, default: 0 },
  version: { type: Number, default: 1 },
  seq: { type: Number, default: 0 },
  createdBy: { type: String, required: true },
  updatedBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  deletedAt: { type: Date, default: null },
});

// The upsert key (one row per element per board)
whiteboardElementSchema.index({ boardId: 1, elementId: 1 }, { unique: true });
// "Changed since N" (tombstones included)
whiteboardElementSchema.index({ boardId: 1, seq: 1 });
// The full load and the live-element count for the per-board cap
whiteboardElementSchema.index({ boardId: 1, deletedAt: 1 });

export default (mongoose.models.WhiteboardElement as Model<IWhiteboardElement>) ||
  mongoose.model<IWhiteboardElement>('WhiteboardElement', whiteboardElementSchema);
