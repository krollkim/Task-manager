// Spaces: the list of my teams (/spaces) and one team's page (/spaces/<id>: header, tabs, Board / Members /
// Settings). English is the source: ../he/spaces.ts is typed against it. Team names come from teamName().
const memberCount = (n: number) => `${n} ${n === 1 ? 'member' : 'members'}`;

const spaces = {
  intro: 'Your teams — a shared board, members and settings for each.',
  yourTeams: 'Your teams',
  loadingTeams: 'Loading your teams',
  loadTeamsFailed: 'Could not load your teams',
  loadTeamsFailedTitle: 'Couldn’t load your teams',
  /** "4 members" */
  memberCount,
  online: (n: number) => `${n} online`,
  /** One of the team's members, for screen readers: "Dana, online" */
  personOnline: (name: string) => `${name}, online`,
  andMore: (n: number) => `and ${n} more`,
  members: 'Members',
  roles: { owner: 'Owner', admin: 'Admin', member: 'Member' },
  /** Before the role badge in the header, for screen readers */
  yourRole: 'Your role: ',
  card: {
    yours: 'Your team',
    ownedBy: (name: string) => `Owned by ${name}`,
    shared: 'Shared team',
    sharedTasks: 'Shared tasks',
    noOpenTasks: 'No open tasks',
    /** {count} = the number, shown bold */
    openTasks: (n: number): string => (n === 1 ? '{count} open task' : '{count} open tasks'),
    open: 'Open',
  },
  team: {
    loading: 'Loading the team',
    loadFailed: 'Could not load the team',
    loadFailedTitle: 'Couldn’t load the team',
    notFoundTitle: 'Team not found',
    notFoundBody: 'This team doesn’t exist, or you’re not a member of it.',
    backToSpaces: 'Back to Spaces',
    breadcrumb: 'Breadcrumb',
    membersOf: (team: string) => `Members of ${team}`,
    openChat: 'Open chat',
    invite: 'Invite',
    sections: (team: string) => `${team} sections`,
  },
  tabs: {
    projects: 'Projects',
    board: 'Board',
    members: 'Members',
    settings: 'Settings',
    whiteboard: 'Whiteboard',
  },
  board: {
    everyoneSees: 'Everyone in the team sees these tasks.',
    everyoneSeesReadOnly: 'Everyone in the team sees these tasks. Only admins can add or edit them.',
    emptyTitle: (team: string) => `No tasks in ${team} yet`,
    emptyBody: 'Add the first task for the team.',
    emptyBodyReadOnly: 'When an admin adds tasks, they show up here.',
  },
  membersTab: {
    you: '(you)',
    online: 'Online',
    offline: 'Offline',
    joined: (date: string) => `Joined ${date}`,
    makeAdmin: 'Make admin',
    makeAdminLabel: (name: string) => `Make ${name} an admin`,
    makeMember: 'Make member',
    makeMeMember: 'Make me a member',
    makeMemberLabel: (name: string) => `Make ${name} a member`,
    leave: 'Leave team',
    leaveLabel: (team: string) => `Leave ${team}`,
    remove: 'Remove',
    removeLabel: (name: string) => `Remove ${name} from the team`,
    giveUpTitle: 'Give up admin rights?',
    giveUpMessage: (team: string) =>
      `You won’t be able to manage ${team} any more — only the owner or another admin can make you an admin again.`,
    nowMember: 'You’re a member now',
    nowAdmin: (name: string) => `${name} is now an admin`,
    nowPlainMember: (name: string) => `${name} is now a member`,
    roleFailed: 'Couldn’t change the role',
    leaveTitle: (team: string) => `Leave ${team}?`,
    leaveMessage:
      'You’ll lose access to its tasks and chat, and tasks assigned to you become unassigned. To come back you’ll need a new invite.',
    removeTitle: (name: string) => `Remove ${name}?`,
    removeMessage: (name: string, team: string) =>
      `${name} will lose access to ${team}’s tasks and chat. Tasks assigned to them become unassigned.`,
    leaveFailed: 'Couldn’t leave the team',
    removeFailed: 'Couldn’t remove them',
    left: (team: string) => `You left ${team}`,
    removed: (name: string) => `${name} was removed`,
    unassigned: (n: number) => ` · ${n} ${n === 1 ? 'task' : 'tasks'} unassigned`,
    pendingInvites: 'Pending invites',
    expires: (date: string) => `Expires ${date}`,
    aboutRoles: 'About roles',
    aboutRolesBody: (team: string) =>
      `The owner and admins manage ${team}: they invite people, change roles and set what members may do with the shared tasks.`,
    owner: 'Owner:',
  },
  invite: {
    title: 'Invite people',
    body: (team: string) =>
      `We make a link for the address — send it to them. Anyone with the link can join ${team} within 7 days.`,
    email: 'Email address',
    emailPlaceholder: 'teammate@email.com',
    create: 'Create invite',
    creating: 'Creating…',
    failed: 'Couldn’t create the invite',
    ready: 'Invite ready — send this link:',
    copy: 'Copy link',
    copied: 'Invite link copied',
    copyFailed: 'Couldn’t copy — select the link and copy it yourself',
  },
  settings: {
    readOnly: 'Only the owner and admins can change these settings.',
    general: 'General',
    name: 'Team name',
    nameHint: (fallback: string) => `Leave it empty to use “${fallback}”.`,
    permissions: 'What members can do',
    permissionsNote: 'The owner and admins can always do everything.',
    canEdit: 'Members can edit tasks',
    canEditBody:
      'Members can add, edit, move and complete the team’s tasks. When this is off, only the owner and admins can — a member can still change the status of a task assigned to them.',
    canDelete: 'Members can delete any task',
    canDeleteBody: 'When this is off, a member can delete only the tasks they created. The owner and admins can always delete.',
    canDeleteNeedsEdit: 'Needs “Members can edit tasks” — members who can’t edit can’t delete either.',
    saved: 'Team settings saved',
    saveFailed: 'Couldn’t save the team settings',
    discard: 'Discard',
    saveChanges: 'Save changes',
    saving: 'Saving…',
  },
};

export type SpacesMessages = typeof spaces;
export default spaces;
