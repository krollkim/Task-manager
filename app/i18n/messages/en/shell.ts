// The frame of every signed-in page: sidebar, phone menu, bottom navigation, top bar. "Task Manager" (the
// brand) and shortcut labels (Ctrl K) stay English in both languages, so they aren't here.
const shell = {
  home: 'Task Manager home',
  nav: {
    label: 'Main navigation',
    phoneLabel: 'Mobile navigation',
    section: 'Workspace',
    dashboard: 'Dashboard',
    charts: 'Charts',
    meetings: 'Meetings',
    chat: 'Chat',
    spaces: 'Spaces',
    mail: 'Mail',
    /** Accessible name of an item with a badge: "Dashboard, 3 open" */
    withOpen: (label: string, count: number) => `${label}, ${count} open`,
    withUnread: (label: string, count: number) => `${label}, ${count} unread`,
  },
  personalWorkspace: 'Personal workspace',
  newTask: 'New task',
  viewYourProfile: 'View your profile',
  yourProfile: (name: string) => `${name}, view your profile`,
  logOut: 'Log out',
  loggedOut: 'Logged out',
  logOutFailed: (reason: string) => `Couldn’t log out: ${reason}`,
  menu: 'Menu',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  userFallback: 'User',
  search: {
    tasks: 'Search tasks',
    placeholder: 'Search tasks…',
    everything: 'Search everything',
    close: 'Close search',
    open: 'Search',
    openPalette: 'Open command palette',
    palette: 'Command palette',
  },
};

export type ShellMessages = typeof shell;
export default shell;
