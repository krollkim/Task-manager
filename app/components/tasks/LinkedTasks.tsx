'use client';

import React, { useEffect, useState } from 'react';
import type { Task } from '@/types/types';
import { apiFetch } from '@/services/http';
import { usePulse } from '@/components/live/PulseProvider';
import { TaskIcon } from '@/components/tasks/TaskIcons';
import { TASK_STATUS } from '@/components/tasks/taskVisuals';

interface LinkedTasksProps {
  kind: 'note' | 'meeting';
  /** The note id, or the meeting's series id (an occurrence's `recurringId`) — null: nothing to ask */
  id: string | null | undefined;
  /** Load only while the sheet is open */
  open: boolean;
}

interface Loaded {
  key: string;
  tasks: Task[];
}

/**
 * "Linked tasks" in the note / meeting sheet (wave 7): the user's personal tasks that link to this note /
 * meeting, read-only (title + status in words). Nothing at all when none link to it, so sheets of unlinked
 * notes look exactly as before; a failed load shows nothing either — it's extra information, not the form.
 */
export default function LinkedTasks({ kind, id, open }: LinkedTasksProps) {
  const { version } = usePulse();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = open && id ? `${kind}:${id}` : null;

  useEffect(() => {
    if (!key || !id) return;
    let cancelled = false;
    const param = kind === 'note' ? 'linkedNote' : 'linkedMeeting';
    apiFetch<Task[]>(`/api/tasks?${param}=${encodeURIComponent(id)}`, {}, 'Couldn’t load the linked tasks').then(
      (tasks) => {
        if (!cancelled) setLoaded({ key, tasks: Array.isArray(tasks) ? tasks : [] });
      },
      () => {
        if (!cancelled) setLoaded({ key, tasks: [] });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [key, id, kind, version]);

  // An answer for another note / meeting (the sheet was reopened for a different one) is not shown
  const tasks = loaded && loaded.key === key ? loaded.tasks : [];
  if (!key || tasks.length === 0) return null;

  return (
    <section aria-labelledby={`linked-tasks-${kind}`} className="mb-3 flex flex-col gap-1.5">
      <h3 id={`linked-tasks-${kind}`} className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <TaskIcon name="link" className="h-3.5 w-3.5" />
        Linked tasks <span className="font-normal text-ink-faint">· {tasks.length}</span>
      </h3>
      <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto [scrollbar-width:thin]">
        {tasks.map((task) => {
          const status = TASK_STATUS[task.status] ?? TASK_STATUS.todo;
          return (
            <li
              key={task._id}
              className="flex min-h-9 items-center gap-2 rounded-tm-sm border border-type-task/25 bg-type-task/[0.06] px-2.5 py-1"
            >
              <span
                className={`min-w-0 flex-1 truncate text-sm ${task.status === 'done' ? 'text-ink-faint line-through' : 'text-ink'}`}
              >
                {task.task}
              </span>
              <span className={`inline-flex h-6 flex-none items-center rounded-full border px-2 text-xs ${status.pill}`}>
                {status.label}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
