// The team whiteboard (components/whiteboard). English is the source: ../he/whiteboard.ts is typed against it.
// Key names in shortcuts (Ctrl, Shift, Enter, Esc, Del…) stay as printed on the keyboard; "Ctrl" is swapped
// for ⌘ on a Mac by the component.

/** Element names (also used inside sentences below) */
const types = {
  sticky: 'Sticky note',
  text: 'Text',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  arrow: 'Arrow',
  path: 'Drawing',
};

export type WbElementKind = keyof typeof types;

const items = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

const whiteboard = {
  region: 'Team whiteboard',
  title: 'Whiteboard',
  items,
  backTo: (teamName: string) => `Back to ${teamName}`,
  backToTeam: 'Back to the team',
  loading: 'Loading the whiteboard…',
  loadFailedTitle: 'Couldn’t load the whiteboard',
  goneTitle: 'This whiteboard isn’t available',
  goneText: 'You’re not a member of this team, or the team no longer exists.',
  backToSpaces: 'Back to Spaces',
  outline: 'Outline',
  outlineLabel: 'Outline — the board’s notes and text as a list',
  shortcutsLabel: 'Keyboard shortcuts (?)',
  fullScreen: 'Full screen',
  fullScreenLabel: 'Open the whiteboard full screen',
  /** Screen readers say it instead of "application" */
  roleDescription: 'whiteboard',
  canvasLabel: (teamName: string, viewOnly: boolean) => `${teamName} whiteboard${viewOnly ? ' (view only)' : ''}`,
  empty: {
    title: 'This board is empty',
    /** where: 'below' = the phone's tool row, 'side' = the tool rail (left in English, right in Hebrew) */
    hint: (where: 'below' | 'side', touch: boolean) =>
      `Pick a tool ${where === 'below' ? 'below' : 'on the left'} to add a sticky note, a shape or a drawing${
        touch ? '.' : ' — or double-click anywhere for a sticky.'
      }`,
    viewOnly: 'Nothing has been added yet. The team’s admins decide who can edit.',
  },
  instructions: {
    edit: 'Pick a tool with the toolbar or its letter key: V select, S sticky note, T text, R rectangle, O ellipse, A arrow, L line, P pen, H pan. Arrow keys move the selection, Enter edits its text, Delete removes it, Control Z undoes. The Outline button lists every note and text in reading order.',
    view: 'View only. Drag to look around, use the zoom buttons, or open the Outline to read every note and text in order.',
  },
  tools: {
    select: 'Select',
    hand: 'Hand (pan)',
    sticky: 'Sticky note',
    text: 'Text',
    rect: 'Rectangle',
    ellipse: 'Ellipse',
    arrow: 'Arrow',
    line: 'Line',
    pen: 'Pen',
  },
  types,
  colors: {
    yellow: 'Yellow',
    pink: 'Pink',
    blue: 'Blue',
    green: 'Green',
    purple: 'Purple',
    lav: 'Lavender',
    ink: 'White',
  },
  textSizes: { S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra large' },
  strokes: { thin: 'Thin', medium: 'Medium', bold: 'Bold' },
  controls: {
    tools: 'Tools',
    history: 'History',
    undo: 'Undo',
    redo: 'Redo',
    color: 'Color',
    colorMixed: 'Color (mixed)',
    stroke: 'Stroke',
    textSize: 'Text size',
    styleOfSelection: (count: number) => `Style of ${count} selected`,
    styleForNew: 'Style for new items',
    bringToFront: 'Bring to front',
    sendToBack: 'Send to back',
    duplicate: 'Duplicate',
    delete: 'Delete',
    zoom: 'Zoom',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    /** The percentage button's name; the shortcut follows in brackets */
    zoomLevel: (percent: number) => `Zoom ${percent}% — reset to 100%`,
    resetZoom: 'Reset to 100%',
    fit: 'Fit everything',
  },
  sync: {
    offlineTitle: 'Can’t reach the server — your changes are kept and sent when it’s back',
    offline: 'Offline',
    retry: 'Retry',
    viewOnlyTitle: 'The team’s admins decide who can edit',
    viewOnly: 'View only',
    notSaved: 'Not saved',
    saving: 'Saving…',
    saved: 'Saved',
    /** The sync engine's own messages (the server's sentence is shown when there is one) */
    lostEditing: 'You can no longer edit this whiteboard',
    loadFailed: 'Could not load the whiteboard',
    saveFailed: 'Could not save the whiteboard',
    notFound: 'Whiteboard not found',
    someNotSaved: 'Some changes could not be saved',
  },
  /** Read out by screen readers (a polite live region) */
  announce: {
    offline: 'Offline. Your changes are kept and will be saved when the connection is back.',
    someNotSaved: 'Some changes could not be saved.',
    allSaved: 'All changes saved.',
    undone: 'Undone',
    redone: 'Redone',
    deleted: (count: number) => `Deleted ${items(count)}`,
    duplicated: (count: number) => `Duplicated ${items(count)}`,
    moved: (count: number) => `Moved ${items(count)}`,
    selectedCount: (count: number) => `${items(count)} selected`,
    selectedOne: (kind: WbElementKind, text: string) => `${types[kind]} selected${text ? `: ${text}` : ''}`,
    nothingSelected: 'Nothing selected',
    broughtToFront: 'Brought to front',
    sentToBack: 'Sent to back',
    zoom: (percent: number) => `Zoom ${percent}%`,
    fitted: (percent: number) => `Showing everything, zoom ${percent}%`,
    textAdded: 'Text added',
    emptyTextRemoved: 'Empty text removed',
    resized: (kind: WbElementKind) => `Resized ${types[kind].toLowerCase()}`,
    added: (kind: WbElementKind) => `${types[kind]} added`,
    drawingAdded: 'Drawing added',
    stickyAdded: 'Sticky note added',
    tool: (label: string) => `${label} tool`,
  },
  outlinePanel: {
    close: 'Close outline',
    list: 'Board items in reading order',
    empty: 'No sticky notes or text on this board yet.',
    emptyItem: 'Empty',
  },
  shortcuts: {
    title: 'Keyboard shortcuts',
    close: 'Close shortcuts',
    groups: { tools: 'Tools', edit: 'Edit', view: 'View' },
    /** [keys, what they do] */
    edit: [
      ['Double-click / Enter', 'Edit text'],
      ['Esc', 'Finish editing · clear selection'],
      ['Del / Backspace', 'Delete'],
      ['Ctrl D', 'Duplicate'],
      ['Ctrl A', 'Select all'],
      ['Arrows', 'Nudge (Shift = 1 unit)'],
      [']  /  [', 'Bring to front / send to back'],
      ['Ctrl Z', 'Undo'],
      ['Ctrl Shift Z / Ctrl Y', 'Redo'],
      ['Shift + drag', 'Keep proportions · add to selection'],
    ] as [string, string][],
    view: [
      ['Space + drag', 'Pan'],
      ['Wheel / pinch', 'Zoom at the pointer'],
      ['+  /  −', 'Zoom in / out'],
      ['Shift 1', 'Fit everything'],
      ['Shift 0', 'Zoom to 100%'],
      ['?', 'This list'],
    ] as [string, string][],
    touch: 'Touch: tap to select, drag to move, two fingers to pan and zoom, tap a selected note to edit it.',
  },
  /** The text box laid over an element while its text is edited */
  editorLabel: (kind: WbElementKind) => `${types[kind]} text — Escape or Ctrl+Enter to finish`,
};

export type WhiteboardMessages = typeof whiteboard;
export default whiteboard;
