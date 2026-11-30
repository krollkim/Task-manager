'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';

interface SidebarUser {
  name?: string;
  email?: string;
}

interface SidebarProps {
  activeItem?: string;
  onItemClick?: (item: string) => void;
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

const NAV_ITEMS: { id: string; label: string; icon: IconName }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'tasks', label: 'Tasks', icon: 'tasks' },
  { id: 'meet', label: 'Meetings', icon: 'meeting' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'spaces', label: 'Spaces', icon: 'spaces' },
  { id: 'mail', label: 'Mail', icon: 'mail' },
];

export default function Sidebar({
  activeItem,
  onItemClick,
  onClose,
  onLogout,
  onNewTask,
  openTaskCount,
  currentUser,
  variant = 'rail',
  className = '',
}: SidebarProps) {
  const pathname = usePathname();
  const isRail = variant === 'rail';
  // In the rail, text is hidden below xl (76px icon column); the drawer always shows it
  const showAtXl = isRail ? 'hidden xl:inline' : '';
  const showBlockAtXl = isRail ? 'hidden xl:block' : '';

  const isActive = (item: string) =>
    activeItem ? activeItem === item : pathname.includes(item);

  const handleItemClick = (id: string) => {
    onItemClick?.(id);
    if (!isRail) onClose?.();
  };

  const userName = currentUser?.name?.trim() || 'User';
  const initial = userName.charAt(0).toUpperCase();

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
            const active = isActive(item.id);
            const count = item.id === 'tasks' ? openTaskCount : undefined;
            const hasCount = typeof count === 'number' && count > 0;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleItemClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={hasCount ? `${item.label}, ${count} open` : item.label}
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
                </button>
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
          <div
            title={userName}
            className="w-9 h-9 rounded-full bg-grad-avatar grid place-items-center flex-none font-bold text-white"
            aria-hidden="true"
          >
            {initial}
          </div>
          <div className={`min-w-0 leading-tight ${showBlockAtXl}`}>
            <b className="block font-semibold text-ink truncate">{userName}</b>
            <span className="text-xs text-ink-faint">Personal workspace</span>
          </div>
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
