'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { useChatUnread } from '@/hooks/useChatUnread';
import { useT } from '@/i18n/LocaleContext';
import type { ShellMessages } from '@/i18n/messages/en/shell';
import type { AvatarColor } from '@/types/user';

// AppShell passes the whole signed-in user (AuthContext), name already formatted for display
interface SidebarUser {
  id?: string;
  name?: string;
  email?: string;
  avatar?: string | null;
  avatarColor?: AvatarColor | null;
}

interface SidebarProps {
  /** Drawer only: closes the phone menu (also after following a link) */
  onClose?: () => void;
  onLogout?: () => void;
  /** Opens the task modal ("New task" button) */
  onNewTask?: () => void;
  /** Open (not done) tasks — badge on the Tasks item */
  openTaskCount?: number;
  currentUser?: SidebarUser;
  /**
   * rail   — tablet/desktop column: hidden on phones, icon-only below 1280px, full at ≥1280px.
   * drawer — phone slide-in menu: always full, with a close button.
   */
  variant?: 'rail' | 'drawer';
  className?: string;
}

type NavKey = 'dashboard' | 'charts' | 'meetings' | 'chat' | 'spaces' | 'mail';

// Every item is a page under app/(app)/. "Tasks" was the same board as Dashboard → merged into it
// (Stage 3); Spaces (your teams) is real since wave 2; Meetings and Mail stay visible as coming-soon pages.
// badge: Dashboard = open tasks (published by the dashboard), Chat = conversations with unread messages.
const NAV_ITEMS: { href: string; key: NavKey; icon: IconName; badge?: 'openTasks' | 'unread' }[] = [
  { href: '/dashboard', key: 'dashboard', icon: 'dashboard', badge: 'openTasks' },
  { href: '/charts', key: 'charts', icon: 'chart' },
  { href: '/meetings', key: 'meetings', icon: 'meeting' },
  { href: '/chat', key: 'chat', icon: 'chat', badge: 'unread' },
  { href: '/spaces', key: 'spaces', icon: 'spaces' },
  { href: '/mail', key: 'mail', icon: 'mail' },
];

/** The item's accessible name: its label, plus the count when it has a badge */
const itemName = (nav: ShellMessages['nav'], label: string, badge: 'openTasks' | 'unread' | undefined, count?: number) => {
  if (typeof count !== 'number' || count <= 0) return label;
  return badge === 'unread' ? nav.withUnread(label, count) : nav.withOpen(label, count);
};

export default function Sidebar({
  onClose,
  onLogout,
  onNewTask,
  openTaskCount,
  currentUser,
  variant = 'rail',
  className = '',
}: SidebarProps) {
  const t = useT();
  const pathname = usePathname();
  const unreadChats = useChatUnread();
  const isRail = variant === 'rail';
  // In the rail, text is hidden below xl (76px icon column); the drawer always shows it
  const showAtXl = isRail ? 'hidden xl:inline' : '';
  const showBlockAtXl = isRail ? 'hidden xl:block' : '';

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  // Drawer: a link to another page leaves the menu open until the new page is in — the shell closes it
  // on the route change, so focus can land on the new page (closing first would hand focus back to the
  // old page's menu button, which the navigation then removes). A link to the page you're on closes now.
  const closeIfCurrent = (href: string) => {
    if (!isRail && pathname === href) onClose?.();
  };

  const userName = currentUser?.name?.trim() || t.shell.userFallback;
  const profileHref = currentUser?.id ? `/u/${currentUser.id}` : null;
  const me = (
    <>
      <Avatar
        user={{
          id: currentUser?.id ?? '',
          name: userName,
          avatar: currentUser?.avatar,
          avatarColor: currentUser?.avatarColor,
        }}
        size={36}
      />
      <div className={`min-w-0 leading-tight ${showBlockAtXl}`}>
        <b dir="auto" className="block font-semibold text-ink truncate ltr:text-left rtl:text-right">
          {userName}
        </b>
        <span className="text-xs text-ink-faint">{t.shell.personalWorkspace}</span>
      </div>
    </>
  );
  const meClass = `flex items-center gap-2.5 min-w-0 ${isRail ? 'xl:flex-1' : 'flex-1'}`;

  return (
    <aside
      aria-label={t.shell.nav.label}
      className={`flex-col gap-1.5 pt-[22px] pb-[18px] border-e border-line backdrop-blur-[12px] ${
        isRail
          ? 'hidden md:flex sticky top-0 h-screen px-3 items-center bg-[rgba(15,20,31,0.55)] xl:px-3.5 xl:items-stretch'
          : 'flex h-full px-3.5 bg-[rgba(15,20,31,0.96)]'
      } ${className}`}
    >
      {/* Brand */}
      <div className={`flex items-center gap-2.5 pt-1 pb-[22px] ${isRail ? 'xl:px-2.5' : 'px-2.5'}`}>
        <Link
          href="/dashboard"
          aria-label={t.shell.home}
          title="Task Manager"
          className="focus-ring rounded-tm-sm flex items-center gap-2.5 font-display font-extrabold text-lg tracking-[-0.01em] text-ink"
        >
          <span
            aria-hidden="true"
            className="w-[34px] h-[34px] rounded-tm-sm bg-grad grid place-items-center flex-none shadow-[0_6px_18px_-6px_rgba(150,42,234,0.7)]"
          >
            <Icon name="tasks" className="w-[18px] h-[18px] text-white" />
          </span>
          <span className={`whitespace-nowrap ${showAtXl}`}>Task Manager</span>
        </Link>
        {!isRail && onClose && (
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="focus-ring ms-auto w-9 h-9 rounded-tm-sm grid place-items-center text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors"
            aria-label={t.shell.closeMenu}
          >
            <Icon name="x" className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className={`flex-1 min-h-0 overflow-y-auto scrollbar-hide ${isRail ? 'w-full' : ''}`}>
        {/* Letter spacing suits Latin capitals only: Hebrew has no case and is spaced as written */}
        <div
          className={`text-[11px] tracking-[0.08em] rtl:tracking-normal uppercase text-ink-faint px-3 pt-2.5 pb-1.5 ${showBlockAtXl}`}
        >
          {t.shell.nav.section}
        </div>
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const label = t.shell.nav[item.key];
            const active = isActive(item.href);
            const count =
              item.badge === 'openTasks' ? openTaskCount : item.badge === 'unread' ? unreadChats ?? undefined : undefined;
            const hasCount = typeof count === 'number' && count > 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => closeIfCurrent(item.href)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={itemName(t.shell.nav, label, item.badge, count)}
                  title={label}
                  className={`focus-ring relative w-full flex items-center gap-3 rounded-tm-sm font-medium text-start transition-colors ${
                    isRail ? 'justify-center p-[11px] xl:justify-start xl:px-3 xl:py-2.5' : 'px-3 py-2.5'
                  } ${
                    active
                      ? 'bg-grad-nav text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)]'
                      : 'text-ink-muted hover:bg-white/[0.04] hover:text-ink'
                  }`}
                >
                  <Icon name={item.icon} className="w-[18px] h-[18px]" />
                  <span className={showAtXl}>{label}</span>
                  {/* Icon-only rail (tablet): unread chats still show — as a dot on the icon */}
                  {hasCount && item.badge === 'unread' && isRail && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 end-2 h-2 w-2 rounded-full bg-tone-pink shadow-[0_0_0_2px_rgb(var(--c-bg))] xl:hidden"
                    />
                  )}
                  {hasCount && (
                    <span
                      aria-hidden="true"
                      className={`ms-auto text-xs px-2 py-px rounded-full tabular-nums text-ink ${
                        active ? 'bg-white/20' : 'bg-white/[0.08]'
                      } ${showAtXl}`}
                    >
                      {count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer: new task + signed-in user */}
      <div className={`mt-auto flex flex-col gap-3 ${isRail ? 'items-center xl:items-stretch' : ''}`}>
        {onNewTask && (
          <button
            type="button"
            onClick={() => {
              onNewTask();
              if (!isRail) onClose?.();
            }}
            aria-label={t.shell.newTask}
            title={t.shell.newTask}
            className={`focus-ring flex items-center justify-center gap-2 h-11 rounded-xl bg-grad text-white font-semibold shadow-[0_10px_24px_-10px_rgba(150,42,234,0.8)] hover:brightness-110 transition-[filter] ${
              isRail ? 'w-11 xl:w-auto' : ''
            }`}
          >
            <Icon name="plus" className="w-[18px] h-[18px]" strokeWidth={2.2} />
            <span className={showAtXl}>{t.shell.newTask}</span>
          </button>
        )}

        <div
          className={`flex items-center gap-2.5 rounded-xl ${
            isRail
              ? 'flex-col xl:flex-row xl:p-2.5 xl:bg-white/[0.03] xl:border xl:border-line'
              : 'p-2.5 bg-white/[0.03] border border-line'
          }`}
        >
          {/* Avatar + name → your profile page (in the icon rail: the avatar alone) */}
          {profileHref ? (
            <Link
              href={profileHref}
              onClick={() => closeIfCurrent(profileHref)}
              aria-label={t.shell.yourProfile(userName)}
              aria-current={pathname === profileHref ? 'page' : undefined}
              title={t.shell.viewYourProfile}
              className={`focus-ring rounded-tm-sm transition-opacity hover:opacity-85 motion-reduce:transition-none ${meClass}`}
            >
              {me}
            </Link>
          ) : (
            <div className={meClass}>{me}</div>
          )}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              aria-label={t.shell.logOut}
              title={t.shell.logOut}
              className={`focus-ring ${isRail ? 'xl:ms-auto' : 'ms-auto'} w-9 h-9 rounded-tm-sm grid place-items-center flex-none text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors`}
            >
              {/* The arrow points out of the box, toward the end edge */}
              <Icon name="logout" className="w-[18px] h-[18px] rtl:-scale-x-100" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
