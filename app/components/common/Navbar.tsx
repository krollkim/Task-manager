'use client';

import React, { useEffect, useState } from 'react';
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
  onBellClick?: () => void;
  /** Shows the dot on the bell. Off until notifications exist. */
  hasUnread?: boolean;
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
  onBellClick,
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

      <button
        type="button"
        onClick={onBellClick}
        className={`${ICON_BTN} relative`}
        aria-label={hasUnread ? 'Notifications (unread)' : 'Notifications'}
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
