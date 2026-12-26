'use client';

import React, { useId } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ProjectLabel } from '@/hooks/useProjectLabels';
import { useT } from '@/i18n/LocaleContext';

/** 'all' | 'none' (tasks outside any project) | a project id */
export type ProjectFilter = string;

export const PROJECT_FILTER_ALL = 'all';
export const PROJECT_FILTER_NONE = 'none';

/** Does the task pass the project filter? */
export const matchesProjectFilter = (task: { projectId?: string | null }, filter: ProjectFilter) =>
  filter === PROJECT_FILTER_ALL ? true : filter === PROJECT_FILTER_NONE ? !task.projectId : task.projectId === filter;

/**
 * The team board's project picker (Stage 4), at the end of the filter chips: All projects / No project / each
 * project (archived ones say so). A native select — keyboard and screen readers get the platform's own list.
 */
export default function ProjectFilterSelect({
  value,
  onChange,
  projects,
}: {
  value: ProjectFilter;
  onChange: (value: ProjectFilter) => void;
  projects: readonly ProjectLabel[];
}) {
  const t = useT();
  const words = t.dashboard.projectFilter;
  const id = useId();
  const active = value !== PROJECT_FILTER_ALL;
  return (
    <div
      className={`relative flex-none inline-flex h-9 md:h-8 items-center rounded-full border transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25 ${
        active ? 'bg-white/[0.08] border-line-strong text-ink' : 'bg-white/[0.02] border-line text-ink-muted hover:border-line-strong'
      }`}
    >
      <label htmlFor={id} className="sr-only">
        {words.label}
      </label>
      <Icon name="folder" className="pointer-events-none absolute start-3 h-[15px] w-[15px]" />
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full max-w-[13rem] cursor-pointer appearance-none truncate rounded-full bg-transparent ps-8 pe-8 text-base font-medium outline-none md:text-sm [&_option]:bg-surface [&_option]:text-ink"
      >
        <option value={PROJECT_FILTER_ALL}>{words.all}</option>
        <option value={PROJECT_FILTER_NONE}>{words.none}</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.archived ? t.tasks.archived(project.name) : project.name}
          </option>
        ))}
      </select>
      <Icon name="chevron-down" className="pointer-events-none absolute end-2.5 h-4 w-4 text-ink-faint" />
    </div>
  );
}
