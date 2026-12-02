// Teams, friendships, notifications and the pulse — the JSON shapes the API routes answer with and the
// client reads. People always appear as PublicUser (never an email). Dates are ISO strings.
import type { PublicUser } from './user';

export type TeamRole = 'owner' | 'member';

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
  /** The signed-in user's role in this team */
  role: TeamRole;
  owner: PublicUser | null;
  /** Everyone in the team, the signed-in user included */
  members: TeamMemberView[];
}

/** GET /api/teams/members */
export interface TeamsResponse {
  teams: TeamView[];
}

/** POST /api/teams/invite */
export interface InviteResponse {
  inviteUrl: string;
  invite: { email: string; expiresAt: string };
}

/** POST /api/teams/invite/[token]/accept — 200 joined; 409 { code: 'already_member' } */
export interface AcceptInviteResponse {
  success: true;
  data: { workspaceId: string; role: TeamRole };
}

export interface SharedTeam {
  workspaceId: string;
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

export type NotificationType = 'friend_request' | 'friend_accepted' | 'team_joined';

export interface NotificationView {
  id: string;
  type: NotificationType;
  actor: PublicUser;
  createdAt: string;
  readAt: string | null;
  /** friend_request only: still waiting for an answer, accepted, or withdrawn / declined */
  request?: 'pending' | 'accepted' | 'closed';
}

/** GET /api/notifications */
export interface NotificationsResponse {
  notifications: NotificationView[];
  unreadCount: number;
}

/** GET /api/pulse — always 200, so a signed-out answer never starts the session-expiry flow */
export type PulseResponse = { signedIn: false } | { signedIn: true; fingerprint: string };
