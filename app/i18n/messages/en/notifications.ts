// The bell and its popover. An item's sentence is a template: {actor}, {team} and {task} are filled in by
// components/common/notificationText.tsx (names in bold, each in its own direction), so every language
// puts them where its grammar wants them. English is the source: ../he/notifications.ts is typed against it.
const notifications = {
  title: 'Notifications',
  /** The bell's accessible name */
  button: (unread: number) => (unread > 0 ? `Notifications (${unread} unread)` : 'Notifications'),
  loading: 'Loading notifications…',
  loadFailed: 'Couldn’t load notifications',
  /** useLiveResource fallback when the server gives no message */
  loadFailedRequest: 'Could not load notifications',
  empty: 'No notifications yet',
  markAllRead: 'Mark all as read',
  unread: '(unread)',
  friendsNow: 'You’re friends now',
  noLongerPending: 'No longer pending',
  accept: 'Accept',
  decline: 'Decline',
  acceptLabel: (name: string) => `Accept ${name}’s friend request`,
  declineLabel: (name: string) => `Decline ${name}’s friend request`,
  item: {
    friendRequest: '{actor} sent you a friend request',
    friendAccepted: '{actor} accepted your friend request',
    teamJoined: '{actor} joined {team}',
    teamJoinedYours: '{actor} joined your team',
    taskAssigned: '{actor} assigned you {task}',
    taskAssignedIn: '{actor} assigned you {task} in {team}',
    /** {task} when the task has no title */
    aTask: 'a task',
    madeAdmin: '{actor} made you an admin of {team}',
    madeAdminNoTeam: '{actor} made you an admin of the team',
    madeMember: '{actor} changed your role in {team} to member',
    madeMemberNoTeam: '{actor} changed your role in the team to member',
    roleChanged: '{actor} changed your role in {team}',
    roleChangedNoTeam: '{actor} changed your role in the team',
    other: '{actor} sent you a notification',
  },
};

export type NotificationsMessages = typeof notifications;
export default notifications;
