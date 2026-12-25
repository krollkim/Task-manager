import { DEFAULT_TEAM_PERMISSIONS, type TeamPermissions, type TeamRole } from '@/types/team';

// One rule for the server (which enforces it) and the client (which only hides what it would refuse).
// Pure functions, no imports from the data layer — safe in the browser.

export const isTeamAdmin = (role: TeamRole | null | undefined) => role === 'owner' || role === 'admin';

/** Team settings (name, permissions) and inviting people */
export const canManageTeam = isTeamAdmin;

export type TeamTaskAction = 'create' | 'edit' | 'status' | 'delete';

export interface TeamTaskContext {
  /** The member created this task (Task.userId) */
  isCreator?: boolean;
  /** The task is assigned to this member (Task.assigneeId) */
  isAssignee?: boolean;
}

/**
 * May a member with `role` do `action` on a team task? Owner / admins: always. Members: per the team's
 * permissions — editing covers create / edit / move / complete; deleting needs membersCanDelete, except a
 * task they created. The assignee may always change the status of their own task (even read-only members).
 */
export function canOnTeamTask(
  role: TeamRole | null | undefined,
  permissions: Partial<TeamPermissions> | null | undefined,
  action: TeamTaskAction,
  context: TeamTaskContext = {}
): boolean {
  if (!role) return false;
  if (isTeamAdmin(role)) return true;
  const rules = { ...DEFAULT_TEAM_PERMISSIONS, ...(permissions ?? {}) };
  if (action === 'status' && context.isAssignee) return true;
  if (!rules.membersCanEdit) return false;
  if (action === 'delete') return rules.membersCanDelete || !!context.isCreator;
  return true;
}

/**
 * Projects (Stage 4): 'create' a project and 'edit' its details / milestones — whoever may edit the team's
 * tasks; 'manage' it (stages, archive / restore, delete) — the owner and admins. An archived project is
 * read-only: only 'manage' (to restore or delete it) is allowed. Its tasks follow canOnTeamTask, and the
 * server refuses task changes in an archived project the same way.
 */
export type ProjectAction = 'create' | 'edit' | 'manage';

export function canOnProject(
  role: TeamRole | null | undefined,
  permissions: Partial<TeamPermissions> | null | undefined,
  action: ProjectAction,
  context: { archived?: boolean } = {}
): boolean {
  if (!role) return false;
  if (action === 'manage') return isTeamAdmin(role);
  if (context.archived) return false;
  if (isTeamAdmin(role)) return true;
  return { ...DEFAULT_TEAM_PERMISSIONS, ...(permissions ?? {}) }.membersCanEdit;
}

/** admin ↔ member, by the owner or an admin; nobody changes the owner, nobody becomes owner */
export function canChangeRole(actorRole: TeamRole | null | undefined, targetRole: TeamRole, nextRole: TeamRole) {
  return isTeamAdmin(actorRole) && targetRole !== 'owner' && nextRole !== 'owner' && targetRole !== nextRole;
}

/** The owner and admins remove members and admins; nobody removes the owner; anyone but the owner may leave */
export function canRemoveMember(actorRole: TeamRole | null | undefined, targetRole: TeamRole, isSelf: boolean) {
  if (targetRole === 'owner') return false;
  if (isSelf) return true;
  return isTeamAdmin(actorRole);
}
