'use client';

import React, { useId, useState } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useLocale, useT } from '@/i18n/LocaleContext';
import { formatNumber } from '@/utils/format';

interface ChartCardProps {
  title: string;
  icon: IconName;
  /** The period or moment the card describes: "Last 30 days", "Now" */
  caption: string;
  /** The amount, above the chart — a line without a scale shows the trend, not the amount */
  figure: React.ReactNode;
  /** The same values as a table; when given, a Chart / Table switch appears (only with data) */
  table?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Card frame of one chart: eyebrow title + caption, big number, the chart (or its table view). */
export default function ChartCard({ title, icon, caption, figure, table, children, className = '' }: ChartCardProps) {
  const ids = useId();
  const [showTable, setShowTable] = useState(false);
  const t = useT();

  return (
    <section
      aria-labelledby={`${ids}-title`}
      className={`min-w-0 rounded-tm-lg border border-line bg-surface p-4 md:p-5 ${className}`}
    >
      {/* On a narrow card the caption + switch wrap under the title instead of cutting it */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2">
        <h3
          id={`${ids}-title`}
          className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal"
        >
          <Icon name={icon} className="h-[15px] w-[15px] shrink-0" />
          {title}
        </h3>
        <div className="ms-auto flex shrink-0 items-center gap-2">
          <span className="text-xs text-ink-faint">{caption}</span>
          {table && (
            <button
              type="button"
              aria-pressed={showTable}
              onClick={() => setShowTable((value) => !value)}
              className="focus-ring touch-hit inline-flex h-7 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <Icon name={showTable ? 'chart' : 'menu'} className="h-3.5 w-3.5" />
              {showTable ? t.charts.chart : t.charts.table}
            </button>
          )}
        </div>
      </div>

      <div className="mb-4">{figure}</div>

      {table && showTable ? table : children}
    </section>
  );
}

/** Big number + its unit, the figure most cards lead with */
export function Figure({ value, unit, detail }: { value: React.ReactNode; unit: string; detail?: React.ReactNode }) {
  return (
    <div>
      <p className="flex items-baseline gap-2">
        <span className="font-display text-[28px] font-extrabold leading-none text-ink md:text-[32px]">{value}</span>
        <span className="text-sm text-ink-muted">{unit}</span>
      </p>
      {detail && <p className="mt-1.5 text-[13px] text-ink-muted">{detail}</p>}
    </div>
  );
}

/** A chart with nothing to draw: text only — no axis, no flat line at zero */
export function ChartEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-tm border border-dashed border-line-strong px-4 py-10 text-center text-sm text-ink-muted">
      {children}
    </p>
  );
}

/** Table view of a time series: one row per bucket, oldest first like the chart */
export function SeriesTable({
  caption,
  rowHeader,
  rows,
  columns,
}: {
  caption: string;
  rowHeader: string;
  rows: { label: string; values: number[] }[];
  columns: string[];
}) {
  const { locale } = useLocale();
  return (
    <div className="pro-scrollbar max-h-[212px] overflow-y-auto rounded-tm-sm border border-line">
      <table className="w-full text-start text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-surface-2 text-xs text-ink-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              {rowHeader}
            </th>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2 text-end font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-line">
              <th scope="row" className="px-3 py-1.5 font-normal text-ink-muted">
                {row.label}
              </th>
              {row.values.map((value, index) => (
                <td key={columns[index]} className="px-3 py-1.5 text-end text-ink tabular-nums">
                  {formatNumber(value, locale)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
