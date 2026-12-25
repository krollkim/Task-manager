'use client';

import React, { useCallback, useMemo } from 'react';
import type { Task } from '@/types/types';
import { apiFetch } from '@/services/http';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import TicketDrawerView from './TicketDrawerView';
import type { TicketSource } from './ticketSource';
import { withTaskParam } from './ticketFormat';

// Stage 4 — the ticket drawer on the project page: mounted once by the page (PO), no props; opens from
// useProjectWorkspace().ticket (?task=<id>, or "+ Add task" → a new one). The drawer reads the workspace
// through a TicketSource, the same contract the standalone drawer (StandaloneTicketDrawer.tsx) builds for
// project tasks opened from elsewhere.

export default function TicketDrawer() {
  const workspace = useProjectWorkspace();
  const loadTask = useCallback((taskId: string) => apiFetch<Task>(`/api/tasks/${encodeURIComponent(taskId)}`), []);
  const linkTo = useCallback((taskId: string) => withTaskParam(window.location.href, taskId), []);

  const source = useMemo<TicketSource>(
    () => ({
      team: workspace.team,
      myId: workspace.myId,
      project: workspace.project,
      milestones: workspace.milestones,
      tasks: workspace.tasks,
      archived: !!workspace.project.archivedAt,
      canCreate: workspace.can.createTask,
      taskAccess: workspace.taskAccess,
      loadTask,
      createTask: workspace.createTask,
      updateTask: workspace.updateTask,
      deleteTask: workspace.deleteTask,
      openTicket: workspace.openTicket,
      linkTo,
    }),
    [
      linkTo,
      loadTask,
      workspace.can.createTask,
      workspace.createTask,
      workspace.deleteTask,
      workspace.milestones,
      workspace.myId,
      workspace.openTicket,
      workspace.project,
      workspace.taskAccess,
      workspace.tasks,
      workspace.team,
      workspace.updateTask,
    ]
  );

  return <TicketDrawerView ticket={workspace.ticket} onClose={workspace.closeTicket} source={source} />;
}
