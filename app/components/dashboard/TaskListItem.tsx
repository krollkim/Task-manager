'use client';

import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { Task } from '@/types/types';
import type { ListDensity } from '@/hooks/useViewPreference';
import { listItemEnter } from '@/lib/animations';
import {
  StatusStepButton,
  TaskActions,
  TaskCheck,
  TaskPills,
  type TaskCardMeta,
} from '@/components/dashboard/TaskCard';
import { TASK_PRIORITY } from '@/components/tasks/taskVisuals';
import { useTaskQuickActions } from '@/components/tasks/useTaskQuickActions';
import { FULL_ACCESS } from '@/components/dashboard/taskScope';

interface TaskListItemProps extends TaskCardMeta {
  task: Task;
  onEdit?: (task: Task) => void;
  onDelete?: (id: string) => void;
  onStatusChange?: (id: string, status: Task['status']) => void;
  onQuickUpdate?: (id: string, updates: Partial<Task>) => void;
  density: ListDensity;
}

/**
 * List row (design `.tasks.list .task`): the card's pieces in one wrapping row —
 * [check · title · actions] [status · priority · due · tags · team / assignee · step]. No description, no
 * shadow, no lift. When the row is too narrow the pills wrap under the title.
 */
const TaskListItem: React.FC<TaskListItemProps> = ({
  task,
  onEdit,
  onDelete,
  onStatusChange,
  onQuickUpdate,
  density,
  access = FULL_ACCESS,
  teamLabel,
  assignee,
  project,
}) => {
  const itemRef = useRef<HTMLElement>(null);
  const quick = useTaskQuickActions(task, { onStatusChange, onQuickUpdate, onEdit, onDelete, access });

  useEffect(() => {
    // The element as of this run: by cleanup time itemRef.current is already null (unmounted)
    const el = itemRef.current;
    if (!el) return;
    listItemEnter(el);
    return () => { gsap.killTweensOf(el); };
  }, []);

  const isCompact = density === 'compact';
  const isDone = quick.status === 'done';
  const urgentOpen = quick.priority === 'urgent' && !isDone;

  return (
    <article
      ref={itemRef}
      className={`
        group relative flex flex-wrap items-center rounded-tm bg-surface-2 border transition-colors duration-150
        before:absolute before:start-0 before:top-2.5 before:bottom-2.5 before:w-[3px] before:rounded-e-[3px]
        ${TASK_PRIORITY[quick.priority].bar}
        ${urgentOpen ? 'border-tone-red/35 hover:border-tone-red/60' : 'border-line hover:border-line-strong'}
        ${isCompact ? 'gap-x-3 gap-y-1.5 py-2 px-3' : 'gap-3 py-3 px-3.5'}
      `}
    >
      <div className="flex flex-[1_1_280px] items-center gap-3 min-w-0">
        <TaskCheck quick={quick} />
        {/* dir="auto": Hebrew keeps its word order and loses its END to the ellipsis, not its start;
            the alignment follows the page (text-start would follow the title's own direction), so a short
            title stays next to the check ring whatever its language */}
        <h4
          dir="auto"
          className={`flex-1 min-w-0 truncate ltr:text-left rtl:text-right font-semibold ${isCompact ? 'text-sm' : 'text-[15px]'} ${
            isDone ? 'line-through text-ink-faint' : 'text-ink'
          }`}
          title={task.description ? `${task.task}\n${task.description}` : task.task}
        >
          {task.task}
        </h4>
        <TaskActions
          quick={quick}
          onEdit={() => onEdit?.(task)}
          onDelete={() => onDelete?.(task._id)}
        />
      </div>

      {/* On phones the pills always wrap → indent them under the title (22px check + 12px gap) */}
      <TaskPills
        task={task}
        quick={quick}
        teamLabel={teamLabel}
        assignee={assignee}
        project={project}
        maxTags={isCompact ? 2 : 3}
        trailing={<StatusStepButton quick={quick} />}
        className="max-md:ps-[34px] max-md:w-full"
      />

      {quick.popups}
    </article>
  );
};

export default TaskListItem;
