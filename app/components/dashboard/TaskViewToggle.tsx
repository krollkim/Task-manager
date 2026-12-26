'use client';

import React from 'react';
import { ViewMode, ListDensity } from '@/hooks/useViewPreference';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

interface TaskViewToggleProps {
  viewMode: ViewMode;
  onViewChange: (mode: ViewMode) => void;
  listDensity: ListDensity;
  onDensityChange: (density: ListDensity) => void;
  /** Phones always use the compact list, so the density control is hidden there */
  isMobile?: boolean;
}

const SEG = 'inline-flex p-1 rounded-xl bg-white/[0.04] border border-line gap-0.5';
const segButton = (pressed: boolean) =>
  `focus-ring touch-hit h-8 px-3 rounded-[9px] inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
    pressed
      ? 'bg-tone-primary text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]'
      : 'text-ink-muted hover:text-ink'
  }`;

const VIEWS: { id: ViewMode; icon: IconName }[] = [
  { id: 'cards', icon: 'dashboard' },
  { id: 'list', icon: 'menu' },
  { id: 'board', icon: 'columns' },
];

const DENSITIES: { id: ListDensity; title: 'comfortableTitle' | 'compactTitle' }[] = [
  { id: 'comfortable', title: 'comfortableTitle' },
  { id: 'compact', title: 'compactTitle' },
];

/** Cards / List / Board segmented control, plus row density while the list is shown. */
const TaskViewToggle: React.FC<TaskViewToggleProps> = ({
  viewMode,
  onViewChange,
  listDensity,
  onDensityChange,
  isMobile = false,
}) => {
  const t = useT();
  const words = t.dashboard.view;
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className={SEG} role="group" aria-label={words.label}>
        {VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            onClick={() => onViewChange(view.id)}
            aria-pressed={viewMode === view.id}
            className={segButton(viewMode === view.id)}
          >
            <Icon name={view.icon} className="w-4 h-4" />
            {words[view.id]}
          </button>
        ))}
      </div>
  
      {viewMode === 'list' && !isMobile && (
        <div className={SEG} role="group" aria-label={words.density}>
          {DENSITIES.map((density) => (
            <button
              key={density.id}
              type="button"
              onClick={() => onDensityChange(density.id)}
              aria-pressed={listDensity === density.id}
              title={words[density.title]}
              className={segButton(listDensity === density.id)}
            >
              {words[density.id]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default TaskViewToggle;
