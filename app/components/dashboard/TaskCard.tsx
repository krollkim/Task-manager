'use client';

import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { Task } from '@/types/types';
import { cardEnter } from '@/lib/animations';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { FULL_ACCESS, type AssigneeInfo, type TaskAccess } from '@/components/dashboard/taskScope';
import { NEXT_STEP, PILL, TASK_PRIORITY, TASK_STATUS, getDueInfo, nextStepLabel } from '@/components/tasks/taskVisuals';
import { useTaskQuickActions, type TaskQuickActions } from '@/components/tasks/useTaskQuickActions';
import { TagList } from '@/components/tasks/TagPills';
import { PROJECT_COLOR_HEX } from '@/components/projects/projectVisuals';
import type { ProjectLabel } from '@/hooks/useProjectLabels';
import { useLocale, useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';

// This file exports components only (+ types), so Next's Fast Refresh can swap it in place. The shared
// constants live in components/tasks/taskVisuals.ts, the quick-actions hook in components/tasks/
// useTaskQuickActions.tsx (wave 7).

/** What a board knows about a task beyond the task itself (team boards, "My tasks" with team tasks) */
export interface TaskCardMeta {
  /** What the signed-in user may do with it (default: everything — a personal task) */
  access?: TaskAccess;
  /** Team name badge — on boards that mix personal and team tasks */
  teamLabel?: string | null;
  /** Assignee chip — on team boards */
  assignee?: AssigneeInfo | null;
  /**
   * Project badge (Stage 4) — on the team board, where tasks of several projects mix. Together with
   * `teamLabel` ("My tasks") both names share one "Team · Project" badge.
   */
  project?: Pick<ProjectLabel, 'name' | 'color' | 'archived'> | null;
}

interface TaskCardProps extends TaskCardMeta {
  task: Task;
  onEdit?: (task: Task) => void;
  onDelete?: (id: string) => void;
  onStatusChange?: (id: string, status: Task['status']) => void;
  onQuickUpdate?: (id: string, updates: Partial<Task>) => void;
  className?: string;
  /**
   * Narrow board columns: tighter padding, no status pill (the column says it), and the actions move to a
   * footer row — the status step button plus a "More actions" menu (edit / move / delete), so the title
   * keeps the card's full width and the row fits a ~168px card.
   */
  compact?: boolean;
  /** Compact only: extra controls at the start of the footer row (the board's "Move back" button) */
  footer?: React.ReactNode;
  /**
   * Entrance animation on mount. Off when the card only re-mounts (a board card moved to another column).
   * A function is asked once, when the card mounts — for answers that live in a ref (read after render).
   */
  animateIn?: boolean | (() => boolean);
}

/**
 * Design `.check`: 22px ring in the priority color; in progress = half filled; done = filled green with a
 * tick. Without the right to change the status it's only a picture (the status pill says it in words).
 */
export function TaskCheck({ quick, className = '' }: { quick: TaskQuickActions; className?: string }) {
  const isDone = quick.status === 'done';
  const t = useT();
  const label = isDone ? t.tasks.check.markNotDone : t.tasks.check.markDone;
  const interactive = quick.access.status;
  // The hover tint says "press me" — not on the read-only picture
  const ring = TASK_PRIORITY[quick.priority].ring
    .split(' ')
    .filter((c) => interactive || !c.startsWith('hover:'))
    .join(' ');
  const look = `flex-none grid place-items-center w-[22px] h-[22px] rounded-full border-2 transition-colors duration-150 ${
    isDone
      ? 'bg-tone-green border-tone-green'
      : `${ring} ${
          quick.status === 'in-progress'
            ? 'bg-[conic-gradient(rgb(var(--c-yellow))_0_50%,transparent_50%_100%)]'
            : ''
        }`
  } ${className}`;
  const tick = (
    <Icon name="check" strokeWidth={3} className={`w-3 h-3 text-[#0f1520] ${isDone ? 'opacity-100' : 'opacity-0'}`} />
  );
  if (!interactive) {
    return (
      <span aria-hidden="true" className={`${look} opacity-70`}>
        {tick}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); quick.toggleDone(); }}
      title={label}
      aria-label={label}
      className={`focus-ring touch-hit ${look}`}
    >
      {tick}
    </button>
  );
}

/**
 * The next-step button: To do → "Start", In progress → "Complete", Completed → "Reopen". Always visible
 * (it's the card's main action); `data-move="next"` lets the board put focus back on it after a move.
 */
export function StatusStepButton({ quick, className = '' }: { quick: TaskQuickActions; className?: string }) {
  const t = useT();
  if (!quick.access.status) return null;
  const step = NEXT_STEP[quick.status];
  const label = nextStepLabel(quick.status, t);
  return (
    <button
      type="button"
      data-move="next"
      onClick={(e) => { e.stopPropagation(); quick.advance(); }}
      title={label}
      aria-label={label}
      className={`focus-ring touch-hit inline-flex flex-none items-center gap-1.5 h-7 px-2.5 rounded-lg border bg-transparent text-xs font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none ${step.tone} ${className}`}
    >
      <Icon name={step.icon} className="w-3.5 h-3.5" strokeWidth={2.2} />
      {t.tasks.step[quick.status]}
    </button>
  );
}

const ACTION_BUTTON =
  'focus-ring touch-hit grid place-items-center w-[30px] h-[30px] rounded-lg text-ink-muted transition-colors';

/**
 * Edit (or View, read-only) / delete. Hover-revealed with a mouse at desktop width; always visible on touch
 * and on focus. Delete only when the user may delete this task.
 */
export function TaskActions({
  quick,
  onEdit,
  onDelete,
  className = '',
}: {
  quick: TaskQuickActions;
  onEdit: () => void;
  onDelete: () => void;
  className?: string;
}) {
  const t = useT();
  const canEdit = quick.access.edit;
  return (
    <div className={`hover-reveal flex flex-none items-center gap-1 transition-opacity duration-150 ${className}`}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onEdit(); }}
        title={canEdit ? t.tasks.actions.edit : t.tasks.actions.view}
        aria-label={canEdit ? t.tasks.actions.editTask : t.tasks.actions.viewTask}
        className={`${ACTION_BUTTON} hover:text-ink hover:bg-white/[0.06]`}
      >
        <Icon name={canEdit ? 'pencil' : 'eye'} className="w-4 h-4" />
      </button>
      {quick.access.delete && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          title={t.tasks.actions.delete}
          aria-label={t.tasks.actions.deleteTask}
          className={`${ACTION_BUTTON} hover:text-red-300 hover:bg-tone-red/10`}
        >
          <Icon name="trash" className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

/** Compact board card: one menu button for edit / move / delete (the footer has no room for three) */
export function TaskMoreButton({ quick }: { quick: TaskQuickActions }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={quick.openMore}
      title={t.tasks.actions.more}
      aria-label={t.tasks.actions.more}
      aria-haspopup="menu"
      aria-expanded={quick.menu === 'more'}
      className={`${ACTION_BUTTON} hover:text-ink hover:bg-white/[0.06] ${quick.menu === 'more' ? 'bg-white/[0.06] text-ink' : ''}`}
    >
      <Icon name="more-horizontal" className="w-4 h-4" />
    </button>
  );
}

const META_PILL = 'bg-white/[0.04] border-line text-ink-muted font-medium';

const projectText = (project: NonNullable<TaskCardMeta['project']>, t: Messages) =>
  project.archived ? t.tasks.archived(project.name) : project.name;

/**
 * Team name badge (boards that mix personal and team tasks); with `project`, "Team · Project" in one badge.
 * Every name truncates in its own direction (`dir="auto"`): one string "Team · דור אלומיניום" in an LTR
 * box would lose the START of the Hebrew name to the ellipsis (its first word sits at the run's right end).
 */
export function TeamBadge({ label, project }: { label: string; project?: TaskCardMeta['project'] }) {
  const t = useT();
  const projectLabel = project ? projectText(project, t) : null;
  return (
    <span
      className={`${PILL} max-w-[min(15rem,100%)] bg-tone-lav/10 border-tone-lav/30 text-tone-lav font-medium`}
      title={projectLabel ? t.tasks.badges.teamProjectTitle(label, projectLabel) : t.tasks.badges.teamTitle(label)}
    >
      <Icon name="users" className="w-[13px] h-[13px] flex-none" />
      <span className="sr-only">{t.tasks.badges.team}</span>
      <span dir="auto" className="min-w-0 truncate">{label}</span>
      {projectLabel && (
        <>
          <span aria-hidden="true" className="flex-none -mx-0.5">·</span>
          <span className="sr-only">{t.tasks.badges.project}</span>
          <span dir="auto" className="min-w-0 truncate">{projectLabel}</span>
        </>
      )}
    </span>
  );
}

/** The task's project (team board): a dot in the project's color + its name — the name carries the meaning */
export function ProjectBadge({ project }: { project: NonNullable<TaskCardMeta['project']> }) {
  const t = useT();
  const label = projectText(project, t);
  return (
    <span className={`${PILL} max-w-[min(13rem,100%)] ${META_PILL}`} title={t.tasks.badges.projectTitle(label)}>
      <span aria-hidden="true" className="w-2 h-2 flex-none rounded-full" style={{ backgroundColor: PROJECT_COLOR_HEX[project.color] }} />
      <span className="sr-only">{t.tasks.badges.projectOnly}</span>
      <span dir="auto" className="min-w-0 truncate">{label}</span>
    </span>
  );
}

/** Who the team task is assigned to: avatar + name, or a dashed "Unassigned" */
export function AssigneeChip({ assignee }: { assignee: AssigneeInfo }) {
  const t = useT();
  return (
    <span className={`${PILL} max-w-[11rem] ${assignee.user ? `${META_PILL} ps-[3px]` : 'border-dashed border-line-strong text-ink-faint font-medium'}`}>
      {assignee.user ? (
        <Avatar user={assignee.user} size={18} />
      ) : (
        <Icon name="user" className="w-[13px] h-[13px] flex-none" />
      )}
      {assignee.user && <span className="sr-only">{t.tasks.badges.assignedTo}</span>}
      <span dir="auto" className="truncate">{assignee.label}</span>
    </span>
  );
}

/**
 * Status pill + priority pill (opens the priority menu) + due pill (opens the due-date popup), then the
 * task's tags when `maxTags` is given (list rows — cards show them under the title), the team badge /
 * assignee chip when given, and `trailing` (the step button) at the end. Read-only users get the same pills
 * as plain labels.
 */
export function TaskPills({
  task,
  quick,
  hideStatus = false,
  teamLabel,
  assignee,
  project,
  maxTags,
  trailing,
  className = '',
}: {
  task: Task;
  quick: TaskQuickActions;
  hideStatus?: boolean;
  teamLabel?: string | null;
  assignee?: AssigneeInfo | null;
  project?: TaskCardMeta['project'];
  /** Show the tags here, at most this many + "+N" */
  maxTags?: number;
  trailing?: React.ReactNode;
  className?: string;
}) {
  const status = TASK_STATUS[quick.status];
  const prio = TASK_PRIORITY[quick.priority];
  const { t, locale } = useLocale();
  const due = getDueInfo(task, t, locale);
  const prioLabel = t.common.priority[quick.priority];
  const canEdit = quick.access.edit;
  const prioContent = (
    <>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {prioLabel}
    </>
  );
  const dueContent = (
    <>
      <Icon name={due.icon} className="w-[13px] h-[13px]" />
      {due.label}
    </>
  );
  return (
    <div className={`flex flex-wrap items-center gap-1.5 min-w-0 ${className}`}>
      {!hideStatus && <span className={`${PILL} ${status.pill}`}>{t.common.status[quick.status]}</span>}
      {canEdit ? (
        <button
          type="button"
          onClick={quick.openPriority}
          aria-label={t.tasks.priority.change(prioLabel)}
          aria-haspopup="menu"
          aria-expanded={quick.menu === 'priority'}
          className={`${PILL} ${prio.pill} focus-ring touch-hit transition-[filter] hover:brightness-125`}
        >
          {prioContent}
        </button>
      ) : (
        <span className={`${PILL} ${prio.pill}`}>
          <span className="sr-only">{t.tasks.priority.prefix}</span>
          {prioContent}
        </span>
      )}
      {canEdit ? (
        <button
          type="button"
          onClick={quick.openDue}
          aria-label={due.ariaLabel}
          aria-haspopup="dialog"
          aria-expanded={quick.menu === 'due'}
          className={`${PILL} ${due.tone} focus-ring touch-hit transition-[filter] hover:brightness-125`}
        >
          {dueContent}
        </button>
      ) : (
        // "Add due" means nothing to someone who can't add one
        task.dueDate && <span className={`${PILL} ${due.tone}`}>{dueContent}</span>
      )}
      {maxTags !== undefined && <TagList tags={task.tags} max={maxTags} />}
      {/* Both given ("My tasks") → one "Team · Project" badge; a team board passes only the project */}
      {teamLabel && <TeamBadge label={teamLabel} project={project} />}
      {project && !teamLabel && <ProjectBadge project={project} />}
      {assignee && <AssigneeChip assignee={assignee} />}
      {trailing && <span className="ms-auto flex items-center gap-1 ps-1">{trailing}</span>}
    </div>
  );
}

/* ==================== Card (design `.task`) ==================== */

const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onEdit,
  onDelete,
  onStatusChange,
  onQuickUpdate,
  className = '',
  compact = false,
  footer,
  animateIn = true,
  access = FULL_ACCESS,
  teamLabel,
  assignee,
  project,
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const quick = useTaskQuickActions(task, { onStatusChange, onQuickUpdate, onEdit, onDelete, access });

  // Mount only: decided once (a later prop change must not replay it). A function is asked here, not during
  // render, and replaced by its answer — so StrictMode's second effect run (dev) animates the same way.
  const animateOnMountRef = useRef(animateIn);
  useEffect(() => {
    if (typeof animateOnMountRef.current === 'function') animateOnMountRef.current = animateOnMountRef.current();
    const el = cardRef.current;
    if (!el || !animateOnMountRef.current) return;
    // GSAP leaves an inline transform behind, which would override the CSS hover lift → clear it once done
    cardEnter(el).eventCallback('onComplete', () => gsap.set(el, { clearProps: 'transform' }));
    return () => { gsap.killTweensOf(el); };
  }, []);

  const isDone = quick.status === 'done';
  const urgentOpen = quick.priority === 'urgent' && !isDone;

  return (
    <article
      ref={cardRef}
      className={`
        group relative flex flex-col rounded-tm bg-surface-2 border shadow-card
        ${compact ? 'gap-2.5 p-3' : 'gap-3 p-4'}
        transition-[transform,border-color] duration-150 ease-out
        hover:-translate-y-0.5 motion-reduce:hover:translate-y-0
        before:absolute before:start-0 before:top-3.5 before:bottom-3.5 before:w-[3px] before:rounded-e-[3px]
        ${TASK_PRIORITY[quick.priority].bar}
        ${urgentOpen ? 'border-tone-red/35 hover:border-tone-red/60' : 'border-line hover:border-line-strong'}
        ${className}
      `}
    >
      <div className={`flex items-start ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <TaskCheck quick={quick} className="mt-px" />
        <div className="flex-1 min-w-0">
          {/* dir="auto": a Hebrew title with an English word keeps its word order; w-fit keeps a one-line
              Hebrew title next to the check ring instead of at the card's far edge */}
          <h3 dir="auto" className={`w-fit max-w-full text-[15px] font-semibold leading-[1.35] [overflow-wrap:anywhere] ${
            isDone ? 'line-through text-ink-faint' : 'text-ink'
          }`}>
            {task.task}
          </h3>
          {task.description && (
            <p dir="auto" className="mt-[3px] w-fit max-w-full text-[13px] text-ink-muted [overflow-wrap:anywhere]">
              {task.description}
            </p>
          )}
          {/* Board columns are narrow: 2 tags + "+N"; a full card has room for 4 before folding */}
          <TagList tags={task.tags} max={compact ? 2 : 4} className={compact ? 'mt-2' : 'mt-2.5'} />
        </div>
        {!compact && (
          <TaskActions
            quick={quick}
            onEdit={() => onEdit?.(task)}
            onDelete={() => onDelete?.(task._id)}
            className="-mt-1 -me-1.5"
          />
        )}
      </div>

      <TaskPills
        task={task}
        quick={quick}
        hideStatus={compact}
        teamLabel={teamLabel}
        assignee={assignee}
        project={project}
        trailing={compact ? undefined : <StatusStepButton quick={quick} />}
        className={`${compact ? 'pt-2.5' : 'pt-3'} border-t border-line`}
      />

      {compact && (
        <div className="flex items-center gap-1 -mx-1 -mb-1">
          {footer}
          <StatusStepButton quick={quick} />
          {/* Stays visible while its menu is open (focus is in the portaled menu, not in the card) */}
          <span className={`ms-auto transition-opacity duration-150 ${quick.menu === 'more' ? '' : 'hover-reveal'}`}>
            <TaskMoreButton quick={quick} />
          </span>
        </div>
      )}

      {quick.popups}
    </article>
  );
};

export default TaskCard;
