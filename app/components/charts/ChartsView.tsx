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
import { longDay, plural, shortDay, weekdayShort } from './format';

type RangeId = '7d' | '30d' | '12w';

const RANGES: { id: RangeId; label: string; caption: string }[] = [
  { id: '7d', label: '7 days', caption: 'Last 7 days' },
  { id: '30d', label: '30 days', caption: 'Last 30 days' },
  { id: '12w', label: '12 weeks', caption: 'Last 12 weeks' },
];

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

/** The buckets and labels of a range: the last 7 / 30 days, or the last 12 Monday-start weeks */
function rangeView(stats: TaskStats, range: RangeId): RangeView {
  if (range === '12w') {
    const buckets = stats.weekly;
    const last = buckets.length - 1;
    return {
      buckets,
      unit: 'week',
      labelEvery: 3,
      axisLabel: (i) => (i === last ? 'This week' : shortDay(buckets[i].start)),
      bucketTitle: (i) =>
        i === last ? `This week so far, from ${shortDay(buckets[i].start)}` : `Week of ${shortDay(buckets[i].start)}`,
      bucketPhrase: (i) => (i === last ? 'this week' : `in the week of ${shortDay(buckets[i].start)}`),
    };
  }
  const buckets = stats.daily.slice(range === '7d' ? -7 : -30);
  const last = buckets.length - 1;
  return {
    buckets,
    unit: 'day',
    labelEvery: range === '7d' ? 1 : 7,
    axisLabel: (i) => (i === last ? 'Today' : range === '7d' ? weekdayShort(buckets[i].start) : shortDay(buckets[i].start)),
    bucketTitle: (i) => (i === last ? `Today, ${shortDay(buckets[i].start)}` : longDay(buckets[i].start)),
    bucketPhrase: (i) => (i === last ? 'today' : `on ${longDay(buckets[i].start)}`),
  };
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
/** 1.25 → "1.3", 2 → "2" */
const oneDecimal = (value: number) => String(Math.round(value * 10) / 10);

function LegendFigure({ keyClass, value, label }: { keyClass: string; value: number; label: string }) {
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
function ChartsSkeleton() {
  const card = 'rounded-tm-lg border border-line !bg-surface';
  return (
    <Skeleton label="Loading your stats…">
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

function NoTasksYet() {
  return (
    <div className="rounded-tm-lg border border-dashed border-line-strong px-4 py-12 text-center">
      <span
        aria-hidden="true"
        className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-tone-green/[0.16] text-tone-green"
      >
        <Icon name="chart" className="h-5 w-5" />
      </span>
      <p className="mb-1 text-[15px] font-semibold text-ink">Complete a task to see your stats</p>
      <p className="text-sm text-ink-muted">What you finish, your streak and how often you’re on time show up here.</p>
      <Link href="/dashboard" className={`mt-4 ${PRIMARY_BTN}`}>
        <Icon name="tasks" className="h-4 w-4" />
        Go to your tasks
      </Link>
    </div>
  );
}

function StatsContent({ stats, range, onRangeChange }: { stats: TaskStats; range: RangeId; onRangeChange: (range: RangeId) => void }) {
  const caption = RANGES.find((r) => r.id === range)?.caption ?? '';
  const view = rangeView(stats, range);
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
            <div className={SEG} role="group" aria-label="Time range">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={range === r.id}
                  onClick={() => onRangeChange(r.id)}
                  className={segButton(range === r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          }
        >
          <span id="charts-trends">Over time</span>
        </SectionHeading>

        <div className="grid gap-3.5 lg:grid-cols-2">
          <ChartCard
            title="Completed"
            icon="status-done"
            caption={caption}
            figure={
              <Figure
                value={totalCompleted}
                unit={totalCompleted === 1 ? 'task completed' : 'tasks completed'}
                detail={
                  totalCompleted > 0
                    ? `${oneDecimal(totalCompleted / view.buckets.length)} a ${view.unit} on average · most: ${most} ${view.bucketPhrase(bestIndex)}`
                    : undefined
                }
              />
            }
            table={
              totalCompleted > 0 ? (
                <SeriesTable
                  caption={`Tasks completed per ${view.unit}, ${caption.toLowerCase()}`}
                  rowHeader={view.unit === 'day' ? 'Day' : 'Week'}
                  columns={['Completed']}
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
                series={[{ id: 'completed', label: 'completed', values: completed, ...COMPLETED }]}
                bucketTitle={view.bucketTitle}
                axisLabel={view.axisLabel}
                labelEvery={view.labelEvery}
                unit={view.unit}
                title={`Tasks completed per ${view.unit}, ${caption.toLowerCase()}`}
                description={`${totalCompleted} in total; the most in one ${view.unit} was ${most}, ${view.bucketPhrase(bestIndex)}.`}
              />
            ) : (
              <ChartEmpty>No tasks completed in the {caption.toLowerCase()}.</ChartEmpty>
            )}
          </ChartCard>

          <ChartCard
            title="Created vs completed"
            icon="trending-up"
            caption={caption}
            figure={
              <div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  <LegendFigure keyClass="bg-tone-blue" value={totalCreated} label="created" />
                  <LegendFigure keyClass="bg-tone-green" value={totalCompleted} label="completed" />
                </div>
                {totalCreated + totalCompleted > 0 && (
                  <p className="mt-1.5 text-[13px] text-ink-muted">
                    {difference > 0
                      ? `${difference} more created than completed`
                      : difference < 0
                      ? `${-difference} more completed than created`
                      : 'As many completed as created'}
                  </p>
                )}
              </div>
            }
            table={
              totalCreated + totalCompleted > 0 ? (
                <SeriesTable
                  caption={`Tasks created and completed per ${view.unit}, ${caption.toLowerCase()}`}
                  rowHeader={view.unit === 'day' ? 'Day' : 'Week'}
                  columns={['Created', 'Completed']}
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
                  { id: 'created', label: 'created', values: created, markClass: 'stroke-tone-blue', dotClass: 'fill-tone-blue', keyClass: 'bg-tone-blue' },
                  { id: 'completed', label: 'completed', values: completed, markClass: 'stroke-tone-green', dotClass: 'fill-tone-green', keyClass: 'bg-tone-green' },
                ]}
                bucketTitle={view.bucketTitle}
                axisLabel={view.axisLabel}
                labelEvery={view.labelEvery}
                unit={view.unit}
                title={`Tasks created and completed per ${view.unit}, ${caption.toLowerCase()}`}
                description={`${totalCreated} created and ${totalCompleted} completed in total.`}
              />
            ) : (
              <ChartEmpty>Nothing created or completed in the {caption.toLowerCase()}.</ChartEmpty>
            )}
          </ChartCard>
        </div>
      </section>

      <section aria-labelledby="charts-now">
        <SectionHeading>
          <span id="charts-now">Right now</span>
        </SectionHeading>
        <div className="grid gap-3.5 md:grid-cols-2">
          <ChartCard
            title="Status"
            icon="tasks"
            caption="All tasks"
            figure={<Figure value={stats.totals.all} unit={stats.totals.all === 1 ? 'task' : 'tasks'} />}
          >
            <StatusBreakdown
              todo={stats.status.todo}
              inProgress={stats.status.inProgress}
              done={stats.status.done}
            />
          </ChartCard>

          <ChartCard
            title="Open by priority"
            icon="alert"
            caption="Open tasks"
            figure={
              <Figure
                value={stats.totals.open}
                unit="open"
                detail={
                  overdue + dueToday > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      {overdue > 0 && <Icon name="alert" className="h-3.5 w-3.5 text-tone-red" />}
                      {[overdue > 0 && `${overdue} overdue`, dueToday > 0 && `${dueToday} due today`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  ) : stats.totals.open > 0 ? (
                    'Nothing overdue'
                  ) : undefined
                }
              />
            }
          >
            {stats.totals.open > 0 ? (
              <PriorityBars counts={stats.openByPriority} />
            ) : (
              <ChartEmpty>No open tasks — everything is done.</ChartEmpty>
            )}
          </ChartCard>
        </div>
      </section>

      {undated > 0 && (
        <p className="mt-5 flex items-start gap-2 text-xs text-ink-faint">
          <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {plural(undated, 'completed task')} {undated === 1 ? 'was' : 'were'} finished before completion dates were
            recorded. {undated === 1 ? 'It counts' : 'They count'} in the status counts and the completion rate, not in the
            charts over time, the on-time rate or the streak.
          </span>
        </p>
      )}
    </>
  );
}

/** The Charts page: headline tiles, completion trends over a chosen range, and today's breakdown. */
export default function ChartsView() {
  const { stats, error, loading, retrying, refreshing, retry } = useStats();
  const [range, setRange] = useState<RangeId>('30d');

  return (
    <PageContainer>
      <PageHeader title="Charts" />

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
              {stats ? 'Couldn’t refresh your stats — showing the last ones: ' : 'Couldn’t load your stats: '}
              {error}
            </span>
          </span>
          <button
            type="button"
            onClick={retry}
            disabled={retrying}
            className="focus-ring touch-hit shrink-0 rounded font-medium text-ink underline-offset-2 hover:underline disabled:opacity-60"
          >
            {retrying ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}

      {loading ? (
        <ChartsSkeleton />
      ) : stats ? (
        stats.totals.all === 0 ? (
          <NoTasksYet />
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
