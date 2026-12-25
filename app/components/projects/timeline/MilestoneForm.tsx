'use client';

import React, { useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { STAGE_GROUP_ICON } from '@/components/projects/projectVisuals';
import { STAGE_GROUPS, STAGE_GROUP_LABEL, type MilestoneInput } from '@/types/project';
import {
  MILESTONE_STATE_LABEL,
  PLAN_DATE_MAX,
  PLAN_DATE_MIN,
  checkDateRange,
  checkMilestoneDescription,
  checkMilestoneName,
  planDateError,
} from '@/lib/projectRules';
import { errorMessage } from '@/utils/error';
import { STATE_TEXT_CLASS, deleteMessage, movedOrder, type MilestoneView } from './timelineModel';
import {
  DANGER_BTN,
  ERROR_BOX,
  FIELD,
  FIELD_ERROR,
  GHOST_BTN,
  GROUP_SWATCH,
  INPUT,
  LABEL,
  PRIMARY_BTN,
  SECONDARY_BTN,
  SECTION_TITLE,
  SMALL_BTN,
  TEXTAREA,
} from './timelineUi';

// Stage 4 — the milestone sheet's content (PT): status + progress per stage group, the fields, order and
// delete; read-only when the user can't edit the project (archived projects too). Lives in the SideDrawer
// (MilestoneSheet), remounted for every opening so the fields start from the milestone as it is then.

export interface MilestoneFormProps {
  mode: 'create' | 'edit';
  /** The milestone (edit); null when it was deleted elsewhere while the sheet is open */
  view: MilestoneView | null;
  /** Every milestone id in order (Move up / Move down) */
  orderIds: readonly string[];
  /** id of the name field (the sheet focuses it when it opens for a new milestone) */
  nameInputId: string;
  /** Saved, deleted or cancelled → the sheet closes */
  onDone: () => void;
}

type Busy = null | 'save' | 'delete' | 'move';

export default function MilestoneForm({ mode, view, orderIds, nameInputId, onDone }: MilestoneFormProps) {
  const { can, project, createMilestone, updateMilestone, deleteMilestone, reorderMilestones } = useProjectWorkspace();
  const toast = useToast();
  const confirm = useConfirm();
  const editable = can.editProject;

  // What the sheet opened with — still shown while it closes after a delete (the live view is gone by then)
  const [opened] = useState(view);
  const shown = view ?? opened;
  const milestone = mode === 'edit' ? shown?.milestone ?? null : null;

  const [name, setName] = useState(milestone?.name ?? '');
  const [description, setDescription] = useState(milestone?.description ?? '');
  const [start, setStart] = useState(milestone?.startDate ?? '');
  const [end, setEnd] = useState(milestone?.endDate ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [nameBlurred, setNameBlurred] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLInputElement>(null);

  const nameCheck = checkMilestoneName(name);
  const descriptionCheck = checkMilestoneDescription(description);
  const startOutside = planDateError(start, 'The start date');
  const rangeError = startOutside ?? planDateError(end, 'The end date') ?? checkDateRange(start || null, end || null);
  const nameError = submitted || nameBlurred ? nameCheck.error : undefined;
  const descriptionError = descriptionCheck.error;

  const ids = {
    nameError: `${nameInputId}-error`,
    description: `${nameInputId}-description`,
    descriptionError: `${nameInputId}-description-error`,
    start: `${nameInputId}-start`,
    end: `${nameInputId}-end`,
    rangeError: `${nameInputId}-range-error`,
    datesHint: `${nameInputId}-dates-hint`,
    progress: `${nameInputId}-progress`,
    order: `${nameInputId}-order`,
  };

  if (mode === 'edit' && !shown) {
    return (
      <div className="p-5">
        <p className="text-sm text-ink-muted">This milestone was deleted.</p>
        <button type="button" onClick={onDone} className={`${SECONDARY_BTN} mt-3`}>
          Close
        </button>
      </div>
    );
  }

  const position = milestone ? orderIds.indexOf(milestone._id) + 1 : 0;
  const deletedElsewhere = mode === 'edit' && !view && busy !== 'delete';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    if (nameCheck.error !== undefined) {
      document.getElementById(nameInputId)?.focus();
      return;
    }
    if (descriptionCheck.error !== undefined) {
      descriptionRef.current?.focus();
      return;
    }
    if (rangeError) {
      if (startOutside) document.getElementById(ids.start)?.focus();
      else endRef.current?.focus();
      return;
    }
    const startDate = start || null;
    const endDate = end || null;
    const input: MilestoneInput = {};
    if (mode === 'create' || !milestone) {
      Object.assign(input, { name: nameCheck.value, description: descriptionCheck.value ?? '', startDate, endDate });
    } else {
      // Only what was changed in this sheet — compared with the values it opened with, not with the live
      // milestone: a teammate's rename / new dates while it was open aren't sent back over
      const base = opened?.milestone ?? milestone;
      if (nameCheck.value !== base.name) input.name = nameCheck.value;
      if ((descriptionCheck.value ?? '') !== base.description) input.description = descriptionCheck.value ?? '';
      if (startDate !== base.startDate) input.startDate = startDate;
      if (endDate !== base.endDate) input.endDate = endDate;
      if (Object.keys(input).length === 0) {
        onDone();
        return;
      }
    }
    setBusy('save');
    setServerError(null);
    try {
      if (mode === 'create' || !milestone) {
        await createMilestone(input);
        toast.success('Milestone added');
      } else {
        await updateMilestone(milestone._id, input);
        toast.success('Milestone saved');
      }
      onDone();
    } catch (error) {
      setServerError(errorMessage(error, 'Couldn’t save the milestone'));
      setBusy(null);
    }
  };

  const move = async (step: -1 | 1) => {
    if (!milestone || busy) return;
    const next = movedOrder(orderIds, milestone._id, step);
    if (!next) return; // already first / last (the button is aria-disabled, so it keeps focus)
    setBusy('move');
    try {
      await reorderMilestones(next);
    } catch (error) {
      toast.error(errorMessage(error, 'Couldn’t change the order'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!milestone || !shown || busy) return;
    const ok = await confirm({
      title: `Delete “${milestone.name}”?`,
      message: deleteMessage(shown.progress.total),
      confirmLabel: 'Delete milestone',
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    setServerError(null);
    try {
      await deleteMilestone(milestone._id);
      toast.success('Milestone deleted');
      onDone();
    } catch (error) {
      setServerError(errorMessage(error, 'Couldn’t delete the milestone'));
      setBusy(null);
    }
  };

  const status = shown && mode === 'edit' && (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span
        className={`inline-flex h-6 items-center gap-1 rounded-full border border-line-strong px-2 text-xs font-semibold ${STATE_TEXT_CLASS[shown.state]}`}
      >
        {shown.state === 'done' && <Icon name="check" className="h-3.5 w-3.5" />}
        {MILESTONE_STATE_LABEL[shown.state]}
      </span>
      {shown.current && (
        <span className="inline-flex h-6 items-center rounded-full bg-tone-primary/25 px-2 text-xs font-semibold text-indigo-100">Now</span>
      )}
      <span className="text-ink-muted">
        {shown.dateText}
        {shown.daysText && ` · ${shown.daysText}`}
      </span>
    </div>
  );

  const progress = shown && mode === 'edit' && (
    <section aria-labelledby={ids.progress} className="rounded-tm border border-line bg-white/[0.02] p-4">
      <h3 id={ids.progress} className={SECTION_TITLE}>
        Progress
      </h3>
      {shown.progress.total === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">No tasks in this milestone yet.</p>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-3xl font-bold tabular-nums text-ink">{shown.percentText}</span>
            <span className="text-sm text-ink-muted">
              {shown.progress.done} of {shown.progress.total} {shown.progress.total === 1 ? 'task' : 'tasks'} done
            </span>
          </p>
          <div aria-hidden="true" className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
            {STAGE_GROUPS.map((group) => {
              const count = group === 'todo' ? shown.progress.todo : group === 'in-progress' ? shown.progress.inProgress : shown.progress.done;
              return count > 0 ? (
                <span key={group} className={GROUP_SWATCH[group]} style={{ width: `${(count / shown.progress.total) * 100}%` }} />
              ) : null;
            })}
          </div>
          <ul className="mt-3 space-y-2.5">
            {STAGE_GROUPS.map((group) => {
              const count = group === 'todo' ? shown.progress.todo : group === 'in-progress' ? shown.progress.inProgress : shown.progress.done;
              const stages = shown.progress.byStage.filter((entry) => entry.stage.group === group && entry.count > 0);
              return (
                <li key={group} className="text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-ink">
                      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${GROUP_SWATCH[group]}`} />
                      <Icon name={STAGE_GROUP_ICON[group]} className="h-4 w-4 text-ink-muted" />
                      {STAGE_GROUP_LABEL[group]}
                    </span>
                    <span className="font-semibold tabular-nums text-ink">{count}</span>
                  </div>
                  {stages.length > 1 && (
                    <p className="mt-0.5 pl-[42px] text-xs text-ink-muted">
                      {stages.map((entry) => `${entry.stage.name} ${entry.count}`).join(' · ')}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );

  // ----- Read-only (no edit rights, or an archived project)
  if (!editable) {
    return (
      <div className="space-y-5 p-5">
        {status}
        {shown?.milestone.description ? (
          <p dir="auto" className="whitespace-pre-wrap text-sm text-ink">
            {shown.milestone.description}
          </p>
        ) : (
          <p className="text-sm text-ink-faint">No description.</p>
        )}
        {progress}
        {position > 0 && (
          <p className="text-sm text-ink-muted">
            Milestone {position} of {orderIds.length}
          </p>
        )}
        <p className="flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3 py-2 text-sm text-ink-muted">
          <Icon name={project.archivedAt ? 'archive' : 'lock'} className="mt-0.5 h-4 w-4 flex-none" />
          {project.archivedAt
            ? 'This project is archived. Restore it to change its milestones.'
            : 'You can view this milestone. Only people who can edit the team’s tasks can change it.'}
        </p>
        <div>
          <button type="button" onClick={onDone} className={SECONDARY_BTN}>
            Close
          </button>
        </div>
      </div>
    );
  }

  // ----- Create / edit
  return (
    <form onSubmit={submit} noValidate className="flex min-h-full flex-col">
      <div className="flex-1 space-y-5 p-5">
        {status}
        {deletedElsewhere && (
          <p role="alert" className={ERROR_BOX}>
            <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />
            Someone deleted this milestone. Saving won’t bring it back.
          </p>
        )}
        {serverError && (
          <p role="alert" className={ERROR_BOX}>
            <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />
            {serverError}
          </p>
        )}

        <div className={FIELD}>
          <label htmlFor={nameInputId} className={LABEL}>
            Name
          </label>
          <input
            id={nameInputId}
            dir="auto"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setNameBlurred(true)}
            placeholder="e.g. Design"
            autoComplete="off"
            aria-required="true"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? ids.nameError : undefined}
            className={INPUT}
          />
          {nameError && (
            <p id={ids.nameError} className={FIELD_ERROR}>
              <Icon name="alert" className="mt-px h-3.5 w-3.5 flex-none" />
              {nameError}
            </p>
          )}
        </div>

        <div className={FIELD}>
          <label htmlFor={ids.description} className={LABEL}>
            Description <span className="text-ink-faint">(optional)</span>
          </label>
          <textarea
            id={ids.description}
            ref={descriptionRef}
            dir="auto"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={descriptionError ? ids.descriptionError : undefined}
            className={TEXTAREA}
          />
          {descriptionError && (
            <p id={ids.descriptionError} className={FIELD_ERROR}>
              <Icon name="alert" className="mt-px h-3.5 w-3.5 flex-none" />
              {descriptionError}
            </p>
          )}
        </div>

        <fieldset aria-describedby={rangeError ? `${ids.datesHint} ${ids.rangeError}` : ids.datesHint}>
          <legend className={LABEL}>Dates</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2.5">
            <div className={FIELD}>
              <label htmlFor={ids.start} className="text-xs text-ink-muted">
                Start
              </label>
              <input
                id={ids.start}
                type="date"
                value={start}
                min={PLAN_DATE_MIN}
                max={end || PLAN_DATE_MAX}
                onChange={(event) => setStart(event.target.value)}
                className={INPUT}
              />
            </div>
            <div className={FIELD}>
              <label htmlFor={ids.end} className="text-xs text-ink-muted">
                End
              </label>
              <input
                id={ids.end}
                ref={endRef}
                type="date"
                value={end}
                min={start || PLAN_DATE_MIN}
                max={PLAN_DATE_MAX}
                onChange={(event) => setEnd(event.target.value)}
                aria-invalid={rangeError ? true : undefined}
                className={INPUT}
              />
            </div>
          </div>
          {rangeError && (
            <p id={ids.rangeError} role="alert" className={`${FIELD_ERROR} mt-1.5`}>
              <Icon name="alert" className="mt-px h-3.5 w-3.5 flex-none" />
              {rangeError}
            </p>
          )}
          <p id={ids.datesHint} className="mt-1.5 text-xs text-ink-muted">
            Optional. One date alone marks a single day; none keeps the milestone undated.
          </p>
        </fieldset>

        {progress}

        {mode === 'edit' && milestone && position > 0 && (
          <section aria-labelledby={ids.order}>
            <h3 id={ids.order} className={SECTION_TITLE}>
              Order
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p className="mr-auto text-sm text-ink-muted" aria-live="polite">
                Milestone {position} of {orderIds.length}
              </p>
              <button
                type="button"
                onClick={() => void move(-1)}
                aria-disabled={position <= 1 || busy !== null ? true : undefined}
                className={SMALL_BTN}
              >
                <Icon name="chevron-up" className="h-4 w-4" />
                Move up
              </button>
              <button
                type="button"
                onClick={() => void move(1)}
                aria-disabled={position >= orderIds.length || busy !== null ? true : undefined}
                className={SMALL_BTN}
              >
                <Icon name="chevron-down" className="h-4 w-4" />
                Move down
              </button>
            </div>
          </section>
        )}
      </div>

      <div className="sticky bottom-0 flex items-center gap-2 border-t border-line bg-surface px-5 py-3">
        {mode === 'edit' && milestone && (
          <button type="button" onClick={() => void remove()} disabled={busy !== null} className={`${DANGER_BTN} -ml-3`}>
            <Icon name="trash" className="h-4 w-4" />
            Delete
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={onDone} className={GHOST_BTN}>
            Cancel
          </button>
          <button type="submit" disabled={busy !== null} className={PRIMARY_BTN}>
            <Icon name={mode === 'create' ? 'plus' : 'save'} className="h-4 w-4" />
            {busy === 'save' ? 'Saving…' : mode === 'create' ? 'Add milestone' : 'Save'}
          </button>
        </div>
      </div>
    </form>
  );
}
