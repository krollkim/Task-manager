'use client';

import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Task } from '@/types/types';
import SideDrawer from '@/components/ui/SideDrawer';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Skeleton, SkeletonBlock, SkeletonLine } from '@/components/ui/Skeleton';
import RichTextEditor, { type RichTextEditorHandle } from '@/components/editor/RichTextEditor';
import RichTextView from '@/components/editor/RichTextView';
import { ApiError } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { addTags } from '@/components/tasks/tagRules';
import { PROJECT_COLOR_HEX, TASK_TYPE_ICON } from '@/components/projects/projectVisuals';
import type { TicketState } from '@/components/projects/projectWorkspace';
import { useLocale, useT } from '@/i18n/LocaleContext';
import TicketFields from './TicketFields';
import type { TicketSource, TicketSourceStatus } from './ticketSource';
import {
  createBody,
  fieldValuesOf,
  newTicketValues,
  patchFor,
  projectTaskPath,
  ticketMetaLine,
  type TicketFieldName,
  type TicketFieldValues,
} from './ticketFormat';

// Stage 4 — the ticket drawer (decision 8): a side panel (phone: full screen) for a project task. Works from
// a TicketSource: the project page's workspace (TicketDrawer.tsx) or a task loaded on its own
// (StandaloneTicketDrawer.tsx). 'view' shows what the list already knows at once and loads the task in full
// (its content); every field saves on its own (selects at once, text on leaving / Enter, dates when the day is
// complete, the content after a pause) — a failure is a toast with the server's sentence and the field shows
// the stored value again. 'new' is a form; "Create task" creates it and shows it like any other ticket.

export interface TicketDrawerViewProps {
  ticket: TicketState | null;
  onClose: () => void;
  source: TicketSource | null;
  /** The standalone drawer: still loading its source, the task is gone, or loading failed */
  sourceStatus?: TicketSourceStatus;
}

const ticketKey = (ticket: TicketState | null) =>
  !ticket ? null : ticket.mode === 'view' ? `view:${ticket.taskId}` : `new:${JSON.stringify(ticket.defaults ?? {})}`;

const NO_ACCESS = { edit: false, status: false, delete: false };

const ICON_BUTTON =
  'focus-ring grid h-10 w-10 flex-none place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 md:h-9 md:w-9';
const BUTTON = 'focus-ring h-10 rounded-tm-sm px-4 text-sm font-semibold transition-colors';
const SECTION_HEADING = 'mb-2 font-display text-sm font-bold text-ink';

/** The panel hands the drawer what to do just before it closes / right after it opened (null = nothing) */
export type Register = (fn: (() => void) | null) => void;

/** A textarea as tall as its text (the title and summary) */
const AutoTextarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function AutoTextarea(props, ref) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement, []);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [props.value]);
  return <textarea {...props} rows={1} ref={inner} />;
});

// ---------------------------------------------------------------------------------------------------------
// Header

function DrawerHeader({
  source,
  taskType,
  title,
  onClose,
  actions,
}: {
  source: TicketSource | null;
  taskType: Task['taskType'];
  title: string;
  onClose: () => void;
  actions?: React.ReactNode;
}) {
  const t = useT();
  const type = taskType ?? 'task';
  const project = source?.project;
  return (
    <div className="sticky top-0 z-10 flex flex-none items-center gap-2 border-b border-line bg-surface px-4 py-3 md:px-5">
      <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-tm-sm bg-white/[0.05] text-ink-muted">
        <Icon name={TASK_TYPE_ICON[type]} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 dir="auto" className="sr-only">
          {title}
        </h2>
        {project ? (
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
            <span aria-hidden="true" className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: PROJECT_COLOR_HEX[project.color] }} />
            {source?.projectHref ? (
              <a href={source.projectHref} dir="auto" className="focus-ring truncate rounded hover:text-ink hover:underline">
                {project.name}
              </a>
            ) : (
              <span dir="auto" className="truncate">
                {project.name}
              </span>
            )}
          </p>
        ) : (
          <SkeletonLine lineClassName="h-4" className="h-3 w-32" />
        )}
        <p className="text-sm font-semibold text-ink">{t.projects.taskType[type]}</p>
      </div>
      {actions}
      <button type="button" onClick={onClose} aria-label={t.common.close} title={t.common.close} className={ICON_BUTTON}>
        <Icon name="x" className="h-5 w-5" />
      </button>
    </div>
  );
}

function Notice({ icon = 'lock', children }: { icon?: 'lock' | 'archive' | 'info'; children: React.ReactNode }) {
  return (
    <p className="mb-4 flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3 py-2.5 text-[13px] text-ink-muted">
      <Icon name={icon} className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
      <span>{children}</span>
    </p>
  );
}

function BodySkeleton() {
  const t = useT();
  return (
    <Skeleton label={t.projects.ticket.loadingTask} className="px-4 py-5 md:px-6">
      <SkeletonLine lineClassName="h-9" className="h-6 w-3/4" />
      <SkeletonLine lineClassName="h-6" className="mt-2 h-3.5 w-1/2" />
      <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <SkeletonBlock className="h-3 w-20 rounded" />
            <SkeletonBlock className="h-9 flex-1 rounded-lg" />
          </div>
        ))}
      </div>
      <SkeletonBlock className="mt-8 h-40 rounded-tm-sm" />
    </Skeleton>
  );
}

function EditorSkeleton() {
  const t = useT();
  return (
    <Skeleton label={t.projects.ticket.loadingDetails}>
      <SkeletonBlock className="mb-2 h-11 rounded-tm-sm" />
      <SkeletonBlock className="h-36 rounded-tm-sm" />
    </Skeleton>
  );
}

function Gone({ message, children, onClose }: { message: string; children?: React.ReactNode; onClose: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-muted">
        <Icon name="info" className="h-6 w-6" />
      </span>
      <p role="alert" className="font-display text-base font-bold text-ink">
        {message}
      </p>
      {children}
      <button type="button" onClick={onClose} className={`${BUTTON} mt-1 border border-line-strong text-ink hover:bg-white/[0.06]`}>
        {t.common.close}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// An existing ticket

type FullState = { kind: 'loading' } | { kind: 'ready'; task: Task } | { kind: 'missing' } | { kind: 'error'; message: string };

const timeOf = (value: string | Date | null | undefined) => (value ? new Date(value).getTime() || 0 : 0);

function TicketView({
  source,
  taskId,
  onClose,
  registerBeforeClose,
  focusDetails,
}: {
  source: TicketSource;
  taskId: string;
  onClose: () => void;
  registerBeforeClose: Register;
  focusDetails: boolean;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const { locale, t } = useLocale();
  const words = t.projects.ticket;
  const idBase = `ticket${useId().replace(/:/g, '')}`;
  const { loadTask, updateTask, deleteTask, taskAccess, linkTo } = source;

  const listTask = source.tasks.find((item) => item._id === taskId);
  // The standalone drawer's list is the full task; any other list is a summary, whatever it carries now
  const listIsFull = !!listTask && source.tasksAreFull === true;

  const [full, setFull] = useState<FullState>({ kind: 'loading' });
  const fullUpdatedRef = useRef<number>(-1);
  const requestRef = useRef(0);
  const deletingRef = useRef(false);
  const [deleting, setDeleting] = useState(false);

  const keepFull = useCallback((task: Task) => {
    fullUpdatedRef.current = timeOf(task.updatedAt);
    setFull((prev) => ({
      kind: 'ready',
      // An answer without content (shouldn't happen — PATCH answers carry it) keeps the content we had
      task: task.content === undefined && prev.kind === 'ready' ? { ...task, content: prev.task.content } : task,
    }));
  }, [setFull]);

  const load = useCallback(() => {
    const request = ++requestRef.current;
    loadTask(taskId).then(
      (task) => {
        if (request === requestRef.current) keepFull(task);
      },
      (error: unknown) => {
        if (request !== requestRef.current) return;
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) setFull({ kind: 'missing' });
        else setFull({ kind: 'error', message: errorMessage(error, words.loadFailed) });
      }
    );
  }, [keepFull, loadTask, setFull, taskId, words.loadFailed]);

  // Load the task in full; again when the list says it changed since (someone else's edit, the pulse)
  const listUpdated = timeOf(listTask?.updatedAt);
  useEffect(() => {
    if (listIsFull || deletingRef.current) return;
    if (fullUpdatedRef.current >= 0 && listUpdated <= fullUpdatedRef.current) return;
    load();
  }, [listIsFull, listUpdated, load]);

  // It was in the list and isn't any more (deleted / moved elsewhere): ask the server
  const wasListedRef = useRef(false);
  const listed = !!listTask;
  useEffect(() => {
    if (listed) wasListedRef.current = true;
    else if (wasListedRef.current && !deletingRef.current) {
      wasListedRef.current = false;
      load();
    }
  }, [listed, load]);

  const fullTask = listIsFull ? listTask : full.kind === 'ready' ? full.task : undefined;
  const task: Task | undefined = listTask ? { ...(fullTask ?? {}), ...listTask, content: fullTask?.content } : fullTask;
  // The list says there are no details: the editor can show at once (the full answer still updates it)
  const contentReady = fullTask !== undefined || listTask?.hasContent === false;

  const access = task ? taskAccess(task) : NO_ACCESS;
  const canEdit = access.edit;
  const canChangeStage = access.edit || access.status;

  // ---- saving

  const save = useCallback(
    async (patch: Partial<Task>) => {
      try {
        const updated = await updateTask(taskId, patch);
        keepFull(updated);
        return true;
      } catch (error) {
        toast.error(errorMessage(error, words.saveFailed));
        return false;
      }
    },
    [keepFull, taskId, toast, updateTask, words.saveFailed]
  );

  const saveContent = useCallback(
    async (content: Task['content']) => {
      const updated = await updateTask(taskId, { content });
      keepFull(updated);
    },
    [keepFull, taskId, updateTask]
  );

  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [summaryDraft, setSummaryDraft] = useState<string | null>(null);
  const tagDraftRef = useRef('');

  const commitTitle = () => {
    if (titleDraft === null || !task) return;
    setTitleDraft(null);
    const next = titleDraft.replace(/\s+/g, ' ').trim();
    if (!next) {
      toast.error(words.titleEmpty);
      return;
    }
    if (next !== task.task) void save({ task: next });
  };

  const commitSummary = () => {
    if (summaryDraft === null || !task) return;
    setSummaryDraft(null);
    const next = summaryDraft.trim();
    if (next !== (task.description ?? '').trim()) void save({ description: next });
  };

  const commitTagDraft = () => {
    if (!task || !tagDraftRef.current.trim()) return;
    const result = addTags(task.tags ?? [], tagDraftRef.current, t);
    tagDraftRef.current = '';
    if (result.error) toast.error(words.tagsError(result.error));
    else if (result.added.length > 0) void save({ tags: result.tags });
  };

  // Closing with text typed but not committed yet: commit it (blur may not come before the panel goes)
  useEffect(() => {
    registerBeforeClose(() => {
      commitTitle();
      commitSummary();
      commitTagDraft();
    });
  });
  useEffect(() => () => registerBeforeClose(null), [registerBeforeClose]);

  const onField = <K extends TicketFieldName>(name: K, value: TicketFieldValues[K]) => {
    void save(patchFor(name, value));
  };

  // ---- header actions

  const copyLink = async () => {
    const url = linkTo(taskId);
    try {
      await navigator.clipboard.writeText(url);
      toast.success(words.linkCopied);
    } catch {
      toast.error(words.copyFailed);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    const ok = await confirm({
      title: words.deleteTitle,
      message: words.deleteMessage(task.task),
      confirmLabel: t.common.delete,
      danger: true,
    });
    if (!ok) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      await deleteTask(taskId);
      toast.success(words.deleted);
      onClose();
    } catch (error) {
      deletingRef.current = false;
      setDeleting(false);
      toast.error(errorMessage(error, t.projects.errors.deleteTask));
    }
  };

  // ---- focus the details after "Create task" (the form's button is gone)

  const editorRef = useRef<RichTextEditorHandle>(null);
  const focusedOnce = useRef(false);
  useEffect(() => {
    if (!focusDetails || focusedOnce.current || !contentReady) return;
    focusedOnce.current = true;
    if (editorRef.current) editorRef.current.focus();
    else document.getElementById(`${idBase}-title`)?.focus();
  }, [contentReady, focusDetails, idBase]);

  const tagSuggestions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of source.tasks) for (const tag of item.tags ?? []) if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
    return [...seen.values()];
  }, [source.tasks]);

  // ---- render

  const header = (
    <DrawerHeader
      source={source}
      taskType={task?.taskType}
      title={task?.task || words.task}
      onClose={onClose}
      actions={
        task && full.kind !== 'missing' ? (
          <>
            <button type="button" onClick={copyLink} aria-label={words.copyLink} title={words.copyLink} className={ICON_BUTTON}>
              <Icon name="link" className="h-[18px] w-[18px]" />
            </button>
            {access.delete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                aria-label={words.deleteTask}
                title={words.deleteTask}
                className={`${ICON_BUTTON} hover:text-red-300`}
              >
                <Icon name="trash" className="h-[18px] w-[18px]" />
              </button>
            )}
          </>
        ) : null
      }
    />
  );

  if (full.kind === 'missing' && !deleting) {
    return (
      <>
        {header}
        <Gone message={words.gone} onClose={onClose}>
          <p className="max-w-sm text-sm text-ink-muted">{words.goneBody}</p>
        </Gone>
      </>
    );
  }
  if (!task) {
    return (
      <>
        {header}
        {full.kind === 'error' ? (
          <Gone message={full.message} onClose={onClose}>
            <button
              type="button"
              onClick={() => {
                setFull({ kind: 'loading' });
                load();
              }}
              className={`${BUTTON} bg-grad text-white hover:brightness-110`}
            >
              {t.common.tryAgain}
            </button>
          </Gone>
        ) : (
          <BodySkeleton />
        )}
      </>
    );
  }
  if (fullTask && (fullTask.projectId ?? null) !== source.project._id) {
    return (
      <>
        {header}
        <Gone message={words.movedAway} onClose={onClose}>
          {fullTask.projectId && (
            <a
              href={projectTaskPath(source.team.workspaceId, fullTask.projectId, taskId)}
              className="focus-ring rounded text-sm font-semibold text-blue-300 underline underline-offset-2"
            >
              {words.openInProject}
            </a>
          )}
        </Gone>
      </>
    );
  }

  const values = fieldValuesOf(task, source.project.stages, source.milestones);
  const meta = ticketMetaLine(task, source.team.members, source.myId, undefined, locale, t);

  return (
    <>
      {header}
      <div className="px-4 pb-8 pt-5 md:px-6">
        {source.archived ? (
          <Notice icon="archive">{words.archivedNotice}</Notice>
        ) : !canEdit ? (
          <Notice>{access.status ? words.stageOnlyNotice : words.readOnlyNotice}</Notice>
        ) : null}

        <label htmlFor={`${idBase}-title`} className="sr-only">
          {words.title}
        </label>
        {canEdit ? (
          <AutoTextarea
            id={`${idBase}-title`}
            dir="auto"
            value={titleDraft ?? task.task}
            onFocus={() => setTitleDraft(task.task)}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitTitle();
              }
            }}
            placeholder={words.titlePlaceholder}
            className="-mx-2 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-tm-sm border border-transparent bg-transparent px-2 py-1 font-display text-xl font-bold leading-snug text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-2xl"
          />
        ) : (
          <p id={`${idBase}-title`} dir="auto" className="font-display text-xl font-bold leading-snug text-ink [overflow-wrap:anywhere] md:text-2xl">
            {task.task}
          </p>
        )}

        <label htmlFor={`${idBase}-summary`} className="sr-only">
          {words.summary}
        </label>
        {canEdit ? (
          <AutoTextarea
            id={`${idBase}-summary`}
            dir="auto"
            value={summaryDraft ?? task.description ?? ''}
            onFocus={() => setSummaryDraft(task.description ?? '')}
            onChange={(event) => setSummaryDraft(event.target.value)}
            onBlur={commitSummary}
            placeholder={words.summaryPlaceholder}
            className="-mx-2 mt-1 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-tm-sm border border-transparent bg-transparent px-2 py-1.5 text-base leading-relaxed text-ink-muted outline-none transition-colors placeholder:text-ink-faint hover:border-line focus:border-tone-primary focus:text-ink focus:ring-1 focus:ring-tone-primary md:text-sm"
          />
        ) : task.description ? (
          <p id={`${idBase}-summary`} dir="auto" className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-muted [overflow-wrap:anywhere]">
            {task.description}
          </p>
        ) : null}

        <section aria-labelledby={`${idBase}-props`} className="mt-5">
          <h3 id={`${idBase}-props`} className="sr-only">
            {words.properties}
          </h3>
          <TicketFields
            idBase={idBase}
            values={values}
            onField={onField}
            stages={source.project.stages}
            milestones={source.milestones}
            members={source.team.members}
            myId={source.myId}
            canEdit={canEdit}
            canChangeStage={canChangeStage}
            tagSuggestions={tagSuggestions}
            onTagDraftChange={(text) => {
              tagDraftRef.current = text;
            }}
          />
        </section>

        <section aria-labelledby={`${idBase}-details`} className="mt-7">
          <h3 id={`${idBase}-details`} className={SECTION_HEADING}>
            {words.details}
          </h3>
          {!contentReady ? (
            <EditorSkeleton />
          ) : canEdit ? (
            <RichTextEditor
              ref={editorRef}
              value={fullTask?.content ?? null}
              onSave={saveContent}
              label={words.details}
              labelledBy={`${idBase}-details`}
              onLostChanges={(message) => toast.error(words.detailsNotSaved(message))}
            />
          ) : (
            <RichTextView content={fullTask?.content} empty={<p className="text-sm text-ink-muted">{words.noDetails}</p>} />
          )}
        </section>

        {meta && <p className="mt-6 border-t border-line pt-3 text-xs text-ink-muted">{meta}</p>}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// A new ticket

function NewTicket({
  source,
  defaults,
  onClose,
  onCreated,
  registerBeforeClose,
  registerAfterOpen,
}: {
  source: TicketSource;
  defaults: Partial<Task>;
  onClose: () => void;
  onCreated: (taskId: string) => void;
  registerBeforeClose: Register;
  registerAfterOpen: Register;
}) {
  const t = useT();
  const words = t.projects.ticket;
  const idBase = `newticket${useId().replace(/:/g, '')}`;
  const { createTask } = source;
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [values, setValues] = useState<TicketFieldValues>(() =>
    newTicketValues(defaults, source.project.stages, source.milestones, source.team.members.map((m) => m.user.id))
  );
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const tagDraftRef = useRef('');
  const editorRef = useRef<RichTextEditorHandle>(null);
  const titleRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    registerAfterOpen(() => titleRef.current?.focus());
    registerBeforeClose(null); // nothing is saved until "Create task"
    return () => registerAfterOpen(null);
  }, [registerAfterOpen, registerBeforeClose]);

  const create = async () => {
    if (!title.trim() || creating) return;
    let tags = values.tags;
    if (tagDraftRef.current.trim()) {
      const added = addTags(tags, tagDraftRef.current, t);
      if (added.error) {
        setError(words.tagsError(added.error));
        return;
      }
      tags = added.tags;
    }
    setCreating(true);
    setError('');
    try {
      const created = await createTask(createBody(title, summary, { ...values, tags }, editorRef.current?.read() ?? null));
      onCreated(created._id);
    } catch (err) {
      setError(errorMessage(err, words.createFailed));
      setCreating(false);
    }
  };

  if (!source.canCreate) {
    return (
      <>
        <DrawerHeader source={source} taskType="task" title={t.projects.newTask} onClose={onClose} />
        <Gone message={source.archived ? words.projectArchived : words.cantAdd} onClose={onClose} />
      </>
    );
  }

  const tagSuggestions = Array.from(new Set(source.tasks.flatMap((item) => item.tags ?? [])));

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
      className="flex min-h-full flex-col"
    >
      <DrawerHeader source={source} taskType={values.taskType} title={t.projects.newTask} onClose={onClose} />
      <div className="flex-1 px-4 pb-6 pt-5 md:px-6">
        <label htmlFor={`${idBase}-title`} className="mb-1 block text-xs font-medium text-ink-muted">
          {words.title}
        </label>
        <AutoTextarea
          id={`${idBase}-title`}
          ref={titleRef}
          dir="auto"
          value={title}
          onChange={(event) => setTitle(event.target.value.replace(/[\r\n]+/g, ' '))}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void create();
            }
          }}
          placeholder={words.newTitlePlaceholder}
          required
          aria-required="true"
          className="block w-full resize-none overflow-hidden rounded-tm-sm border border-line bg-white/[0.03] px-3 py-2 font-display text-xl font-bold leading-snug text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary"
        />
        <label htmlFor={`${idBase}-summary`} className="mb-1 mt-3 block text-xs font-medium text-ink-muted">
          {words.summary} <span className="font-normal text-ink-faint">· {words.optional}</span>
        </label>
        <AutoTextarea
          id={`${idBase}-summary`}
          dir="auto"
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          placeholder={words.newSummaryPlaceholder}
          className="block w-full resize-none overflow-hidden rounded-tm-sm border border-line bg-white/[0.03] px-3 py-2 text-base leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-sm"
        />

        <section aria-labelledby={`${idBase}-props`} className="mt-5">
          <h3 id={`${idBase}-props`} className="sr-only">
            {words.properties}
          </h3>
          <TicketFields
            idBase={idBase}
            values={values}
            onField={(name, value) => setValues((prev) => ({ ...prev, [name]: value }))}
            stages={source.project.stages}
            milestones={source.milestones}
            members={source.team.members}
            myId={source.myId}
            canEdit
            canChangeStage
            tagSuggestions={tagSuggestions}
            onTagDraftChange={(text) => {
              tagDraftRef.current = text;
            }}
          />
        </section>

        <section aria-labelledby={`${idBase}-details`} className="mt-7">
          <h3 id={`${idBase}-details`} className={SECTION_HEADING}>
            {words.details} <span className="font-body text-xs font-normal text-ink-faint">· {words.optional}</span>
          </h3>
          <RichTextEditor ref={editorRef} value={null} label={words.details} labelledBy={`${idBase}-details`} />
        </section>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-none flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3 md:px-6">
        {error && (
          <p role="alert" className="me-auto min-w-0 text-sm text-red-300">
            {error}
          </p>
        )}
        <button type="button" onClick={onClose} className={`${BUTTON} text-ink-muted hover:bg-white/5 hover:text-ink`}>
          {t.common.cancel}
        </button>
        <button
          type="submit"
          disabled={!title.trim() || creating}
          className={`${BUTTON} bg-grad text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100`}
        >
          {creating ? words.creating : words.create}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------------------------------------

export interface TicketBodyProps {
  ticket: TicketState;
  /** One per ticket: a new key remounts the panel (nothing typed for one task carries over to another) */
  ticketKey: string;
  source: TicketSource | null;
  sourceStatus: TicketSourceStatus;
  onClose: () => void;
  registerBeforeClose: Register;
  registerAfterOpen: Register;
  /** The task just created from the form — its ticket puts focus in the details */
  focusDetailsFor: string | null;
  onCreated: (taskId: string) => void;
}

/** What the drawer shows for a ticket (exported for tests: react-modal renders nothing without a DOM) */
export function TicketBody({
  ticket,
  ticketKey: key,
  source,
  sourceStatus,
  onClose,
  registerBeforeClose,
  registerAfterOpen,
  focusDetailsFor,
  onCreated,
}: TicketBodyProps) {
  const t = useT();
  if (!source || sourceStatus !== 'ready') {
    return (
      <>
        <DrawerHeader source={null} taskType="task" title={t.projects.ticket.task} onClose={onClose} />
        {sourceStatus === 'missing' ? (
          <Gone message={t.projects.ticket.gone} onClose={onClose}>
            <p className="max-w-sm text-sm text-ink-muted">{t.projects.ticket.goneBody}</p>
          </Gone>
        ) : typeof sourceStatus === 'object' ? (
          <Gone message={sourceStatus.error} onClose={onClose}>
            <button type="button" onClick={sourceStatus.retry} className={`${BUTTON} bg-grad text-white hover:brightness-110`}>
              {t.common.tryAgain}
            </button>
          </Gone>
        ) : (
          <BodySkeleton />
        )}
      </>
    );
  }
  if (ticket.mode === 'view') {
    return (
      <TicketView
        key={key}
        source={source}
        taskId={ticket.taskId}
        onClose={onClose}
        registerBeforeClose={registerBeforeClose}
        focusDetails={focusDetailsFor === ticket.taskId}
      />
    );
  }
  return (
    <NewTicket
      key={key}
      source={source}
      defaults={ticket.defaults ?? {}}
      onClose={onClose}
      registerBeforeClose={registerBeforeClose}
      registerAfterOpen={registerAfterOpen}
      onCreated={onCreated}
    />
  );
}

// ---------------------------------------------------------------------------------------------------------

export default function TicketDrawerView({ ticket, onClose, source, sourceStatus = 'ready' }: TicketDrawerViewProps) {
  const t = useT();
  // What the drawer shows stays while it fades out (ticket is null by then)
  const key = ticketKey(ticket);
  const [shown, setShown] = useState<{ key: string; ticket: TicketState } | null>(ticket && key ? { key, ticket } : null);
  if (ticket && key && key !== shown?.key) setShown({ key, ticket });

  const beforeClose = useRef<(() => void) | null>(null);
  const afterOpen = useRef<(() => void) | null>(null);
  const registerBeforeClose = useCallback<Register>((fn) => {
    beforeClose.current = fn;
  }, []);
  const registerAfterOpen = useCallback<Register>((fn) => {
    afterOpen.current = fn;
  }, []);
  // The task just created from the form: its ticket focuses the details (the form's button is gone)
  const [createdId, setCreatedId] = useState<string | null>(null);

  const requestClose = () => {
    beforeClose.current?.();
    onClose();
  };

  const current = shown?.ticket ?? null;
  const listTitle =
    current?.mode === 'view'
      ? source?.tasks.find((item) => item._id === current.taskId)?.task || t.projects.ticket.task
      : current
        ? t.projects.newTask
        : t.projects.ticket.task;

  const body =
    current && shown ? (
      <TicketBody
        ticket={current}
        ticketKey={shown.key}
        source={source}
        sourceStatus={sourceStatus}
        onClose={requestClose}
        registerBeforeClose={registerBeforeClose}
        registerAfterOpen={registerAfterOpen}
        focusDetailsFor={createdId}
        onCreated={(taskId) => {
          setCreatedId(taskId);
          source?.openTicket(taskId);
        }}
      />
    ) : null;

  return (
    <SideDrawer
      isOpen={ticket !== null}
      onRequestClose={requestClose}
      label={listTitle}
      size="lg"
      header={<></>}
      onAfterOpen={() => afterOpen.current?.()}
      onAfterClose={() => {
        setShown(null);
        setCreatedId(null);
      }}
    >
      <div className="flex min-h-full flex-col">{body}</div>
    </SideDrawer>
  );
}
