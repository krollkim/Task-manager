'use client';

import React from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { BoardFilter } from '@/components/dashboard/FilterChips';
import { useT } from '@/i18n/LocaleContext';

type StatusFilter = Extract<BoardFilter, 'todo' | 'in-progress' | 'done'>;

interface StatCardsProps {
  counts: Record<StatusFilter, number>;
  /** All tasks on the board — each bar shows its status' share of this */
  total: number;
  activeFilter: BoardFilter;
  /** Clicking a stat filters the board to it; clicking the active one clears the filter */
  onToggle: (filter: StatusFilter) => void;
}

// Full class strings per tone (Tailwind JIT can't see interpolated names)
const STATS: {
  id: StatusFilter;
  icon: IconName;
  glow: string;
  tile: string;
  value: string;
  bar: string;
  pressed: string;
}[] = [
  {
    id: 'todo',
    icon: 'status-todo',
    glow: 'before:bg-tone-blue',
    tile: 'bg-tone-blue/[0.16] text-tone-blue',
    value: 'text-tone-blue',
    bar: 'bg-tone-blue',
    pressed: 'border-tone-blue/[0.55] ring-[3px] ring-tone-blue/[0.14]',
  },
  {
    id: 'in-progress',
    icon: 'status-progress',
    glow: 'before:bg-tone-yellow',
    tile: 'bg-tone-yellow/[0.16] text-tone-yellow',
    value: 'text-tone-yellow',
    bar: 'bg-tone-yellow',
    pressed: 'border-tone-yellow/[0.55] ring-[3px] ring-tone-yellow/[0.14]',
  },
  {
    id: 'done',
    icon: 'status-done',
    glow: 'before:bg-tone-green',
    tile: 'bg-tone-green/[0.16] text-tone-green',
    value: 'text-tone-green',
    bar: 'bg-tone-green',
    pressed: 'border-tone-green/[0.55] ring-[3px] ring-tone-green/[0.14]',
  },
];

/** To do / In progress / Completed summary. Each card is a filter toggle (aria-pressed). */
const StatCards: React.FC<StatCardsProps> = ({ counts, total, activeFilter, onToggle }) => {
  const t = useT();
  return (
    <section aria-label={t.dashboard.stats.label} className="grid grid-cols-3 gap-2 md:gap-3.5 mb-4 md:mb-[22px]">
      {STATS.map((stat) => {
        const count = counts[stat.id];
        const pressed = activeFilter === stat.id;
        const share = total > 0 ? (count / total) * 100 : 0;
        const label = t.common.status[stat.id];
        return (
          <button
            key={stat.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onToggle(stat.id)}
            title={pressed ? t.dashboard.stats.showAll : t.dashboard.stats.showOnly(label)}
            className={`focus-ring relative overflow-hidden text-start rounded-tm border bg-surface bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.015))] p-3 md:px-[18px] md:py-4 grid grid-cols-1 md:grid-cols-[auto_1fr] md:grid-rows-[auto_auto] md:gap-x-3.5 items-center transition-colors before:content-[''] before:absolute before:-end-[30px] before:-bottom-[50px] before:w-[120px] before:h-[120px] before:rounded-full before:opacity-[0.08] before:blur-[8px] before:pointer-events-none ${stat.glow} ${
              pressed ? stat.pressed : 'border-line hover:border-line-strong'
            }`}
          >
            <span
              aria-hidden="true"
              className={`grid place-items-center w-[30px] h-[30px] rounded-[9px] mb-2.5 md:mb-0 md:row-span-2 md:w-[42px] md:h-[42px] md:rounded-xl ${stat.tile}`}
            >
              <Icon name={stat.icon} className="w-[15px] h-[15px] md:w-[18px] md:h-[18px]" />
            </span>
            <span
              className={`font-display font-extrabold leading-none tabular-nums text-[22px] md:text-[26px] ${stat.value}`}
            >
              {count}
            </span>
            <span className="text-ink-muted text-xs md:text-[13px] mt-1">{label}</span>
            <span
              aria-hidden="true"
              className="col-span-full h-1 rounded bg-white/[0.06] mt-2.5 md:mt-3.5 overflow-hidden"
            >
              <span
                className={`block h-full rounded transition-[width] duration-[400ms] ease-out motion-reduce:transition-none ${stat.bar}`}
                style={{ width: `${share}%` }}
              />
            </span>
          </button>
        );
      })}
    </section>
  );
};

export default StatCards;
