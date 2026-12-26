import React from 'react';
import type { NotificationView } from '@/types/social';
import type { Messages } from '@/i18n/messages';
import { defaultTeamName } from '@/i18n/teamName';
import { fillTemplate } from '@/components/ui/fillTemplate';

// The bell's item sentence + link (components/common/NotificationsButton), built on the client from the item's
// type + data in the current language. Its own module: a component file that also exports helpers makes Next
// reload the whole page instead of hot-swapping it in dev. (Moved here from components/spaces/notificationText.tsx.)

const spacePath = (workspaceId: string, tab?: 'members' | 'board') =>
  `/spaces/${encodeURIComponent(workspaceId)}${tab ? `?tab=${tab}` : ''}`;

/** Stage 4: a task in a project → its ticket on the project page; any other team task → the team's Board tab */
const assignedTaskPath = (workspaceId: string, projectId?: string, taskId?: string) =>
  projectId
    ? `/spaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}${
        taskId ? `?task=${encodeURIComponent(taskId)}` : ''
      }`
    : spacePath(workspaceId, 'board');

/** A name / title inside the sentence: bold, in its own direction (a Latin name in Hebrew text and back) */
const strong = (text: string) => (
  <b dir="auto" className="font-semibold text-ink">
    {text}
  </b>
);

/**
 * The whole sentence of an item (the actor's name included — each language puts it where its grammar wants
 * it), and where it leads. Friend items → the actor's profile; team items → the team's page in Spaces (the
 * Members tab for joins and role changes). An older item without its team id falls back to the profile / the
 * dashboard.
 */
export function describeNotification(item: NotificationView, t: Messages): { text: React.ReactNode; href: string } {
  const profile = `/u/${item.actor.id}`;
  const data = item.data ?? {};
  // A team nobody named: its name in the reader's language from the owner's name (stored since Stage 5);
  // older items and named teams keep the stored name
  const team = (data.teamOwnerName ? defaultTeamName(data.teamOwnerName, t) : data.teamName?.trim()) || null;
  const ws = data.workspaceId || null;
  const text = t.notifications.item;
  const actor = strong(item.actor.name);
  const say = (template: string, values: Record<string, React.ReactNode> = {}) =>
    fillTemplate(template, { actor, ...values });

  switch (item.type) {
    case 'friend_request':
      return { text: say(text.friendRequest), href: profile };
    case 'friend_accepted':
      return { text: say(text.friendAccepted), href: profile };
    case 'team_joined':
      return {
        text: team ? say(text.teamJoined, { team: strong(team) }) : say(text.teamJoinedYours),
        href: ws ? spacePath(ws, 'members') : profile,
      };
    case 'task_assigned': {
      const task = strong(data.taskTitle?.trim() || text.aTask);
      return {
        // The team isn't bold here (the task is what the sentence is about)
        text: team
          ? say(text.taskAssignedIn, { task, team: <bdi>{team}</bdi> })
          : say(text.taskAssigned, { task }),
        href: ws ? assignedTaskPath(ws, data.projectId, data.taskId) : '/dashboard',
      };
    }
    case 'team_role_changed': {
      const where = team ? { team: strong(team) } : null;
      const template =
        data.role === 'admin'
          ? where ? text.madeAdmin : text.madeAdminNoTeam
          : data.role === 'member'
            ? where ? text.madeMember : text.madeMemberNoTeam
            : where ? text.roleChanged : text.roleChangedNoTeam;
      return { text: say(template, where ?? {}), href: ws ? spacePath(ws, 'members') : profile };
    }
    default:
      return { text: say(text.other), href: profile };
  }
}
