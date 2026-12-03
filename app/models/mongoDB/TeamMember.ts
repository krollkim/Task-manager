import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { TEAM_ROLES, type TeamRole } from '@/types/team';

// owner / admin / member (wave 2) — the one definition lives in types/team.ts
export type { TeamRole };

export interface ITeamMember extends Document<string> {
  _id: string;
  userId: string;
  /** The team = its owner's user id (CLAUDE.md Stage 3, decision 2). Rows before the migration say 'default'. */
  workspaceId: string;
  role: TeamRole;
  joinedAt: Date;
}

const teamMemberSchema = new Schema<ITeamMember>({
  _id: { type: String, default: () => uuidv4() },
  userId: { type: String, required: true },
  // No default: always the owner's id, set by the server
  workspaceId: { type: String, required: true },
  role: {
    type: String,
    enum: [...TEAM_ROLES],
    default: 'member',
  },
  joinedAt: { type: Date, default: Date.now },
});

// One row per person per team; also serves "which teams am I in" (userId prefix)
teamMemberSchema.index({ userId: 1, workspaceId: 1 }, { unique: true });
// "Who is in these teams" (members list, pulse)
teamMemberSchema.index({ workspaceId: 1, joinedAt: -1 });
// Role changes are watched by the pulse through the set of (team, person, role) rows — no timestamp needed

export default (mongoose.models.TeamMember as Model<ITeamMember>) || mongoose.model<ITeamMember>('TeamMember', teamMemberSchema);
