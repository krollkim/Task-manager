'use client';

import React, { useId } from 'react';
import type { StatsPriority } from '@/lib/services/statsService';
import { usePlotWidth } from './usePlotWidth';

// Same meaning as the board. Urgent red and high rose are hard to tell apart even with full color
// vision, so the row label carries the identity — the color only repeats it.
const ROWS: { id: StatsPriority; label: string; fill: string }[] = [
  { id: 'urgent', label: 'Urgent', fill: 'fill-tone-red' },
  { id: 'high', label: 'High', fill: 'fill-tone-rose' },
  { id: 'medium', label: 'Medium', fill: 'fill-tone-yellow' },
  { id: 'low', label: 'Low', fill: 'fill-tone-blue' },
];

const ROW_H = 32;
const BAR_H = 10;

/** Horizontal bar with a 4px rounded data end, square at the start */
function barPath(width: number, y: number) {
  const r = Math.min(4, width, BAR_H / 2);
  return `M0,${y}H${width - r}A${r},${r} 0 0 1 ${width},${y + r}V${y + BAR_H - r}A${r},${r} 0 0 1 ${width - r},${y + BAR_H}H0Z`;
}

/** Open tasks per priority: one labelled row each, bars scaled to the largest row. */
export default function PriorityBars({ counts }: { counts: Record<StatsPriority, number> }) {
  const ids = useId();
  const [ref, width] = usePlotWidth<HTMLDivElement>();
  const largest = Math.max(...ROWS.map((row) => counts[row.id]));
  const summary = ROWS.map((row) => `${row.label} ${counts[row.id]}`).join(', ');

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3">
      {/* Name and count of each row, placed in the same grid rows as its bar */}
      {ROWS.map((row, index) => (
        <React.Fragment key={row.id}>
          <span className="text-[13px] text-ink-muted" style={{ gridRow: index + 1, gridColumn: 1, lineHeight: `${ROW_H}px` }}>
            {row.label}
          </span>
          <span
            className="text-right text-[15px] font-semibold text-ink tabular-nums"
            style={{ gridRow: index + 1, gridColumn: 3, lineHeight: `${ROW_H}px` }}
          >
            {counts[row.id]}
          </span>
        </React.Fragment>
      ))}

      <div ref={ref} style={{ gridRow: `1 / span ${ROWS.length}`, gridColumn: 2, height: ROW_H * ROWS.length }}>
        {width > 0 && largest > 0 && (
          <svg
            width="100%"
            height={ROW_H * ROWS.length}
            viewBox={`0 0 ${width} ${ROW_H * ROWS.length}`}
            preserveAspectRatio="none"
            role="img"
            aria-labelledby={`${ids}-title`}
            className="block"
          >
            <title id={`${ids}-title`}>{`Open tasks by priority: ${summary}`}</title>
            {ROWS.map((row, index) =>
              counts[row.id] > 0 ? (
                <path
                  key={row.id}
                  d={barPath((counts[row.id] / largest) * width, index * ROW_H + (ROW_H - BAR_H) / 2)}
                  className={row.fill}
                />
              ) : null
            )}
          </svg>
        )}
      </div>
    </div>
  );
}
