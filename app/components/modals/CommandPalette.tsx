'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/store/useAppStore';
import { useSearch, SEARCH_MIN_CHARS } from '@/hooks/useSearch';
import { staggerEnter, modalEnter } from '@/lib/animations';
import type { ViewMode } from '@/hooks/useViewPreference';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/components/ui/Icon';
import { useIsMac } from '@/hooks/useBrowser';
import { omit } from '@/utils/object';
import {
  Task,
  Note,
  Meeting,
  AgendaView,
  SearchResultTask,
  SearchResultNote,
  SearchResultMeeting,
  SearchResultMessage,
} from '@/types/types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTask: (task: Task) => void;
  onOpenNote: (note: Note) => void;
  onOpenMeeting: (meeting: Meeting) => void;
  /** Opens /chat — a message result opens its own conversation instead (/chat/<conversationId>) */
  onOpenChat: () => void;
  // Quick actions: each one is listed only when its callback is provided
  onNewTask?: () => void;
  onNewNote?: () => void;
  onNewMeeting?: () => void;
  onGoToday?: () => void;
  onSetAgendaView?: (view: AgendaView) => void;
  onSetTaskView?: (view: ViewMode) => void;
  onLogout?: () => void;
  // Optional: marks the matching view action as "Current"
  currentAgendaView?: AgendaView;
  currentTaskView?: ViewMode;
}

type ResultItem = SearchResultTask | SearchResultNote | SearchResultMeeting | SearchResultMessage;

interface PaletteAction {
  id: string;
  label: string;
  keywords: string;
  icon: IconName;
  current?: boolean;
  run: () => void;
}

type Row =
  | { kind: 'action'; key: string; action: PaletteAction }
  | { kind: 'result'; key: string; item: ResultItem }
  | { kind: 'retry'; key: string };

interface Section {
  id: string;
  label: string;
  count?: number;
  rows: Array<{ row: Row; index: number }>;
}

const ICONS: Record<ResultItem['type'], IconName> = {
  task: 'tasks',
  note: 'note',
  meeting: 'meeting',
  message: 'chat',
};

// Event color language: meeting = purple, task = blue, note = yellow; everything else neutral
const ICON_TONE: Partial<Record<IconName, string>> = {
  tasks: 'text-blue-300',
  note: 'text-yellow-300',
  meeting: 'text-purple-300',
};

const RowIcon = ({ name }: { name: IconName }) => (
  <span className="w-5 h-5 shrink-0 flex items-center justify-center">
    <Icon name={name} className={`w-4 h-4 ${ICON_TONE[name] ?? 'text-white/70'}`} />
  </span>
);

const TYPE_LABELS: Record<ResultItem['type'], string> = {
  task: 'Task',
  note: 'Note',
  meeting: 'Meeting',
  message: 'Message',
};

const RESULT_SECTIONS: Array<{ key: 'tasks' | 'notes' | 'meetings' | 'messages'; label: string }> = [
  { key: 'tasks', label: 'Tasks' },
  { key: 'notes', label: 'Notes' },
  { key: 'meetings', label: 'Meetings' },
  { key: 'messages', label: 'Messages' },
];

function getTitle(item: ResultItem): string {
  let title = '';
  if (item.type === 'task') title = item.task;
  else if (item.type === 'note' || item.type === 'meeting') title = item.title;
  else if (item.type === 'message') title = item.text;
  return (title || '').trim() || '(untitled)';
}

// Formats the date part of a stored value ("2026-11-30T00:00:00.000Z") without a timezone shift
function formatDay(value?: string | Date | null): string | null {
  if (!value) return null;
  const iso = typeof value === 'string' ? value : value.toISOString();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// One secondary line: key facts (due date, meeting time…) followed by the matched snippet
function getDetail(item: ResultItem): string {
  const parts: string[] = [];
  if (item.type === 'task') {
    if (item.status === 'done') parts.push('Done');
    const due = formatDay(item.dueDate);
    if (due) parts.push(`Due ${due}`);
  } else if (item.type === 'note') {
    const day = formatDay(item.date);
    if (day) parts.push(day);
  } else if (item.type === 'meeting') {
    const day = formatDay(item.date);
    const time = item.startTime ? `${item.startTime}${item.endTime ? `–${item.endTime}` : ''}` : '';
    const when = [day, time].filter(Boolean).join(' ');
    if (when) parts.push(when);
  } else if (item.type === 'message') {
    if (item.senderName) parts.push(item.senderName);
    // A moment in time (not a date-only field like due dates): the reader's local day
    const sent = item.createdAt ? new Date(item.createdAt) : null;
    if (sent && !Number.isNaN(sent.getTime())) {
      parts.push(sent.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
    }
  }
  const snippet = (item.snippet || '').trim();
  if (snippet && snippet !== getTitle(item)) parts.push(snippet);
  return parts.join(' · ');
}

function matchesQuery(action: PaletteAction, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = `${action.label} ${action.keywords}`.toLowerCase();
  return terms.every((t) => haystack.includes(t));
}

// Removes the search-only fields before handing the document to the edit modals
function toDocument(item: ResultItem) {
  return omit(item, 'type', 'snippet', 'score');
}

const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd
    className="inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-md font-sans text-xs leading-none text-white/70"
    style={{
      background: 'rgba(255,255,255,0.06)',
      border: '1px solid rgba(255,255,255,0.16)',
      borderBottomWidth: '2px',
    }}
  >
    {children}
  </kbd>
);

const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onOpenTask,
  onOpenNote,
  onOpenMeeting,
  onOpenChat,
  onNewTask,
  onNewNote,
  onNewMeeting,
  onGoToday,
  onSetAgendaView,
  onSetTaskView,
  onLogout,
  currentAgendaView,
  currentTaskView,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: -1, y: -1 });
  const [activeIndex, setActiveIndex] = useState(0);
  const isMac = useIsMac();
  const router = useRouter();

  // Every open starts on the first row (adjusted during render, not in the open effect)
  const [openedFor, setOpenedFor] = useState(isOpen);
  if (openedFor !== isOpen) {
    setOpenedFor(isOpen);
    if (isOpen) setActiveIndex(0);
  }

  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const optionId = (key: string) => `${baseId}-opt-${key}`;

  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const searchResults = useAppStore((s) => s.searchResults);
  const searchLoading = useAppStore((s) => s.searchLoading);

  // Wire the debounced search effect
  const { error: searchError, retry: retrySearch } = useSearch();

  const trimmedQuery = searchQuery.trim();
  const canSearch = trimmedQuery.length >= SEARCH_MIN_CHARS;

  // Clear any stale query on mount (guards against crash-loop from leftover store state)
  useEffect(() => {
    setSearchQuery('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Animate panel in on open; clear query on close
  useEffect(() => {
    if (isOpen) {
      const focused = document.activeElement;
      restoreFocusRef.current = focused instanceof HTMLElement && focused !== document.body ? focused : null;
      if (panelRef.current) modalEnter(panelRef.current);
      inputRef.current?.focus();
    } else {
      setSearchQuery('');
    }
  }, [isOpen, setSearchQuery]);

  // Stagger animate results when they change
  useEffect(() => {
    if (!resultsRef.current || !searchResults) return;
    const items = Array.from(resultsRef.current.querySelectorAll('[data-result-item]'));
    if (items.length > 0) staggerEnter(items);
  }, [searchResults]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [];
    if (onNewTask) list.push({ id: 'new-task', label: 'New task', keywords: 'add create todo', icon: 'tasks', run: onNewTask });
    if (onNewNote) list.push({ id: 'new-note', label: 'New note', keywords: 'add create', icon: 'note', run: onNewNote });
    if (onNewMeeting) list.push({ id: 'new-meeting', label: 'New meeting', keywords: 'add create event schedule', icon: 'meeting', run: onNewMeeting });
    if (onGoToday) list.push({ id: 'go-today', label: 'Go to today', keywords: 'date calendar now jump', icon: 'today', run: onGoToday });
    if (onSetAgendaView) {
      (['day', 'week', 'month'] as AgendaView[]).forEach((view) => {
        list.push({
          id: `agenda-${view}`,
          label: `${view.charAt(0).toUpperCase()}${view.slice(1)} view`,
          keywords: 'calendar agenda switch',
          icon: 'calendar',
          current: currentAgendaView === view,
          run: () => onSetAgendaView(view),
        });
      });
    }
    if (onSetTaskView) {
      list.push({
        id: 'tasks-cards',
        label: 'Card view',
        keywords: 'grid cards tasks layout switch',
        icon: 'dashboard',
        current: currentTaskView === 'cards',
        run: () => onSetTaskView('cards'),
      });
      list.push({
        id: 'tasks-list',
        label: 'List view',
        keywords: 'rows tasks layout switch',
        icon: 'menu',
        current: currentTaskView === 'list',
        run: () => onSetTaskView('list'),
      });
      list.push({
        id: 'tasks-board',
        label: 'Board view',
        keywords: 'kanban columns board tasks layout switch',
        icon: 'columns',
        current: currentTaskView === 'board',
        run: () => onSetTaskView('board'),
      });
    }
    if (onLogout) list.push({ id: 'logout', label: 'Log out', keywords: 'sign out signout logout exit', icon: 'logout', run: onLogout });
    return list;
  }, [onNewTask, onNewNote, onNewMeeting, onGoToday, onSetAgendaView, onSetTaskView, onLogout, currentAgendaView, currentTaskView]);

  // One flat list of every selectable row (actions first, then grouped results), plus the
  // sections used to render it. Arrow keys move through `rows`; sections only group them.
  const { rows, sections, resultCount } = useMemo(() => {
    const flat: Row[] = [];
    const groups: Section[] = [];
    const push = (section: Section, row: Row) => {
      section.rows.push({ row, index: flat.length });
      flat.push(row);
    };

    const matchingActions = actions.filter((a) => matchesQuery(a, trimmedQuery));
    if (matchingActions.length > 0) {
      const section: Section = { id: 'actions', label: 'Actions', rows: [] };
      matchingActions.forEach((action) => push(section, { kind: 'action', key: `action-${action.id}`, action }));
      groups.push(section);
    }

    let count = 0;
    if (canSearch && searchError) {
      const section: Section = { id: 'error', label: 'Search failed', rows: [] };
      push(section, { kind: 'retry', key: 'retry' });
      groups.push(section);
    } else if (canSearch && searchResults) {
      RESULT_SECTIONS.forEach(({ key, label }) => {
        const items = (searchResults[key] ?? []) as ResultItem[];
        if (items.length === 0) return;
        const section: Section = { id: key, label, count: items.length, rows: [] };
        items.forEach((item) => push(section, { kind: 'result', key: `${item.type}-${item._id}`, item }));
        count += items.length;
        groups.push(section);
      });
    }

    return { rows: flat, sections: groups, resultCount: count };
  }, [actions, trimmedQuery, canSearch, searchError, searchResults]);

  const safeIndex = rows.length === 0 ? -1 : Math.min(activeIndex, rows.length - 1);
  const activeRow = safeIndex >= 0 ? rows[safeIndex] : null;
  const activeKey = activeRow?.key ?? null;

  // Keep the active row visible (scroll-margin on group-leading rows reveals their header)
  useEffect(() => {
    if (!isOpen || !activeKey) return;
    if (safeIndex === 0 && resultsRef.current) {
      resultsRef.current.scrollTop = 0;
      return;
    }
    document.getElementById(optionId(activeKey))?.scrollIntoView({ block: 'nearest' });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeKey, safeIndex]);

  // Esc / backdrop: close and give focus back to where the user was
  const dismiss = () => {
    const target = restoreFocusRef.current;
    restoreFocusRef.current = null;
    onClose();
    if (target && target.isConnected) requestAnimationFrame(() => target.focus());
  };

  const openResult = (item: ResultItem) => {
    onClose();
    const doc = toDocument(item);
    if (item.type === 'task') onOpenTask(doc as Task);
    else if (item.type === 'note') onOpenNote(doc as Note);
    else if (item.type === 'meeting') onOpenMeeting(doc as Meeting);
    else if (item.type === 'message') {
      // Older hits without a conversation (none expected) fall back to the chat list
      if (item.conversationId) router.push(`/chat/${encodeURIComponent(item.conversationId)}`);
      else onOpenChat();
    }
  };

  const activate = (row: Row) => {
    if (row.kind === 'retry') {
      retrySearch();
      return;
    }
    if (row.kind === 'action') {
      onClose();
      row.action.run();
      return;
    }
    openResult(row.item);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const count = rows.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (count) setActiveIndex(safeIndex < 0 ? 0 : (safeIndex + 1) % count);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (count) setActiveIndex(safeIndex <= 0 ? count - 1 : safeIndex - 1);
        break;
      case 'Home':
      case 'End':
        // Shift+Home/End still selects text in the input
        if (e.shiftKey || !count) return;
        e.preventDefault();
        setActiveIndex(e.key === 'Home' ? 0 : count - 1);
        break;
      case 'Enter':
        e.preventDefault();
        if (activeRow) activate(activeRow);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        break;
      case 'Tab':
        // Focus stays in the input while the palette is open
        e.preventDefault();
        break;
    }
  };

  // Sync the active row with the mouse only on real pointer movement, so rows scrolling
  // under a resting cursor during keyboard navigation don't steal the selection
  const handleRowPointerMove = (e: React.MouseEvent, index: number) => {
    const last = lastPointerRef.current;
    if (last.x === e.clientX && last.y === e.clientY) return;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    if (index !== safeIndex) setActiveIndex(index);
  };

  if (!isOpen) return null;

  const showEmpty = canSearch && !searchLoading && !searchError && !!searchResults && resultCount === 0;
  const showLoading = canSearch && searchLoading && resultCount === 0 && !searchError;

  const statusMessage = !canSearch
    ? trimmedQuery.length > 0
      ? 'Keep typing to search tasks, notes, meetings and messages'
      : 'Type at least 2 characters to search tasks, notes, meetings and messages'
    : searchError
    ? `Search failed. ${searchError}`
    : searchLoading
    ? 'Searching…'
    : `${resultCount} ${resultCount === 1 ? 'result' : 'results'}`;

  const renderRow = ({ row, index }: { row: Row; index: number }, firstInSection: boolean) => {
    const isActive = index === safeIndex;
    const base = `relative flex items-start gap-3 pl-3.5 pr-4 py-2.5 cursor-pointer select-none border-l-2 transition-colors ${
      firstInSection ? 'scroll-mt-9' : ''
    } ${isActive ? 'bg-white/[0.09] border-blue-400' : 'border-transparent'}`;
    const common = {
      id: optionId(row.key),
      role: 'option' as const,
      'aria-selected': isActive,
      // Keep focus in the input when clicking a row
      onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
      onMouseMove: (e: React.MouseEvent) => handleRowPointerMove(e, index),
      onClick: () => activate(row),
    };

    if (row.kind === 'action') {
      const { action } = row;
      return (
        <div key={row.key} {...common} className={base}>
          <RowIcon name={action.icon} />
          <span className={`flex-1 min-w-0 text-sm font-medium truncate ${isActive ? 'text-white' : 'text-white/85'}`}>
            {action.label}
          </span>
          {action.current && (
            <span
              className="shrink-0 text-xs px-2 py-0.5 rounded-full text-blue-200"
              style={{ border: '1px solid rgba(96,165,250,0.35)' }}
            >
              Current
            </span>
          )}
          {isActive && (
            <span className="shrink-0 text-xs text-white/50" aria-hidden="true">
              Run ↵
            </span>
          )}
        </div>
      );
    }

    if (row.kind === 'retry') {
      return (
        <div key={row.key} {...common} className={base}>
          <RowIcon name="repeat" />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-white/85">Retry search</span>
            <span className="block text-xs text-red-300/90 mt-0.5">{searchError}</span>
          </span>
        </div>
      );
    }

    const { item } = row;
    const detail = getDetail(item);
    return (
      <div key={row.key} {...common} data-result-item="" className={base}>
        <RowIcon name={ICONS[item.type]} />
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 text-sm font-medium ${isActive ? 'text-white' : 'text-white/85'}`}>
            <span className="truncate">{getTitle(item)}</span>
            {item.type === 'meeting' && (item.rrule || item.isRecurringBase) && (
              <Icon name="repeat" title="Recurring" className="w-3.5 h-3.5 text-purple-300/80" />
            )}
          </span>
          {detail && <span className="block text-white/50 text-xs truncate mt-0.5">{detail}</span>}
        </span>
        <span
          className="shrink-0 text-xs px-2 py-0.5 rounded-full text-white/55"
          style={{ border: '1px solid rgba(255,255,255,0.14)' }}
        >
          {TYPE_LABELS[item.type]}
        </span>
      </div>
    );
  };

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
      onClick={dismiss}
    >
      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        // Clicks on the panel chrome must not pull focus out of the input
        onMouseDown={(e) => {
          if (e.target !== inputRef.current) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') dismiss();
        }}
        style={{
          background: 'rgba(10,14,28,0.96)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '16px',
          boxShadow: '0 32px 80px rgba(0,0,0,0.6)',
        }}
        className="w-full max-w-xl flex flex-col overflow-hidden"
      >
        {/* Search input row */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.07]">
          <span className="text-white/40 text-lg" aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={listboxId}
            aria-activedescendant={activeKey ? optionId(activeKey) : undefined}
            aria-autocomplete="list"
            aria-label="Search or run a command"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search or type a command…"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveIndex(0);
              if (resultsRef.current) resultsRef.current.scrollTop = 0;
            }}
            onKeyDown={handleInputKeyDown}
            className="flex-1 min-w-0 bg-transparent text-white/90 text-sm placeholder-white/35 focus:outline-none"
          />
          {searchLoading && (
            <span className="text-white/45 text-xs animate-pulse" aria-hidden="true">
              searching…
            </span>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close command palette"
            className="shrink-0 rounded-md focus:outline-none"
          >
            <Kbd>Esc</Kbd>
          </button>
        </div>

        {/* Screen-reader status: result counts, loading and errors */}
        <div role="status" aria-live="polite" className="sr-only">
          {statusMessage}
        </div>

        {/* Results */}
        <div ref={resultsRef} className="max-h-[60vh] overflow-y-auto py-2">
          <div role="listbox" id={listboxId} aria-label="Commands and search results">
            {sections.map((section) => {
              const headerId = `${baseId}-group-${section.id}`;
              return (
                <div key={section.id} role="group" aria-labelledby={headerId} className="mb-1">
                  {/* Section header */}
                  <div className="px-4 pt-3 pb-1 flex items-center gap-2" role="presentation">
                    <span
                      id={headerId}
                      className={`text-xs uppercase tracking-wider ${
                        section.id === 'error' ? 'text-red-300/90' : 'text-white/45'
                      }`}
                    >
                      {section.label}
                    </span>
                    <span className="h-px flex-1" style={{ background: 'rgba(255,255,255,0.06)' }} />
                    {section.count !== undefined && (
                      <span className="text-xs text-white/40" aria-hidden="true">
                        {section.count}
                      </span>
                    )}
                  </div>
                  {section.rows.map((entry, i) => renderRow(entry, i === 0))}
                </div>
              );
            })}
          </div>

          {!canSearch ? (
            <p className="px-4 py-5 text-center text-white/45 text-sm">
              {trimmedQuery.length > 0
                ? 'Keep typing to search tasks, notes, meetings and messages'
                : 'Type at least 2 characters to search tasks, notes, meetings and messages'}
            </p>
          ) : showLoading ? (
            <p className="px-4 py-5 text-center text-white/45 text-sm animate-pulse">Searching…</p>
          ) : showEmpty ? (
            <p className="px-4 py-5 text-center text-white/45 text-sm">
              No results for “{trimmedQuery}”
            </p>
          ) : null}
        </div>

        {/* Footer hint */}
        <div className="hidden sm:flex px-4 py-2.5 border-t border-white/[0.05] items-center gap-4 text-xs text-white/50">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd>
            open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd>
            close
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
            <Kbd>K</Kbd>
            or
            <Kbd>/</Kbd>
            to open
          </span>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
