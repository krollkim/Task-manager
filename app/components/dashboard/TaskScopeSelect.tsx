'use client';

import React, { useId } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { TeamView } from '@/types/social';
import { parseScopeKey, scopeKey, type TaskScope } from '@/components/dashboard/taskScope';
import { useT } from '@/i18n/LocaleContext';
import { teamName } from '@/i18n/teamName';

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
  const t = useT();
  const words = t.dashboard.scope;
  const id = useId();
  const isTeam = value.kind === 'team';
  return (
    <div
      className={`relative inline-flex h-10 min-w-0 items-center rounded-xl border bg-white/[0.04] transition-colors focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25 ${
        isTeam ? 'border-tone-lav/40' : 'border-line hover:border-line-strong'
      } ${className}`}
    >
      <label htmlFor={id} className="sr-only">
        {words.label}
      </label>
      <Icon
        name={isTeam ? 'users' : value.kind === 'personal' ? 'user' : 'tasks'}
        className={`pointer-events-none absolute start-3 h-4 w-4 ${isTeam ? 'text-tone-lav' : 'text-ink-muted'}`}
      />
      <select
        id={id}
        value={scopeKey(value)}
        onChange={(e) => onChange(parseScopeKey(e.target.value))}
        title={words.hint}
        className="h-full min-w-0 max-w-[14rem] cursor-pointer appearance-none truncate rounded-xl bg-transparent ps-9 pe-8 text-base font-medium text-ink outline-none md:text-sm [&_optgroup]:bg-surface [&_option]:bg-surface"
      >
        <option value="mine">{words.mine}</option>
        <option value="personal">{words.personal}</option>
        {teams.length > 0 && (
          <optgroup label={words.teams}>
            {teams.map((team) => (
              <option key={team.workspaceId} value={scopeKey({ kind: 'team', teamId: team.workspaceId })}>
                {teamName(team, t)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <Icon name="chevron-right" className="pointer-events-none absolute end-2.5 h-4 w-4 rotate-90 text-ink-faint" />
    </div>
  );
}
