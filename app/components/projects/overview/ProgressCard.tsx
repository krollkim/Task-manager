'use client';

import React, { useId, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { PROJECT_COLOR_HEX, STAGE_GROUP_ICON } from '@/components/projects/projectVisuals';
import ProgressDonut from '@/components/projects/overview/ProgressDonut';
import { OverviewCard } from '@/components/projects/overview/OverviewCard';
import { FIELD_SELECT, doneOfLabel } from '@/components/projects/projectUi';
import { percentLabel, progressOf, tasksOfMilestone } from '@/lib/projectRules';
import { STAGE_GROUPS } from '@/types/project';
import { useT } from '@/i18n/LocaleContext';

const ALL = 'all';
const NONE = 'none';

/**
 * Progress: a milestone picker (All / each / No milestone), the donut (% done in the middle), the count in
 * every stage under its group, and "17 of 24 done". No tasks → "No tasks yet" (never a 0% ring).
 */
export default function ProgressCard({ className = '' }: { className?: string }) {
  const t = useT();
  const o = t.projects.overview;
  const ids = useId();
  const { project, milestones, tasks, tasksLoading } = useProjectWorkspace();
  const [picked, setPicked] = useState(ALL);

  // A milestone deleted meanwhile → back to All
  const known = picked === ALL || picked === NONE || milestones.some((m) => m._id === picked);
  const selected = known ? picked : ALL;
  const hasUnplanned = tasks.some((t) => !t.milestoneId || !milestones.some((m) => m._id === t.milestoneId));

  const scoped = useMemo(() => {
    if (selected === ALL) return tasks;
    if (selected === NONE) return tasks.filter((t) => !t.milestoneId || !milestones.some((m) => m._id === t.milestoneId));
    return tasksOfMilestone(tasks, selected);
  }, [tasks, milestones, selected]);
  const progress = useMemo(() => progressOf(scoped, project.stages), [scoped, project.stages]);

  const scopeName =
    selected === ALL ? o.scopeProject : selected === NONE ? o.scopeNoMilestone : milestones.find((m) => m._id === selected)?.name ?? '';
  const summary = o.progressSummary(
    scopeName,
    doneOfLabel(progress.done, progress.total, t),
    percentLabel(progress.ratio),
    progress.byStage.map(({ stage, count }) => `${stage.name} ${count}`).join(', ')
  );

  const picker = (
    <div className="flex items-center gap-2">
      <label htmlFor={`${ids}-milestone`} className="sr-only">
        {o.showProgressOf}
      </label>
      <select
        id={`${ids}-milestone`}
        value={selected}
        onChange={(e) => setPicked(e.target.value)}
        className={`${FIELD_SELECT} !h-9 max-w-[200px] text-sm`}
      >
        <option value={ALL}>{t.projects.allMilestones}</option>
        {milestones.map((m) => (
          <option key={m._id} value={m._id}>
            {m.name}
          </option>
        ))}
        {(hasUnplanned || selected === NONE) && milestones.length > 0 && <option value={NONE}>{t.projects.noMilestone}</option>}
      </select>
    </div>
  );

  let body: React.ReactNode;
  if (tasksLoading) {
    body = (
      <Skeleton label={o.loadingProgress} className="flex items-center gap-5">
        <SkeletonBlock className="h-[148px] w-[148px] flex-none rounded-full" />
        <span className="flex flex-1 flex-col gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBlock key={i} className="h-4 w-full rounded" />
          ))}
        </span>
      </Skeleton>
    );
  } else if (progress.total === 0) {
    body = (
      <p className="rounded-tm border border-dashed border-line-strong px-4 py-10 text-center text-sm text-ink-muted">
        {selected === ALL ? t.projects.noTasksYet : o.noTasksHere}
      </p>
    );
  } else {
    body = (
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <ProgressDonut
          parts={progress.byStage.map(({ stage, count }) => ({ id: stage.id, label: stage.name, count, color: stage.color }))}
          center={percentLabel(progress.ratio)}
          caption={o.donutCaption}
          summary={summary}
        />
        <div className="w-full min-w-0 flex-1">
          <ul className="flex flex-col gap-3" aria-label={o.tasksPerStage}>
            {STAGE_GROUPS.map((group) => {
              const rows = progress.byStage.filter(({ stage }) => stage.group === group);
              if (rows.length === 0) return null;
              return (
                <li key={group}>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-faint rtl:tracking-normal">
                    <Icon name={STAGE_GROUP_ICON[group]} className="h-3.5 w-3.5" />
                    {t.projects.group[group]}
                  </p>
                  <ul className="flex flex-col">
                    {rows.map(({ stage, count }) => (
                      <li key={stage.id} className="flex items-center gap-2 py-1 text-sm">
                        <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-full" style={{ backgroundColor: PROJECT_COLOR_HEX[stage.color] }} />
                        {/* The name box hugs its text (not flex-1): an English stage name in a Hebrew page stays next to its dot */}
                        <span dir="auto" className="min-w-0 truncate text-ink-muted">
                          {stage.name}
                        </span>
                        <span className="ms-auto font-semibold text-ink tabular-nums">{count}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <OverviewCard
      icon="chart"
      title={o.progress}
      actions={picker}
      className={className}
      footer={
        !tasksLoading && progress.total > 0 ? (
          <p className="text-sm text-ink-muted">
            <b className="font-semibold text-ink tabular-nums">{progress.done}</b> {o.footerOf}{' '}
            <b className="font-semibold text-ink tabular-nums">{progress.total}</b> {o.footerDone}
            {progress.inProgress > 0 && o.footerInProgress(progress.inProgress)}
          </p>
        ) : undefined
      }
    >
      {body}
    </OverviewCard>
  );
}
