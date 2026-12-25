import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import {
  DEFAULT_PROJECT_COLOR,
  PROJECT_COLORS,
  STAGE_GROUPS,
  type ProjectColor,
  type ProjectDetail,
  type ProjectLink,
  type ProjectStage,
} from '@/types/project';

// A project in a team space (CLAUDE.md Stage 4). Every member of the team sees it; what they may do is
// lib/teamPermissions.canOnProject. The fields are checked by lib/projectRules before they get here (the
// schema only keeps the shapes); lib/services/projectService serializes rows to types/project.Project.

export interface IProject extends Document<string> {
  _id: string;
  /** The team's workspace id; never changes */
  teamId: string;
  name: string;
  description: string;
  color: ProjectColor;
  /** A member of the team, or null (cleared when the lead leaves the team) */
  leadId: string | null;
  /** 'YYYY-MM-DD' or null */
  startDate: string | null;
  targetDate: string | null;
  details: ProjectDetail[];
  links: ProjectLink[];
  /** In order; every group has at least one (projectRules.checkStages) */
  stages: ProjectStage[];
  /** Set = archived (read-only, hidden from the list unless asked for) */
  archivedAt: Date | null;
  createdBy: string;
  createdAt: Date;
  /** Every saved change moves it — the pulse's `projects` source watches it */
  updatedAt: Date;
}

const detailSchema = new Schema<ProjectDetail>(
  { label: { type: String, required: true }, value: { type: String, default: '' } },
  { _id: false }
);

const linkSchema = new Schema<ProjectLink>(
  { label: { type: String, default: '' }, url: { type: String, required: true } },
  { _id: false }
);

const stageSchema = new Schema<ProjectStage>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    group: { type: String, enum: [...STAGE_GROUPS], required: true },
    color: { type: String, enum: [...PROJECT_COLORS], default: 'slate' },
  },
  { _id: false }
);

const projectSchema = new Schema<IProject>(
  {
    _id: { type: String, required: true, default: () => uuidv4() },
    teamId: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    color: { type: String, enum: [...PROJECT_COLORS], default: DEFAULT_PROJECT_COLOR },
    leadId: { type: String, default: null },
    startDate: { type: String, default: null },
    targetDate: { type: String, default: null },
    details: { type: [detailSchema], default: [] },
    links: { type: [linkSchema], default: [] },
    stages: { type: [stageSchema], default: [] },
    archivedAt: { type: Date, default: null },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

// A team's projects (the Projects tab: live ones, or all with archived=1), and the pulse
projectSchema.index({ teamId: 1, archivedAt: 1 });

export default (mongoose.models.Project as Model<IProject>) || mongoose.model<IProject>('Project', projectSchema);
