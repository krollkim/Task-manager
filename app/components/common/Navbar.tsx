'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

interface NavbarProps {
  userName?: string;
  searchValue?: string;
  /** Filters the task board as you type */
  onSearchChange?: (value: string) => void;
  /** Phone menu button (opens the slide-in sidebar) */
  onMenuClick?: () => void;
  /** Opens the command palette (kbd hint on tablet/desktop, search button on phones) */
  onOpenPalette?: () => void;
  /** Shows the dot on the bell. Off until notifications exist. */
  hasUnread?: boolean;
}

/**
 * Bell + notifications popover (non-modal). There is no notification source yet, so it shows the
 * empty state. Escape → closes, focus back on the bell; a click outside or Tab out of it → closes.
 * Phones: the panel spans the sticky top bar (16px margins); from 768px it hangs under the bell.
 */
function NotificationsButton({ hasUnread }: { hasUnread: boolean }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className="md:relative"
      onBlur={(e) => {
        // Focus left the bell + panel (Tab out) → close. null = focus went nowhere (e.g. a click on text)
        const next = e.relatedTarget as Node | null;
        if (open && next && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`${ICON_BTN} relative ${open ? 'bg-white/[0.06] text-ink' : ''}`}
        aria-label={hasUnread ? 'Notifications (unread)' : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? 'notifications-panel' : undefined}
        title="Notifications"
      >
        <Icon name="bell" className="w-[18px] h-[18px]" />
        {hasUnread && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-[9px] w-[7px] h-[7px] rounded-full bg-tone-pink shadow-[0_0_0_2px_rgb(var(--c-bg))]"
          />
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          id="notifications-panel"
          role="dialog"
          aria-labelledby="notifications-title"
          tabIndex={-1}
          className="absolute z-40 left-4 right-4 top-[calc(100%+6px)] md:left-auto md:right-0 md:top-[calc(100%+8px)] md:w-[320px] p-4 rounded-tm border border-line-strong bg-surface-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)] outline-none motion-safe:animate-[fadeIn_0.15s_ease-out]"
        >
          <h2 id="notifications-title" className="font-display font-semibold text-[15px] text-ink">
            Notifications
          </h2>
          <div className="flex flex-col items-center gap-2 pt-5 pb-3 text-center">
            <span aria-hidden="true" className="w-10 h-10 rounded-full bg-white/[0.05] grid place-items-center text-ink-faint">
              <Icon name="bell" className="w-[18px] h-[18px]" />
            </span>
            <p className="text-sm text-ink-muted">No notifications yet</p>
          </div>
        </div>
      )}
    </div>
  );
}

const ICON_BTN =
  'focus-ring w-9 h-9 rounded-tm-sm grid place-items-center flex-none text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors';

/**
 * Top bar. Tablet/desktop: search field + bell. Phone: sticky blurred bar with
 * menu button, title, search (command palette), bell and avatar.
 */
export default function Navbar({
  userName,
  searchValue = '',
  onSearchChange,
  onMenuClick,
  onOpenPalette,
  hasUnread = false,
}: NavbarProps) {
  // Platform-specific shortcut label; decided after mount so server and client render the same HTML
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
  }, []);
  const initial = (userName?.trim().charAt(0) || 'U').toUpperCase();

  return (
    <div className="sticky top-0 z-20 -mx-4 mb-[18px] px-4 py-2 flex items-center gap-2.5 md:gap-3.5 bg-canvas/85 backdrop-blur-[14px] border-b border-line md:static md:z-auto md:mx-0 md:mb-[26px] md:p-0 md:bg-transparent md:backdrop-blur-none md:border-0">
      {onMenuClick && (
        <button type="button" onClick={onMenuClick} className={`${ICON_BTN} md:hidden`} aria-label="Open menu">
          <Icon name="menu" className="w-[18px] h-[18px]" />
        </button>
      )}
      <span className="md:hidden font-display font-extrabold text-[17px] text-ink truncate">
        Task Manager
      </span>

      {onSearchChange && (
        <div className="hidden md:flex flex-1 max-w-[560px] h-11 items-center gap-2.5 px-3.5 rounded-xl bg-white/[0.04] border border-line text-ink-faint transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25">
          <label htmlFor="task-search" className="flex flex-1 min-w-0 h-full items-center gap-2.5 cursor-text">
            <Icon name="search" className="w-[18px] h-[18px]" />
            <span className="sr-only">Search tasks</span>
            <input
              id="task-search"
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search tasks…"
              autoComplete="off"
              className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-ink placeholder:text-ink-faint text-sm"
            />
          </label>
          {onOpenPalette && (
            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Open command palette"
              aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
              title="Command palette"
              className="focus-ring touch-hit flex-none text-[11px] leading-4 px-[7px] py-0.5 rounded-md border border-line-strong text-ink-muted hover:text-ink hover:border-ink-faint transition-colors"
            >
              <kbd className="font-sans">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
            </button>
          )}
        </div>
      )}

      <span className="flex-1" aria-hidden="true" />

      {/* Phones have no search field: the palette searches tasks, notes and meetings */}
      {onOpenPalette && (
        <button type="button" onClick={onOpenPalette} className={`${ICON_BTN} md:hidden`} aria-label="Search">
          <Icon name="search" className="w-[18px] h-[18px]" />
        </button>
      )}

      <NotificationsButton hasUnread={hasUnread} />

      <div
        role="img"
        aria-label={userName ? `Signed in as ${userName}` : 'Signed in'}
        title={userName}
        className="md:hidden w-[34px] h-[34px] rounded-full bg-grad-avatar grid place-items-center flex-none text-[13px] font-bold text-white"
      >
        {initial}
      </div>
    </div>
  );
}
