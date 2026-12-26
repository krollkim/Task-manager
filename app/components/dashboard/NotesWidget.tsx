'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { useNotes } from '@/hooks/useNotes';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Task } from '@/types/types';
import { parseLocalDate, toDateKey } from '@/utils/date';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonLine } from '@/components/ui/Skeleton';
import { useLocale } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import type { Locale } from '@/i18n/locale';
import { formatDate } from '@/utils/format';

interface NotesWidgetProps {
  className?: string;
  /** @deprecated The "recent tasks" tab was dropped in the redesign (the task board sits next to it). Ignored. */
  showRecentTasks?: boolean;
  refreshKey?: number;
  /** Called after a note is created/edited/pinned/deleted here, so the calendar agenda can refresh */
  onNotesChange?: () => void;
  /** @deprecated See `showRecentTasks`. Ignored. */
  recentTasks?: Task[];
  /** @deprecated See `showRecentTasks`. Ignored. */
  onTaskClick?: (task: Task) => void;
}

const MENU_WIDTH = 150;
const MENU_HEIGHT = 124; // 3 items + padding

const FIELD =
  'w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-tone-lav';

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

/** "Just now" · "5 min ago" · "3 h ago" · "Yesterday" · "4 days ago" · "Nov 12" (in the UI language) */
const relativeTime = (date: Date, now: number, t: Messages, locale: Locale) => {
  const say = t.calendar.notes.time;
  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return say.justNow;
  if (minutes < 60) return say.minutes(minutes);
  const today = new Date(now);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(today) - startOf(date)) / 86400000);
  if (days === 0) return say.hours(Math.floor(minutes / 60));
  if (days === 1) return say.yesterday;
  if (days < 7) return say.days(days);
  return formatDate(date, locale, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
  });
};

const NotesWidget: React.FC<NotesWidgetProps> = ({ className = '', refreshKey = 0, onNotesChange }) => {
  const { notes, loading, error, createNote, updateNote, deleteNote, togglePin, refetch } = useNotes();
  const toast = useToast();
  const confirm = useConfirm();
  const ids = useId();
  const { t, locale } = useLocale();
  const words = t.calendar.notes;

  useEffect(() => {
    if (refreshKey > 0) {
      refetch();
    }
  }, [refreshKey, refetch]);

  // Re-render once a minute so "5 min ago" stays true
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingContent, setEditingContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const buttonRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const menuRef = useRef<HTMLDivElement>(null);

  const updateMenuPosition = (noteId: string) => {
    const buttonElement = buttonRefs.current[noteId];
    if (buttonElement) {
      const rect = buttonElement.getBoundingClientRect();
      // Open upwards when the menu would be clipped at the bottom of the viewport
      const wouldBeClipped = rect.bottom + MENU_HEIGHT > window.innerHeight;
      // The menu lines up with the button's end edge: right in English, left in Hebrew
      // (read from the page, which the locale provider keeps in step with the language)
      const left =
        document.documentElement.dir === 'rtl'
          ? Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8)
          : Math.max(8, rect.right - MENU_WIDTH);
      setMenuPosition({
        top: wouldBeClipped ? rect.top - MENU_HEIGHT : rect.bottom + 4,
        left: Math.max(8, left),
      });
    }
  };

  // Keep the menu attached to its button while anything scrolls (the list, the rail, the page) or resizes
  useEffect(() => {
    if (!menuOpen || !selectedNoteId) return;
    const update = () => updateMenuPosition(selectedNoteId);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [menuOpen, selectedNoteId]);

  const handleMenuClick = (noteId: string) => {
    updateMenuPosition(noteId);
    setMenuOpen(true);
    setSelectedNoteId(noteId);
  };

  /** `restoreFocus` returns keyboard focus to the note's actions (more) button (Escape / Tab out of the menu) */
  const handleMenuClose = (restoreFocus = false) => {
    const noteId = selectedNoteId;
    setMenuOpen(false);
    setSelectedNoteId(null);
    if (restoreFocus && noteId) buttonRefs.current[noteId]?.focus();
  };

  // Keyboard support inside the portal menu: ↑/↓ move, Escape/Tab close
  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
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

  // Inline quick add: the text becomes the note's title
  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title || adding) return;
    setAdding(true);
    try {
      await createNote({ title, content: '', pinned: false });
      setDraft('');
      toast.success(words.toasts.saved);
      onNotesChange?.();
    } catch (err) {
      toast.error(errorMessage(err, words.toasts.saveFailed));
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const note = notes.find((n) => n._id === id);
    handleMenuClose();
    const confirmed = await confirm({
      title: words.confirmDelete.title,
      message: note ? words.confirmDelete.named(note.title) : words.confirmDelete.unnamed,
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!confirmed) {
      buttonRefs.current[id]?.focus();
      return;
    }
    try {
      await deleteNote(id);
      toast.success(words.toasts.deleted);
      onNotesChange?.();
    } catch (err) {
      toast.error(errorMessage(err, words.toasts.deleteFailed));
    }
  };

  const handlePinNote = async (id: string) => {
    const wasPinned = !!notes.find((n) => n._id === id)?.pinned;
    try {
      await togglePin(id);
      handleMenuClose(true);
      toast.success(wasPinned ? words.toasts.unpinned : words.toasts.pinned);
      onNotesChange?.();
    } catch (err) {
      handleMenuClose(true);
      toast.error(errorMessage(err, wasPinned ? words.toasts.unpinFailed : words.toasts.pinFailed));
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

  const handleCancelEdit = () => {
    const id = editingNoteId;
    setEditingNoteId(null);
    setEditingTitle('');
    setEditingContent('');
    // Return focus to the note's menu button once the card is back
    if (id) window.setTimeout(() => buttonRefs.current[id]?.focus(), 0);
  };

  const handleSaveEdit = async () => {
    if (!editingNoteId || !editingTitle.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateNote(editingNoteId, {
        title: editingTitle.trim(),
        content: editingContent.trim(),
      });
      setEditingNoteId(null);
      setEditingTitle('');
      setEditingContent('');
      toast.success(words.toasts.updated);
      onNotesChange?.();
    } catch (err) {
      toast.error(errorMessage(err, words.toasts.updateFailed));
    } finally {
      setSavingEdit(false);
    }
  };

  // Sort a copy (never mutate hook state during render): pinned first, then newest
  const sortedNotes = [...notes].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  const renderEmpty = () => {
    if (loading) {
      // Three note cards with a note's box and line heights (title, a content line on the middle one, time),
      // so the list doesn't jump when the notes arrive
      return (
        <Skeleton label={words.loading} className="flex flex-col gap-2">
          {['w-3/5', 'w-4/5', 'w-1/2'].map((width, i) => (
            <span
              key={width}
              className="block rounded-xl border border-tone-yellow/[0.12] bg-tone-yellow/[0.04] py-2.5 ps-3 pe-1.5 text-[13px]"
            >
              <SkeletonLine lineClassName="h-[1.5em]" className={`h-3 ${width}`} />
              {i === 1 && <SkeletonLine lineClassName="mt-0.5 h-[1.5em]" className="h-2.5 w-11/12" />}
              <SkeletonLine lineClassName="mt-1 h-4" className="h-2.5 w-16" />
            </span>
          ))}
        </Skeleton>
      );
    }
    if (error) {
      return (
        <div className="flex items-center justify-between gap-2 px-0.5 py-1.5" role="alert">
          <p className="text-[13px] text-rose-300">{words.loadFailed}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="focus-ring touch-hit rounded-full border border-line px-3 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            {words.retry}
          </button>
        </div>
      );
    }
    return <p className="px-0.5 py-1.5 text-[13px] text-ink-faint">{words.empty}</p>;
  };

  return (
    <section
      aria-labelledby={`${ids}-title`}
      className={`rounded-tm-lg border border-line bg-surface p-4 ${className}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <h2
          id={`${ids}-title`}
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal"
        >
          <Icon name="note" className="h-[15px] w-[15px]" />
          {words.title}
        </h2>
      </div>

      {sortedNotes.length === 0 ? (
        renderEmpty()
      ) : (
        <ul className="pro-scrollbar -me-1 flex max-h-80 flex-col gap-2 overflow-y-auto overscroll-contain pe-1">
          {sortedNotes.map((note) =>
            editingNoteId === note._id ? (
              <li key={note._id} className="rounded-xl border border-tone-lav/40 bg-white/[0.04] p-2.5">
                <input
                  type="text"
                  placeholder={words.editTitle}
                  aria-label={words.editTitle}
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveEdit();
                    }
                    if (e.key === 'Escape') handleCancelEdit();
                  }}
                  autoFocus
                  className={`${FIELD} h-[38px]`}
                />
                <textarea
                  placeholder={words.editDetails}
                  aria-label={words.editContent}
                  value={editingContent}
                  onChange={(e) => setEditingContent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.ctrlKey) {
                      e.preventDefault();
                      handleSaveEdit();
                    }
                    if (e.key === 'Escape') handleCancelEdit();
                  }}
                  rows={3}
                  className={`${FIELD} mt-2 resize-none py-2`}
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="focus-ring h-9 rounded-tm-sm px-3 text-sm font-semibold text-ink-muted transition-colors hover:bg-white/[0.05] hover:text-ink"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={!editingTitle.trim() || savingEdit}
                    className="focus-ring h-9 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {savingEdit ? words.saving : t.common.save}
                  </button>
                </div>
              </li>
            ) : (
              <li
                key={note._id}
                className="group flex items-start gap-1 rounded-xl border border-tone-yellow/[0.18] bg-tone-yellow/[0.09] py-2.5 ps-3 pe-1.5 text-[13px]"
              >
                <button
                  type="button"
                  onClick={() => handleEditNote(note._id)}
                  className="focus-ring min-w-0 flex-1 rounded text-start"
                >
                  <span className="flex items-center gap-1.5">
                    {note.pinned && <Icon name="pin" title={words.pinned} className="h-3.5 w-3.5 text-tone-yellow" />}
                    <span dir="auto" className="min-w-0 break-words font-medium text-ink">
                      {note.title}
                    </span>
                  </span>
                  {note.content && (
                    <span dir="auto" className="mt-0.5 line-clamp-2 break-words text-ink-muted ltr:text-left rtl:text-right">
                      {note.content}
                    </span>
                  )}
                  <span className="mt-1 flex items-center gap-1 text-xs text-ink-faint">
                    {relativeTime(note.createdAt, now, t, locale)}
                    {note.date && (
                      <>
                        <span aria-hidden="true">·</span>
                        <Icon name="calendar" className="h-3 w-3" />
                        <span className="sr-only">{words.for}</span>
                        {formatDate(parseLocalDate(toDateKey(note.date)), locale, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </>
                    )}
                  </span>
                </button>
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
                  aria-label={words.actionsFor(note.title)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen && selectedNoteId === note._id}
                  className={`focus-ring touch-hit grid h-7 w-7 shrink-0 place-items-center rounded-md text-ink-faint transition-colors hover:bg-white/[0.06] hover:text-ink ${
                    menuOpen && selectedNoteId === note._id ? 'bg-white/[0.06] text-ink' : 'hover-reveal'
                  }`}
                >
                  <Icon name="more-vertical" className="h-4 w-4" />
                </button>
              </li>
            )
          )}
        </ul>
      )}

      {/* Inline quick add — Enter / the button creates the note */}
      <form onSubmit={handleQuickAdd} className="mt-2.5 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setDraft('');
          }}
          placeholder={words.quickPlaceholder}
          aria-label={words.quickLabel}
          autoComplete="off"
          disabled={adding}
          className={`${FIELD} h-[38px] min-w-0 flex-1 disabled:opacity-60`}
        />
        <button
          type="submit"
          aria-label={words.add}
          disabled={!draft.trim() || adding}
          className="focus-ring grid h-[38px] w-[38px] shrink-0 place-items-center rounded-tm-sm bg-[linear-gradient(135deg,#8b7fd9,#b4a8d9)] text-[#1b1730] transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name="plus" className="h-[18px] w-[18px]" strokeWidth={2.25} />
        </button>
      </form>

      {/* Portal for the per-note action menu */}
      {menuOpen &&
        selectedNoteId &&
        createPortal(
          <>
            {/* Click outside to close menu */}
            <div className="fixed inset-0 z-40" onClick={() => handleMenuClose()} />
            <div
              ref={menuRef}
              role="menu"
              aria-label={words.menu}
              onKeyDown={handleMenuKeyDown}
              className="fixed z-50 rounded-tm-sm border border-line-strong bg-surface-2 py-1 shadow-card"
              style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px`, minWidth: MENU_WIDTH }}
            >
              <button
                type="button"
                role="menuitem"
                autoFocus
                onClick={() => selectedNoteId && handlePinNote(selectedNoteId)}
                className="focus-ring flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-ink transition-colors hover:bg-white/[0.06]"
              >
                <Icon name="pin" className="h-4 w-4 text-tone-yellow" />
                {notes.find((n) => n._id === selectedNoteId)?.pinned ? words.unpin : words.pin}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => selectedNoteId && handleEditNote(selectedNoteId)}
                className="focus-ring flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-ink transition-colors hover:bg-white/[0.06]"
              >
                <Icon name="pencil" className="h-4 w-4 text-ink-muted" />
                {words.edit}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => selectedNoteId && handleDeleteNote(selectedNoteId)}
                className="focus-ring flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-rose-300 transition-colors hover:bg-tone-rose/10"
              >
                <Icon name="trash" className="h-4 w-4" />
                {words.delete}
              </button>
            </div>
          </>,
          document.body
        )}
    </section>
  );
};

export default NotesWidget;
