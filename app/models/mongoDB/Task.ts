import mongoose, { Schema, Document, Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { TASK_EFFORTS, TASK_TYPES, type TaskContent, type TaskEffort, type TaskType } from '@/types/project';

export interface ITask extends Document<string> {
  _id: string;
  task: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: Date;
  estimateMinutes?: number;
  spentMinutes?: number;
  /** Personal task: its owner. Team task: who created it (it stays theirs to delete when members can't) */
  userId: string;
  createdAt: Date;
  /** Every saved change moves it (the pulse watches it). Tasks saved before wave 2 have none until their next change. */
  updatedAt?: Date;
  /** When the task last became 'done'; null while it isn't done. Done tasks saved before this field existed have none. */
  completedAt?: Date | null;
  linkedMeetingId?: string;
  linkedNoteIds?: string[];
  tags?: string[];
  linkedMessageId?: string;
  /** Team task: the team (workspace id = its owner's user id). Personal tasks: null. Never changes after create. */
  teamId?: string | null;
  /** Team task: the member it's assigned to, or null. Personal tasks never have one. */
  assigneeId?: string | null;
  // Stage 4 — projects (types/project.ts). Only team tasks have a project; the rest stay null.
  /** A project of the task's team, or null (the team board) */
  projectId?: string | null;
  /** A milestone of the task's project, or null */
  milestoneId?: string | null;
  /** One of the project's stages (Project.stages[].id); status = that stage's group, kept in step by the server */
  stageId?: string | null;
  taskType?: TaskType;
  effort?: TaskEffort | null;
  /** A calendar day at UTC midnight, like dueDate */
  startDate?: Date | null;
  /** The ticket's rich text (lib/projectRules.checkContent) — left out of list answers */
  content?: TaskContent | null;
}

const taskSchema = new Schema<ITask>({
  _id: { type: String, required: true, default: () => uuidv4() },
  task: { type: String, required: [true, 'Task is required and must be a non-empty string'] },
  description: { type: String, default: '' },
  status: {
    type: String,
    enum: ['todo', 'in-progress', 'done'],
    default: 'todo',
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium',
  },
  dueDate: { type: Date },
  estimateMinutes: { type: Number, min: 0 },
  spentMinutes: { type: Number, min: 0, default: 0 },
  userId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
  linkedMeetingId: { type: String, default: null },
  linkedNoteIds: { type: [String], default: [] },
  tags: { type: [String], default: [] },
  linkedMessageId: { type: String, default: null },
  teamId: { type: String, default: null },
  assigneeId: { type: String, default: null },
  projectId: { type: String, default: null },
  milestoneId: { type: String, default: null },
  stageId: { type: String, default: null },
  // A field named `type` needs this nested form; it's `taskType` anyway (search results use `type`)
  taskType: { type: String, enum: [...TASK_TYPES], default: 'task' },
  effort: { type: String, enum: [...TASK_EFFORTS, null], default: null },
  startDate: { type: Date, default: null },
  content: { type: Schema.Types.Mixed, default: null },
}, {
  // updatedAt only: createdAt keeps its own default above (and stays writable, as before). Mongoose moves
  // updatedAt on a save that changed something and on update queries (e.g. unassigning a member who left).
  timestamps: { createdAt: false, updatedAt: true },
});

taskSchema.index({ task: 'text', description: 'text' });
// Personal tasks (userId + teamId null), a team's board (teamId), "assigned to me" (assigneeId)
taskSchema.index({ userId: 1 });
taskSchema.index({ teamId: 1 });
taskSchema.index({ assigneeId: 1 });
// A project's tasks (the project page, its counts, moving tasks out when it's deleted)
taskSchema.index({ projectId: 1 });

// completedAt follows status here, in the model, so every path that saves a task (create, PATCH,
// quick reschedule, anything added later) keeps it right without each route knowing about it.
// Not covered: updateOne / findOneAndUpdate skip save hooks — no status write uses them today.
// Mongoose 9: pre hooks get no `next`; validation has already run (status is a valid value).
taskSchema.pre('save', function () {
  if (this.status === 'done') {
    // Only a change INTO done stamps the time; a task created as done counts as one. An old done
    // task saved for another reason (title, due date…) keeps having no date — a date is never invented.
    if (this.isNew || this.isModified('status')) this.completedAt = new Date();
  } else if (this.completedAt) {
    this.completedAt = null;
  }
});

export default (mongoose.models.Task as Model<ITask>) || mongoose.model<ITask>('Task', taskSchema);
