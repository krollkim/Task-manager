'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth/AuthContext';
import { useAppShell } from '@/components/layout/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { Icon, type IconName } from '@/components/ui/Icon';
import { formatDisplayName } from '@/utils/name';
import { useT } from '@/i18n/LocaleContext';

/** The menu's items in order (the separator and the header aren't items) */
const menuItems = (menu: HTMLElement | null) =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

const ITEM_CLASS =
  'focus-ring flex w-full items-center gap-2.5 h-10 px-3 rounded-tm-sm text-sm text-start text-ink-muted outline-none transition-colors hover:bg-white/[0.06] hover:text-ink focus:bg-white/[0.06] focus:text-ink motion-reduce:transition-none';

/**
 * The top bar's avatar → account menu (WAI-ARIA menu button): the signed-in user, View profile, Settings,
 * Log out. Opening moves focus to the first item (↑ on the button: the last); ↑ ↓ Home End move between
 * items; Escape closes and returns to the avatar; a click outside or Tab out closes. Same placement as the
 * notifications popover: phones span the sticky top bar, from 768px it hangs under the avatar (its end edge
 * lines up with the avatar's — the right in English, the left in Hebrew, so it opens into the page). The two
 * never stay open together — each closes on a pointer press or focus outside itself.
 */
export default function AccountMenu() {
  const { user } = useAuth();
  const { logout } = useAppShell();
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Which item gets focus once the menu has rendered
  const focusOnOpenRef = useRef<'first' | 'last'>('first');
  const menuId = useId();
  const nameId = useId();

  const name = formatDisplayName(user?.name) ?? t.shell.userFallback;
  const profileHref = user?.id ? `/u/${user.id}` : null;

  const openMenu = (focus: 'first' | 'last') => {
    focusOnOpenRef.current = focus;
    setOpen(true);
  };

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const list = menuItems(menuRef.current);
    (focusOnOpenRef.current === 'last' ? list[list.length - 1] : list[0])?.focus();

    const handlePointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const handleButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu(e.key === 'ArrowUp' ? 'last' : 'first');
    } else if (e.key === 'Escape' && open) {
      // Focus can be back on the avatar while the menu is open (Shift+Tab from an item)
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = menuItems(menuRef.current);
    const index = list.indexOf(document.activeElement as HTMLElement);
    const focusAt = (i: number) => list[(i + list.length) % list.length]?.focus();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusAt(index + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusAt(index < 0 ? -1 : index - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusAt(0);
        break;
      case 'End':
        e.preventDefault();
        focusAt(-1);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation(); // the phone drawer / palette listen for Escape on window too
        close(true);
        break;
      case ' ':
        // Space activates a menu item; links only react to Enter by themselves
        if (index >= 0 && list[index].tagName === 'A') {
          e.preventDefault();
          list[index].click();
        }
        break;
      default:
        break;
    }
  };

  const menuItem = (icon: IconName, label: string, iconClassName = '') => (
    <>
      <Icon name={icon} className={`h-[18px] w-[18px] flex-none ${iconClassName}`} />
      <span>{label}</span>
    </>
  );

  return (
    <div
      ref={wrapRef}
      className="md:relative"
      onBlur={(e) => {
        // Focus left the avatar + menu (Tab out) → close. null = focus went nowhere (e.g. a click on text)
        const next = e.relatedTarget as Node | null;
        if (open && next && !e.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close(false) : openMenu('first'))}
        onKeyDown={handleButtonKeyDown}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t.account.menu.label(name)}
        title={name}
        className={`focus-ring grid h-9 w-9 flex-none place-items-center rounded-full transition-shadow motion-reduce:transition-none ${
          open ? 'shadow-[0_0_0_2px_rgba(255,255,255,0.35)]' : 'hover:shadow-[0_0_0_2px_rgba(255,255,255,0.18)]'
        }`}
      >
        <Avatar
          user={user ? { id: user.id, name, avatar: user.avatar, avatarColor: user.avatarColor } : null}
          size={34}
        />
      </button>

      {open && (
        <div className="absolute z-40 start-4 end-4 top-[calc(100%+6px)] md:start-auto md:end-0 md:top-[calc(100%+8px)] md:w-[272px] rounded-tm border border-line-strong bg-surface-3 p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)] motion-safe:animate-[fadeIn_0.15s_ease-out]">
          <div className="flex items-center gap-3 px-2.5 pb-3 pt-2.5">
            <Avatar
              user={user ? { id: user.id, name, avatar: user.avatar, avatarColor: user.avatarColor } : null}
              size={40}
            />
            <div className="min-w-0 leading-tight">
              <p id={nameId} dir="auto" className="truncate font-semibold text-ink">
                {name}
              </p>
              {user?.email && (
                <p dir="ltr" className="mt-0.5 truncate text-xs text-ink-faint rtl:text-right">
                  {user.email}
                </p>
              )}
            </div>
          </div>

          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-labelledby={nameId}
            onKeyDown={handleMenuKeyDown}
            className="flex flex-col gap-0.5 border-t border-line pt-1.5"
          >
            {profileHref && (
              <Link href={profileHref} role="menuitem" tabIndex={-1} onClick={() => close(false)} className={ITEM_CLASS}>
                {menuItem('user', t.account.menu.viewProfile)}
              </Link>
            )}
            <Link href="/settings" role="menuitem" tabIndex={-1} onClick={() => close(false)} className={ITEM_CLASS}>
              {menuItem('settings', t.account.menu.settings)}
            </Link>
            <div role="separator" className="my-1 h-px bg-line" />
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close(false);
                logout();
              }}
              className={ITEM_CLASS}
            >
              {menuItem('logout', t.shell.logOut, 'rtl:-scale-x-100')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
