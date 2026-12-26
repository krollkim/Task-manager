'use client';

import React, { useId, useState } from 'react';
import { usePlotWidth } from './usePlotWidth';
import { labelledIndexes, slotAt, slotCenter, stepForArrow } from './timeAxis';
import { countTicks, niceCeiling } from './format';
import { useLocale } from '@/i18n/LocaleContext';
import { timeRunsRightToLeft } from '@/i18n/locale';
import { formatNumber } from '@/utils/format';

export interface TimeSeries {
  id: string;
  /** The word after the number: "completed", "created" */
  label: string;
  values: number[];
  /** Static Tailwind classes — the JIT can't see names built at runtime */
  markClass: string; // bars: fill-…, lines: stroke-…
  dotClass: string; // fill-… (line end / hover dots)
  keyClass: string; // bg-… (tooltip key)
}

interface TimePlotProps {
  kind: 'bars' | 'lines';
  /** Number of buckets, oldest first (every series has this many values) */
  count: number;
  series: TimeSeries[];
  /** Tooltip / readout heading of a bucket: "Thu, Nov 27", "Week of Nov 24" */
  bucketTitle: (index: number) => string;
  /** Text under the axis for a labelled bucket */
  axisLabel: (index: number) => string;
  /** Label every n-th bucket, counted back from the newest */
  labelEvery: number;
  /** SVG <title> / <desc> */
  title: string;
  description: string;
  /** What one arrow-key step reads: a day or a week */
  unit: 'day' | 'week';
}

// The plot is a fixed height, so the y scale is in real pixels; the width is measured (usePlotWidth)
const PLOT_H = 168;
const TOP_PAD = 10;
const MAX_BAR = 24;

// 1px hairlines land on whole pixels; the baseline stays inside the box
const crisp = (y: number) => Math.min(PLOT_H - 0.5, Math.round(y) + 0.5);

/** Column with a 4px rounded data end, square at the baseline */
function columnPath(cx: number, width: number, top: number, base: number) {
  const x0 = cx - width / 2;
  const x1 = cx + width / 2;
  const r = Math.min(4, width / 2, base - top);
  return `M${x0},${base}V${top + r}A${r},${r} 0 0 1 ${x0 + r},${top}H${x1 - r}A${r},${r} 0 0 1 ${x1},${top + r}V${base}Z`;
}

/**
 * Time series plot: columns (one series) or lines (several), hand-drawn SVG. Axis numbers and
 * dates are HTML around the SVG. Hover, tap or focus + arrow keys show one bucket's values in a
 * tooltip (and a polite live region). Only rendered with data — callers show an empty state
 * instead, so there's never an axis without values.
 */
export default function TimePlot({
  kind,
  count,
  series,
  bucketTitle,
  axisLabel,
  labelEvery,
  title,
  description,
  unit,
}: TimePlotProps) {
  const ids = useId();
  const [plotRef, width] = usePlotWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  // Hebrew: oldest at the right, newest at the left — marks, labels, hit test and arrow keys all follow
  const { t, locale } = useLocale();
  const rtl = timeRunsRightToLeft(locale);
  const num = (value: number) => formatNumber(value, locale);

  const max = Math.max(0, ...series.flatMap((s) => s.values));
  const top = niceCeiling(max);
  const ticks = countTicks(top);
  const yOf = (value: number) => PLOT_H - (value / top) * (PLOT_H - TOP_PAD);
  const xOf = (index: number) => slotCenter(index, count, rtl) * width;
  const barWidth = Math.max(2, Math.min(MAX_BAR, (width / count) * 0.62));

  const readout =
    active === null
      ? ''
      : `${bucketTitle(active)}: ${series.map((s) => `${num(s.values[active])} ${s.label}`).join(', ')}`;

  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) setActive(slotAt((event.clientX - box.left) / box.width, count, rtl));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = stepForArrow(event.key, rtl);
    if (step !== 0) {
      event.preventDefault();
      setActive((current) => Math.min(count - 1, Math.max(0, (current ?? count - 1) + step)));
    } else if (event.key === 'Home' || event.key === 'End') {
      // Home = the oldest bucket, End = the newest, whichever side they're drawn on
      event.preventDefault();
      setActive(event.key === 'Home' ? 0 : count - 1);
    } else if (event.key === 'Escape') {
      setActive(null);
    }
  };

  const activePct = active === null ? 0 : slotCenter(active, count, rtl) * 100;

  return (
    <div>
      <div className="flex">
        {/* Y axis numbers (HTML: SVG text would stretch with the plot) */}
        <div aria-hidden="true" className="relative w-8 shrink-0" style={{ height: PLOT_H }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute end-2 -translate-y-1/2 text-xs leading-none text-ink-faint tabular-nums"
              style={{ top: yOf(tick) }}
            >
              {num(tick)}
            </span>
          ))}
        </div>

        <div ref={plotRef} className="relative min-w-0 flex-1" style={{ height: PLOT_H }}>
          {width > 0 && (
            <svg
              width="100%"
              height={PLOT_H}
              viewBox={`0 0 ${width} ${PLOT_H}`}
              preserveAspectRatio="none"
              role="img"
              aria-labelledby={`${ids}-title`}
              aria-describedby={`${ids}-desc`}
              className="block overflow-visible"
            >
              <title id={`${ids}-title`}>{title}</title>
              <desc id={`${ids}-desc`}>{description}</desc>

              {ticks.map((tick) => (
                <line
                  key={tick}
                  x1={0}
                  x2={width}
                  y1={crisp(yOf(tick))}
                  y2={crisp(yOf(tick))}
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                  className={tick === 0 ? 'stroke-line-strong' : 'stroke-line'}
                />
              ))}

              {kind === 'bars' &&
                series[0]?.values.map((value, index) =>
                  value > 0 ? (
                    <path
                      key={index}
                      d={columnPath(xOf(index), barWidth, yOf(value), PLOT_H)}
                      className={`${series[0].markClass} motion-safe:transition-opacity ${
                        active !== null && active !== index ? 'opacity-40' : ''
                      }`}
                    />
                  ) : null
                )}

              {kind === 'lines' && (
                <>
                  {active !== null && (
                    <line
                      x1={Math.round(xOf(active)) + 0.5}
                      x2={Math.round(xOf(active)) + 0.5}
                      y1={TOP_PAD}
                      y2={PLOT_H}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                      className="stroke-line-strong"
                    />
                  )}
                  {series.map((s) => (
                    <polyline
                      key={s.id}
                      points={s.values.map((value, index) => `${xOf(index)},${yOf(value)}`).join(' ')}
                      fill="none"
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      className={s.markClass}
                    />
                  ))}
                  {/* Newest point (or the hovered one) of each line: 8px dot with a 2px surface ring */}
                  {series.map((s) => {
                    const index = active ?? count - 1;
                    return (
                      <circle
                        key={s.id}
                        cx={xOf(index)}
                        cy={yOf(s.values[index])}
                        r={5}
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                        className={`${s.dotClass} stroke-surface`}
                      />
                    );
                  })}
                </>
              )}
            </svg>
          )}

          {/* Hit layer: the whole plot is the target, so the reader aims at a date, not at a 2px mark */}
          <div
            tabIndex={0}
            role="group"
            aria-label={t.charts.plotHint(title, unit)}
            aria-describedby={`${ids}-readout`}
            className="focus-ring absolute inset-0 rounded-tm-sm"
            style={{ touchAction: 'pan-y' }}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={(event) => {
              // Touch lifts the finger right after the tap — keep that tooltip until focus moves away
              if (event.pointerType === 'mouse') setActive(null);
            }}
            onFocus={() => setActive((current) => current ?? count - 1)}
            onBlur={() => setActive(null)}
            onKeyDown={onKeyDown}
          />

          {active !== null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-10 whitespace-nowrap rounded-tm-sm border border-line-strong bg-surface-3 px-2.5 py-2 text-xs shadow-card"
              // Shift by its own width × the position: flush left at the left edge, flush right at
              // the right edge, centered in between — never spills out of the card. Physical on purpose:
              // activePct is already measured from the left in both directions (slotCenter)
              style={{ left: `${activePct}%`, top: -8, transform: `translate(-${activePct}%, -100%)` }}
            >
              <p className="mb-1 text-ink-muted">{bucketTitle(active)}</p>
              {series.map((s) => (
                <p key={s.id} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={kind === 'lines' ? `h-0.5 w-3 rounded-full ${s.keyClass}` : `h-2.5 w-2.5 rounded-[3px] ${s.keyClass}`}
                  />
                  <strong className="font-semibold text-ink tabular-nums">{num(s.values[active])}</strong>
                  <span className="text-ink-muted">{s.label}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Dates under the plot, at the same slot centers as the marks (past the y axis, on the start side) */}
      <div aria-hidden="true" className="relative ms-8 mt-2 h-4">
        {labelledIndexes(count, labelEvery).map((index) => {
          const pct = slotCenter(index, count, rtl) * 100;
          return (
            <span
              key={index}
              className="absolute top-0 whitespace-nowrap text-xs leading-none text-ink-faint"
              style={{ left: `${pct}%`, transform: `translateX(-${pct}%)` }}
            >
              {axisLabel(index)}
            </span>
          );
        })}
      </div>

      <p id={`${ids}-readout`} className="sr-only" aria-live="polite">
        {readout}
      </p>
    </div>
  );
}
