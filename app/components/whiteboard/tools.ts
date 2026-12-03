import type { WbElement, WbElementType } from '@/types/whiteboard';
import type { WbIconName } from './WhiteboardIcons';

// Tools, their shortcuts (matched on KeyboardEvent.code, so they work on any keyboard layout — a Hebrew layout
// reports "ה" for the V key) and the local undo / redo history. Pure, no React.

export type Tool = 'select' | 'hand' | 'sticky' | 'text' | 'rect' | 'ellipse' | 'arrow' | 'line' | 'pen';

export interface ToolInfo {
  tool: Tool;
  label: string;
  /** The key shown to people */
  key: string;
  code: string;
  icon: WbIconName;
  /** Adds something to the board (hidden for view-only members) */
  creates: boolean;
}

export const TOOLS: readonly ToolInfo[] = [
  { tool: 'select', label: 'Select', key: 'V', code: 'KeyV', icon: 'select', creates: false },
  { tool: 'hand', label: 'Hand (pan)', key: 'H', code: 'KeyH', icon: 'hand', creates: false },
  { tool: 'sticky', label: 'Sticky note', key: 'S', code: 'KeyS', icon: 'sticky', creates: true },
  { tool: 'text', label: 'Text', key: 'T', code: 'KeyT', icon: 'text', creates: true },
  { tool: 'rect', label: 'Rectangle', key: 'R', code: 'KeyR', icon: 'rect', creates: true },
  { tool: 'ellipse', label: 'Ellipse', key: 'O', code: 'KeyO', icon: 'ellipse', creates: true },
  { tool: 'arrow', label: 'Arrow', key: 'A', code: 'KeyA', icon: 'arrow', creates: true },
  { tool: 'line', label: 'Line', key: 'L', code: 'KeyL', icon: 'line', creates: true },
  { tool: 'pen', label: 'Pen', key: 'P', code: 'KeyP', icon: 'pen', creates: true },
];

export const toolByCode = (code: string) => TOOLS.find((t) => t.code === code) ?? null;

/** The element type a creation tool makes */
export const TOOL_TYPE: Partial<Record<Tool, WbElementType>> = {
  sticky: 'sticky',
  text: 'text',
  rect: 'rect',
  ellipse: 'ellipse',
  arrow: 'arrow',
  line: 'line',
  pen: 'path',
};

/** Shown in the shortcuts popover (Ctrl = ⌘ on a Mac) */
export const SHORTCUT_GROUPS: readonly { title: string; items: readonly [string, string][] }[] = [
  {
    title: 'Tools',
    items: TOOLS.map((t) => [t.key, t.label] as [string, string]),
  },
  {
    title: 'Edit',
    items: [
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
    ],
  },
  {
    title: 'View',
    items: [
      ['Space + drag', 'Pan'],
      ['Wheel / pinch', 'Zoom at the pointer'],
      ['+  /  −', 'Zoom in / out'],
      ['Shift 1', 'Fit everything'],
      ['Shift 0', 'Zoom to 100%'],
      ['?', 'This list'],
    ],
  },
];

// ---------------------------------------------------------------------------------------------------------
// Undo / redo of your own changes

export interface HistoryChange {
  id: string;
  /** null = didn't exist (a creation) */
  before: WbElement | null;
  /** null = deleted */
  after: WbElement | null;
}

export interface HistoryEntry {
  changes: HistoryChange[];
  /** Consecutive entries with the same key within MERGE_MS become one (arrow-key nudges) */
  mergeKey?: string;
  at: number;
}

export interface History {
  undo: HistoryEntry[];
  redo: HistoryEntry[];
}

export const HISTORY_LIMIT = 100;
const MERGE_MS = 1000;

/** The history after a new change (a new change clears redo) */
export function recordChange(history: History, changes: HistoryChange[], now: number, mergeKey?: string): History {
  if (!changes.length) return history;
  const last = history.undo[history.undo.length - 1];
  if (mergeKey && last?.mergeKey === mergeKey && now - last.at < MERGE_MS) {
    // Keep the first "before" of each element and the latest "after"
    const merged = new Map(last.changes.map((c) => [c.id, { ...c }]));
    for (const c of changes) {
      const existing = merged.get(c.id);
      merged.set(c.id, existing ? { ...existing, after: c.after } : c);
    }
    return { undo: [...history.undo.slice(0, -1), { changes: [...merged.values()], mergeKey, at: now }], redo: [] };
  }
  const undo = [...history.undo, { changes, mergeKey, at: now }];
  return { undo: undo.slice(-HISTORY_LIMIT), redo: [] };
}

/** Undo: the entry's "before" states, applied as new local changes */
export const undoChanges = (entry: HistoryEntry) => entry.changes.map((c) => ({ id: c.id, next: c.before }));
/** Redo: the entry's "after" states again */
export const redoChanges = (entry: HistoryEntry) => entry.changes.map((c) => ({ id: c.id, next: c.after }));
