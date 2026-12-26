'use client';

import React, { useId } from 'react';
import type { Milestone } from '@/types/project';
import type { TeamMemberView } from '@/types/social';
import { Icon, type IconName } from '@/components/ui/Icon';
import TagFilter from '@/components/tasks/TagFilter';
import type { BoardTag } from '@/components/tasks/taskFilters';
import { ANY, NO_MILESTONE, UNASSIGNED, type BoardFilters, type StatusFilter } from '@/components/projects/board/boardModel';
import { Segmented } from '@/components/projects/board/BoardPieces';
import { FILTER_SELECT, FILTER_SELECT_WRAP, GHOST_BUTTON } from '@/components/projects/board/boardVisuals';
import { useT } from '@/i18n/LocaleContext';

const STATUS_FILTERS: readonly StatusFilter[] = ['all', 'open', 'done'];

/** A toolbar filter as a native select in a pill (any number of milestones / people, system picker on phones) */
function FilterSelect({
  label,
  icon,
  value,
  onChange,
  children,
}: {
  label: string;
  icon: IconName;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  const id = useId();
  const active = value !== ANY;
  return (
    <span className={`${FILTER_SELECT_WRAP} ${active ? 'border-line-strong bg-white/[0.08]' : 'border-line hover:border-line-strong'}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Icon name={icon} className={`pointer-events-none absolute start-3 h-3.5 w-3.5 ${active ? 'text-ink' : 'text-ink-muted'}`} />
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={FILTER_SELECT}>
        {children}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute end-3 h-3.5 w-3.5 text-ink-faint" />
    </span>
  );
}

interface BoardToolbarProps {
  filters: BoardFilters;
  onChange: (filters: BoardFilters) => void;
  /** In order */
  milestones: readonly Milestone[];
  members: readonly TeamMemberView[];
  myId: string | undefined;
  /** Tags used in the project (the tag filter's choices; none → no tag filter) */
  boardTags: readonly BoardTag[];
  filtering: boolean;
  onClear: () => void;
}

/**
 * The live board's filters, shared by every view: search (title, summary, tags), All / Open / Done (by stage
 * group), milestone, assignee (incl. Unassigned), tags — and "Clear filters" while any is on.
 */
export default function BoardToolbar({ filters, onChange, milestones, members, myId, boardTags, filtering, onClear }: BoardToolbarProps) {
  const t = useT();
  const words = t.projects.board.toolbar;
  const searchId = useId();
  const set = (patch: Partial<BoardFilters>) => onChange({ ...filters, ...patch });
  const statusOptions = STATUS_FILTERS.map((value) => ({ value, label: words.status[value] }));
  const people = [...members].sort((a, b) =>
    a.user.id === myId ? -1 : b.user.id === myId ? 1 : a.user.name.localeCompare(b.user.name, undefined, { sensitivity: 'base' })
  );

  return (
    <div role="search" aria-label={words.label} className="flex flex-wrap items-center gap-2">
      <span className="relative flex w-full items-center md:w-60">
        <label htmlFor={searchId} className="sr-only">
          {words.search}
        </label>
        <Icon name="search" className="pointer-events-none absolute start-3 h-4 w-4 text-ink-faint" />
        <input
          id={searchId}
          type="search"
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          placeholder={words.search}
          autoComplete="off"
          className="h-10 w-full rounded-full border border-line bg-white/[0.03] pe-3 ps-9 text-base text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-blue/60 focus:ring-2 focus:ring-tone-blue/25 md:h-9 md:text-sm"
        />
      </span>

      <Segmented label={words.show} options={statusOptions} value={filters.status} onChange={(status) => set({ status })} />

      {milestones.length > 0 && (
        <FilterSelect label={t.projects.milestone} icon="flag" value={filters.milestone} onChange={(milestone) => set({ milestone })}>
          <option value={ANY}>{t.projects.allMilestones}</option>
          <option value={NO_MILESTONE}>{t.projects.noMilestone}</option>
          {milestones.map((m) => (
            <option key={m._id} value={m._id}>
              {m.name}
            </option>
          ))}
        </FilterSelect>
      )}

      <FilterSelect label={t.projects.assignee} icon="user" value={filters.assignee} onChange={(assignee) => set({ assignee })}>
        <option value={ANY}>{words.anyone}</option>
        <option value={UNASSIGNED}>{t.projects.unassigned}</option>
        {people.map((m) => (
          <option key={m.user.id} value={m.user.id}>
            {m.user.id === myId ? t.projects.you(m.user.name) : m.user.name}
          </option>
        ))}
      </FilterSelect>

      {boardTags.length > 0 && <TagFilter tags={boardTags} value={filters.tags} onChange={(tags) => set({ tags })} />}

      {filtering && (
        <button
          type="button"
          onClick={() => {
            // The button goes away with the filters → focus to the search field first, not to <body>
            document.getElementById(searchId)?.focus();
            onClear();
          }}
          className={`${GHOST_BUTTON} h-9 border-transparent px-3 text-ink-muted hover:text-ink`}>
          <Icon name="x" className="h-4 w-4" />
          {t.projects.board.clearFilters}
        </button>
      )}
    </div>
  );
}
