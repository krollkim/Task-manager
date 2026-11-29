'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNotes } from '@/hooks/useNotes';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Task } from '@/types/types';
import { parseLocalDate, toDateKey } from '@/utils/date';
import { Icon } from '@/components/ui/Icon';

interface NotesWidgetProps {
  className?: string;
  /** Initial footer tab: true = "recent tasks", false = "notes" */
  showRecentTasks?: boolean;
  refreshKey?: number;
  /** Called after a note is created/edited/pinned/deleted here, so the calendar agenda can refresh */
  onNotesChange?: () => void;
  /** Tasks for the "recent tasks" tab (newest first, top 8 shown) */
  recentTasks?: Task[];
  /** Opens a task from the "recent tasks" tab */
  onTaskClick?: (task: Task) => void;
}

type WidgetView = 'notes' | 'tasks';

const RECENT_TASKS_LIMIT = 8;

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

const NotesWidget: React.FC<NotesWidgetProps> = ({
  className = '',
  showRecentTasks = false,
  refreshKey = 0,
  onNotesChange,
  recentTasks,
  onTaskClick,
}) => {
  // Use the notes hook for API integration
  const { notes, loading, error, createNote, updateNote, deleteNote, togglePin, refetch } =
    useNotes();
  const toast = useToast();
  const confirm = useConfirm();

  useEffect(() => {
    if (refreshKey > 0) {
      refetch();
    }
  }, [refreshKey, refetch]);

  const [view, setView] = useState<WidgetView>(showRecentTasks ? 'tasks' : 'notes');
  const [isAdding, setIsAdding] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingContent, setEditingContent] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const buttonRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const menuRef = useRef<HTMLDivElement>(null);
  const notesListRef = useRef<HTMLDivElement>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const updateMenuPosition = (noteId: string) => {
    const buttonElement = buttonRefs.current[noteId];
    if (buttonElement) {
      const rect = buttonElement.getBoundingClientRect();
      const menuHeight = 120; // Approximate menu height
      const viewportHeight = window.innerHeight;

      // Check if menu would be clipped at bottom
      const wouldBeClipped = rect.bottom + menuHeight > viewportHeight;

      setMenuPosition({
        top: wouldBeClipped ? rect.top - menuHeight : rect.bottom,
        left: rect.right - 120, // 120px = min-w-[120px]
      });
    }
  };

  const handleMenuClick = (noteId: string) => {
    updateMenuPosition(noteId);
    setMenuOpen(true);
    setSelectedNoteId(noteId);
  };

  // Check scroll position to show/hide scroll indicators
  const checkScrollIndicators = useCallback(() => {
    if (notesListRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = notesListRef.current;

      setShowScrollTop(scrollTop > 0);
      setShowScrollBottom(scrollTop < scrollHeight - clientHeight - 5);
    }
  }, [notes.length, view]);

  // Update menu position on scroll when menu is open + check scroll indicators
  useEffect(() => {
    const scrollElement = notesListRef.current;

    const handleScroll = () => {
      if (menuOpen && selectedNoteId) {
        updateMenuPosition(selectedNoteId);
      }
      checkScrollIndicators();
    };

    if (scrollElement) {
      // Initial check
      checkScrollIndicators();

      scrollElement.addEventListener('scroll', handleScroll);
      return () => scrollElement.removeEventListener('scroll', handleScroll);
    }
  }, [menuOpen, selectedNoteId, notes.length, checkScrollIndicators]);

  /** `restoreFocus` returns keyboard focus to the note's actions (more) button (Escape / Tab out of the menu) */
  const handleMenuClose = (restoreFocus = false) => {
    const noteId = selectedNoteId;
    setMenuOpen(false);
    setSelectedNoteId(null);
    if (restoreFocus && noteId) buttonRefs.current[noteId]?.focus();
  };

  // Keyboard support inside the portal menu: ↑/↓ move, Escape/Tab close
  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      handleMenuClose(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    }
  };

  const handleAddNote = async () => {
    if (newNoteTitle.trim()) {
      try {
        await createNote({
          title: newNoteTitle.trim(),
          content: '',
          pinned: false,
        });
        setNewNoteTitle('');
        setIsAdding(false);
        toast.success('Note added');
        onNotesChange?.();
      } catch (error) {
        toast.error(errorMessage(error, "Couldn't add note"));
      }
    }
  };

  const handleCancelAdd = () => {
    setIsAdding(false);
    setNewNoteTitle('');
  };

  const handleDeleteNote = async (id: string) => {
    const note = notes.find((n) => n._id === id);
    handleMenuClose();
    const confirmed = await confirm({
      title: 'Delete note?',
      message: note
        ? `"${note.title}" will be permanently deleted.`
        : 'This note will be permanently deleted.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) {
      buttonRefs.current[id]?.focus();
      return;
    }
    try {
      await deleteNote(id);
      toast.success('Note deleted');
      onNotesChange?.();
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't delete note"));
    }
  };

  const handlePinNote = async (id: string) => {
    const wasPinned = !!notes.find((n) => n._id === id)?.pinned;
    try {
      await togglePin(id);
      handleMenuClose(true);
      toast.success(wasPinned ? 'Note unpinned' : 'Note pinned');
      onNotesChange?.();
    } catch (error) {
      handleMenuClose(true);
      toast.error(errorMessage(error, wasPinned ? "Couldn't unpin note" : "Couldn't pin note"));
    }
  };

  const handleEditNote = (id: string) => {
    const noteToEdit = notes.find((note) => note._id === id);
    if (noteToEdit) {
      setEditingNoteId(id);
      setEditingTitle(noteToEdit.title);
      setEditingContent(noteToEdit.content);
    }
    handleMenuClose();
  };

  const handleSaveEdit = async () => {
    if (editingNoteId && editingTitle.trim()) {
      try {
        await updateNote(editingNoteId, {
          title: editingTitle.trim(),
          content: editingContent.trim(),
        });
        setEditingNoteId(null);
        setEditingTitle('');
        setEditingContent('');
        toast.success('Note updated');
        onNotesChange?.();
      } catch (error) {
        toast.error(errorMessage(error, "Couldn't update note"));
      }
    }
  };

  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setEditingTitle('');
    setEditingContent('');
  };

  // Sort a copy (never mutate hook state during render): pinned first, then newest
  const sortedNotes = [...notes].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  const sortedRecentTasks = [...(recentTasks ?? [])]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, RECENT_TASKS_LIMIT);

  const formatDue = (dueDate: string) =>
    parseLocalDate(toDateKey(dueDate)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const tabClass = (tab: WidgetView) =>
    `focus-ring touch-hit inline-flex items-center gap-1 px-1 rounded text-sm transition-colors duration-200 ${
      view === tab ? 'text-white font-medium' : 'text-white/60 hover:text-white'
    }`;

  const renderNotes = () => {
    if (sortedNotes.length === 0) {
      if (loading) {
        return (
          <div className="text-center py-8">
            <p className="text-white/60 text-sm">Loading notes…</p>
          </div>
        );
      }
      if (error) {
        return (
          <div className="text-center py-8" role="alert">
            <p className="text-red-300 text-sm">Couldn&apos;t load notes</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="focus-ring touch-hit mt-2 px-3 py-1 text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
            >
              Retry
            </button>
          </div>
        );
      }
      return (
        <div className="text-center py-8">
          <p className="text-white/60 text-sm">No notes yet</p>
          <p className="text-white/60 text-xs mt-1">
            Use the <Icon name="note" title="Add note" className="w-3.5 h-3.5 align-text-bottom" /> button above to add your first note
          </p>
        </div>
      );
    }

    return sortedNotes.map((note) => (
      <div
        key={note._id}
        onClick={() => handleEditNote(note._id)}
        className={`p-3 bg-yellow-500/10 border border-yellow-400/30 hover:bg-yellow-500/15 pro-rounded group transition-all duration-300 cursor-pointer relative ${
          menuOpen && selectedNoteId === note._id
            ? ''
            : 'hover:scale-[1.01]'
        }`}
      >
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center space-x-2 mb-1">
              {note.pinned && <Icon name="pin" title="Pinned" className="w-3.5 h-3.5 text-yellow-400" />}
              <h4 className="text-white font-medium text-sm">
                {note.title}
              </h4>
            </div>
            {note.content && (
              <p className="text-white/70 text-xs leading-relaxed">
                {note.content}
              </p>
            )}
          </div>
          <button
            type="button"
            ref={(el) => {
              if (el) buttonRefs.current[note._id] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (menuOpen && selectedNoteId === note._id) {
                handleMenuClose();
              } else {
                handleMenuClick(note._id);
              }
            }}
            aria-label={`Actions for note ${note.title}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen && selectedNoteId === note._id}
            className="hover-reveal focus-ring touch-hit p-1 text-white/60 hover:text-white transition-all duration-300 rounded"
          >
            <Icon name="more-vertical" className="w-5 h-5" />
          </button>
        </div>
      </div>
    ));
  };

  const renderRecentTasks = () => {
    if (sortedRecentTasks.length === 0) {
      return (
        <div className="text-center py-8">
          <p className="text-white/60 text-sm">No recent tasks</p>
        </div>
      );
    }

    return sortedRecentTasks.map((task) => (
      <button
        key={task._id}
        type="button"
        onClick={() => onTaskClick?.(task)}
        className="focus-ring w-full text-left p-3 bg-blue-500/20 border border-blue-400/30 hover:bg-blue-500/25 pro-rounded transition-all duration-300 hover:scale-[1.01] flex items-center gap-2"
      >
        <Icon
          name={task.status === 'done' ? 'status-done' : task.status === 'in-progress' ? 'status-progress' : 'tasks'}
          className="w-3.5 h-3.5 text-blue-300"
        />
        <span
          className={`flex-1 min-w-0 truncate text-sm font-medium ${
            task.status === 'done' ? 'line-through text-white/60' : 'text-white'
          }`}
        >
          {task.task}
        </span>
        {task.dueDate && (
          <span className="text-white/70 text-xs whitespace-nowrap">Due {formatDue(task.dueDate)}</span>
        )}
      </button>
    ));
  };

  return (
    <div className={`pro-glass pro-rounded-lg pro-shadow p-4 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-white font-semibold text-lg">
          {view === 'tasks' ? 'Recent Tasks' : 'Notes'}
        </h3>
        <button
          type="button"
          onClick={() => {
            setView('notes');
            setIsAdding(true);
          }}
          aria-label="Add note"
          title="Add note"
          className="focus-ring p-2 text-white/60 hover:text-white pro-button-gradient rounded transition-colors duration-200"
        >
          <Icon name="note" className="w-5 h-5" />
        </button>
      </div>

      {/* Add New Note */}
      {isAdding && (
        <div className="mb-4 p-3 pro-card-gradient pro-rounded">
          <input
            type="text"
            placeholder="Enter note title..."
            aria-label="New note title"
            value={newNoteTitle}
            onChange={(e) => setNewNoteTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddNote();
              }
              if (e.key === 'Escape') {
                handleCancelAdd();
              }
            }}
            autoFocus
            className="w-full px-3 py-2 bg-white/10 border border-white/30 rounded text-white placeholder-white/60 focus:outline-none focus:border-white/70 focus:bg-white/20"
          />
          <div className="flex space-x-2 mt-2">
            <button
              type="button"
              onClick={handleAddNote}
              className="focus-ring touch-hit px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-xs rounded transition-colors duration-200"
            >
              Add
            </button>
            <button
              type="button"
              onClick={handleCancelAdd}
              className="focus-ring touch-hit px-3 py-1 bg-gray-600 hover:bg-gray-700 text-white text-xs rounded transition-colors duration-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Edit Note */}
      {editingNoteId && (
        <div className="mb-4 p-3 pro-card-gradient pro-rounded">
          <input
            type="text"
            placeholder="Note title..."
            aria-label="Note title"
            value={editingTitle}
            onChange={(e) => setEditingTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveEdit();
              }
              if (e.key === 'Escape') {
                handleCancelEdit();
              }
            }}
            className="w-full px-3 py-2 mb-2 bg-white/10 border border-white/30 rounded text-white placeholder-white/60 focus:outline-none focus:border-white/70 focus:bg-white/20"
            autoFocus
          />
          <textarea
            placeholder="Note content..."
            aria-label="Note content"
            value={editingContent}
            onChange={(e) => setEditingContent(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.ctrlKey) {
                e.preventDefault();
                handleSaveEdit();
              }
              if (e.key === 'Escape') {
                handleCancelEdit();
              }
            }}
            rows={3}
            className="w-full px-3 py-2 mb-2 bg-white/10 border border-white/30 rounded text-white placeholder-white/60 focus:outline-none focus:border-white/70 focus:bg-white/20 resize-none"
          />
          <div className="flex space-x-2">
            <button
              type="button"
              onClick={handleSaveEdit}
              className="focus-ring touch-hit px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-xs rounded transition-colors duration-200"
            >
              Save
            </button>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="focus-ring touch-hit px-3 py-1 bg-gray-600 hover:bg-gray-700 text-white text-xs rounded transition-colors duration-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Notes / Recent Tasks List */}
      <div
        ref={notesListRef}
        className="space-y-3 max-h-64 md:max-h-80 overflow-y-auto scrollbar-hide relative pb-4 md:pb-8 overscroll-contain"
      >
        {view === 'tasks' ? renderRecentTasks() : renderNotes()}

        {/* Scroll Indicators */}
        {showScrollTop && (
          <div className="absolute top-0 left-0 right-0 h-4 bg-gradient-to-b from-gray-800/60 to-transparent pointer-events-none z-10 rounded-t-lg" />
        )}
        {showScrollBottom && (
          <div className="absolute bottom-0 left-0 right-0 h-4 bg-gradient-to-t from-gray-800/60 to-transparent pointer-events-none z-10 rounded-b-lg" />
        )}
      </div>

      {/* Bottom Section — switches the widget between recent tasks and notes */}
      <div className="flex justify-between items-center mt-4 pt-3 border-t border-white/10">
        <button
          type="button"
          onClick={() => setView('tasks')}
          aria-pressed={view === 'tasks'}
          className={tabClass('tasks')}
        >
          <Icon name="tasks" className="w-3.5 h-3.5" />
          recent tasks
        </button>
        <button
          type="button"
          onClick={() => setView('notes')}
          aria-pressed={view === 'notes'}
          className={tabClass('notes')}
        >
          <Icon name="note" className="w-3.5 h-3.5" />
          notes
        </button>
      </div>

      {/* Portal for Context Menu */}
      {menuOpen &&
        selectedNoteId &&
        createPortal(
          <>
            {/* Click outside to close menu */}
            <div className="fixed inset-0 z-40" onClick={() => handleMenuClose()} />
            {/* Context Menu */}
            <div
              ref={menuRef}
              role="menu"
              aria-label="Note actions"
              onKeyDown={handleMenuKeyDown}
              className="fixed bg-gradient-to-br from-gray-800 to-gray-900 rounded-lg border border-white/10 shadow-xl z-50 min-w-[120px]"
              style={{
                top: `${menuPosition.top}px`,
                left: `${menuPosition.left}px`,
              }}
            >
              <button
                type="button"
                role="menuitem"
                autoFocus
                onClick={() =>
                  selectedNoteId && handlePinNote(selectedNoteId)
                }
                className="focus-ring w-full px-3 py-2 text-left text-white hover:bg-white/10 transition-colors duration-200 flex items-center text-sm rounded-t-lg"
              >
                <Icon name="pin" className="w-4 h-4 mr-2 text-yellow-400" />
                {notes.find((n) => n._id === selectedNoteId)?.pinned
                  ? 'Unpin'
                  : 'Pin'}{' '}
                Note
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  selectedNoteId && handleEditNote(selectedNoteId)
                }
                className="focus-ring w-full px-3 py-2 text-left text-white hover:bg-white/10 transition-colors duration-200 flex items-center text-sm"
              >
                <Icon name="pencil" className="w-4 h-4 mr-2" />
                Edit Note
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  selectedNoteId && handleDeleteNote(selectedNoteId)
                }
                className="focus-ring w-full px-3 py-2 text-left text-red-300 hover:bg-red-500/10 transition-colors duration-200 flex items-center text-sm rounded-b-lg"
              >
                <Icon name="trash" className="w-4 h-4 mr-2" />
                Delete Note
              </button>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};

export default NotesWidget;
