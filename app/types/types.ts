import type { TaskContent, TaskEffort, TaskType } from '@/types/project';

// Component modal modes
export type ModalMode = 'edit' | 'preview';

// User types
export interface User {
  _id: string;
  email: string;
  name?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Task types
export interface Task {
  _id: string;
  task: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'done';
  priority?: 'urgent' | 'high' | 'medium' | 'low';
  dueDate?: string;
  estimateMinutes?: number;
  spentMinutes?: number;
  /** Personal task: its owner. Team task: who created it */
  userId?: string;
  /** Team task: the team (workspace) id; personal tasks have none (null) */
  teamId?: string | null;
  /** Team task: the member it's assigned to (wave 2) */
  assigneeId?: string | null;
  createdAt: string | Date;
  updatedAt?: string | Date;
  /** Set by the server when the task becomes done, null otherwise (older done tasks have none) */
  completedAt?: string | null;
  /** Short labels, any task (wave 7): ≤ 10, 1–30 characters, no commas — components/tasks/tagRules */
  tags?: string[];
  /** Personal tasks only (wave 7): the user's notes this task links to (an id may outlive its deleted note) */
  linkedNoteIds?: string[];
  /** Personal tasks only (wave 7): one of the user's meetings — a recurring one is linked by its series id */
  linkedMeetingId?: string | null;
  // Stage 4 — projects (types/project.ts): team tasks only, null elsewhere
  /** A project of the task's team, or null (the team board) */
  projectId?: string | null;
  milestoneId?: string | null;
  /** One of the project's stages; status is that stage's group (the server keeps them in step) */
  stageId?: string | null;
  /** 'task' when not set */
  taskType?: TaskType;
  effort?: TaskEffort | null;
  /** A calendar day at UTC midnight ("2026-12-25T00:00:00.000Z"), like dueDate */
  startDate?: string | null;
  /** Only GET /api/tasks/[id] (and POST / PATCH answers) carry it; list answers send hasContent instead */
  content?: TaskContent | null;
  hasContent?: boolean;
}

// Note types
export interface Note {
  _id: string;
  title: string;
  content: string;
  pinned?: boolean;
  date?: string;
  userId: string;
  teamId?: string;
  createdAt: string | Date;
  updatedAt?: string | Date;
}

// Meeting types
export interface Meeting {
  _id: string;
  title: string;
  description?: string;
  date: string;
  startTime?: string;
  endTime?: string;
  userId?: string;
  teamId?: string;
  rrule?: string | null;
  recurringId?: string | null;
  isRecurringBase?: boolean;
  isRecurringInstance?: boolean;
  exceptedDates?: string[];
  linkedTaskIds?: string[];
  linkedNoteIds?: string[];
  tags?: string[];
  createdAt: string | Date;
  updatedAt?: string | Date;
}

// Chat types (conversations, messages) live in types/chat.ts

// Agenda types
export interface AgendaData {
  meetings: Meeting[];
  tasks: Task[];
  notes: Note[];
}

export type AgendaView = 'day' | 'week' | 'month';

export interface WeekAgendaDay {
  date: Date;
  label: string;
  agenda: AgendaData;
}

// Component prop types
export interface TaskListProps {
  tasks: Task[];
  onDelete: (id: string) => void;
  onEdit: (id: string, updatedTask: Partial<Task>) => void;
  onComplete: (id: string) => void;
  modalProps?: ModalProps;
}

export interface ModalProps {
  isOpen: boolean;
  openModal?: (task: Task, mode: ModalMode) => void;
  taskToEdit: Task | null;
  closeModal: () => void;
  modalMode: ModalMode;
  // May return a promise: the modal waits for it and stays open on rejection
  onSave: (updatedTask: Partial<Task>) => void | Promise<void>;
  defaultDueDate?: string;
}

// Search types
export interface SearchResultTask extends Task {
  type: 'task';
  snippet: string;
  score?: number;
}

export interface SearchResultNote extends Note {
  type: 'note';
  snippet: string;
  score?: number;
}

export interface SearchResultMeeting extends Meeting {
  type: 'meeting';
  snippet: string;
  score?: number;
}

/** A message hit (GET /api/search): the stored message + its sender's current name — opens /chat/<conversationId> */
export interface SearchResultMessage {
  _id: string;
  type: 'message';
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string | Date;
  snippet: string;
  score?: number;
}

export interface SearchResults {
  tasks: SearchResultTask[];
  notes: SearchResultNote[];
  meetings: SearchResultMeeting[];
  messages: SearchResultMessage[];
  total: number;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
  };
}

// Recurrence types
export type RecurrenceFreq = 'none' | 'daily' | 'weekly' | 'monthly';
export type RecurringEditScope = 'this' | 'following' | 'all';

// Invite types
export interface Invite {
  _id: string;
  token: string;
  email: string;
  teamId: string;
  expiresAt: Date;
  accepted: boolean;
  createdAt: Date;
}

// Team types
export interface Team {
  _id: string;
  name: string;
  ownerId: string;
  members: string[];
  createdAt: Date;
  updatedAt: Date;
}

// Team Member types
export interface TeamMember {
  _id: string;
  userId: string;
  teamId: string;
  role: 'owner' | 'member';
  createdAt: Date;
}
