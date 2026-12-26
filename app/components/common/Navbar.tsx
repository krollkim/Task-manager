'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import NotificationsButton from '@/components/common/NotificationsButton';
import AccountMenu from '@/components/account/AccountMenu';
import { useAppShell } from '@/components/layout/AppShell';
import { useIsMac } from '@/hooks/useBrowser';
import { useT } from '@/i18n/LocaleContext';
import { LanguageButton } from '@/components/common/LanguageSwitch';

interface NavbarProps {
  searchValue?: string;
  /** Filters the task board as you type (the dashboard passes it; other pages have no search field) */
  onSearchChange?: (value: string) => void;
  /** Opens the command palette (dashboard only: kbd hint on tablet/desktop, "Search everything" on phones) */
  onOpenPalette?: () => void;
}

const ICON_BTN_SHAPE = 'focus-ring w-9 h-9 rounded-tm-sm grid place-items-center flex-none transition-colors';
const ICON_BTN = `${ICON_BTN_SHAPE} text-ink-muted hover:bg-white/[0.06] hover:text-ink`;

/**
 * Top bar of every signed-in page (PageContainer renders it; the dashboard adds search + palette).
 * Tablet/desktop: search field (dashboard), bell, avatar (account menu). Phone: sticky blurred bar with the
 * menu button, title, search, bell and avatar — on the dashboard the search button opens a board search
 * field under the bar (with a way into the command palette); elsewhere there's no search.
 */
export default function Navbar({ searchValue = '', onSearchChange, onOpenPalette }: NavbarProps) {
  // Platform-specific shortcut label (server and client render the same HTML, see useBrowser)
  const isMac = useIsMac();
  const { openMenu } = useAppShell();
  const t = useT();

  // ---- Phone board search ----
  // Open = the user asked for the field. It also shows while a filter is applied (e.g. typed on a wider
  // screen, then the window narrowed), so the board is never filtered by text nobody can see; closing it
  // always clears the filter.
  const [phoneSearchOpen, setPhoneSearchOpen] = useState(false);
  const phoneSearchShown = !!onSearchChange && (phoneSearchOpen || searchValue !== '');
  const phoneSearchId = useId();
  const phoneInputId = useId();
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

  // Opening moves focus into the field (it mounts in the same commit, so the ref is set here)
  useEffect(() => {
    if (phoneSearchOpen) phoneInputRef.current?.focus();
  }, [phoneSearchOpen]);

  const closePhoneSearch = () => {
    setPhoneSearchOpen(false);
    onSearchChange?.('');
    searchButtonRef.current?.focus();
  };

  return (
    <div className="sticky top-0 z-20 -mx-4 mb-[18px] px-4 py-2 bg-canvas/85 backdrop-blur-[14px] border-b border-line md:static md:z-auto md:mx-0 md:mb-[26px] md:p-0 md:bg-transparent md:backdrop-blur-none md:border-0">
      <div className="flex items-center gap-2.5 md:gap-3.5">
        <button type="button" onClick={openMenu} className={`${ICON_BTN} md:hidden`} aria-label={t.shell.openMenu}>
          <Icon name="menu" className="w-[18px] h-[18px]" />
        </button>
        <span className="md:hidden font-display font-extrabold text-[17px] text-ink truncate">
          Task Manager
        </span>

        {onSearchChange && (
          <div className="hidden md:flex flex-1 max-w-[560px] h-11 items-center gap-2.5 px-3.5 rounded-xl bg-white/[0.04] border border-line text-ink-faint transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25">
            <label htmlFor="task-search" className="flex flex-1 min-w-0 h-full items-center gap-2.5 cursor-text">
              <Icon name="search" className="w-[18px] h-[18px]" />
              <span className="sr-only">{t.shell.search.tasks}</span>
              <input
                id="task-search"
                type="search"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.shell.search.placeholder}
                autoComplete="off"
                className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-ink placeholder:text-ink-faint text-sm"
              />
            </label>
            {onOpenPalette && (
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label={t.shell.search.openPalette}
                aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
                title={t.shell.search.palette}
                className="focus-ring touch-hit flex-none text-[11px] leading-4 px-[7px] py-0.5 rounded-md border border-line-strong text-ink-muted hover:text-ink hover:border-ink-faint transition-colors"
              >
                <kbd className="font-sans">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
              </button>
            )}
          </div>
        )}

        <span className="flex-1" aria-hidden="true" />

        {onSearchChange ? (
          <button
            ref={searchButtonRef}
            type="button"
            onClick={() => (phoneSearchShown ? closePhoneSearch() : setPhoneSearchOpen(true))}
            aria-label={t.shell.search.tasks}
            aria-expanded={phoneSearchShown}
            aria-controls={phoneSearchShown ? phoneSearchId : undefined}
            className={`${ICON_BTN_SHAPE} md:hidden ${
              phoneSearchShown ? 'bg-white/[0.08] text-ink' : 'text-ink-muted hover:bg-white/[0.06] hover:text-ink'
            }`}
          >
            <Icon name="search" className="w-[18px] h-[18px]" />
          </button>
        ) : (
          // A page with only the palette (none today): the search button opens it
          onOpenPalette && (
            <button type="button" onClick={onOpenPalette} className={`${ICON_BTN} md:hidden`} aria-label={t.shell.search.open}>
              <Icon name="search" className="w-[18px] h-[18px]" />
            </button>
          )
        )}

        <LanguageButton />

        <NotificationsButton />

        <AccountMenu />
      </div>

      {/* Phone board search: under the bar, inside the sticky header so it stays while the board scrolls */}
      {phoneSearchShown && (
        <div
          id={phoneSearchId}
          role="search"
          aria-label={t.shell.search.tasks}
          className="md:hidden mt-2 flex items-center gap-1.5"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault(); // Chrome would clear the field on its own; we clear and close
              e.stopPropagation();
              closePhoneSearch();
            }
          }}
        >
          <label
            htmlFor={phoneInputId}
            className="flex flex-1 min-w-0 h-11 items-center gap-2 px-3 rounded-xl bg-white/[0.04] border border-line text-ink-faint cursor-text transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25"
          >
            <Icon name="search" className="w-[18px] h-[18px] flex-none" />
            <span className="sr-only">{t.shell.search.tasks}</span>
            <input
              ref={phoneInputRef}
              id={phoneInputId}
              type="search"
              enterKeyHint="search"
              value={searchValue}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder={t.shell.search.placeholder}
              autoComplete="off"
              // 16px: iOS zooms into smaller inputs. The browser's own clear (×) is hidden — ✕ next to the
              // field clears and closes
              className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-ink placeholder:text-ink-faint text-base [&::-webkit-search-cancel-button]:appearance-none"
            />
          </label>
          {onOpenPalette && (
            // The palette also finds notes, meetings and messages — and its actions (new note, views…).
            // Below 380px the label would squeeze the field to a few letters → an icon with the same name.
            <button
              type="button"
              onClick={onOpenPalette}
              aria-label={t.shell.search.everything}
              title={t.shell.search.everything}
              className="focus-ring inline-flex h-11 w-11 flex-none items-center justify-center whitespace-nowrap rounded-xl text-[13px] font-semibold text-tone-blue hover:bg-white/[0.06] transition-colors min-[380px]:w-auto min-[380px]:px-2.5"
            >
              {/* "Search in text": lines + a magnifier, drawn like the Icon set (24 box, 1.75 stroke) */}
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-[18px] h-[18px] min-[380px]:hidden"
              >
                <path d="M21 6H3M10 12H3M10 18H3" />
                <circle cx="17" cy="15" r="3" />
                <path d="m21 19-1.9-1.9" />
              </svg>
              <span className="hidden min-[380px]:inline">{t.shell.search.everything}</span>
            </button>
          )}
          <button
            type="button"
            onClick={closePhoneSearch}
            aria-label={t.shell.search.close}
            className="focus-ring w-11 h-11 rounded-xl grid place-items-center flex-none text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors"
          >
            <Icon name="x" className="w-[18px] h-[18px]" />
          </button>
        </div>
      )}
    </div>
  );
}
