// The command palette (Ctrl K / ⌘K on the dashboard): quick actions, search results, status lines.
// English is the source: ../he/palette.ts is typed against it, so a missing or extra key fails tsc.
const palette = {
  dialog: 'Command palette',
  input: 'Search or run a command',
  placeholder: 'Search or type a command…',
  searching: 'searching…',
  close: 'Close command palette',
  listbox: 'Commands and search results',
  sections: {
    actions: 'Actions',
    failed: 'Search failed',
    tasks: 'Tasks',
    notes: 'Notes',
    meetings: 'Meetings',
    messages: 'Messages',
  },
  types: { task: 'Task', note: 'Note', meeting: 'Meeting', message: 'Message' },
  untitled: '(untitled)',
  done: 'Done',
  due: (day: string) => `Due ${day}`,
  recurring: 'Recurring',
  current: 'Current',
  run: 'Run ↵',
  retry: 'Retry search',
  keepTyping: 'Keep typing to search tasks, notes, meetings and messages',
  typeAtLeast: (count: number) => `Type at least ${count} characters to search tasks, notes, meetings and messages`,
  failed: (error: string) => `Search failed. ${error}`,
  searchingStatus: 'Searching…',
  results: (count: number) => `${count} ${count === 1 ? 'result' : 'results'}`,
  noResults: (query: string) => `No results for “${query}”`,
  /** Footer hints next to the keys */
  hints: { navigate: 'navigate', open: 'open', close: 'close', or: 'or', toOpen: 'to open' },
  /** Quick actions: the label, and extra words they're found by (the English words keep working in Hebrew) */
  actions: {
    newTask: { label: 'New task', keywords: 'add create todo' },
    newNote: { label: 'New note', keywords: 'add create' },
    newMeeting: { label: 'New meeting', keywords: 'add create event schedule' },
    today: { label: 'Go to today', keywords: 'date calendar now jump' },
    dayView: { label: 'Day view', keywords: 'calendar agenda switch' },
    weekView: { label: 'Week view', keywords: 'calendar agenda switch' },
    monthView: { label: 'Month view', keywords: 'calendar agenda switch' },
    cards: { label: 'Card view', keywords: 'grid cards tasks layout switch' },
    list: { label: 'List view', keywords: 'rows tasks layout switch' },
    board: { label: 'Board view', keywords: 'kanban columns board tasks layout switch' },
    logout: { label: 'Log out', keywords: 'sign out signout logout exit' },
  },
  errors: {
    network: 'Could not reach the server. Check your connection.',
    session: 'Your session has ended. Sign in again to search.',
    http: (status: number) => `Search failed (HTTP ${status}).`,
    unknown: 'Search failed.',
  },
};

export type PaletteMessages = typeof palette;
export default palette;
