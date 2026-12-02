import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

// Uploaded profile photos, one per user, kept in MongoDB itself: no file storage to set up, and it works
// the same after deploy (CLAUDE.md Stage 3, decision 5). A photo is ~20–40 KB after the client's 256 px
// resize; the upload route caps it at 5 MB, far under MongoDB's 16 MB document limit.

/** The only types the upload route accepts — decided from the file's own bytes, never its name */
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AvatarMime = (typeof AVATAR_MIME_TYPES)[number];

export interface IAvatar extends Document<string> {
  _id: string;
  userId: string;
  mime: AvatarMime;
  data: Buffer;
  /** Bytes */
  size: number;
  /** Set by the upload route; User.avatar carries it as ?v=<ms> so a new photo gets a new URL */
  updatedAt: Date;
}

const avatarSchema = new Schema<IAvatar>({
  _id: { type: String, required: true, default: () => uuidv4() },
  userId: { type: String, required: true, unique: true },
  mime: { type: String, required: true, enum: AVATAR_MIME_TYPES },
  data: { type: Buffer, required: true },
  size: { type: Number, required: true },
  updatedAt: { type: Date, required: true, default: Date.now },
});

export default (mongoose.models.Avatar as Model<IAvatar>) || mongoose.model<IAvatar>('Avatar', avatarSchema);
