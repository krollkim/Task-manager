'use client';

import React, { useId } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import { usePlotWidth } from './usePlotWidth';
import { formatPercent } from './format';
import { useT } from '@/i18n/LocaleContext';

interface StatusBreakdownProps {
  todo: number;
  inProgress: number;
  done: number;
}

// Same meaning as the board: to do = blue, in progress = yellow, completed = green.
// Yellow and green sit close for protan vision, so every part is also named (icon + label + number).
// `status` = the key of its name in common.status
const PARTS: {
  id: keyof StatusBreakdownProps;
  status: 'todo' | 'in-progress' | 'done';
  icon: IconName;
  fill: string;
  text: string;
}[] = [
  { id: 'todo', status: 'todo', icon: 'status-todo', fill: 'fill-tone-blue', text: 'text-tone-blue' },
  { id: 'inProgress', status: 'in-progress', icon: 'status-progress', fill: 'fill-tone-yellow', text: 'text-tone-yellow' },
  { id: 'done', status: 'done', icon: 'status-done', fill: 'fill-tone-green', text: 'text-tone-green' },
];

const BAR_H = 10;
const GAP = 2;

/** Part-to-whole of all tasks by status: a thin segmented bar + a legend with counts and shares. */
export default function StatusBreakdown(counts: StatusBreakdownProps) {
  const ids = useId();
  const t = useT();
  // useId has colons; keep the url(#…) reference plain
  const clipId = `status-clip${ids.replace(/:/g, '')}`;
  const [ref, width] = usePlotWidth<HTMLDivElement>();
  const total = counts.todo + counts.inProgress + counts.done;
  const present = PARTS.filter((part) => counts[part.id] > 0);
  // A part at zero draws nothing; the 2px surface gaps separate the parts that are there
  const room = Math.max(0, width - GAP * (present.length - 1));
  const segments = present.reduce<(typeof PARTS[number] & { x: number; width: number })[]>((list, part) => {
    const previous = list[list.length - 1];
    const x = previous ? previous.x + previous.width + GAP : 0;
    return [...list, { ...part, x, width: (counts[part.id] / total) * room }];
  }, []);
  const summary = PARTS.map((part) => `${t.common.status[part.status]} ${counts[part.id]}`).join(', ');

  return (
    <div>
      <div ref={ref} style={{ height: BAR_H }}>
        {width > 0 && total > 0 && (
          <svg
            width="100%"
            height={BAR_H}
            viewBox={`0 0 ${width} ${BAR_H}`}
            preserveAspectRatio="none"
            role="img"
            aria-labelledby={`${ids}-title`}
            // The parts run from the start edge, like the legend under them (right to left in Hebrew)
            className="block rtl:-scale-x-100"
          >
            <title id={`${ids}-title`}>{t.charts.status.summary(summary)}</title>
            <defs>
              {/* Round outer ends only; the joints stay square */}
              <clipPath id={clipId}>
                <rect x={0} y={0} width={width} height={BAR_H} rx={BAR_H / 2} />
              </clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
              {segments.map((segment) => (
                <rect key={segment.id} x={segment.x} y={0} width={segment.width} height={BAR_H} className={segment.fill} />
              ))}
            </g>
          </svg>
        )}
      </div>

      <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {PARTS.map((part) => (
          <li key={part.id} className="flex items-center gap-2.5 sm:flex-col sm:items-start sm:gap-1">
            <span className="flex items-center gap-1.5 text-[13px] text-ink-muted">
              <Icon name={part.icon} className={`h-4 w-4 ${part.text}`} />
              {t.common.status[part.status]}
            </span>
            <span className="ms-auto flex items-baseline gap-1.5 sm:ms-0">
              <span className="text-lg font-semibold text-ink">{counts[part.id]}</span>
              <span className="text-xs text-ink-faint">{total > 0 ? formatPercent(counts[part.id] / total) : '—'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
