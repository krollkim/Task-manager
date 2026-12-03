import mongoose, { Schema, Document, Model } from 'mongoose';
import { DEFAULT_TEAM_PERMISSIONS, TEAM_NAME_MAX, type TeamPermissions } from '@/types/team';

// A team's settings (CLAUDE.md Stage 3, wave 2). Who is in it lives in TeamMember; this row only holds what
// admins can change. _id = the workspace id = the owner's user id, so there is exactly one row per team and
// no lookup is needed to find it. A team without a row (made before this model existed) reads as the
// defaults: no name, DEFAULT_TEAM_PERMISSIONS.

export interface ITeam extends Document<string> {
  /** = workspaceId = the owner's user id */
  _id: string;
  /** '' = never named (the UI shows "<owner's first name>'s team") */
  name: string;
  permissions: TeamPermissions;
  createdAt: Date;
  /** Moves on every settings change — the pulse watches it so open team pages refresh */
  updatedAt: Date;
}

const teamSchema = new Schema<ITeam>(
  {
    _id: { type: String, required: true },
    name: { type: String, trim: true, maxlength: TEAM_NAME_MAX, default: '' },
    permissions: {
      membersCanEdit: { type: Boolean, default: DEFAULT_TEAM_PERMISSIONS.membersCanEdit },
      membersCanDelete: { type: Boolean, default: DEFAULT_TEAM_PERMISSIONS.membersCanDelete },
    },
  },
  { timestamps: true }
);

export default (mongoose.models.Team as Model<ITeam>) || mongoose.model<ITeam>('Team', teamSchema);
