import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

// Stage 3 wave 2 added task_assigned / team_role_changed (types/social.ts NotificationType lists the same)
export const NOTIFICATION_TYPES = [
  'friend_request',
  'friend_accepted',
  'team_joined',
  'task_assigned',
  'team_role_changed',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification extends Document<string> {
  _id: string;
  /** Who sees it */
  recipient: string;
  type: NotificationType;
  /** Who did it — shown as their avatar + name, the item links to their profile */
  actorId: string;
  /** Extra context, e.g. { workspaceId } for team_joined */
  data?: Record<string, unknown>;
  readAt?: Date | null;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>({
  _id: { type: String, default: () => uuidv4() },
  recipient: { type: String, required: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  actorId: { type: String, required: true },
  data: { type: Schema.Types.Mixed },
  readAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

// The bell's list (newest first) and the pulse's newest / count per recipient
notificationSchema.index({ recipient: 1, createdAt: -1 });

export default (mongoose.models.Notification as Model<INotification>) ||
  mongoose.model<INotification>('Notification', notificationSchema);
