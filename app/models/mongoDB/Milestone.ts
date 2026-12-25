import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';

// A milestone of a project (CLAUDE.md Stage 4, decision 7). teamId is the project's team, kept here so access
// checks and the pulse don't need the project first. Fields are checked by lib/projectRules in
// lib/services/projectService before they get here.

export interface IMilestone extends Document<string> {
  _id: string;
  projectId: string;
  teamId: string;
  name: string;
  description: string;
  /** 'YYYY-MM-DD' or null; both null = "Undated"; when both are set endDate ≥ startDate */
  startDate: string | null;
  endDate: string | null;
  /** 0, 1, 2… within the project (re-numbered when one is deleted) */
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const milestoneSchema = new Schema<IMilestone>(
  {
    _id: { type: String, required: true, default: () => uuidv4() },
    projectId: { type: String, required: true },
    teamId: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    startDate: { type: String, default: null },
    endDate: { type: String, default: null },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// A project's milestones in order; a team's milestones (the pulse)
milestoneSchema.index({ projectId: 1, order: 1 });
milestoneSchema.index({ teamId: 1 });

export default (mongoose.models.Milestone as Model<IMilestone>) || mongoose.model<IMilestone>('Milestone', milestoneSchema);
