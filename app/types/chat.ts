import type { PublicUser } from '@/types/user';
import type { Note, Task } from '@/types/types';

// Messaging (CLAUDE.md Stage 3, wave 3) — the contract between the server (api/chat/**) and the client.
//
//   GET    /api/chat/conversations                          → ConversationsResponse (newest activity first)
//   POST   /api/chat/conversations  { type: 'dm', userId }   → ConversationResponse (an existing DM is returned)
//   POST   /api/chat/conversations  { type: 'group', name, memberIds } → ConversationResponse (201)
//   GET    /api/chat/conversations/[id]                     → ConversationDetailResponse
//   PATCH  /api/chat/conversations/[id]  { name?, addMemberIds?, removeMemberIds? }  (group admin) → ConversationDetailResponse
//   POST   /api/chat/conversations/[id]/leave               → { left: true }   (groups only)
//   GET    /api/chat/conversations/[id]/messages?after=<messageId> | ?before=<messageId> &limit=50 → MessagesResponse
//   POST   /api/chat/conversations/[id]/messages  { text, clientId? } → { message: ChatMessageView } (201)
//   POST   /api/chat/conversations/[id]/read                 → { unreadCount: number }  (marks everything read)
//   GET    /api/chat/team/[teamId]                          → ConversationResponse (the team's conversation)
//   GET    /api/chat/unread                                 → UnreadResponse
//   POST   /api/chat/messages/[messageId]/convert  { to: 'task' | 'note', tz? } → ConvertMessageResponse (201)
//          a PERSONAL task / note of the caller from a message they can read (see ConvertMessageRequest)
//
// A conversation id from the browser is always checked against membership (404 otherwise, same as missing).
// Client routes: /chat (list), /chat/<conversationId> (thread), /chat?with=<userId> (open / start a DM),
// /chat?team=<teamId> (the team's conversation — the Team panel's "Open chat").

/** dm = two people; group = named, has admins; team = one per team, its members are the team's members */
export type ConversationType = 'dm' | 'group' | 'team';

export interface LastMessage {
  text: string;
  senderId: string;
  senderName: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  type: ConversationType;
  /** dm: the other person's name; group: its name; team: the team's name */
  title: string;
  /** dm: the other person; group / team: up to 3 members (not you) for a stacked avatar */
  people: PublicUser[];
  memberCount: number;
  /** team conversations: the team (workspace) id */
  teamId: string | null;
  lastMessage: LastMessage | null;
  unreadCount: number;
  /** group: you may rename / add / remove (its admins); dm / team: false */
  canManage: boolean;
  /** Last message time, or creation time — the list's sort key */
  activityAt: string;
}

export interface ChatMessageView {
  id: string;
  conversationId: string;
  sender: PublicUser;
  text: string;
  createdAt: string;
  /** The client's own id for an optimistic message (echoed back by POST) */
  clientId?: string | null;
}

export interface ConversationsResponse {
  conversations: ConversationSummary[];
}

export interface ConversationResponse {
  conversation: ConversationSummary;
}

export interface ConversationDetailResponse {
  conversation: ConversationSummary;
  members: PublicUser[];
  /** group admins (dm / team: empty) */
  adminIds: string[];
}

export interface MessagesResponse {
  messages: ChatMessageView[];
  /** ?before= paging: older messages exist */
  hasMore: boolean;
}

export interface UnreadResponse {
  /** Conversations with at least one unread message */
  conversations: number;
  messages: number;
}

/**
 * Message → task / note. Title = the message's first line (at most CONVERTED_TITLE_MAX characters, an ellipsis
 * when cut; "Message from <name>" if empty); description / content = the whole text + "\n\n— from <sender>,
 * <date>". `tz` (the browser's IANA zone) picks the date's day; missing / unknown → UTC. Converting the same
 * message again makes another item. The task has linkedMessageId = the message id (the note too).
 */
export interface ConvertMessageRequest {
  to: 'task' | 'note';
  tz?: string;
}

/** The same task / note shape GET /api/tasks and GET /api/notes return */
export type ConvertMessageResponse = { task: Task } | { note: Note };

export const CONVERTED_TITLE_MAX = 120;

// Status codes (besides 401 signed out): POST dm 201 created / 200 existing · POST messages 201 / 200 when this
// clientId was already sent here (the same message comes back) · 400 bad input · 403 not allowed (group admin
// rules; a DM with someone you can no longer message: "You can no longer message <name>") · 404 not a member /
// unknown id (one answer for both).

export const MESSAGE_MAX = 4000;
export const GROUP_NAME_MAX = 60;
/** People in one group, the creator included (POST group / PATCH add answer 400 beyond it) */
export const GROUP_MEMBERS_MAX = 100;
