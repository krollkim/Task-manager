'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';

interface NavbarProps {
  userName?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onMenuClick?: () => void;
  onOpenPalette?: () => void;
  onSidebarToggle?: () => void;
  isSidebarOpen?: boolean;
  isMobile?: boolean;
}

export default function Navbar({
  userName,
  searchValue = '',
  onSearchChange,
  onMenuClick,
  onOpenPalette,
  onSidebarToggle,
  isSidebarOpen,
  isMobile,
}: NavbarProps) {
  const handleMenuClick = onMenuClick ?? onSidebarToggle;
  // Platform-specific shortcut label; decided after mount so server and client render the same HTML
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
  }, []);
  const initial = (userName?.trim().charAt(0) || 'U').toUpperCase();

  return (
    <nav className="pro-sidebar-gradient pro-rounded-lg pro-shadow h-16 flex items-center justify-between px-4 md:px-6">
      {/* Left Section - Menu & Title */}
      <div className="flex items-center space-x-4">
        <button
          onClick={handleMenuClick}
          className="focus-ring p-2 text-white hover:bg-white/10 transition-colors duration-200 rounded-lg md:hidden"
          aria-label="Toggle sidebar"
        >
          <Icon name="menu" className="w-5 h-5" />
        </button>

        <Link href="/dashboard" className="focus-ring rounded text-white font-semibold text-lg hover:text-white/80 transition-colors">
          Task Manager
        </Link>
      </div>

      {/* Center - Search (desktop) */}
      {onSearchChange && !isMobile && (
        <div className="flex-1 max-w-md mx-6">
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
            className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-white placeholder-white/60 text-sm focus:outline-none focus:border-white/60 focus:ring-1 focus:ring-white/60 focus:bg-white/10 transition-all"
          />
        </div>
      )}

      {/* Right Section */}
      <div className="flex items-center space-x-2">
        {onOpenPalette && (
          <button
            onClick={onOpenPalette}
            className="focus-ring p-2 text-white/60 hover:text-white hover:bg-white/10 transition-colors duration-200 rounded-lg text-xs font-medium hidden md:flex items-center gap-1"
            aria-label="Open command palette"
          >
            <kbd className="font-sans">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
          </button>
        )}

        <button type="button" className="focus-ring p-2 text-white hover:bg-white/10 transition-colors duration-200 rounded-lg" aria-label="Notifications">
          <Icon name="bell" className="w-5 h-5" />
        </button>

        <button type="button" className="focus-ring p-2 text-white hover:bg-white/10 transition-colors duration-200 rounded-full" aria-label={userName ? `User menu (${userName})` : 'User menu'} title={userName}>
          <div className="w-8 h-8 bg-gradient-to-br from-purple-400 to-pink-400 rounded-full flex items-center justify-center text-white text-sm font-bold">
            {initial}
          </div>
        </button>
      </div>
    </nav>
  );
}
