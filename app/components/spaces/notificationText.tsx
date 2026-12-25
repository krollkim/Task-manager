import React from 'react';
import type { NotificationView } from '@/types/social';

// The bell's item text + link (components/common/NotificationsButton). Its own module: a component file that
// also exports helpers makes Next reload the whole page instead of hot-swapping it in dev.

const spacePath = (workspaceId: string, tab?: 'members' | 'board') =>
  `/spaces/${encodeURIComponent(workspaceId)}${tab ? `?tab=${tab}` : ''}`;

/** Stage 4: a task in a project → its ticket on the project page; any other team task → the team's Board tab */
const assignedTaskPath = (workspaceId: string, projectId?: string, taskId?: string) =>
  projectId
    ? `/spaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}${
        taskId ? `?task=${encodeURIComponent(taskId)}` : ''
      }`
    : spacePath(workspaceId, 'board');

/**
 * What an item says after the actor's name, and where it leads. Friend items → the actor's profile; team
 * items → the team's page in Spaces (the Members tab for joins and role changes). An older item without
 * its team id falls back to the profile / the dashboard.
 */
export function describeNotification(item: NotificationView): { text: React.ReactNode; href: string } {
  const profile = `/u/${item.actor.id}`;
  const data = item.data ?? {};
  const team = data.teamName?.trim() || null;
  const ws = data.workspaceId || null;
  switch (item.type) {
    case 'friend_request':
      return { text: 'sent you a friend request', href: profile };
    case 'friend_accepted':
      return { text: 'accepted your friend request', href: profile };
    case 'team_joined':
      return {
        text: team ? <>joined <b className="font-semibold text-ink">{team}</b></> : 'joined your team',
        href: ws ? spacePath(ws, 'members') : profile,
      };
    case 'task_assigned':
      return {
        text: (
          <>
            assigned you <b className="font-semibold text-ink">{data.taskTitle?.trim() || 'a task'}</b>
            {team && <> in {team}</>}
          </>
        ),
        href: ws ? assignedTaskPath(ws, data.projectId, data.taskId) : '/dashboard',
      };
    case 'team_role_changed': {
      const where = team ? <b className="font-semibold text-ink">{team}</b> : 'the team';
      return {
        text:
          data.role === 'admin' ? (
            <>made you an admin of {where}</>
          ) : data.role === 'member' ? (
            <>changed your role in {where} to member</>
          ) : (
            <>changed your role in {where}</>
          ),
        href: ws ? spacePath(ws, 'members') : profile,
      };
    }
    default:
      return { text: 'sent you a notification', href: profile };
  }
}
