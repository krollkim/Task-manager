'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import PageContainer from '@/components/layout/PageContainer';
import PageHeader from '@/components/dashboard/PageHeader';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock, SkeletonLine } from '@/components/ui/Skeleton';
import type { StatsBucket, TaskStats } from '@/lib/services/statsService';
import { useStats } from './useStats';
import StatTiles from './StatTiles';
import ChartCard, { ChartEmpty, Figure, SeriesTable } from './ChartCard';
import TimePlot, { type TimeSeries } from './TimePlot';
import StatusBreakdown from './StatusBreakdown';
import PriorityBars from './PriorityBars';
import { longDay, shortDay, weekdayShort } from './format';
import { useLocale } from '@/i18n/LocaleContext';
import type { Locale } from '@/i18n/locale';
import type { Messages } from '@/i18n/messages';
import type { ChartRangeId } from '@/i18n/messages/en/charts';
import { formatNumber } from '@/utils/format';

type RangeId = ChartRangeId;

/** The range switch, in order (labels: t.charts.ranges) */
const RANGES: RangeId[] = ['7d', '30d', '12w'];

const SEG = 'inline-flex gap-0.5 rounded-xl border border-line bg-white/[0.04] p-1';
const segButton = (pressed: boolean) =>
  `focus-ring touch-hit h-8 px-3 rounded-[9px] inline-flex items-center text-sm font-medium transition-colors ${
    pressed ? 'bg-tone-primary text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]' : 'text-ink-muted hover:text-ink'
  }`;
const PRIMARY_BTN =
  'focus-ring inline-flex items-center gap-2 h-9 px-4 rounded-tm-sm bg-grad text-white text-sm font-semibold hover:brightness-110 transition-[filter]';

// Series colors keep the board's meaning: a new task is "to do" (blue), completed is green
const COMPLETED: Pick<TimeSeries, 'markClass' | 'dotClass' | 'keyClass'> = {
  markClass: 'fill-tone-green',
  dotClass: 'fill-tone-green',
  keyClass: 'bg-tone-green',
};

interface RangeView {
  buckets: StatsBucket[];
  unit: 'day' | 'week';
  labelEvery: number;
  axisLabel: (index: number) => string;
  /** Heading of a bucket in the tooltip and the table: "Thu, Nov 27", "Week of Nov 23" */
  bucketTitle: (index: number) => string;
  /** The bucket inside a sentence: "today", "on Thu, Nov 27", "this week", "in the week of Nov 23" */
  bucketPhrase: (index: number) => string;
}

/**
 * The buckets and labels of a range: the last 7 / 30 days, or the last 12 weeks (starting on the language's
 * first day of the week — the server builds them from the weekStart it was sent)
 */
function rangeView(stats: TaskStats, range: RangeId, t: Messages, locale: Locale): RangeView {
  const text = t.charts.bucket;
  if (range === '12w') {
    const buckets = stats.weekly;
    const last = buckets.length - 1;
    const from = (i: number) => shortDay(buckets[i].start, locale);
    return {
      buckets,
      unit: 'week',
      labelEvery: 3,
      axisLabel: (i) => (i === last ? text.thisWeek : from(i)),
      bucketTitle: (i) => (i === last ? text.thisWeekFrom(from(i)) : text.weekOf(from(i))),
      bucketPhrase: (i) => (i === last ? text.thisWeekPhrase : text.inWeekOf(from(i))),
    };
  }
  const buckets = stats.daily.slice(range === '7d' ? -7 : -30);
  const last = buckets.length - 1;
  return {
    buckets,
    unit: 'day',
    labelEvery: range === '7d' ? 1 : 7,
    axisLabel: (i) =>
      i === last
        ? text.today
        : range === '7d'
          ? weekdayShort(buckets[i].start, locale)
          : shortDay(buckets[i].start, locale),
    bucketTitle: (i) => (i === last ? text.todayWith(shortDay(buckets[i].start, locale)) : longDay(buckets[i].start, locale)),
    bucketPhrase: (i) => (i === last ? text.todayPhrase : text.onDay(longDay(buckets[i].start, locale))),
  };
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** 1.25 → "1.3", 2 → "2" */
const oneDecimal = (value: number, locale: Locale) => formatNumber(Math.round(value * 10) / 10, locale);

function LegendFigure({ keyClass, value, label }: { keyClass: string; value: string; label: string }) {
  return (
    <p className="flex items-center gap-2">
      <span aria-hidden="true" className={`h-0.5 w-4 rounded-full ${keyClass}`} />
      <span className="font-display text-[28px] font-extrabold leading-none text-ink md:text-[32px]">{value}</span>
      <span className="text-sm text-ink-muted">{label}</span>
    </p>
  );
}

function SectionHeading({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-display text-lg font-bold text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** The page's frame while the stats load: the tiles, "Over time" (heading + range switch, two charts) and
 *  "Right now" (two cards). Heights measured on the loaded page (390 / 820 / 1100 / 1440): tiles ~119 / 146 /
 *  146 / 130, the charts 350, the "Right now" cards ~250 on phones and 274 from 768 — nothing jumps when the
 *  numbers arrive. */
function ChartsSkeleton({ label }: { label: string }) {
  const card = 'rounded-tm-lg border border-line !bg-surface';
  return (
    <Skeleton label={label}>
      <div className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBlock key={i} className="h-[119px] rounded-tm border border-line !bg-surface md:h-[146px] xl:h-[130px]" />
        ))}
      </div>
      <div className="mb-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          {/* Narrow enough that title + switch share one row on a 390px phone, like the loaded heading */}
          <SkeletonLine lineClassName="h-7" className="h-5 w-24 rounded-lg" />
          <SkeletonBlock className="h-[42px] w-[245px] rounded-xl" />
        </div>
        <div className="grid gap-3.5 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <SkeletonBlock key={i} className={`h-[350px] ${card}`} />
          ))}
        </div>
      </div>
      <SkeletonLine lineClassName="mb-3 h-7" className="h-5 w-24 rounded-lg" />
      <div className="grid gap-3.5 md:grid-cols-2">
        {[0, 1].map((i) => (
          <SkeletonBlock key={i} className={`h-[250px] md:h-[274px] ${card}`} />
        ))}
      </div>
    </Skeleton>
  );
}

function NoTasksYet({ t }: { t: Messages }) {
  return (
    <div className="rounded-tm-lg border border-dashed border-line-strong px-4 py-12 text-center">
      <span
        aria-hidden="true"
        className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-tone-green/[0.16] text-tone-green"
      >
        <Icon name="chart" className="h-5 w-5" />
      </span>
      <p className="mb-1 text-[15px] font-semibold text-ink">{t.charts.empty.title}</p>
      <p className="text-sm text-ink-muted">{t.charts.empty.body}</p>
      <Link href="/dashboard" className={`mt-4 ${PRIMARY_BTN}`}>
        <Icon name="tasks" className="h-4 w-4" />
        {t.charts.empty.goToTasks}
      </Link>
    </div>
  );
}

function StatsContent({ stats, range, onRangeChange }: { stats: TaskStats; range: RangeId; onRangeChange: (range: RangeId) => void }) {
  const { t, locale } = useLocale();
  const caption = t.charts.ranges.caption[range];
  const period = t.charts.ranges.period[range];
  const view = rangeView(stats, range, t, locale);
  const num = (value: number) => formatNumber(value, locale);
  const completed = view.buckets.map((b) => b.completed);
  const created = view.buckets.map((b) => b.created);
  const totalCompleted = sum(completed);
  const totalCreated = sum(created);
  const most = Math.max(...completed);
  // Latest bucket among ties: "best" is the most recent time it happened
  const bestIndex = completed.lastIndexOf(most);
  const difference = totalCreated - totalCompleted;
  const { overdue, dueToday } = stats;
  const undated = stats.totals.undatedCompleted;
  const rows = view.buckets.map((_, i) => view.bucketTitle(i));

  return (
    <>
      <StatTiles stats={stats} />

      <section aria-labelledby="charts-trends" className="mb-7">
        <SectionHeading
          action={
            <div className={SEG} role="group" aria-label={t.charts.ranges.label}>
              {RANGES.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={range === id}
                  onClick={() => onRangeChange(id)}
                  className={segButton(range === id)}
                >
                  {t.charts.ranges.button[id]}
                </button>
              ))}
            </div>
          }
        >
          <span id="charts-trends">{t.charts.overTime}</span>
        </SectionHeading>

        <div className="grid gap-3.5 lg:grid-cols-2">
          <ChartCard
            title={t.charts.completed.title}
            icon="status-done"
            caption={caption}
            figure={
              <Figure
                value={num(totalCompleted)}
                unit={t.charts.completed.unit(totalCompleted)}
                detail={
                  totalCompleted > 0
                    ? t.charts.completed.average(
                        oneDecimal(totalCompleted / view.buckets.length, locale),
                        view.unit,
                        most,
                        view.bucketPhrase(bestIndex)
                      )
                    : undefined
                }
              />
            }
            table={
              totalCompleted > 0 ? (
                <SeriesTable
                  caption={t.charts.completed.chartTitle(view.unit, period)}
                  rowHeader={t.charts.rowHeader[view.unit]}
                  columns={[t.charts.columns.completed]}
                  rows={rows.map((label, i) => ({ label, values: [completed[i]] }))}
                />
              ) : undefined
            }
          >
            {totalCompleted > 0 ? (
              <TimePlot
                key={range}
                kind="bars"
                count={view.buckets.length}
                series={[{ id: 'completed', label: t.charts.series.completed, values: completed, ...COMPLETED }]}
                bucketTitle={view.bucketTitle}
                axisLabel={view.axisLabel}
                labelEvery={view.labelEvery}
                unit={view.unit}
                title={t.charts.completed.chartTitle(view.unit, period)}
                description={t.charts.completed.description(totalCompleted, view.unit, most, view.bucketPhrase(bestIndex))}
              />
            ) : (
              <ChartEmpty>{t.charts.completed.none(period)}</ChartEmpty>
            )}
          </ChartCard>

          <ChartCard
            title={t.charts.createdVsCompleted.title}
            icon="trending-up"
            caption={caption}
            figure={
              <div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <LegendFigure keyClass="bg-tone-blue" value={num(totalCreated)} label={t.charts.series.created} />
                  <LegendFigure keyClass="bg-tone-green" value={num(totalCompleted)} label={t.charts.series.completed} />
                </div>
                {totalCreated + totalCompleted > 0 && (
                  <p className="mt-1.5 text-[13px] text-ink-muted">
                    {difference > 0
                      ? t.charts.createdVsCompleted.moreCreated(difference)
                      : difference < 0
                      ? t.charts.createdVsCompleted.moreCompleted(-difference)
                      : t.charts.createdVsCompleted.even}
                  </p>
                )}
              </div>
            }
            table={
              totalCreated + totalCompleted > 0 ? (
                <SeriesTable
                  caption={t.charts.createdVsCompleted.chartTitle(view.unit, period)}
                  rowHeader={t.charts.rowHeader[view.unit]}
                  columns={[t.charts.columns.created, t.charts.columns.completed]}
                  rows={rows.map((label, i) => ({ label, values: [created[i], completed[i]] }))}
                />
              ) : undefined
            }
          >
            {totalCreated + totalCompleted > 0 ? (
              <TimePlot
                key={range}
                kind="lines"
                count={view.buckets.length}
                series={[
                  { id: 'created', label: t.charts.series.created, values: created, markClass: 'stroke-tone-blue', dotClass: 'fill-tone-blue', keyClass: 'bg-tone-blue' },
                  { id: 'completed', label: t.charts.series.completed, values: completed, markClass: 'stroke-tone-green', dotClass: 'fill-tone-green', keyClass: 'bg-tone-green' },
                ]}
                bucketTitle={view.bucketTitle}
                axisLabel={view.axisLabel}
                labelEvery={view.labelEvery}
                unit={view.unit}
                title={t.charts.createdVsCompleted.chartTitle(view.unit, period)}
                description={t.charts.createdVsCompleted.description(totalCreated, totalCompleted)}
              />
            ) : (
              <ChartEmpty>{t.charts.createdVsCompleted.none(period)}</ChartEmpty>
            )}
          </ChartCard>
        </div>
      </section>

      <section aria-labelledby="charts-now">
        <SectionHeading>
          <span id="charts-now">{t.charts.rightNow}</span>
        </SectionHeading>
        <div className="grid gap-3.5 md:grid-cols-2">
          <ChartCard
            title={t.charts.status.title}
            icon="tasks"
            caption={t.charts.status.caption}
            figure={<Figure value={num(stats.totals.all)} unit={t.charts.status.unit(stats.totals.all)} />}
          >
            <StatusBreakdown
              todo={stats.status.todo}
              inProgress={stats.status.inProgress}
              done={stats.status.done}
            />
          </ChartCard>

          <ChartCard
            title={t.charts.priority.title}
            icon="alert"
            caption={t.charts.priority.caption}
            figure={
              <Figure
                value={num(stats.totals.open)}
                unit={t.charts.priority.unit(stats.totals.open)}
                detail={
                  overdue + dueToday > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      {overdue > 0 && <Icon name="alert" className="h-3.5 w-3.5 text-tone-red" />}
                      {[overdue > 0 && t.charts.priority.overdue(overdue), dueToday > 0 && t.charts.priority.dueToday(dueToday)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  ) : stats.totals.open > 0 ? (
                    t.charts.priority.nothingOverdue
                  ) : undefined
                }
              />
            }
          >
            {stats.totals.open > 0 ? (
              <PriorityBars counts={stats.openByPriority} />
            ) : (
              <ChartEmpty>{t.charts.priority.none}</ChartEmpty>
            )}
          </ChartCard>
        </div>
      </section>

      {undated > 0 && (
        <p className="mt-5 flex items-start gap-2 text-xs text-ink-faint">
          <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t.charts.footnote(undated)}</span>
        </p>
      )}
    </>
  );
}

/** The Charts page: headline tiles, completion trends over a chosen range, and today's breakdown. */
export default function ChartsView() {
  const { stats, error, loading, retrying, refreshing, retry } = useStats();
  const [range, setRange] = useState<RangeId>('30d');
  const { t } = useLocale();

  return (
    <PageContainer>
      <PageHeader title={t.shell.nav.charts} />

      {/* Failed load stays inline (a toast would vanish and leave an empty page); a failed refresh
          keeps the last numbers and says so */}
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-tm border border-tone-red/40 bg-tone-red/10 px-4 py-3 text-ink"
        >
          <span className="flex min-w-0 items-start gap-2">
            <Icon name="alert" className="mt-0.5 h-[18px] w-[18px] text-tone-red" />
            <span>
              {stats ? t.charts.refreshFailed : t.charts.loadFailed}
              {error}
            </span>
          </span>
          <button
            type="button"
            onClick={retry}
            disabled={retrying}
            className="focus-ring touch-hit shrink-0 rounded font-medium text-ink underline-offset-2 hover:underline disabled:opacity-60"
          >
            {retrying ? t.charts.retrying : t.charts.retry}
          </button>
        </div>
      )}

      {loading ? (
        <ChartsSkeleton label={t.charts.loading} />
      ) : stats ? (
        stats.totals.all === 0 ? (
          <NoTasksYet t={t} />
        ) : (
          // A refresh keeps the frame: the current numbers stay, dimmed, until the new ones arrive
          <div aria-busy={refreshing} className={`transition-opacity ${refreshing ? 'opacity-70' : ''}`}>
            <StatsContent stats={stats} range={range} onRangeChange={setRange} />
          </div>
        )
      ) : null}
    </PageContainer>
  );
}
