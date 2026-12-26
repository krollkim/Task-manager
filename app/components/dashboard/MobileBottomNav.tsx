'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useChatUnread } from '@/hooks/useChatUnread';
import { useT } from '@/i18n/LocaleContext';

// The four most used pages; the rest are in the slide-in menu (top bar's menu button)
const ITEMS: { href: string; key: 'dashboard' | 'charts' | 'chat' | 'meetings'; icon: IconName; unread?: boolean }[] = [
  { href: '/dashboard', key: 'dashboard', icon: 'dashboard' },
  { href: '/charts', key: 'charts', icon: 'chart' },
  { href: '/chat', key: 'chat', icon: 'chat', unread: true },
  { href: '/meetings', key: 'meetings', icon: 'meeting' },
];

/** Phone-only bottom navigation (hidden from 768px, where the sidebar takes over). */
const MobileBottomNav: React.FC = () => {
  const t = useT();
  const pathname = usePathname();
  // Conversations with unread messages (hidden while unknown / on failure)
  const unreadChats = useChatUnread();

  return (
    <nav
      aria-label={t.shell.nav.phoneLabel}
      // A fixed height (--bottom-nav-h + the safe area), shared with the screens that end above the nav. It
      // used to follow its content: 69.5px with an active item (its gradient bar adds a row), 66.5px on pages
      // that aren't in the nav. content-start keeps the items where they were, at the top.
      className="md:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 content-start h-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom,0px))] px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))] bg-[rgba(17,22,34,0.92)] backdrop-blur-[16px] border-t border-line"
    >
      {/* Gradient stroke for the active icon. userSpaceOnUse (24×24 icon box), so straight
          line segments — whose bounding box has no height or width — still get painted. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="tm-navgrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="24">
            <stop offset="0" stopColor="#6b80ff" />
            <stop offset="1" stopColor="#b26bf0" />
          </linearGradient>
        </defs>
      </svg>
      {ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const badge = item.unread && unreadChats ? unreadChats : 0;
        const label = t.shell.nav[item.key];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            aria-label={badge > 0 ? t.shell.nav.withUnread(label, badge) : undefined}
            className={`focus-ring flex flex-col items-center gap-[3px] py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
              active
                ? "text-ink before:content-[''] before:w-5 before:h-[3px] before:rounded-[3px] before:bg-grad before:-mt-1.5 before:mb-[3px]"
                : 'text-ink-faint hover:text-ink'
            }`}
          >
            {/* Spread only when active: an explicit stroke={undefined} would drop Icon's currentColor */}
            <span className="relative">
              <Icon
                name={item.icon}
                className={`w-[22px] h-[22px] ${active ? 'text-tone-blue' : ''}`}
                {...(active ? { stroke: 'url(#tm-navgrad)' } : {})}
              />
              {badge > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 start-[14px] min-w-[18px] h-[18px] px-1 rounded-full bg-tone-pink text-white text-xs font-bold leading-[18px] text-center tabular-nums shadow-[0_0_0_2px_rgb(17,22,34)]"
                >
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileBottomNav;
