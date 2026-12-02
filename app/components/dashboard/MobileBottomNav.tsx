'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';

// The four most used pages; the rest are in the slide-in menu (top bar's menu button)
const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { href: '/charts', label: 'Charts', icon: 'chart' },
  { href: '/chat', label: 'Chat', icon: 'chat' },
  { href: '/meetings', label: 'Meetings', icon: 'meeting' },
];

/** Phone-only bottom navigation (hidden from 768px, where the sidebar takes over). */
const MobileBottomNav: React.FC = () => {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 px-2 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))] bg-[rgba(17,22,34,0.92)] backdrop-blur-[16px] border-t border-line"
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
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`focus-ring flex flex-col items-center gap-[3px] py-1.5 rounded-xl text-[11px] font-medium transition-colors ${
              active
                ? "text-ink before:content-[''] before:w-5 before:h-[3px] before:rounded-[3px] before:bg-grad before:-mt-1.5 before:mb-[3px]"
                : 'text-ink-faint hover:text-ink'
            }`}
          >
            {/* Spread only when active: an explicit stroke={undefined} would drop Icon's currentColor */}
            <Icon
              name={item.icon}
              className={`w-[22px] h-[22px] ${active ? 'text-tone-blue' : ''}`}
              {...(active ? { stroke: 'url(#tm-navgrad)' } : {})}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileBottomNav;
