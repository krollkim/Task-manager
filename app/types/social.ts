// Teams, friendships, notifications and the pulse — the JSON shapes the API routes answer with and the
// client reads. People always appear as PublicUser (never an email). Dates are ISO strings.
import type { PublicUser } from './user';
import type { TeamPermissions, TeamRole } from './team';

// Wave 2: roles and permissions live in types/team.ts (owner / admin / member)
export type { TeamPermissions, TeamRole };

/** Seen from the signed-in user: none, I asked them, they asked me, friends */
export type FriendStatus = 'none' | 'outgoing' | 'incoming' | 'friends';

export interface TeamMemberView {
  user: PublicUser;
  role: TeamRole;
  /** Seen in the last 60 s (User.lastSeenAt, written by the pulse) */
  online: boolean;
  joinedAt: string | null;
}

export interface TeamView {
  /** = the owner's user id */
  workspaceId: string;
  /** What to show: customName, or defaultName while the team was never named */
  name: string;
  /** The name admins set; '' = never named (the settings form's value) */
  customName: string;
  /** "<owner's first name>’s team" — shown while customName is empty (the settings form's placeholder) */
  defaultName: string;
  /** What plain members may do with the shared tasks (types/team.ts) */
  permissions: TeamPermissions;
  /** The team's tasks that aren't completed (whoever they're assigned to) */
  openTaskCount: number;
  /** The signed-in user's role in this team */
  role: TeamRole;
  owner: PublicUser | null;
  /** Everyone in the team, the signed-in user included */
  members: TeamMemberView[];
}

/** GET /api/teams/members — every user has at least their own team */
export interface TeamsResponse {
  teams: TeamView[];
}

/** A live invite into a team — only the team's owner and admins see these (they hold other people's addresses) */
export interface PendingInviteView {
  id: string;
  email: string;
  createdAt: string | null;
  expiresAt: string | null;
}

/** GET /api/teams[?workspaceId=…] — pendingInvites: your own team's, or the asked team's when you're its owner / admin */
export interface TeamsWithInvitesResponse extends TeamsResponse {
  pendingInvites: PendingInviteView[];
}

/** GET + PATCH /api/teams/[id] { name?, permissions? }, PATCH /api/teams/[id]/members/[userId] { role } */
export interface TeamResponse {
  team: TeamView;
  /** Empty unless you're the team's owner / an admin */
  pendingInvites: PendingInviteView[];
}

/** DELETE /api/teams/[id]/members/[userId] — removed someone, or left (yourself) */
export interface RemoveMemberResponse {
  removed: true;
  /** You removed yourself */
  left: boolean;
  /** Their tasks in this team that were assigned to them and are now unassigned */
  unassignedTasks: number;
}

/** POST /api/teams/invite { email, teamId? } — teamId left out = your own team; another team needs you as owner / admin */
export interface InviteResponse {
  inviteUrl: string;
  invite: { email: string; expiresAt: string; workspaceId: string };
}

/** POST /api/teams/invite/[token]/accept — 200 joined; 409 { code: 'already_member' } */
export interface AcceptInviteResponse {
  success: true;
  data: { workspaceId: string; role: TeamRole };
}

export interface SharedTeam {
  workspaceId: string;
  /** Same rule as TeamView.name */
  name: string;
  /** The name admins set; '' = never named → teamName() builds "<owner>’s team" in the UI's language */
  customName?: string;
  owner: PublicUser | null;
}

/** GET /api/users/[id] */
export interface ProfileResponse {
  user: PublicUser;
  isSelf: boolean;
  online: boolean;
  /** Account creation date — accounts older than 2026-12-02 have none */
  memberSince: string | null;
  friendship: FriendStatus;
  /** Teams both of you are in (your own profile: all your teams) */
  sharedTeams: SharedTeam[];
}

export interface FriendEntry {
  user: PublicUser;
  /** Accepted at (friends) or asked at (requests) */
  since: string | null;
}

/** GET /api/friends */
export interface FriendsResponse {
  friends: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}

/** POST /api/friends, POST /api/friends/[userId]/accept, DELETE /api/friends/[userId] */
export interface FriendshipResponse {
  friendship: FriendStatus;
}

export type NotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'team_joined'
  // wave 2: "Dana assigned you a task" (data: workspaceId, teamName, taskId, taskTitle) — "Dana made you an admin"
  // (data: workspaceId, teamName, role: the new role, 'admin' or 'member')
  | 'task_assigned'
  | 'team_role_changed';

export interface NotificationView {
  id: string;
  type: NotificationType;
  actor: PublicUser;
  createdAt: string;
  readAt: string | null;
  /** friend_request only: still waiting for an answer, accepted, or withdrawn / declined */
  request?: 'pending' | 'accepted' | 'closed';
  /** task_assigned / team_role_changed / team_joined: what the item is about (shown text + where it links) */
  /**
   * teamOwnerName: only for a team nobody named — the bell builds the team's name from it in the reader's
   * language (teamName stays the English name it had when stored, for older items and named teams)
   */
  data?: {
    workspaceId?: string;
    teamName?: string;
    teamOwnerName?: string;
    taskId?: string;
    taskTitle?: string;
    projectId?: string;
    role?: TeamRole;
  };
}

/** GET /api/notifications */
export interface NotificationsResponse {
  notifications: NotificationView[];
  unreadCount: number;
}

/** GET /api/pulse — always 200, so a signed-out answer never starts the session-expiry flow */
export type PulseResponse = { signedIn: false } | { signedIn: true; fingerprint: string };
