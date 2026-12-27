// Projects in Spaces (Stage 4): the Projects tab, the project page, its board / table / timeline, the
// ticket drawer. English is the source: ../he/projects.ts is typed against it.
// Stored names (projects, milestones, stages, tasks) are user content and never pass through here.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const projects = {
  /** Stage groups — the three columns every project's stages fall into */
  group: { todo: 'To do', 'in-progress': 'In progress', done: 'Done' },
  taskType: { task: 'Task', feature: 'Feature', bug: 'Bug', improvement: 'Improvement' },
  milestoneState: {
    done: 'Done',
    running: 'In progress',
    upcoming: 'Upcoming',
    overdue: 'Overdue',
    ended: 'Ended',
    undated: 'Undated',
  },
  color: {
    violet: 'Violet',
    blue: 'Blue',
    teal: 'Teal',
    green: 'Green',
    amber: 'Amber',
    rose: 'Rose',
    pink: 'Pink',
    slate: 'Slate',
  },
  /** A new project's stages, in DEFAULT_STAGES order (lib/projectRules defaultStages) */
  defaultStages: { notStarted: 'Not started', inProgress: 'In progress', inReview: 'In review', done: 'Done' },

  // Words used across the project screens
  /** LRM first, the name isolated: a Hebrew name doesn’t turn the line around under dir="auto" (see common.team) */
  you: (name: string) => `\u200E\u2068${name}\u2069 (you)`,
  formerMember: 'Former member',
  noLead: 'No lead',
  notSet: 'Not set',
  none: 'None',
  undated: 'Undated',
  untitledTask: 'Untitled task',
  untitledStage: 'Untitled stage',
  noMilestone: 'No milestone',
  allMilestones: 'All milestones',
  unassigned: 'Unassigned',
  archived: 'Archived',
  newTask: 'New task',
  newProject: 'New project',
  newMilestone: 'New milestone',
  milestone: 'Milestone',
  milestones: 'Milestones',
  stage: 'Stage',
  assignee: 'Assignee',
  lead: 'Lead',
  start: 'Start',
  target: 'Target',
  due: 'Due',
  now: 'Now',
  nextUp: 'Next up',
  overdue: 'Overdue',
  quoted: (name: string) => `“${name}”`,
  tasks: (n: number) => plural(n, 'task', 'tasks'),
  doneOf: (done: number, total: number) => `${done} of ${total} done`,
  noTasksYet: 'No tasks yet',
  opensInNewTab: '(opens in a new tab)',
  loadingTasks: 'Loading tasks',

  /** Dates in sentences — `day` comes already formatted */
  dates: {
    target: (day: string) => `Target ${day}`,
    started: (day: string) => `Started ${day}`,
    starts: (day: string) => `Starts ${day}`,
    ends: (day: string) => `Ends ${day}`,
    due: (day: string) => `Due ${day}`,
    dueToday: 'Due today',
    overdueOn: (day: string) => `Overdue · ${day}`,
    overdueLabel: (day: string) => `Overdue, was due ${day}`,
    range: (from: string, to: string) => `${from} – ${to}`,
  },

  /** lib/projectRules — the sentences the server answers (a 400) and the forms show */
  rules: {
    labels: {
      projectName: 'The project name',
      description: 'The description',
      milestoneName: 'The milestone name',
      detailLabel: 'A detail’s label',
      detailValue: 'A detail’s value',
      linkName: 'A link’s name',
      stageName: 'A stage name',
      startDate: 'The start date',
      endDate: 'The end date',
      targetDate: 'The target date',
    },
    mustBeText: (label: string) => `${label} must be text`,
    empty: (label: string) => `${label} can’t be empty`,
    tooLong: (label: string, max: number) => `${label} can be at most ${max} characters`,
    planYears: (label: string, min: number, max: number) => `${label} must be between ${min} and ${max}`,
    notADate: (label: string) => `${label} must be a date (YYYY-MM-DD)`,
    dateRange: 'The end date can’t be before the start date',
    detailsList: 'Details must be a list',
    detailShape: 'Each detail needs a label and a value',
    detailLabel: 'Each detail needs a label',
    detailsMax: (max: number) => `A project can have at most ${max} details`,
    linksList: 'Links must be a list',
    linkAddress: 'Each link needs an address',
    linkScheme: 'A link must start with https://, http:// or mailto:',
    linksMax: (max: number) => `A project can have at most ${max} links`,
    color: 'Unknown color',
    taskType: 'The type must be task, feature, bug or improvement',
    effort: 'The effort must be XS, S, M, L or XL',
    stagesList: 'Stages must be a list',
    stagesMax: (max: number) => `A project can have at most ${max} stages`,
    stageShape: 'Each stage needs a name and a group',
    stageName: 'Each stage needs a name',
    stageGroup: (name: string) => `“${name}” needs a group: To do, In progress or Done`,
    stageColor: (name: string) => `Unknown color for “${name}”`,
    stageDuplicate: (name: string) => `Two stages can’t both be called “${name}”`,
    groupsMissing: (groups: string[]) => `Every group needs at least one stage — add one to ${groups.join(' and ')}`,
    contentMalformed: 'The content is malformed',
    contentMalformedPart: (part: 'text' | 'block' | 'heading level' | 'list') => `The content is malformed (${part})`,
    contentListMax: (max: number) => `A list can have at most ${max} items`,
    contentBlockType: 'The content has a block type this app doesn’t know',
    contentBlocksMax: (max: number) => `The content can have at most ${max} blocks`,
    contentTooLong: 'The content is too long (at most 100 KB)',
    contentLink: 'A link in the content must start with https://, http:// or mailto:',
  },

  /** The Projects tab of a team space */
  tab: {
    loading: 'Loading the projects',
    loadingArchived: 'Loading the archived projects',
    loadFailed: 'Couldn’t load the projects',
    emptyTitle: 'No projects yet',
    emptyCanCreate: 'A project groups the team’s tasks with its own stages, milestones on a timeline and a live board.',
    emptyReadOnly: 'When an admin starts a project, it shows up here.',
    listLabel: (team: string) => `Projects in ${team}`,
    archivedListLabel: (team: string) => `Archived projects in ${team}`,
    everyoneSees: 'Everyone in the team sees its projects.',
    count: (n: number) => `${plural(n, 'project', 'projects')} · everyone in the team sees them.`,
    showArchived: 'Show archived',
    archivedLoadFailed: 'Couldn’t load the archived projects.',
    noArchived: 'No archived projects.',
  },

  /** A project's card in the tab */
  card: {
    leadPrefix: 'Lead: ',
    /** After the number of open tasks, in bold before it */
    open: (n: number): string => (n === 1 ? 'open' : 'open'),
    noneRunning: 'None running',
  },

  /** The New project drawer */
  newProjectForm: {
    projectSection: 'Project',
    detailsSection: 'Details',
    detailsDescription: 'Anything the team needs at hand — the client, a contact, a phone number.',
    linksSection: 'Links',
    create: 'Create project',
    creating: 'Creating…',
    created: (name: string) => `Project “${name}” created`,
    createFailed: 'Couldn’t create the project',
  },

  /** The project form's fields (New project, Project settings) */
  form: {
    problems: {
      startNotDate: 'The start date must be a date',
      targetNotDate: 'The target date must be a date',
      targetBeforeStart: 'The target date can’t be before the start date',
      linkAddressMissing: 'Add the link’s address',
      linkInvalid: 'A link must be a web address (https://…) or an email address',
    },
    color: 'Color',
    name: 'Name',
    required: '(required)',
    description: 'Description',
    descriptionHelp: 'What the project is about, in a sentence or two.',
    startDate: 'Start date',
    targetDate: 'Target date',
    links: {
      firstOf: (i: number) => `Name of link ${i}`,
      secondOf: (i: number) => `Address of link ${i}`,
      firstPlaceholder: 'Name (e.g. Site)',
      secondPlaceholder: 'https://… or name@example.com',
      empty: 'No links yet — add the site, a shared folder, an email…',
      remove: (i: number, label: string) => `Remove link ${i}${label ? ` (${label})` : ''}`,
      add: 'Add link',
      max: (max: number) => `At most ${max} links`,
    },
    details: {
      firstOf: (i: number) => `Label of detail ${i}`,
      secondOf: (i: number) => `Value of detail ${i}`,
      firstPlaceholder: 'Label (e.g. Client)',
      secondPlaceholder: 'Value',
      empty: 'No details yet — add the client, a contact, a phone number…',
      remove: (i: number, label: string) => `Remove detail ${i}${label ? ` (${label})` : ''}`,
      add: 'Add detail',
      max: (max: number) => `At most ${max} details`,
    },
  },

  /** The project page's overview cards: Details, Summary (Live), Progress */
  overview: {
    live: 'Live',
    details: 'Details',
    /** After "Edit", for screen readers */
    editDetailsSr: ' project details',
    links: 'Links',
    summary: 'Summary',
    lists: { inProgress: 'In progress', recentlyDone: 'Recently done', recentlyAdded: 'Recently added' },
    listsEmpty: {
      inProgress: 'Nothing in progress right now.',
      recentlyDone: 'Nothing done yet.',
      recentlyAdded: 'No tasks yet.',
    },
    stagePrefix: 'Stage: ',
    milestoneNow: (n: number): string => (n === 1 ? 'Milestone now' : 'Milestones now'),
    nextMilestone: 'Next milestone',
    noMilestones: 'No milestones yet.',
    nothingComing: 'Nothing running or coming up.',
    showTasks: 'Show tasks',
    loadingTasks: 'Loading the tasks',
    progress: 'Progress',
    scopeProject: 'the project',
    scopeNoMilestone: 'tasks without a milestone',
    progressSummary: (scope: string, doneOf: string, percent: string, stages: string) =>
      `Progress of ${scope}: ${doneOf} (${percent}). ${stages}.`,
    showProgressOf: 'Show progress of',
    loadingProgress: 'Loading the progress',
    noTasksHere: 'No tasks here yet',
    donutCaption: 'done',
    tasksPerStage: 'Tasks per stage',
    /** "<b>17</b> of <b>24</b> done · 3 in progress" */
    footerOf: 'of',
    footerDone: 'done',
    footerInProgress: (n: number) => ` · ${n} in progress`,
  },

  /** The project page around the cards */
  page: {
    loading: 'Loading the project',
    restored: 'Project restored',
    restoreFailed: 'Couldn’t restore the project',
    breadcrumb: 'Breadcrumb',
    settings: 'Project settings',
    archivedBanner: 'This project is archived — it’s read-only and hidden from the projects list.',
    restore: 'Restore',
    restoring: 'Restoring…',
    tasksFailed: (error: string) => `Couldn’t load the tasks: ${error}`,
    teamMissingTitle: 'Team not found',
    teamMissingBody: 'This team doesn’t exist, or you’re not a member of it.',
    backToSpaces: 'Back to Spaces',
    projectMissingTitle: 'Project not found',
    projectMissingBody: 'This project doesn’t exist, was deleted, or belongs to a team you’re not in.',
    backToProjects: 'Back to the team’s projects',
    loadFailed: 'Couldn’t load the project',
  },

  /** Project settings (a side drawer) */
  settings: {
    saved: 'Project saved',
    archivedToast: 'Project archived',
    archiveFailed: 'Couldn’t archive the project',
    archiveTitle: (name: string) => `Archive “${name}”?`,
    archiveMessage: 'It becomes read-only and leaves the projects list (“Show archived” still finds it). You can restore it any time.',
    archiveConfirm: 'Archive project',
    deleteTitle: (name: string) => `Delete “${name}”?`,
    deleteMessage: (n: number) =>
      n === 0
        ? 'It has no tasks; its milestones are deleted. This can’t be undone.'
        : `Its ${n === 1 ? 'task moves' : `${n} tasks move`} to the team board; its milestones are deleted. This can’t be undone.`,
    deleteConfirm: 'Delete project',
    deleted: (moved: number) =>
      moved > 0 ? `Project deleted — ${moved === 1 ? '1 task' : `${moved} tasks`} moved to the team board` : 'Project deleted',
    deleteFailed: 'Couldn’t delete the project',
    archivedNotice: (manager: boolean) =>
      `This project is archived, so it’s read-only. ${manager ? 'Restore it to make changes.' : 'An admin can restore it.'}`,
    adminsOnly: 'Only admins can change this project.',
    general: 'General',
    detailsDescription: 'Label / value rows the team keeps at hand.',
    stages: 'Stages',
    stagesDescription:
      'Every task sits in one stage. Each stage belongs to a group — To do, In progress or Done — which is the task’s status everywhere else in the app.',
    danger: 'Archive or delete',
    restoreHelp: 'Restore it to the projects list and make it editable again.',
    archiveHelp: 'Read-only and hidden from the list; restore any time.',
    archiving: 'Archiving…',
    restoreProject: 'Restore project',
    archiveProject: 'Archive project',
    deleteHelp: 'Its tasks move to the team board; its milestones are deleted.',
    deleting: 'Deleting…',
    deleteProject: 'Delete project',
    saving: 'Saving…',
    saveChanges: 'Save changes',
  },

  /** The stages editor (Project settings) — stage names arrive already in quotes */
  stages: {
    onlyOfGroup: (name: string, group: string) => `Every group needs at least one stage — ${name} is the only ${group} stage.`,
    noTasksIn: (name: string) => `No tasks are in ${name}. It’s removed when you save.`,
    tasksMoveTo: (n: number, target: string) => `Its ${n === 1 ? 'task moves' : `${n} tasks move`} to ${target} when you save.`,
    deleteTitle: (name: string) => `Delete the stage ${name}?`,
    deleteConfirm: 'Delete stage',
    nameOf: (i: number) => `Name of stage ${i}`,
    namePlaceholder: 'Stage name',
    moveUp: (name: string) => `Move ${name} up`,
    moveDown: (name: string) => `Move ${name} down`,
    delete: (name: string) => `Delete ${name}`,
    everyGroupNeedsOne: 'Every group needs at least one stage',
    groupOf: (name: string) => `Group of ${name}`,
    colorOf: (name: string) => `Color of ${name}`,
    onlyStageNote: (group: string) => `The only ${group} stage — every group needs one.`,
    regroupNote: (n: number, group: string) => `${n === 1 ? 'Its task moves' : `Its ${n} tasks move`} to ${group} when you save.`,
    add: 'Add stage',
    max: (max: number) => `At most ${max} stages`,
    count: (n: number, max: number) => `${n} of ${max}`,
  },

  /** The live board: Milestones / Board / Table, its toolbar, bulk actions and the CSV export */
  board: {
    heading: 'Live board',
    views: { milestones: 'Milestones', board: 'Board', table: 'Table' },
    viewLabel: 'View',
    emptyCanCreate: 'Add the first task to get this project moving.',
    emptyReadOnly: 'Nothing has been added to this project yet.',
    noMatchTitle: 'No tasks match the filters',
    noMatchBody: 'Try another word, or loosen a filter.',
    clearFilters: 'Clear filters',
    shownCount: (shown: number, total: number) => `${shown} of ${total} ${total === 1 ? 'task' : 'tasks'} shown`,
    /** The word after a number printed on its own ("12 tasks") */
    taskWord: (n: number): string => (n === 1 ? 'task' : 'tasks'),
    moved: (title: string, stage: string) => `“${title}” moved to ${stage}`,
    moveFailed: (title: string, stage: string) => `Couldn’t move “${title}” to ${stage}`,
    updateFailed: (title: string) => `Couldn’t update “${title}”`,

    toolbar: {
      label: 'Filter the project’s tasks',
      search: 'Search tasks',
      show: 'Show tasks',
      status: { all: 'All', open: 'Open', done: 'Done' },
      anyone: 'Anyone',
    },

    pieces: {
      stagePrefix: 'Stage: ',
      priorityPrefix: 'Priority: ',
      assignedTo: (name: string) => `Assigned to ${name}`,
      assignedToPrefix: 'Assigned to ',
      milestonePrefix: 'Milestone: ',
      stageTitle: (stage: string, group: string) => `${stage} (${group})`,
    },

    milestonesView: {
      groupCount: (shown: number | null, all: number) =>
        shown === null ? plural(all, 'task', 'tasks') : `${shown} of ${all} ${all === 1 ? 'task' : 'tasks'}`,
      /** After the percentage: "71% done" */
      doneSuffix: 'done',
      tasksIn: (name: string) => `Tasks in ${name}`,
      addTask: 'Add task',
      /** Hidden, after "Add task" */
      addTaskTo: (name: string) => ` to ${name}`,
      addTaskNoMilestone: ' without a milestone',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
    },

    stageBoard: {
      column: (stage: string, n: number) => `${stage}, ${plural(n, 'task', 'tasks')}`,
      addTo: (stage: string) => `Add a task to ${stage}`,
      dropHere: 'Drop here',
      noTasks: 'No tasks',
    },

    moveMenu: {
      button: 'Move to…',
      title: 'Move to another stage',
      buttonLabel: (title: string) => `Move “${title}” to another stage`,
      menuLabel: (title: string) => `Move “${title}” to`,
      heading: 'Move to',
    },

    /** Table column headers and the CSV's header row */
    fields: {
      ticket: 'Ticket',
      type: 'Type',
      stage: 'Stage',
      status: 'Status',
      priority: 'Priority',
      effort: 'Effort',
      milestone: 'Milestone',
      assignee: 'Assignee',
      start: 'Start',
      due: 'Due',
      tags: 'Tags',
      summary: 'Summary',
    },

    table: {
      exportCsv: 'Export CSV',
      exported: (n: number) => `Exported ${plural(n, 'task', 'tasks')} as CSV`,
      bulkLabel: (n: number) => `Bulk actions for ${n} selected ${n === 1 ? 'task' : 'tasks'}`,
      selectedCount: (n: number) => `${n} selected`,
      setStage: 'Set stage',
      setMilestone: 'Set milestone',
      setAssignee: 'Set assignee',
      setPriority: 'Set priority',
      clearSelection: 'Clear selection',
      caption: (project: string, n: number) => `${project} tasks, ${n} shown. The column headers sort the table.`,
      selectAll: (n: number) => `Select all ${n} shown tasks`,
      unselectAll: 'Unselect all shown tasks',
      selectRow: (name: string) => `Select ${name}`,
      stageOf: (name: string) => `Stage of ${name}`,
      priorityOf: (name: string) => `Priority of ${name}`,
      effortOf: (name: string) => `Effort of ${name}`,
      milestoneOf: (name: string) => `Milestone of ${name}`,
      assigneeOf: (name: string) => `Assignee of ${name}`,
      startOf: (name: string) => `Start date of ${name}`,
      dueOf: (name: string) => `Due date of ${name}`,
      stageSet: (title: string, stage: string) => `${title}: stage set to ${stage}`,
      prioritySet: (title: string, priority: string) => `${title}: priority set to ${priority}`,
      effortSet: (title: string, effort: string | null) => `${title}: effort ${effort ? `set to ${effort}` : 'cleared'}`,
      milestoneSet: (title: string, milestone: string | null) => `${title}: ${milestone ? `moved to ${milestone}` : 'milestone removed'}`,
      /** milestoneSet when the milestone's name isn't known */
      milestoneChanged: (title: string) => `${title}: moved to the milestone`,
      assigneeSet: (title: string, name: string | null) => `${title}: ${name ? `assigned to ${name}` : 'unassigned'}`,
      aMember: 'a member',
      startSet: (title: string, day: string | null) => `${title}: ${day ? `start set to ${day}` : 'start date cleared'}`,
      dueSet: (title: string, day: string | null) => `${title}: ${day ? `due ${day}` : 'due date cleared'}`,
      updating: (i: number, n: number) => `Updating ${i} of ${n}…`,
      deleting: (i: number, n: number) => `Deleting ${i} of ${n}…`,
      deleteTitle: (n: number) => (n === 1 ? 'Delete 1 task?' : `Delete ${n} tasks?`),
      deleteMessage: (n: number, first: string, skipped: number) =>
        `${n === 1 ? `“${first}” will be` : 'They’ll be'} permanently deleted.${
          skipped > 0
            ? ` ${skipped} of the selected ${skipped === 1 ? 'task stays' : 'tasks stay'} — you can’t delete ${skipped === 1 ? 'it' : 'them'}.`
            : ''
        }`,
    },

    /** One toast for a run of bulk updates / deletes */
    bulk: {
      quoteList: (titles: string[], rest: number) => {
        const shown = titles.map((title) => `“${title}”`);
        if (rest > 0) return `${shown.join(', ')} and ${rest} more`;
        return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0] ?? '';
      },
      skippedNote: (action: 'update' | 'delete', skipped: number) =>
        ` · ${plural(skipped, 'task', 'tasks')} skipped — you can’t ${action} ${skipped === 1 ? 'it' : 'them'}`,
      partial: (action: 'update' | 'delete', done: number, attempted: number) =>
        `${action === 'update' ? 'Updated' : 'Deleted'} ${done} of ${plural(attempted, 'task', 'tasks')}.`,
      nothing: (action: 'update' | 'delete') => `Nothing was ${action === 'update' ? 'updated' : 'deleted'}.`,
      failed: (action: 'update' | 'delete', list: string, message: string) => `Couldn’t ${action} ${list}: ${message}`,
      nothingAllowed: (action: 'update' | 'delete', skipped: number) =>
        `Nothing was ${action === 'update' ? 'updated' : 'deleted'} — you can’t ${action} ${skipped === 1 ? 'this task' : 'these tasks'}`,
      nothingToDo: 'Nothing to do',
      done: (action: 'update' | 'delete', done: number) => `${action === 'update' ? 'Updated' : 'Deleted'} ${plural(done, 'task', 'tasks')}`,
    },
  },

  /** The milestones timeline */
  timeline: {
    days: (n: number) => plural(n, 'day', 'days'),
    /** Weekday letters for the Weeks zoom, Sunday first (indexed by the day's getUTCDay) */
    weekdays: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    quarter: (q: number, year: string) => `Q${q} ${year}`,
    zoom: { weeks: 'Weeks', months: 'Months', quarters: 'Quarters' },
    zoomLabel: 'Zoom',
    jumpToToday: 'Jump to today',
    count: (n: number) => plural(n, 'milestone', 'milestones'),
    undatedCount: (n: number) => `${n} undated`,
    maxMilestones: (max: number) => `A project can have at most ${max} milestones`,
    emptyTitle: 'No milestones yet',
    emptyCanEdit: 'Split the project into stretches of time — each milestone shows its dates and how much of its work is done.',
    emptyReadOnly: 'Nobody has planned milestones for this project yet.',
    noneDatedCanEdit:
      'None of the milestones has dates yet. Open one and give it a start or end date to place it on the timeline.',
    noneDated: 'None of the milestones has dates yet.',
    today: 'Today',
    listLabel: 'Milestones on the timeline',
    keyboardHint: 'Enter opens the milestone. The left and right arrow keys move it by a day, with Shift by a week.',
    moveFailed: 'Couldn’t move the milestone',
    moveFailedAnnounce: (name: string, back: string | null) => `Couldn’t move ${name}.${back ? ` It’s back at ${back}.` : ''}`,
    /** A row's name for assistive tech: "Milestone 2, Design, Dec 1 – Dec 14, 71% done, In progress, current" */
    rowNumber: (n: number) => `Milestone ${n}`,
    noDates: 'no dates',
    noTasks: 'no tasks',
    percentDone: (percent: string) => `${percent} done`,
    current: 'current',
    /** Beside a bar whose milestone holds no tasks */
    noTasksShort: 'No tasks',
  },

  /** The milestone sheet (a side drawer) */
  milestoneSheet: {
    deletedNotice: 'This milestone was deleted.',
    added: 'Milestone added',
    saved: 'Milestone saved',
    saveFailed: 'Couldn’t save the milestone',
    orderFailed: 'Couldn’t change the order',
    deleteTitle: (name: string) => `Delete “${name}”?`,
    deleteMessage: (n: number) =>
      n === 0
        ? 'It has no tasks. This can’t be undone.'
        : n === 1
          ? 'Its 1 task stays, without a milestone.'
          : `Its ${n} tasks stay, without a milestone.`,
    deleteConfirm: 'Delete milestone',
    deleted: 'Milestone deleted',
    deleteFailed: 'Couldn’t delete the milestone',
    noTasksYet: 'No tasks in this milestone yet.',
    tasksDone: (done: number, total: number) => `${done} of ${total} ${total === 1 ? 'task' : 'tasks'} done`,
    noDescription: 'No description.',
    position: (position: number, total: number) => `Milestone ${position} of ${total}`,
    archivedNotice: 'This project is archived. Restore it to change its milestones.',
    viewOnly: 'You can view this milestone. Only people who can edit the team’s tasks can change it.',
    deletedElsewhere: 'Someone deleted this milestone. Saving won’t bring it back.',
    name: 'Name',
    namePlaceholder: 'e.g. Design',
    optional: '(optional)',
    dates: 'Dates',
    end: 'End',
    datesHint: 'Optional. One date alone marks a single day; none keeps the milestone undated.',
    order: 'Order',
    moveUp: 'Move up',
    moveDown: 'Move down',
    add: 'Add milestone',
  },

  /** The ticket drawer (components/projects/ticket) */
  ticket: {
    task: 'Task',
    loadingTask: 'Loading task',
    loadingDetails: 'Loading details',
    copyLink: 'Copy link',
    linkCopied: 'Link copied',
    copyFailed: 'Couldn’t copy the link — copy it from the address bar instead',
    deleteTask: 'Delete task',
    deleteTitle: 'Delete this task?',
    deleteMessage: (title: string) => `“${title}” will be deleted, with its details. This can’t be undone.`,
    deleted: 'Task deleted',
    loadFailed: 'Couldn’t load this task',
    saveFailed: 'Couldn’t save the change',
    createFailed: 'Couldn’t create the task',
    notOpen: 'This task isn’t open any more',
    createOnProjectPage: 'New tasks are added on the project page',
    titleEmpty: 'The title can’t be empty',
    tagsError: (error: string) => `Tags: ${error}`,
    gone: 'This task no longer exists',
    goneBody: 'It may have been deleted, or you no longer have access to it.',
    movedAway: 'This task isn’t in this project any more',
    openInProject: 'Open it in its project',
    archivedNotice: 'This project is archived, so its tasks are read-only. An admin can restore it in Project settings.',
    stageOnlyNotice: 'You can change the stage because this task is assigned to you. Only admins can edit the rest.',
    readOnlyNotice: 'Only admins can edit this task.',
    title: 'Title',
    titlePlaceholder: 'Task title',
    summary: 'Summary',
    summaryPlaceholder: 'Add a short summary…',
    properties: 'Properties',
    details: 'Details',
    detailsNotSaved: (message: string) => `The details weren’t saved: ${message}`,
    noDetails: 'No details yet.',
    optional: 'Optional',
    newTitlePlaceholder: 'What needs doing?',
    newSummaryPlaceholder: 'A short summary',
    projectArchived: 'This project is archived',
    cantAdd: 'You can’t add tasks to this project',
    creating: 'Creating…',
    create: 'Create task',
    fields: {
      stage: 'Stage',
      priority: 'Priority',
      type: 'Type',
      effort: 'Effort',
      milestone: 'Milestone',
      assignee: 'Assignee',
      startDate: 'Start date',
      dueDate: 'Due date',
      tags: 'Tags',
    },
    clearStartDate: 'Clear start date',
    clearDueDate: 'Clear due date',
    noTags: 'No tags',
    /** The line under the ticket — `date` / `when` come already formatted; `by` = null when unknown */
    created: (date: string, by: string | null, byMe: boolean) =>
      `Created ${date}${byMe ? ' by you' : by ? ` by ${by}` : ''}`,
    byFormerMember: 'a former member',
    updated: (when: string) => `Updated ${when}`,
    justNow: 'just now',
    minutesAgo: (n: number) => `${n} min ago`,
    hoursAgo: (n: number) => `${n} h ago`,
    yesterday: 'yesterday',
    daysAgo: (n: number) => `${n} days ago`,
    /** An older update: "Updated Dec 3" */
    onDate: (date: string) => date,
  },

  /** Fallbacks when the server answers without a sentence of its own */
  errors: {
    loadTeam: 'Couldn’t load the team',
    loadProject: 'Couldn’t load the project',
    loadProjects: 'Couldn’t load the projects',
    loadArchived: 'Couldn’t load the archived projects',
    saveTask: 'Couldn’t save the task',
    addTask: 'Couldn’t add the task',
    deleteTask: 'Couldn’t delete the task',
    notLoaded: 'The project isn’t loaded yet',
    addMilestone: 'Couldn’t add the milestone',
    saveMilestone: 'Couldn’t save the milestone',
    deleteMilestone: 'Couldn’t delete the milestone',
    reorderMilestones: 'Couldn’t reorder the milestones',
    milestonesChanged: 'The milestones changed in the meantime. The list is up to date now — try again.',
    saveProject: 'Couldn’t save the project',
  },
};

export type ProjectsMessages = typeof projects;
export default projects;
