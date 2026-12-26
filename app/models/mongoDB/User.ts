import mongoose, { Schema, Document, Model } from 'mongoose';
import bcrypt from 'bcryptjs';
import { AVATAR_COLORS } from '@/types/user';
import { LOCALES, type Locale } from '@/i18n/locale';

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  googleId?: string;
  /** Image URL: the Google picture, or the uploaded photo's route */
  avatar?: string;
  authProvider?: string;
  /** Avatar background (types/user.ts AVATAR_COLORS); unset → picked from the id */
  avatarColor?: string;
  bio?: string;
  /** Last request seen from this user — online = within the last 60 s. Write it with timestamps: false. */
  lastSeenAt?: Date;
  /** UI language, follows the user between devices; unset (accounts before Stage 5) → the device's choice is saved on arrival */
  locale?: Locale;
  createdAt?: Date;
  updatedAt?: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    googleId: { type: String },
    avatar: { type: String },
    authProvider: { type: String, default: 'local' },
    avatarColor: { type: String, enum: AVATAR_COLORS },
    bio: { type: String, trim: true, maxlength: 280 },
    lastSeenAt: { type: Date },
    locale: { type: String, enum: LOCALES },
  },
  // Accounts created before 2026-12-02 have no createdAt / updatedAt
  { timestamps: true }
);

// Mongoose 9: pre hooks no longer receive `next`; async hooks resolve instead.
UserSchema.pre<IUser>('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

export default (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>('User', UserSchema);
