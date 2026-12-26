'use client';

import React, { useCallback, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { Task } from '@/types/types';
import type { ProjectStage } from '@/types/project';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/ToastProvider';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { collectBoardTags } from '@/components/tasks/taskFilters';
import { sortMilestones } from '@/lib/projectRules';
import { ApiError } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import type { IconName } from '@/components/ui/Icon';
import {
  LIVE_BOARD_VIEWS,
  NO_FILTERS,
  effectiveFilters,
  filterTasks,
  hrefWithView,
  isFiltering,
  parseLiveBoardView,
  type BoardFilters,
  type LiveBoardView,
} from '@/components/projects/board/boardModel';
import { BoardEmpty, Segmented, type SegmentOption } from '@/components/projects/board/BoardPieces';
import BoardToolbar from '@/components/projects/board/BoardToolbar';
import MilestonesView from '@/components/projects/board/MilestonesView';
import StageBoardView from '@/components/projects/board/StageBoardView';
import TableView from '@/components/projects/board/TableView';

const VIEW_ICON: Record<LiveBoardView, IconName> = { milestones: 'flag', board: 'columns', table: 'table' };

/**
 * The project page's live board (Stage 4, PB): Milestones / Board / Table over the project's tasks, the view
 * in the URL (?view=, replaced in place — other parameters such as ?task= kept), one set of filters for
 * every view, "New task". Everything comes from the project workspace (PO's page provides it); tickets open
 * through it (PD's drawer). Read-only when the workspace says so (an archived project, a read-only member).
 */
export default function ProjectLiveBoard() {
  const ws = useProjectWorkspace();
  const toast = useToast();
  const t = useT();
  const words = t.projects.board;
  const viewOptions: ReadonlyArray<SegmentOption<LiveBoardView>> = LIVE_BOARD_VIEWS.map((value) => ({
    value,
    label: words.views[value],
    icon: VIEW_ICON[value],
  }));
  const headingId = useId();
  const sectionRef = useRef<HTMLElement>(null);

  // The view: the URL's, followed when it changes (a link with ?view=table while the page is open); a click
  // sets it locally and replaces the URL (null state → Next keeps useSearchParams in step, no navigation)
  const searchParams = useSearchParams();
  const urlView = parseLiveBoardView(searchParams?.get('view'));
  const [view, setView] = useState<LiveBoardView>(urlView);
  const [seenUrlView, setSeenUrlView] = useState<LiveBoardView>(urlView);
  if (urlView !== seenUrlView) {
    setSeenUrlView(urlView);
    setView(urlView);
  }
  const selectView = (next: LiveBoardView) => {
    setView(next);
    window.history.replaceState(null, '', hrefWithView(window.location.href, next));
  };

  // Filters (every view)
  const [filters, setFilters] = useState<BoardFilters>(NO_FILTERS);
  const milestones = useMemo(() => sortMilestones(ws.milestones), [ws.milestones]);
  const boardTags = useMemo(() => collectBoardTags(ws.tasks), [ws.tasks]);
  const applied = effectiveFilters(filters, { milestones, members: ws.team.members, boardTags });
  const filtering = isFiltering(applied);
  const stages = ws.project.stages;
  const shown = filterTasks(ws.tasks, applied, stages, milestones);
  const total = ws.tasks.length;

  const clearFilters = () => {
    // The empty state's button goes away with the filters → focus to the search field, not to <body>
    sectionRef.current?.querySelector<HTMLElement>('input[type="search"]')?.focus();
    setFilters(NO_FILTERS);
  };

  // One polite message at a time; the same text twice is still read (a zero-width mark alternates)
  const [message, setMessage] = useState({ text: '', n: 0 });
  const announce = useCallback((text: string) => setMessage((prev) => ({ text, n: prev.n + 1 })), []);

  /** A single change: the workspace shows it at once (and puts it back on failure) — success is announced, a failure toasted */
  const saveTask = (task: Task, patch: Partial<Task>, done: string, failure = words.updateFailed(task.task)) =>
    ws.updateTask(task._id, patch).then(
      () => announce(done),
      (error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return; // AuthContext says "session expired"
        toast.error(`${failure}: ${errorMessage(error, t.common.somethingWentWrong)}`); // i18n-ok: both parts translated
      }
    );
  const moveTask = (task: Task, stage: ProjectStage) =>
    saveTask(task, { stageId: stage.id }, words.moved(task.task, stage.name), words.moveFailed(task.task, stage.name));

  const newTask = ws.can.createTask ? () => ws.openNewTicket() : null;

  let body: React.ReactNode;
  if (total === 0 && ws.tasksLoading) {
    // First load still running: placeholders, not "No tasks yet"
    body = (
      <Skeleton label={t.projects.loadingTasks} className="flex flex-col gap-2.5">
        {[0, 1, 2].map((i) => (
          <SkeletonBlock key={i} className="h-14 rounded-tm border border-line" />
        ))}
      </Skeleton>
    );
  } else if (total === 0 && ws.tasksError) {
    // The page shows the error with "Try again" above; an empty board here would say the wrong thing
    body = null;
  } else if (total === 0 && (view !== 'milestones' || milestones.length === 0 || filtering)) {
    body = (
      <BoardEmpty
        title={t.projects.noTasksYet}
        body={newTask ? words.emptyCanCreate : words.emptyReadOnly}
        action={newTask ? { label: t.projects.newTask, onClick: newTask, primary: true, icon: 'plus' } : null}
      />
    );
  } else if (filtering && shown.length === 0) {
    body = (
      <BoardEmpty
        title={words.noMatchTitle}
        body={words.noMatchBody}
        action={{ label: words.clearFilters, onClick: clearFilters, icon: 'x' }}
      />
    );
  } else if (view === 'board') {
    body = <StageBoardView tasks={shown} onMoveTask={moveTask} />;
  } else if (view === 'table') {
    body = <TableView tasks={shown} onSaveTask={saveTask} announce={announce} />;
  } else {
    body = <MilestonesView tasks={shown} filtering={filtering} />;
  }

  return (
    <section ref={sectionRef} aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3.5">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <h2 id={headingId} className="me-auto font-display text-lg font-bold text-ink">
          {words.heading}
        </h2>
        <Segmented
          label={words.viewLabel}
          options={viewOptions}
          value={view}
          onChange={selectView}
          stretch
          className="order-last w-full md:order-none md:w-auto"
        />
        {/* "New task" lives in the page header (one per page); the board adds in context: "+" per column,
            "Add task" per milestone group, and the empty state's button */}
      </header>

      <BoardToolbar
        filters={applied}
        onChange={setFilters}
        milestones={milestones}
        members={ws.team.members}
        myId={ws.myId}
        boardTags={boardTags}
        filtering={filtering}
        onClear={() => setFilters(NO_FILTERS)}
      />

      <p className="sr-only" aria-live="polite">
        {filtering ? words.shownCount(shown.length, total) : t.projects.tasks(total)}
      </p>
      <p className="sr-only" aria-live="polite">
        {message.text}
        {message.n % 2 ? '\u200b' : ''}
      </p>

      <div className="min-w-0 motion-safe:animate-[fadeIn_0.2s_ease-out]" key={view}>
        {body}
      </div>
    </section>
  );
}
