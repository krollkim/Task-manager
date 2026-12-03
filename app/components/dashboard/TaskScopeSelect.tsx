'use client';

import React, { useId } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { TeamView } from '@/types/social';
import { parseScopeKey, scopeKey, teamDisplayName, type TaskScope } from '@/components/dashboard/taskScope';

interface TaskScopeSelectProps {
  value: TaskScope;
  onChange: (scope: TaskScope) => void;
  /** The signed-in user's teams (each user has at least their own) */
  teams: TeamView[];
  className?: string;
}

/**
 * Which tasks the dashboard shows: "My tasks" (personal + team tasks assigned to me — the default),
 * "Personal only", or every task of one team. A native select: it lists any number of teams, works with a
 * keyboard and screen readers as-is, and opens the system picker on phones.
 */
export default function TaskScopeSelect({ value, onChange, teams, className = '' }: TaskScopeSelectProps) {
  const id = useId();
  const isTeam = value.kind === 'team';
  return (
    <div
      className={`relative inline-flex h-10 min-w-0 items-center rounded-xl border bg-white/[0.04] transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25 ${
        isTeam ? 'border-tone-lav/40' : 'border-line hover:border-line-strong'
      } ${className}`}
    >
      <label htmlFor={id} className="sr-only">
        Show tasks from
      </label>
      <Icon
        name={isTeam ? 'users' : value.kind === 'personal' ? 'user' : 'tasks'}
        className={`pointer-events-none absolute left-3 h-4 w-4 ${isTeam ? 'text-tone-lav' : 'text-ink-muted'}`}
      />
      <select
        id={id}
        value={scopeKey(value)}
        onChange={(e) => onChange(parseScopeKey(e.target.value))}
        title="My tasks = your personal tasks and team tasks assigned to you"
        className="h-full min-w-0 max-w-[14rem] cursor-pointer appearance-none truncate rounded-xl bg-transparent pl-9 pr-8 text-base font-medium text-ink outline-none md:text-sm [&_optgroup]:bg-surface [&_option]:bg-surface"
      >
        <option value="mine">My tasks</option>
        <option value="personal">Personal only</option>
        {teams.length > 0 && (
          <optgroup label="Teams">
            {teams.map((team) => (
              <option key={team.workspaceId} value={scopeKey({ kind: 'team', teamId: team.workspaceId })}>
                {teamDisplayName(team)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <Icon name="chevron-right" className="pointer-events-none absolute right-2.5 h-4 w-4 rotate-90 text-ink-faint" />
    </div>
  );
}
