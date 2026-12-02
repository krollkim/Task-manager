'use client';

import React from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { TaskStats } from '@/lib/services/statsService';
import { formatPercent, plural } from './format';

interface Tile {
  id: string;
  label: string;
  icon: IconName;
  value: string;
  /** Spoken instead of `value` when the value is a symbol ("—") */
  valueLabel?: string;
  detail: string;
  /** Full class strings per tone — the JIT can't see interpolated names */
  tile: string;
  glow: string;
}

function tilesFor(stats: TaskStats): Tile[] {
  const weeks = stats.weekly;
  const thisWeek = weeks[weeks.length - 1]?.completed ?? 0;
  const lastWeek = weeks[weeks.length - 2]?.completed ?? 0;
  const { onTime, late } = stats.timeliness;
  const withDue = onTime + late;
  const { current, includesToday, longest } = stats.streak;

  return [
    {
      id: 'week',
      label: 'Completed this week',
      icon: 'status-done',
      value: String(thisWeek),
      detail: `${lastWeek} last week`,
      tile: 'bg-tone-green/[0.16] text-tone-green',
      glow: 'before:bg-tone-green',
    },
    {
      id: 'rate',
      label: 'Completion rate',
      icon: 'trending-up',
      value: stats.totals.completionRate === null ? '—' : formatPercent(stats.totals.completionRate),
      valueLabel: stats.totals.completionRate === null ? 'No tasks' : undefined,
      detail: `${stats.totals.completed} of ${plural(stats.totals.all, 'task')}`,
      // Primary blue is too dark for a line icon on the dark tile: light icon on a stronger wash
      tile: 'bg-tone-primary/[0.35] text-ink',
      glow: 'before:bg-tone-primary',
    },
    {
      id: 'on-time',
      label: 'On time',
      icon: 'clock',
      value: withDue > 0 ? formatPercent(onTime / withDue) : '—',
      valueLabel: withDue > 0 ? undefined : 'No data yet',
      detail: withDue > 0 ? `${onTime} of ${withDue} done by the due date` : 'No completed tasks with a due date yet',
      tile: 'bg-tone-lav/[0.16] text-tone-lav',
      glow: 'before:bg-tone-lav',
    },
    {
      id: 'streak',
      label: 'Streak',
      icon: 'flame',
      value: plural(current, 'day'),
      detail:
        current === 0
          ? 'Complete a task to start one'
          : !includesToday
          ? 'Complete a task today to keep it'
          : longest > current
          ? `Best: ${plural(longest, 'day')}`
          : 'Your best so far',
      tile: 'bg-tone-rose/[0.16] text-tone-rose',
      glow: 'before:bg-tone-rose',
    },
  ];
}

/** Headline numbers above the charts, in the board's stat-card style (read-only, no filter). */
export default function StatTiles({ stats }: { stats: TaskStats }) {
  return (
    <ul aria-label="Highlights" className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3.5">
      {tilesFor(stats).map((tile) => (
        <li
          key={tile.id}
          className={`relative min-w-0 overflow-hidden rounded-tm border border-line bg-surface bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.015))] p-3 md:px-[18px] md:py-4 before:pointer-events-none before:absolute before:-bottom-[50px] before:-right-[30px] before:h-[120px] before:w-[120px] before:rounded-full before:opacity-[0.08] before:blur-[8px] before:content-[''] ${tile.glow}`}
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] md:h-9 md:w-9 md:rounded-[10px] ${tile.tile}`}
            >
              <Icon name={tile.icon} className="h-[15px] w-[15px] md:h-[17px] md:w-[17px]" />
            </span>
            <span className="min-w-0 text-xs text-ink-muted md:text-[13px]">{tile.label}</span>
          </div>
          <p className="mt-2.5 font-display text-[22px] font-extrabold leading-none text-ink md:mt-3 md:text-[26px]">
            {tile.valueLabel ? (
              <>
                <span aria-hidden="true">{tile.value}</span>
                <span className="sr-only">{tile.valueLabel}</span>
              </>
            ) : (
              tile.value
            )}
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">{tile.detail}</p>
        </li>
      ))}
    </ul>
  );
}
