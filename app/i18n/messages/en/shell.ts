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
  /** A sidebar section that isn't built yet (components/layout/ComingSoon.tsx) */
  comingSoon: {
    badge: 'Coming soon',
    title: (name: string) => `${name} is coming soon`,
    message: 'We’re working hard to bring you the best experience.',
    back: 'Back to dashboard',
  },
  /** /mail (coming soon) */
  mailPage: 'Mail & Messages',
  notFound: {
    title: 'Page Not Found',
    message: 'The page you’re looking for doesn’t exist or has been moved. Let’s get you back on track.',
    backToDashboard: 'Back to Dashboard',
    backHome: 'Back to Home',
  },
  /** components/ErrorBoundary.tsx — a component crashed */
  crash: {
    title: 'Oops! Something went wrong',
    message: 'A component error occurred. Please refresh the page or try again later.',
    refresh: 'Refresh Page',
    details: 'Error Details',
  },
  /** services/http.ts — a request that failed with no message from the server */
  errors: {
    network: 'Network error — check your connection and try again',
    requestFailed: (status: number) => `Request failed (${status})`,
  },
  /** ConfirmProvider's default confirm button (callers usually pass their own label) */
  confirm: 'Confirm',
};

export type ShellMessages = typeof shell;
export default shell;
