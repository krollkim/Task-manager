'use client';

import React from 'react';
import TagFilter from '@/components/tasks/TagFilter';
import type { BoardTag } from '@/components/tasks/taskFilters';

/** Board filter shared by the stat cards and the filter chips. */
export type BoardFilter = 'all' | 'todo' | 'in-progress' | 'done' | 'today';

interface FilterChipsProps {
  value: BoardFilter;
  onChange: (filter: BoardFilter) => void;
  /** Number of tasks on the board before filtering (shown on "All") */
  totalCount: number;
  /** Tags used on the board (wave 7) — none → no tag filter */
  tags?: readonly BoardTag[];
  /** Picked tags (tasks with any of them stay), applied together with the status chip and the search */
  selectedTags?: readonly string[];
  onTagsChange?: (tags: string[]) => void;
  /** More filters at the end of the row (the team board's project picker) */
  extra?: React.ReactNode;
}

// Static class strings so Tailwind's JIT sees every color
const CHIPS: { id: BoardFilter; label: string; dot?: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'To do', dot: 'bg-tone-blue' },
  { id: 'in-progress', label: 'In progress', dot: 'bg-tone-yellow' },
  { id: 'done', label: 'Completed', dot: 'bg-tone-green' },
  { id: 'today', label: 'Due today', dot: 'bg-tone-pink' },
];

/** All / To do / In progress / Completed / Due today, then Tags. Scrolls sideways on phones. */
const FilterChips: React.FC<FilterChipsProps> = ({
  value,
  onChange,
  totalCount,
  tags = [],
  selectedTags = [],
  onTagsChange,
  extra,
}) => (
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
    {onTagsChange && tags.length > 0 && (
      <>
        {/* A thin divider: the status chips pick one, the tag filter adds to them */}
        <span aria-hidden="true" className="mx-0.5 my-1.5 w-px flex-none self-stretch bg-line-strong" />
        <TagFilter tags={tags} value={selectedTags} onChange={onTagsChange} />
      </>
    )}
    {extra}
  </div>
);

export default FilterChips;
