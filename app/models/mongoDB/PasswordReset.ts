import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

/**
 * One "forgot password" email (lib/services/passwordResetService.ts). The token itself is only in the email:
 * here is its sha256, so reading the database doesn't give anyone a working link.
 */
export interface IPasswordReset extends Document<string> {
  _id: string;
  userId: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  /** Set once the link can't be used any more: it was used, or another link of the same account was */
  usedAt?: Date | null;
}

const passwordResetSchema = new Schema<IPasswordReset>({
  _id: { type: String, default: () => uuidv4() },
  userId: { type: String, required: true },
  tokenHash: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
});

// "How many emails did this account get in the last hour?"
passwordResetSchema.index({ userId: 1, createdAt: -1 });
// MongoDB deletes the rows by itself a day after they were made (kept past expiresAt for the hourly limit)
passwordResetSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export default (mongoose.models.PasswordReset as Model<IPasswordReset>) ||
  mongoose.model<IPasswordReset>('PasswordReset', passwordResetSchema);
