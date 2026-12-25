'use client';

import React, { useId } from 'react';
import { PROJECT_COLOR_HEX } from '@/components/projects/projectVisuals';
import type { ProjectColor } from '@/types/project';

export interface DonutPart {
  id: string;
  label: string;
  count: number;
  color: ProjectColor;
}

const SIZE = 148;
const STROKE = 16;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;
/** Surface-coloured gap between parts, along the ring (px) */
const GAP = 3;

/**
 * Hand-drawn donut (Stage 3 decision 4 / Stage 4 decision 10 — no chart library): one arc per stage in its
 * color, clockwise from the top in the stages' order; the big number in the middle is HTML (SVG text would
 * scale with the drawing). Only called with tasks (total > 0) — no data draws nothing, never a 0% ring.
 * Every color is repeated by a named row next to it (the stage list).
 */
export default function ProgressDonut({ parts, center, caption, summary }: {
  parts: DonutPart[];
  /** "71%" */
  center: string;
  /** "done" under the number */
  caption: string;
  /** The whole chart in words (the SVG's accessible name) */
  summary: string;
}) {
  const ids = useId();
  const total = parts.reduce((sum, p) => sum + p.count, 0);
  const present = parts.filter((p) => p.count > 0);
  const gap = present.length > 1 ? GAP : 0;

  // Each arc starts where the previous one's share ended
  const arcs = present.reduce<Array<DonutPart & { drawn: number; offset: number; end: number }>>((list, part) => {
    const offset = list.length > 0 ? list[list.length - 1].end : 0;
    const length = (part.count / total) * C;
    return [...list, { ...part, drawn: Math.max(0.5, length - gap), offset, end: offset + length }];
  }, []);

  return (
    <div className="relative flex-none" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-labelledby={`${ids}-t`} className="block">
        <title id={`${ids}-t`}>{summary}</title>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={STROKE} />
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
          {arcs.map((arc) => (
            <circle
              key={arc.id}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={PROJECT_COLOR_HEX[arc.color]}
              strokeWidth={STROKE}
              strokeDasharray={`${arc.drawn} ${C - arc.drawn}`}
              strokeDashoffset={-arc.offset}
            />
          ))}
        </g>
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[30px] font-extrabold leading-none text-ink tabular-nums">{center}</span>
        <span className="mt-1 text-xs text-ink-muted">{caption}</span>
      </div>
    </div>
  );
}
