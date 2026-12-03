'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/ui/Icon';

export type ThreadMenuItem =
  | { kind: 'action'; id: string; label: string; icon: IconName; danger?: boolean; run: () => void }
  | { kind: 'link'; id: string; label: string; icon: IconName; href: string };

const ITEM_CLASS =
  'focus-ring flex w-full items-center gap-2.5 h-10 px-3 rounded-tm-sm text-sm text-left outline-none transition-colors hover:bg-white/[0.06] focus:bg-white/[0.06] motion-reduce:transition-none';

export const menuItemsOf = (menu: HTMLElement | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

interface MenuPopupProps {
  id: string;
  label: string;
  items: ThreadMenuItem[];
  menuRef: React.RefObject<HTMLDivElement>;
  /** returnFocus: put focus back on the button that opened it */
  onClose: (returnFocus: boolean) => void;
  /** Placement classes (absolute position, width) */
  className?: string;
  /** A line above the items (not an item), e.g. the message's time */
  heading?: string;
}

/**
 * The popup of a WAI-ARIA menu button: ↑ ↓ Home End move between items, Escape closes back to the button,
 * Space activates a link item too. The owner focuses the first / last item when it opens.
 */
export function MenuPopup({ id, label, items, menuRef, onClose, className = '', heading }: MenuPopupProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = menuItemsOf(menuRef.current);
    const index = list.indexOf(document.activeElement as HTMLElement);
    const focusAt = (i: number) => list[(i + list.length) % list.length]?.focus();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        e.stopPropagation();
        focusAt(index + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        e.stopPropagation();
        focusAt(index < 0 ? -1 : index - 1);
        break;
      case 'Home':
        e.preventDefault();
        e.stopPropagation();
        focusAt(0);
        break;
      case 'End':
        e.preventDefault();
        e.stopPropagation();
        focusAt(-1);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation(); // the phone menu / dialogs listen for Escape too
        onClose(true);
        break;
      case ' ':
        if (index >= 0 && list[index].tagName === 'A') {
          e.preventDefault();
          list[index].click();
        }
        break;
      default:
        break;
    }
  };

  return (
    <div
      className={`z-40 rounded-tm border border-line-strong bg-surface-3 p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)] motion-safe:animate-[fadeIn_0.15s_ease-out] ${className}`}
    >
      {heading && (
        <p aria-hidden="true" className="px-3 pb-1.5 pt-1 text-xs text-ink-faint">
          {heading}
        </p>
      )}
      <div ref={menuRef} id={id} role="menu" aria-label={label} onKeyDown={handleKeyDown} className="flex flex-col gap-0.5">
        {items.map((item) =>
          item.kind === 'link' ? (
            <Link
              key={item.id}
              href={item.href}
              role="menuitem"
              tabIndex={-1}
              onClick={() => onClose(false)}
              className={`${ITEM_CLASS} text-ink-muted hover:text-ink focus:text-ink`}
            >
              <Icon name={item.icon} className="h-[18px] w-[18px] flex-none" />
              {item.label}
            </Link>
          ) : (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                // Back to the button first: an action that opens a dialog takes focus from there and
                // returns it there when the dialog closes
                onClose(true);
                item.run();
              }}
              className={`${ITEM_CLASS} ${
                item.danger ? 'text-tone-rose hover:text-tone-rose focus:text-tone-rose' : 'text-ink-muted hover:text-ink focus:text-ink'
              }`}
            >
              <Icon name={item.icon} className="h-[18px] w-[18px] flex-none" />
              {item.label}
            </button>
          )
        )}
      </div>
    </div>
  );
}

/**
 * Closes the menu on a pointer press outside `wrapRef` while open, and focuses its first / last item when
 * it opens. Shared by the thread's ⋮ menu and each message's actions.
 */
export function useMenuPopup(
  open: boolean,
  setOpen: (open: boolean) => void,
  wrapRef: React.RefObject<HTMLElement>,
  menuRef: React.RefObject<HTMLElement>,
  focusOnOpenRef: React.MutableRefObject<'first' | 'last'>
) {
  useEffect(() => {
    if (!open) return;
    const list = menuItemsOf(menuRef.current);
    (focusOnOpenRef.current === 'last' ? list[list.length - 1] : list[0])?.focus();
    const handlePointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open, setOpen, wrapRef, menuRef, focusOnOpenRef]);
}

/**
 * The thread header's ⋮ menu (WAI-ARIA menu button, same behaviour as the account menu): opening focuses
 * the first item (↑ on the button: the last), Escape closes back to the button, a click outside or Tab out
 * closes.
 */
export function ThreadMenu({ label, items }: { label: string; items: ThreadMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusOnOpenRef = useRef<'first' | 'last'>('first');
  const menuId = useId();
  useMenuPopup(open, setOpen, wrapRef, menuRef, focusOnOpenRef);

  if (items.length === 0) return null;

  const openMenu = (focus: 'first' | 'last') => {
    focusOnOpenRef.current = focus;
    setOpen(true);
  };
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  return (
    <div
      ref={wrapRef}
      className="relative flex-none"
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null;
        if (open && next && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        onClick={() => (open ? close(false) : openMenu('first'))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            openMenu(e.key === 'ArrowUp' ? 'last' : 'first');
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            close(true);
          }
        }}
        className={`focus-ring grid h-10 w-10 place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink motion-reduce:transition-none ${
          open ? 'bg-white/[0.06] text-ink' : ''
        }`}
      >
        <Icon name="more-vertical" className="h-5 w-5" />
      </button>
      {open && (
        <MenuPopup
          id={menuId}
          label={label}
          items={items}
          menuRef={menuRef}
          onClose={close}
          className="absolute right-0 top-[calc(100%+6px)] w-[220px]"
        />
      )}
    </div>
  );
}

export default ThreadMenu;
