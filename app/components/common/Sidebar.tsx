'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { useChatUnread } from '@/hooks/useChatUnread';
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

// Every item is a page under app/(app)/. "Tasks" was the same board as Dashboard → merged into it
// (Stage 3); Spaces (your teams) is real since wave 2; Meetings and Mail stay visible as coming-soon pages.
// badge: Dashboard = open tasks (published by the dashboard), Chat = conversations with unread messages.
const NAV_ITEMS: { href: string; label: string; icon: IconName; badge?: 'openTasks' | 'unread' }[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard', badge: 'openTasks' },
  { href: '/charts', label: 'Charts', icon: 'chart' },
  { href: '/meetings', label: 'Meetings', icon: 'meeting' },
  { href: '/chat', label: 'Chat', icon: 'chat', badge: 'unread' },
  { href: '/spaces', label: 'Spaces', icon: 'spaces' },
  { href: '/mail', label: 'Mail', icon: 'mail' },
];

export default function Sidebar({
  onClose,
  onLogout,
  onNewTask,
  openTaskCount,
  currentUser,
  variant = 'rail',
  className = '',
}: SidebarProps) {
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

  const userName = currentUser?.name?.trim() || 'User';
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
        <b dir="auto" className="block font-semibold text-ink truncate">
          {userName}
        </b>
        <span className="text-xs text-ink-faint">Personal workspace</span>
      </div>
    </>
  );
  const meClass = `flex items-center gap-2.5 min-w-0 ${isRail ? 'xl:flex-1' : 'flex-1'}`;

  return (
    <aside
      aria-label="Main navigation"
      className={`flex-col gap-1.5 pt-[22px] pb-[18px] border-r border-line backdrop-blur-[12px] ${
        isRail
          ? 'hidden md:flex sticky top-0 h-screen px-3 items-center bg-[rgba(15,20,31,0.55)] xl:px-3.5 xl:items-stretch'
          : 'flex h-full px-3.5 bg-[rgba(15,20,31,0.96)]'
      } ${className}`}
    >
      {/* Brand */}
      <div className={`flex items-center gap-2.5 pt-1 pb-[22px] ${isRail ? 'xl:px-2.5' : 'px-2.5'}`}>
        <Link
          href="/dashboard"
          aria-label="Task Manager home"
          title="Task Manager"
          className="focus-ring rounded-tm-sm flex items-center gap-2.5 font-display font-extrabold text-lg tracking-[-0.01em] text-ink"
        >
          <span
            aria-hidden="true"
            className="w-[34px] h-[34px] rounded-tm-sm bg-grad grid place-items-center flex-none shadow-[0_6px_18px_-6px_rgba(150,42,234,0.7)]"
          >
            <Icon name="tasks" className="w-[18px] h-[18px] text-white" />
          </span>
          <span className={showAtXl}>Task Manager</span>
        </Link>
        {!isRail && onClose && (
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="focus-ring ml-auto w-9 h-9 rounded-tm-sm grid place-items-center text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors"
            aria-label="Close menu"
          >
            <Icon name="x" className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className={`flex-1 min-h-0 overflow-y-auto scrollbar-hide ${isRail ? 'w-full' : ''}`}>
        <div className={`text-[11px] tracking-[0.08em] uppercase text-ink-faint px-3 pt-2.5 pb-1.5 ${showBlockAtXl}`}>
          Workspace
        </div>
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            const count =
              item.badge === 'openTasks' ? openTaskCount : item.badge === 'unread' ? unreadChats ?? undefined : undefined;
            const hasCount = typeof count === 'number' && count > 0;
            const countLabel = item.badge === 'unread' ? 'unread' : 'open';
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => closeIfCurrent(item.href)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={hasCount ? `${item.label}, ${count} ${countLabel}` : item.label}
                  title={item.label}
                  className={`focus-ring relative w-full flex items-center gap-3 rounded-tm-sm font-medium text-left transition-colors ${
                    isRail ? 'justify-center p-[11px] xl:justify-start xl:px-3 xl:py-2.5' : 'px-3 py-2.5'
                  } ${
                    active
                      ? 'bg-grad-nav text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)]'
                      : 'text-ink-muted hover:bg-white/[0.04] hover:text-ink'
                  }`}
                >
                  <Icon name={item.icon} className="w-[18px] h-[18px]" />
                  <span className={showAtXl}>{item.label}</span>
                  {/* Icon-only rail (tablet): unread chats still show — as a dot on the icon */}
                  {hasCount && item.badge === 'unread' && isRail && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 h-2 w-2 rounded-full bg-tone-pink shadow-[0_0_0_2px_rgb(var(--c-bg))] xl:hidden"
                    />
                  )}
                  {hasCount && (
                    <span
                      aria-hidden="true"
                      className={`ml-auto text-xs px-2 py-px rounded-full tabular-nums text-ink ${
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
            aria-label="New task"
            title="New task"
            className={`focus-ring flex items-center justify-center gap-2 h-11 rounded-xl bg-grad text-white font-semibold shadow-[0_10px_24px_-10px_rgba(150,42,234,0.8)] hover:brightness-110 transition-[filter] ${
              isRail ? 'w-11 xl:w-auto' : ''
            }`}
          >
            <Icon name="plus" className="w-[18px] h-[18px]" strokeWidth={2.2} />
            <span className={showAtXl}>New task</span>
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
              aria-label={`${userName}, view your profile`}
              aria-current={pathname === profileHref ? 'page' : undefined}
              title="View your profile"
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
              aria-label="Log out"
              title="Log out"
              className={`focus-ring ${isRail ? 'xl:ml-auto' : 'ml-auto'} w-9 h-9 rounded-tm-sm grid place-items-center flex-none text-ink-muted hover:bg-white/[0.06] hover:text-ink transition-colors`}
            >
              <Icon name="logout" className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
