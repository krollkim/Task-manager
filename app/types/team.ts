// Teams (CLAUDE.md Stage 3, wave 2). A team's id is its owner's user id (the "workspace").

/** owner = the user whose id is the team's id (exactly one); admins manage the team with the owner */
export type TeamRole = 'owner' | 'admin' | 'member';

export const TEAM_ROLES: readonly TeamRole[] = ['owner', 'admin', 'member'];

export const isTeamRole = (value: unknown): value is TeamRole =>
  typeof value === 'string' && (TEAM_ROLES as readonly string[]).includes(value);

/** What plain members may do with the team's shared tasks (the owner and admins may always do everything) */
export interface TeamPermissions {
  /** Create, edit, move and complete team tasks */
  membersCanEdit: boolean;
  /**
   * Delete any team task (a member who may edit can always delete a task they created). Only counts while
   * membersCanEdit is on — a read-only member deletes nothing (the settings UI shows it that way)
   */
  membersCanDelete: boolean;
}

/** Kim, 2026-12-02: "all members can edit" by default; deleting others' tasks is the admin's call */
export const DEFAULT_TEAM_PERMISSIONS: TeamPermissions = { membersCanEdit: true, membersCanDelete: false };

export const TEAM_NAME_MAX = 60;
