'use client';

import React, { useMemo, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { PROJECT_COLOR_HEX, pillStyle } from '@/components/projects/projectVisuals';
import { LiveBadge, OverviewCard } from '@/components/projects/overview/OverviewCard';
import { doneOfLabel, formatMilestoneDates } from '@/components/projects/projectUi';
import { assigneeOf } from '@/components/dashboard/taskScope';
import {
  currentMilestone,
  percentLabel,
  progressOf,
  projectSummary,
  runningMilestones,
  stageOfTask,
  tasksOfMilestone,
} from '@/lib/projectRules';
import type { Task } from '@/types/types';
import { useLocale, useT } from '@/i18n/LocaleContext';

type ListKey = 'inProgress' | 'recentlyDone' | 'recentlyAdded';

/** Labels: t.projects.overview.lists / listsEmpty */
const LISTS: ListKey[] = ['inProgress', 'recentlyDone', 'recentlyAdded'];

/** One task row: assignee, title, stage pill — opens the ticket */
function TaskRow({ task }: { task: Task }) {
  const t = useT();
  const { project, team, myId, openTicket } = useProjectWorkspace();
  const stage = stageOfTask(task, project.stages);
  const assignee = assigneeOf(task, team.members, myId, t);
  return (
    <li>
      <button
        type="button"
        onClick={() => openTicket(task._id)}
        className="focus-ring group flex min-h-11 w-full items-center gap-2.5 rounded-tm-sm px-2 py-1.5 text-start transition-colors hover:bg-white/[0.04] motion-reduce:transition-none"
      >
        {assignee.user ? (
          <Avatar user={assignee.user} size={24} />
        ) : (
          <span aria-hidden="true" className="grid h-6 w-6 flex-none place-items-center rounded-full border border-dashed border-line-strong text-ink-faint">
            <Icon name="user" className="h-3.5 w-3.5" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span dir="auto" className="block truncate text-sm font-medium text-ink group-hover:underline group-hover:underline-offset-2">
            {task.task || t.projects.untitledTask}
          </span>
          <span className="sr-only">, {assignee.label}</span>
        </span>
        {stage && (
          <span
            className="inline-flex h-6 max-w-[45%] flex-none items-center gap-1.5 truncate rounded-full border px-2 text-xs font-medium text-ink"
            style={pillStyle(stage.color)}
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full" style={{ backgroundColor: PROJECT_COLOR_HEX[stage.color] }} />
            <span className="sr-only">{t.projects.overview.stagePrefix}</span>
            <span dir="auto" className="truncate">
              {stage.name}
            </span>
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * Summary · Live: the milestone(s) running now (or the next one), then the tasks in progress (newest change
 * first), recently done and recently added — top 5 each, one list at a time. Rows open the ticket.
 * Follows the pulse like everything on the page.
 */
export default function SummaryCard({ className = '' }: { className?: string }) {
  const { t, locale } = useLocale();
  const o = t.projects.overview;
  const { project, milestones, tasks, todayKey, tasksLoading } = useProjectWorkspace();
  const [list, setList] = useState<ListKey>('inProgress');

  const running = useMemo(() => runningMilestones(milestones, todayKey), [milestones, todayKey]);
  const next = running.length === 0 ? currentMilestone(milestones, todayKey) : null;
  const shownMilestones = running.length > 0 ? running.slice(0, 3) : next ? [next] : [];
  const lists = useMemo(() => projectSummary(tasks, project.stages, 5), [tasks, project.stages]);
  const counts = useMemo(() => progressOf(tasks, project.stages), [tasks, project.stages]);
  const active = LISTS.includes(list) ? list : LISTS[0];
  const rows = lists[active];

  return (
    <OverviewCard icon="sparkles" title={o.summary} badge={<LiveBadge />} className={className}>
      {/* Milestones now */}
      <div className="mb-4">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-faint rtl:tracking-normal">
          {running.length > 0 ? o.milestoneNow(running.length) : o.nextMilestone}
        </p>
        {shownMilestones.length === 0 ? (
          <p className="text-sm text-ink-muted">{milestones.length === 0 ? o.noMilestones : o.nothingComing}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {shownMilestones.map((milestone) => {
              const progress = progressOf(tasksOfMilestone(tasks, milestone._id), project.stages);
              return (
                <li key={milestone._id} className="rounded-tm-sm border border-line bg-white/[0.02] px-3 py-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <span dir="auto" className="min-w-0 truncate text-sm font-semibold text-ink">
                      {milestone.name}
                    </span>
                    <span className="flex-none text-xs text-ink-muted tabular-nums">{percentLabel(progress.ratio)}</span>
                  </div>
                  <p className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs text-ink-muted">
                    <span>{formatMilestoneDates(milestone, t, locale)}</span>
                    <span>{doneOfLabel(progress.done, progress.total, t)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* One list at a time (keeps the card the height of its neighbours) */}
      <div role="group" aria-label={o.showTasks} className="mb-2 flex flex-wrap gap-1.5">
        {LISTS.map((option) => {
          const n = option === 'inProgress' ? counts.inProgress : option === 'recentlyDone' ? counts.done : counts.total;
          const selected = option === active;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => setList(option)}
              className={`focus-ring touch-hit inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors motion-reduce:transition-none ${
                selected ? 'border-white/40 bg-white/[0.08] text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {o.lists[option]}
              {!tasksLoading && <span className="tabular-nums text-ink-faint">{n}</span>}
            </button>
          );
        })}
      </div>

      {tasksLoading ? (
        <Skeleton label={o.loadingTasks} className="flex flex-col gap-2 pt-1">
          {[0, 1, 2].map((i) => (
            <SkeletonBlock key={i} className="h-9 w-full rounded-tm-sm" />
          ))}
        </Skeleton>
      ) : rows.length === 0 ? (
        <p className="px-2 py-3 text-sm text-ink-muted">{o.listsEmpty[active]}</p>
      ) : (
        <ul aria-label={o.lists[active]} className="-mx-2 flex flex-col">
          {rows.map((task) => (
            <TaskRow key={task._id} task={task} />
          ))}
        </ul>
      )}
    </OverviewCard>
  );
}
