// The dashboard: page header, stat cards, filter chips, the view and scope controls, the task board (shared
// with the team page in Spaces) and its Kanban columns. English is the source: ../he/dashboard.ts is typed
// against it, so a missing or extra key fails tsc.
const dashboard = {
  /** By the hour: before 12, before 18, after */
  greeting: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening' },
  /** The rail beside the board (calendar, agenda, quick add, team, notes) */
  planning: 'Planning',
  teamsLoadFailed: 'Could not load your teams',
  onlyAdminsCanAdd: (team: string) => `Only admins can add tasks to ${team}`,
  /** Phone FAB on a team scope */
  newTaskIn: (team: string) => `New task in ${team}`,
  empty: {
    teamTitle: (team: string) => `No tasks in ${team} yet`,
    teamBody: 'Add the first task for the team.',
    teamBodyReadOnly: 'When an admin adds tasks, they show up here.',
    mineBody: 'Add your first task to get started. Team tasks assigned to you show up here too.',
  },
  /** An on-demand dialog whose code couldn't load */
  openFailed: {
    meeting: 'Couldn’t open the meeting. Check your connection and try again.',
    note: 'Couldn’t open the note. Check your connection and try again.',
    calendar: 'Couldn’t open the calendar. Check your connection and try again.',
    palette: 'Couldn’t open the command palette. Check your connection and try again.',
  },
  stats: {
    label: 'Task summary',
    showAll: 'Show all tasks',
    showOnly: (status: string) => `Show only “${status}”`,
  },
  filters: {
    label: 'Filter tasks',
    all: 'All',
    today: 'Due today',
  },
  view: {
    label: 'Layout',
    cards: 'Cards',
    list: 'List',
    board: 'Board',
    density: 'Row density',
    comfortable: 'Normal',
    compact: 'Compact',
    comfortableTitle: 'Comfortable spacing',
    compactTitle: 'Compact spacing',
  },
  scope: {
    label: 'Show tasks from',
    hint: 'My tasks = your personal tasks and team tasks assigned to you',
    mine: 'My tasks',
    personal: 'Personal only',
    teams: 'Teams',
  },
  projectFilter: {
    label: 'Project',
    all: 'All projects',
    none: 'No project',
  },
  board: {
    dueMoved: (day: string) => `Due date moved to ${day}`,
    dueCleared: 'Due date cleared',
    prioritySet: (priority: string) => `Priority set to ${priority}`,
    movedTo: (status: string) => `Task moved to ${status}`,
    markedDone: 'Task marked done',
    updated: 'Task updated',
    created: 'Task created',
    addedTo: (team: string) => `Task added to ${team}`,
    deleted: 'Task deleted',
    gone: 'That task no longer exists',
    updateFailed: "Couldn't update task",
    deleteFailed: "Couldn't delete task",
    confirmDelete: {
      title: 'Delete task?',
      named: (title: string) => `"${title}" will be permanently deleted.`,
      unnamed: 'This task will be permanently deleted.',
    },
    /** A status / "Due today" filter (without a search) that matches nothing */
    filterEmpty: {
      todo: 'No tasks to do',
      'in-progress': 'Nothing in progress',
      done: 'No completed tasks yet',
      today: 'Nothing due today',
    },
    emptyTitle: 'Nothing here yet',
    emptyBody: 'Add your first task to get started.',
    noSearchMatch: 'No tasks match your search',
    tryAnotherWord: 'Try another word.',
    tryAnotherWordOrFilter: 'Try another word or another filter.',
    clearSearch: 'Clear search',
    allInProjects: 'Every task here is in a project',
    /** null = the picked project's name isn't known */
    noTasksInProject: (project: string | null) => (project ? `No tasks in ${project}` : 'No tasks in this project'),
    noTasksTagged: (tag: string) => `No tasks tagged “${tag}”`,
    noTasksWithTags: 'No tasks with these tags',
    nothingHere: 'Nothing here',
    noMatchFilters: 'Nothing matches these filters together.',
    noMatchFilterAndTags: 'Nothing matches this filter and these tags together.',
    pickAnotherFilter: 'Pick another filter to see the rest.',
    showAll: 'Show all tasks',
    loadFailed: (error: string) => `Couldn't load the tasks: ${error}`,
    retry: 'Retry',
    retrying: 'Retrying…',
    loading: 'Loading tasks',
    region: 'Tasks',
    /** Live region under the filters */
    shown: (count: number) => `${count} ${count === 1 ? 'task' : 'tasks'} shown`,
    openFailed: 'Couldn’t open the task. Check your connection and try again.',
  },
  kanban: {
    moveBack: (status: string) => `Move back to ${status}`,
    column: (status: string, count: number) => `${status}, ${count} ${count === 1 ? 'task' : 'tasks'}`,
    dropHere: 'Drop tasks here',
    empty: 'No tasks',
  },
};

export type DashboardMessages = typeof dashboard;
export default dashboard;
