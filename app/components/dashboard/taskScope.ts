import type { Task } from '@/types/types';
import type { TeamMemberView, TeamView } from '@/types/social';
import type { PublicUser } from '@/types/user';
import { canOnTeamTask } from '@/lib/teamPermissions';
import type { ProjectTaskScope } from '@/types/project';

// Which tasks a board shows, and what the signed-in user may do with each one (CLAUDE.md Stage 3, wave 2).
// Pure — no React, no fetch — so the dashboard, the team page and the tests share one rule.

/**
 * mine     — personal tasks + team tasks assigned to me (the dashboard's default, "my work")
 * personal — personal tasks only
 * team     — every task of one team (the team page, or the dashboard's team filter)
 */
export type TaskScope =
  | { kind: 'mine' }
  | { kind: 'personal' }
  | { kind: 'team'; teamId: string }
  /** Stage 4: every task of one project (the project page) */
  | ProjectTaskScope;

export const MY_TASKS: TaskScope = { kind: 'mine' };

/** GET /api/tasks for a scope (the server checks the team / project id against the session) */
export const taskListUrl = (scope: TaskScope) => {
  if (scope.kind === 'team') return `/api/tasks?scope=team&teamId=${encodeURIComponent(scope.teamId)}`;
  if (scope.kind === 'project') return `/api/tasks?scope=project&projectId=${encodeURIComponent(scope.projectId)}`;
  return `/api/tasks?scope=${scope.kind}`;
};

/** A stable string for a scope (select values, keys) and back */
export const scopeKey = (scope: TaskScope) => {
  if (scope.kind === 'team') return `team:${scope.teamId}`;
  if (scope.kind === 'project') return `project:${scope.projectId}`;
  return scope.kind;
};

export function parseScopeKey(key: string): TaskScope {
  if (key.startsWith('team:') && key.length > 5) return { kind: 'team', teamId: key.slice(5) };
  return key === 'personal' ? { kind: 'personal' } : MY_TASKS;
}

/**
 * Does this task belong on a board for `scope`? The server decides what a list contains; this keeps the
 * board right between fetches — after a local create / edit (e.g. a task reassigned to someone else leaves
 * "My tasks" at once instead of on the next pulse).
 */
export function isInScope(
  task: Pick<Task, 'teamId' | 'assigneeId' | 'userId' | 'projectId'>,
  scope: TaskScope,
  myId: string | null | undefined
) {
  const teamId = task.teamId || null;
  switch (scope.kind) {
    case 'personal':
      return teamId === null;
    case 'team':
      return teamId === scope.teamId;
    case 'project':
      // A task moved to another project (or back to the team board) leaves this page at once
      return (task.projectId || null) === scope.projectId;
    default:
      // Personal tasks in my list are mine; a team task is "mine" only while it's assigned to me
      return teamId === null || (!!myId && task.assigneeId === myId);
  }
}

/** What the signed-in user may do with one task. Personal tasks: everything (they're yours). */
export interface TaskAccess {
  /** Title, details, priority, due date, assignee */
  edit: boolean;
  /** Move between columns, complete, reopen */
  status: boolean;
  delete: boolean;
}

export const FULL_ACCESS: TaskAccess = Object.freeze({ edit: true, status: true, delete: true });
/** Read-only — e.g. a task of an archived project (the server answers 403 to any change) */
export const NO_ACCESS: TaskAccess = Object.freeze({ edit: false, status: false, delete: false });

/**
 * The client side of lib/teamPermissions: only hides what the server would refuse (the server enforces it).
 * A team task whose team isn't loaded yet keeps every action — the server answers 403 if it must, and
 * hiding everything until the teams arrive would make the buttons flash in for admins on every load.
 */
export function taskAccess(
  task: Pick<Task, 'teamId' | 'assigneeId' | 'userId'>,
  team: Pick<TeamView, 'role' | 'permissions'> | null | undefined,
  myId: string | null | undefined
): TaskAccess {
  if (!task.teamId || !team) return FULL_ACCESS;
  const context = {
    isCreator: !!myId && task.userId === myId,
    isAssignee: !!myId && task.assigneeId === myId,
  };
  return {
    edit: canOnTeamTask(team.role, team.permissions, 'edit', context),
    status: canOnTeamTask(team.role, team.permissions, 'status', context),
    delete: canOnTeamTask(team.role, team.permissions, 'delete', context),
  };
}

/** May the signed-in user add tasks to this team? null = personal task — always */
export const canCreateIn = (team: Pick<TeamView, 'role' | 'permissions'> | null | undefined) =>
  !team || canOnTeamTask(team.role, team.permissions, 'create');

/** Who a team task is assigned to, as shown on a card. user null = nobody (or someone who left the team) */
export interface AssigneeInfo {
  user: PublicUser | null;
  label: string;
}

export function assigneeOf(
  task: Pick<Task, 'assigneeId'>,
  members: TeamMemberView[] | null | undefined,
  myId: string | null | undefined
): AssigneeInfo {
  if (!task.assigneeId) return { user: null, label: 'Unassigned' };
  const member = members?.find((m) => m.user.id === task.assigneeId);
  if (!member) return { user: null, label: 'Former member' };
  return { user: member.user, label: member.user.id === myId ? 'You' : member.user.name };
}

/** The team's shown name — the server sends one; an older answer without it falls back to the owner's */
export function teamDisplayName(team: Pick<TeamView, 'owner'> & { name?: string | null }) {
  const name = team.name?.trim();
  if (name) return name;
  const first = team.owner?.name?.trim().split(/\s+/)[0];
  return first ? `${first}’s team` : 'Team';
}
