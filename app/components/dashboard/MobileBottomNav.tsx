'use client';

import React from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';

interface MobileBottomNavProps {
  activeItem: string;
  onItemClick: (item: string) => void;
}

const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeItem,
  onItemClick,
}) => {
  const items: { id: string; label: string; icon: IconName }[] = [
    { id: 'tasks', label: 'Tasks', icon: 'tasks' },
    { id: 'chat', label: 'Chat', icon: 'chat' },
    { id: 'spaces', label: 'Spaces', icon: 'spaces' },
    { id: 'meet', label: 'Meetings', icon: 'meeting' },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-white/10 flex justify-around z-40">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onItemClick(item.id)}
          aria-current={activeItem === item.id ? 'page' : undefined}
          className={`focus-ring flex-1 py-3 px-2 text-center transition-colors ${
            activeItem === item.id
              ? 'text-blue-400 bg-white/5'
              : 'text-white/60 hover:text-white'
          }`}
        >
          <div className="flex justify-center mb-1">
            <Icon name={item.icon} className="w-5 h-5" />
          </div>
          <div className="text-xs">{item.label}</div>
        </button>
      ))}
    </div>
  );
};

export default MobileBottomNav;
