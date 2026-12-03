'use client';

import React, { useState, useEffect, useRef, useId } from 'react';
import Modal from 'react-modal';
import gsap from 'gsap';
import { Task, ModalProps } from '@/types/types';
import type { TeamView } from '@/types/social';
import { modalEnter } from '@/lib/animations';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { errorMessage } from '@/utils/error';
import {
  PILL,
  PRIORITY_ORDER,
  STATUS_ORDER,
  TASK_PRIORITY,
  TASK_STATUS,
  getDueInfo,
} from '@/components/dashboard/TaskCard';
import { FULL_ACCESS, teamDisplayName, type TaskAccess } from '@/components/dashboard/taskScope';

interface TaskSheetProps extends ModalProps {
  /**
   * The team of the task being edited, or the team a new task goes to (a team board / team scope).
   * null / undefined = a personal task: no Team row, no Assignee picker.
   */
  team?: TeamView | null;
  /** The signed-in user — "(you)" in the assignee list */
  myId?: string;
  /** What the user may do with the task being edited (lib/teamPermissions) — default everything */
  access?: TaskAccess;
}

/** createdAt/updatedAt are timestamps (not calendar days) → local reading is correct. '' when missing/invalid. */
const formatMetaDate = (value?: string | Date) => {
  if (!value) return '';
  const d = new Date(value);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

// Design `.field`: 12px label over a 42px control on a faint fill; primary border on focus
const FIELD = 'flex flex-col gap-1.5 mb-3';
const FIELD_LABEL = 'text-xs font-medium text-ink-muted';
// 16px text on phones (iOS zooms into smaller inputs), 14px from 768px
const FIELD_CONTROL =
  'w-full px-3 rounded-tm-sm bg-white/[0.04] border border-line text-ink text-base md:text-sm placeholder:text-ink-faint outline-none transition-colors hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:border-line';
const BUTTON = 'focus-ring h-10 px-4 rounded-tm-sm text-sm font-semibold transition-colors';
const BUTTON_GHOST = `${BUTTON} text-ink-muted hover:text-ink hover:bg-white/5`;

const ModalComponent: React.FC<TaskSheetProps> = ({
  isOpen,
  taskToEdit,
  closeModal,
  modalMode,
  onSave,
  defaultDueDate,
  team = null,
  myId,
  access: accessProp,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const uid = useId();

  const [task, setTask] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<Task['status']>('todo');
  const [priority, setPriority] = useState<Task['priority']>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    // The element as of this run: by cleanup time modalRef.current is already null (unmounted)
    const el = modalRef.current;
    if (isOpen && el) modalEnter(el);
    return () => { if (el) gsap.killTweensOf(el); };
  }, [isOpen]);

  // Load the form when the sheet opens (or opens for another task) — during render, so the first frame
  // already shows the right values. Closing leaves the fields alone (nothing changes while it fades out).
  const formKey = isOpen
    ? taskToEdit
      ? `edit:${taskToEdit._id}`
      : `new:${defaultDueDate || ''}:${team?.workspaceId ?? ''}`
    : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (formKey !== loadedKey) {
    setLoadedKey(formKey);
    if (formKey) {
      setSaveError('');
      if (taskToEdit) {
        setTask(taskToEdit.task || '');
        setDescription(taskToEdit.description || '');
        setStatus(taskToEdit.status || 'todo');
        setPriority(taskToEdit.priority || 'medium');
        setDueDate(taskToEdit.dueDate ? taskToEdit.dueDate.split('T')[0] : '');
        setEstimateMinutes(taskToEdit.estimateMinutes?.toString() || '');
        setAssigneeId(taskToEdit.assigneeId || '');
      } else {
        // New task
        setTask('');
        setDescription('');
        setStatus('todo');
        setPriority('medium');
        setDueDate(defaultDueDate || '');
        setEstimateMinutes('');
        // New team tasks start unassigned — the picker is right there (Linear / Asana do the same)
        setAssigneeId('');
      }
    }
  }

  // Read-only for this user (a team task they may not edit): the fields show, only the status may change
  // when they're the assignee (lib/teamPermissions). A new task is always editable — the board only opens
  // the sheet where the user may create.
  const access = taskToEdit ? accessProp ?? FULL_ACCESS : FULL_ACCESS;
  const readOnly = !access.edit;
  const statusOnly = readOnly && access.status;
  const statusChanged = !!taskToEdit && status !== (taskToEdit.status || 'todo');

  const handleSave = async () => {
    if (!task.trim() || saving) return;
    if (readOnly && !statusOnly) return;

    let updatedTask: Partial<Task>;
    if (statusOnly) {
      if (!statusChanged) return;
      updatedTask = { status };
    } else {
      updatedTask = {
        task: task.trim(),
        description: description.trim(),
        status,
        priority,
        dueDate: dueDate || null, // null clears on edit; POST ignores falsy
        estimateMinutes: estimateMinutes ? parseInt(estimateMinutes, 10) : null // null clears on edit
      };
      if (team) {
        const nextAssignee = assigneeId || null;
        if (!taskToEdit) {
          updatedTask.teamId = team.workspaceId;
          updatedTask.assigneeId = nextAssignee;
        } else if (nextAssignee !== (taskToEdit.assigneeId || null)) {
          // Only when it changed: the server notifies the new assignee
          updatedTask.assigneeId = nextAssignee;
        }
      }
    }

    // Wait for the server: close only on success, keep the modal open with the error otherwise
    setSaving(true);
    setSaveError('');
    try {
      await onSave(updatedTask);
      handleClose();
    } catch (err) {
      setSaveError(errorMessage(err, 'Failed to save task'));
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setSaveError('');
    setTask('');
    setDescription('');
    setStatus('todo');
    setPriority('medium');
    setDueDate('');
    setEstimateMinutes('');
    setAssigneeId('');
    closeModal();
  };

  // "Created … · Updated …" meta line for an existing task (Updated only when it was actually edited later)
  const createdLabel = formatMetaDate(taskToEdit?.createdAt);
  const wasUpdated =
    !!taskToEdit?.updatedAt &&
    new Date(taskToEdit.updatedAt).getTime() - new Date(taskToEdit.createdAt).getTime() > 60_000;
  const updatedLabel = wasUpdated ? formatMetaDate(taskToEdit?.updatedAt) : '';
  const metaLine = [createdLabel && `Created ${createdLabel}`, updatedLabel && `Updated ${updatedLabel}`]
    .filter(Boolean)
    .join(' · ');

  const isEdit = modalMode === 'edit';
  const heading =
    isEdit && !readOnly ? (taskToEdit ? 'Edit task' : team ? 'New team task' : 'New task') : 'Task details';
  const ids = {
    title: `${uid}-title`,
    desc: `${uid}-desc`,
    status: `${uid}-status`,
    due: `${uid}-due`,
    priority: `${uid}-priority`,
    estimate: `${uid}-estimate`,
    team: `${uid}-team`,
    assignee: `${uid}-assignee`,
    readonly: `${uid}-readonly`,
  };

  // Assignee choices: the team's members, you first; a task assigned to someone who has left keeps that
  // value selectable ("Former member") so opening the sheet doesn't silently unassign it
  const members = team
    ? [...team.members].sort(
        (a, b) => Number(b.user.id === myId) - Number(a.user.id === myId) || a.user.name.localeCompare(b.user.name)
      )
    : [];
  const selectedMember = members.find((m) => m.user.id === assigneeId) ?? null;
  const assigneeIsFormer = !!assigneeId && !selectedMember;

  // Preview pills
  const previewStatus = TASK_STATUS[taskToEdit?.status || 'todo'];
  const previewPriority = TASK_PRIORITY[taskToEdit?.priority || 'medium'];
  const previewDue = taskToEdit?.dueDate ? getDueInfo(taskToEdit) : null;

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={handleClose}
      contentLabel={heading}
      className="ReactModal__Content"
      overlayClassName="ReactModal__Overlay"
      ariaHideApp={false}
      closeTimeoutMS={300}
      shouldCloseOnOverlayClick={true}
      shouldCloseOnEsc={true}
    >
      {/* Design `.sheet` */}
      <div
        ref={modalRef}
        className="relative w-full max-w-[460px] mx-auto p-5 rounded-tm-lg bg-surface border border-line-strong text-ink shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <h2 className="pt-1 font-display text-xl font-bold leading-tight">{heading}</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="focus-ring -mt-1 -mr-2 grid place-items-center w-9 h-9 rounded-tm-sm text-ink-muted hover:text-ink hover:bg-white/[0.06] transition-colors"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {modalMode === 'preview' ? (
          // Preview Mode
          <div>
            <h3 className="text-[15px] font-semibold leading-[1.35] [overflow-wrap:anywhere]">{taskToEdit?.task}</h3>
            {taskToEdit && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className={`${PILL} ${previewStatus.pill}`}>{previewStatus.label}</span>
                <span className={`${PILL} ${previewPriority.pill}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  {previewPriority.label}
                </span>
                {previewDue && (
                  <span className={`${PILL} ${previewDue.tone}`}>
                    <Icon name={previewDue.icon} className="w-[13px] h-[13px]" />
                    {previewDue.label}
                  </span>
                )}
              </div>
            )}

            {taskToEdit?.description && (
              <div className="mt-4">
                <p className={`${FIELD_LABEL} mb-1`}>Details</p>
                <p className="text-sm text-ink-muted leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {taskToEdit.description}
                </p>
              </div>
            )}

            {metaLine && (
              <p className="mt-4 pt-3 border-t border-line text-xs text-ink-faint">{metaLine}</p>
            )}

            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={handleClose} className={BUTTON_GHOST}>Close</button>
            </div>
          </div>
        ) : (
          // Edit Mode — a form, so Enter saves (implicit submit is skipped while Save is disabled).
          // noValidate: native checks would block e.g. 20 min (step="15"); handleSave guards the title.
          <form
            noValidate
            onSubmit={(e) => { e.preventDefault(); handleSave(); }}
            aria-describedby={readOnly ? ids.readonly : undefined}
          >
            {readOnly && (
              <p
                id={ids.readonly}
                className="mb-3.5 flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3 py-2.5 text-[13px] text-ink-muted"
              >
                <Icon name="lock" className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
                {statusOnly
                  ? 'You can change the status of this task because it’s assigned to you. Only admins can edit the rest.'
                  : 'Only admins can edit this team task.'}
              </p>
            )}

            {team && (
              <div className="grid grid-cols-1 gap-x-2.5 sm:grid-cols-2">
                <div className={FIELD}>
                  <span id={ids.team} className={FIELD_LABEL}>Team</span>
                  <p
                    aria-labelledby={ids.team}
                    className="flex h-[42px] min-w-0 items-center gap-2 rounded-tm-sm border border-line bg-white/[0.02] px-3 text-sm text-ink"
                  >
                    <Icon name="users" className="h-4 w-4 flex-none text-tone-lav" />
                    <span className="truncate">{teamDisplayName(team)}</span>
                  </p>
                </div>
                <div className={FIELD}>
                  <label htmlFor={ids.assignee} className={FIELD_LABEL}>Assignee</label>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2">
                      {selectedMember ? (
                        <Avatar user={selectedMember.user} size={24} />
                      ) : (
                        <span className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-line-strong text-ink-faint">
                          <Icon name="user" className="h-3 w-3" />
                        </span>
                      )}
                    </span>
                    <select
                      id={ids.assignee}
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      disabled={readOnly}
                      className={`${FIELD_CONTROL} h-[42px] pl-11 [&_option]:bg-surface`}
                    >
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.user.id} value={m.user.id}>
                          {m.user.name}{m.user.id === myId ? ' (you)' : ''}
                        </option>
                      ))}
                      {assigneeIsFormer && <option value={assigneeId}>Former member</option>}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className={FIELD}>
              <label htmlFor={ids.title} className={FIELD_LABEL}>Title</label>
              <input
                id={ids.title}
                type="text"
                value={task}
                onChange={(e) => setTask(e.target.value)}
                className={`${FIELD_CONTROL} h-[42px]`}
                placeholder="What needs doing?"
                autoComplete="off"
                required
                disabled={readOnly}
              />
            </div>

            <div className={FIELD}>
              <label htmlFor={ids.desc} className={FIELD_LABEL}>Details</label>
              <textarea
                id={ids.desc}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${FIELD_CONTROL} h-[72px] py-2.5 resize-y`}
                placeholder={readOnly ? '' : 'Optional'}
                disabled={readOnly}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className={FIELD}>
                <label htmlFor={ids.status} className={FIELD_LABEL}>Status</label>
                <select
                  id={ids.status}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Task['status'])}
                  disabled={readOnly && !statusOnly}
                  className={`${FIELD_CONTROL} h-[42px] [&_option]:bg-surface`}
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>{TASK_STATUS[s].label}</option>
                  ))}
                </select>
              </div>
              <div className={FIELD}>
                <label htmlFor={ids.due} className={FIELD_LABEL}>Due date</label>
                <input
                  id={ids.due}
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  disabled={readOnly}
                  className={`${FIELD_CONTROL} h-[42px]`}
                />
              </div>
            </div>

            {/* Priority — segmented buttons with the priority color dot */}
            <div className={FIELD} role="group" aria-labelledby={ids.priority}>
              <span id={ids.priority} className={FIELD_LABEL}>Priority</span>
              <div className="grid grid-cols-4 gap-1.5">
                {PRIORITY_ORDER.map((p) => {
                  const pressed = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => setPriority(p)}
                      disabled={readOnly}
                      className={`focus-ring h-[38px] px-1 rounded-tm-sm border inline-flex items-center justify-center gap-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed ${readOnly && !pressed ? 'opacity-50' : ''} ${
                        pressed
                          ? `${TASK_PRIORITY[p].pressed} text-ink`
                          : 'border-line text-ink-muted hover:text-ink hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className={`w-[7px] h-[7px] rounded-full ${TASK_PRIORITY[p].dot}`} />
                      {TASK_PRIORITY[p].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={FIELD}>
              <label htmlFor={ids.estimate} className={FIELD_LABEL}>
                Estimate (minutes) <span className="font-normal text-ink-faint">· Optional</span>
              </label>
              <input
                id={ids.estimate}
                type="number"
                min="0"
                step="15"
                inputMode="numeric"
                value={estimateMinutes}
                onChange={(e) => setEstimateMinutes(e.target.value)}
                disabled={readOnly}
                className={`${FIELD_CONTROL} h-[42px]`}
                placeholder={readOnly ? '' : 'e.g. 30, 60, 120'}
              />
            </div>

            {taskToEdit && metaLine && (
              <p className="mb-3 text-xs text-ink-faint">{metaLine}</p>
            )}

            {saveError && (
              <p className="mb-3 text-sm text-red-300" role="alert">{saveError}</p>
            )}

            {/* Footer */}
            <div className="flex justify-end gap-2 mt-1.5">
              <button type="button" onClick={handleClose} className={BUTTON_GHOST}>
                {readOnly && !statusOnly ? 'Close' : 'Cancel'}
              </button>
              {(!readOnly || statusOnly) && (
                <button
                  type="submit"
                  disabled={!task.trim() || saving || (statusOnly && !statusChanged)}
                  className={`${BUTTON} bg-grad text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100`}
                >
                  {saving ? 'Saving…' : statusOnly ? 'Save status' : taskToEdit ? 'Save changes' : 'Add task'}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default ModalComponent;
