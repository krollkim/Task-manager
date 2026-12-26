'use client';

import React, { useId, useState } from 'react';
import type { Task } from '@/types/types';
import { Icon } from '@/components/ui/Icon';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { assigneeOf } from '@/components/dashboard/taskScope';
import {
  currentMilestone,
  groupOfTask,
  isRunning,
  milestoneState,
  percentLabel,
  progressOf,
  stageOfTask,
} from '@/lib/projectRules';
import {
  NO_MILESTONE_KEY,
  dueInfo,
  groupByMilestone,
  milestoneDatesLabel,
  type MilestoneGroup,
} from '@/components/projects/board/boardModel';
import { AssigneeMark, DueMark, MiniBar, PriorityPill, StagePill, TypeMark } from '@/components/projects/board/BoardPieces';
import { GHOST_BUTTON } from '@/components/projects/board/boardVisuals';
import { useLocale } from '@/i18n/LocaleContext';

const STORAGE_PREFIX = 'tm.liveBoard.collapsed.';

/** The groups collapsed last time in this project (browser only; a broken value → none) */
function readCollapsed(projectId: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + projectId) ?? '[]');
    return Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : [];
  } catch {
    return [];
  }
}

function writeCollapsed(projectId: string, keys: string[]) {
  try {
    if (keys.length === 0) window.localStorage.removeItem(STORAGE_PREFIX + projectId);
    else window.localStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(keys));
  } catch {
    // Private mode / storage full: the choice just isn't remembered
  }
}

interface MilestonesViewProps {
  /** The project's tasks after the toolbar's filters */
  tasks: Task[];
  /** A filter is on: groups without a match are left out, counts say "n of m" */
  filtering: boolean;
}

/**
 * Milestones view: one collapsible group per milestone in order, then "No milestone". The header says the
 * dates, how many tasks, % done (of all the milestone's tasks, whatever the filters) and marks the running
 * milestone "Now" (or the next one "Next up"). Rows open the ticket; "+ Add task" adds one to that group.
 * Collapsed groups are remembered per project in this browser.
 */
export default function MilestonesView({ tasks, filtering }: MilestonesViewProps) {
  const ws = useProjectWorkspace();
  const { t, locale } = useLocale();
  const words = t.projects.board.milestonesView;
  const { project, milestones, todayKey, team, myId } = ws;
  const stages = project.stages;
  const uid = useId();

  const [collapsed, setCollapsed] = useState(() => ({ projectId: project._id, keys: readCollapsed(project._id) }));
  if (collapsed.projectId !== project._id) setCollapsed({ projectId: project._id, keys: readCollapsed(project._id) });
  const collapsedSet = new Set(collapsed.keys);

  const filteredGroups = groupByMilestone(tasks, milestones);
  const allGroups = groupByMilestone(ws.tasks, milestones);
  const allByKey = new Map(allGroups.map((g) => [g.key, g.tasks]));
  const current = currentMilestone(milestones, todayKey);

  // Unfiltered: every milestone (an empty one still takes "+ Add task"); "No milestone" when it has tasks or
  // there's no milestone at all. Filtered: only groups with a match.
  const groups = filteredGroups.filter((group) =>
    filtering
      ? group.tasks.length > 0
      : group.key !== NO_MILESTONE_KEY || group.tasks.length > 0 || milestones.length === 0
  );

  const setKeys = (keys: string[]) => {
    setCollapsed({ projectId: project._id, keys });
    writeCollapsed(project._id, keys);
  };
  const toggle = (key: string) => setKeys(collapsedSet.has(key) ? collapsed.keys.filter((k) => k !== key) : [...collapsed.keys, key]);
  const shownKeys = groups.map((g) => g.key);
  const allExpanded = shownKeys.every((key) => !collapsedSet.has(key));
  const allCollapsed = shownKeys.length > 0 && shownKeys.every((key) => collapsedSet.has(key));

  const renderRow = (task: Task) => {
    const stage = stageOfTask(task, stages);
    const done = groupOfTask(task, stages) === 'done';
    const assignee = assigneeOf(task, team.members, myId, t);
    return (
      <li key={task._id}>
        <button
          type="button"
          onClick={() => ws.openTicket(task._id)}
          data-task-id={task._id}
          className="focus-ring grid w-full grid-cols-[20px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 rounded-tm-sm px-2.5 py-2.5 text-start transition-colors hover:bg-white/[0.04] motion-reduce:transition-none md:grid-cols-[20px_minmax(0,1fr)_auto] md:px-3"
        >
          <TypeMark task={task} />
          <span
            dir="auto"
            className={`min-w-0 truncate text-sm font-medium ${done ? 'text-ink-faint line-through' : 'text-ink'}`}
            title={task.task}
          >
            {task.task}
          </span>
          <span className="col-start-2 flex min-w-0 flex-wrap items-center gap-1.5 md:col-start-3 md:flex-nowrap md:justify-end md:gap-2">
            <StagePill stage={stage} />
            <PriorityPill task={task} />
            <DueMark due={dueInfo(task, stages, todayKey, locale, t)} />
            <AssigneeMark info={assignee} />
          </span>
        </button>
      </li>
    );
  };

  const renderGroup = (group: MilestoneGroup) => {
    const { milestone, key } = group;
    const open = !collapsedSet.has(key);
    const listId = `${uid}-group-${key}`;
    const all = allByKey.get(key) ?? [];
    const progress = progressOf(all, stages);
    const name = milestone ? milestone.name : t.projects.noMilestone;
    const state = milestone ? milestoneState(milestone, progress, todayKey) : null;
    const running = !!milestone && isRunning(milestone, todayKey);
    const nextUp = !running && !!milestone && current?._id === milestone._id;
    const countLabel = words.groupCount(filtering ? group.tasks.length : null, all.length);

    return (
      <section key={key} aria-label={name} className="rounded-tm-lg border border-line bg-surface">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-2 py-2 md:px-3">
          <h3 className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => toggle(key)}
              aria-expanded={open}
              aria-controls={listId}
              className="focus-ring flex min-h-10 w-full min-w-0 items-center gap-2 rounded-tm-sm px-1.5 text-start"
            >
              <Icon
                name="chevron-right"
                className={`h-4 w-4 flex-none text-ink-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : 'rtl:-scale-x-100'}`}
              />
              {milestone ? (
                <Icon name="flag" className="h-4 w-4 flex-none text-ink-muted" />
              ) : (
                <Icon name="list" className="h-4 w-4 flex-none text-ink-faint" />
              )}
              <span dir="auto" className={`min-w-0 truncate font-display text-[15px] font-bold ${milestone ? 'text-ink' : 'text-ink-muted'}`}>
                {name}
              </span>
              {running && (
                <span className="inline-flex flex-none items-center gap-1 rounded-full border border-tone-green/40 bg-tone-green/10 px-2 py-0.5 text-xs font-semibold text-tone-green">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-tone-green" />
                  {t.projects.now}
                </span>
              )}
              {nextUp && (
                <span className="flex-none rounded-full border border-line-strong px-2 py-0.5 text-xs font-semibold text-ink-muted">
                  {t.projects.nextUp}
                </span>
              )}
              {state === 'overdue' && (
                <span className="flex-none rounded-full border border-tone-red/40 bg-tone-red/10 px-2 py-0.5 text-xs font-semibold text-red-300">
                  {t.projects.overdue}
                </span>
              )}
            </button>
          </h3>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 ps-8 text-xs text-ink-muted md:ps-0">
            {milestone && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Icon name="calendar" className="h-3.5 w-3.5" />
                {milestoneDatesLabel(milestone, todayKey, locale, t)}
              </span>
            )}
            <span className="whitespace-nowrap tabular-nums">{countLabel}</span>
            {progress.total > 0 && (
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <span>
                  <span className="tabular-nums text-ink">{percentLabel(progress.ratio)}</span> {words.doneSuffix}
                </span>
                <MiniBar ratio={progress.ratio} className="w-16" />
              </span>
            )}
          </div>
        </header>

        <div id={listId} hidden={!open} className="border-t border-line px-1.5 pb-1.5 pt-1 md:px-2">
          {group.tasks.length > 0 ? (
            <ul aria-label={words.tasksIn(name)} className="flex flex-col divide-y divide-line">
              {group.tasks.map(renderRow)}
            </ul>
          ) : (
            <p className="px-2.5 py-3 text-sm text-ink-faint">{milestone ? t.projects.milestoneSheet.noTasksYet : t.projects.noTasksYet}</p>
          )}
          {ws.can.createTask && (
            <button
              type="button"
              onClick={() => ws.openNewTicket(milestone ? { milestoneId: milestone._id } : { milestoneId: null })}
              className="focus-ring mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-tm-sm px-2.5 text-sm font-medium text-ink-muted transition-colors hover:bg-white/[0.04] hover:text-ink motion-reduce:transition-none"
            >
              <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
              {words.addTask}
              <span className="sr-only">{milestone ? words.addTaskTo(name) : words.addTaskNoMilestone}</span>
            </button>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {groups.length > 1 && (
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setKeys([])} disabled={allExpanded} className={`${GHOST_BUTTON} h-8 px-3 text-xs`}>
            <Icon name="chevron-down" className="h-3.5 w-3.5" />
            {words.expandAll}
          </button>
          <button
            type="button"
            onClick={() => setKeys(Array.from(new Set([...collapsed.keys, ...shownKeys])))}
            disabled={allCollapsed}
            className={`${GHOST_BUTTON} h-8 px-3 text-xs`}
          >
            <Icon name="chevron-up" className="h-3.5 w-3.5" />
            {words.collapseAll}
          </button>
        </div>
      )}
      {groups.map(renderGroup)}
    </div>
  );
}
