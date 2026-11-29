'use client';

import React from 'react';

/** Board filter shared by the stat cards and the filter chips. */
export type BoardFilter = 'all' | 'todo' | 'in-progress' | 'done' | 'today';

interface FilterChipsProps {
  value: BoardFilter;
  onChange: (filter: BoardFilter) => void;
  /** Number of tasks on the board before filtering (shown on "All") */
  totalCount: number;
}

// Static class strings so Tailwind's JIT sees every color
const CHIPS: { id: BoardFilter; label: string; dot?: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'To do', dot: 'bg-tone-blue' },
  { id: 'in-progress', label: 'In progress', dot: 'bg-tone-yellow' },
  { id: 'done', label: 'Completed', dot: 'bg-tone-green' },
  { id: 'today', label: 'Due today', dot: 'bg-tone-pink' },
];

/** All / To do / In progress / Completed / Due today. Scrolls sideways on phones. */
const FilterChips: React.FC<FilterChipsProps> = ({ value, onChange, totalCount }) => (
  <div
    role="group"
    aria-label="Filter tasks"
    className="flex gap-1.5 flex-nowrap overflow-x-auto scrollbar-hide -mx-4 px-4 py-0.5 md:mx-0 md:px-0 md:flex-wrap md:overflow-visible"
  >
    {CHIPS.map((chip) => {
      const pressed = value === chip.id;
      return (
        <button
          key={chip.id}
          type="button"
          aria-pressed={pressed}
          onClick={() => onChange(chip.id)}
          className={`focus-ring touch-hit flex-none whitespace-nowrap h-9 md:h-8 px-3 rounded-full border inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
            pressed
              ? 'text-ink bg-white/[0.08] border-line-strong'
              : 'text-ink-muted bg-white/[0.02] border-line hover:text-ink hover:border-line-strong'
          }`}
        >
          {chip.dot && (
            <span aria-hidden="true" className={`w-[7px] h-[7px] rounded-full ${chip.dot}`} />
          )}
          {chip.label}
          {chip.id === 'all' && (
            <span className="text-xs text-ink-faint tabular-nums">{totalCount}</span>
          )}
        </button>
      );
    })}
  </div>
);

export default FilterChips;
