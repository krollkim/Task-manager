'use client';

import React, { useState, useEffect, useRef, useId } from 'react';
import Modal from 'react-modal';
import gsap from 'gsap';
import { Task, ModalProps } from '@/types/types';
import { modalEnter } from '@/lib/animations';
import { Icon } from '@/components/ui/Icon';
import { errorMessage } from '@/utils/error';
import {
  PILL,
  PRIORITY_ORDER,
  TASK_PRIORITY,
  TASK_STATUS,
  getDueInfo,
} from '@/components/dashboard/TaskCard';

/** createdAt/updatedAt are timestamps (not calendar days) → local reading is correct. '' when missing/invalid. */
const formatMetaDate = (value?: string | Date) => {
  if (!value) return '';
  const d = new Date(value);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const STATUS_ORDER: Task['status'][] = ['todo', 'in-progress', 'done'];

// Design `.field`: 12px label over a 42px control on a faint fill; primary border on focus
const FIELD = 'flex flex-col gap-1.5 mb-3';
const FIELD_LABEL = 'text-xs font-medium text-ink-muted';
const FIELD_CONTROL =
  'w-full px-3 rounded-tm-sm bg-white/[0.04] border border-line text-ink text-sm placeholder:text-ink-faint outline-none transition-colors hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary';
const BUTTON = 'focus-ring h-10 px-4 rounded-tm-sm text-sm font-semibold transition-colors';
const BUTTON_GHOST = `${BUTTON} text-ink-muted hover:text-ink hover:bg-white/5`;

const ModalComponent: React.FC<ModalProps> = ({
  isOpen,
  taskToEdit,
  closeModal,
  modalMode,
  onSave,
  defaultDueDate
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const uid = useId();

  const [task, setTask] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<Task['status']>('todo');
  const [priority, setPriority] = useState<Task['priority']>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState('');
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
  const formKey = isOpen ? (taskToEdit ? `edit:${taskToEdit._id}` : `new:${defaultDueDate || ''}`) : null;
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
      } else {
        // New task
        setTask('');
        setDescription('');
        setStatus('todo');
        setPriority('medium');
        setDueDate(defaultDueDate || '');
        setEstimateMinutes('');
      }
    }
  }

  const handleSave = async () => {
    if (!task.trim() || saving) return;

    const updatedTask: Partial<Task> = {
      task: task.trim(),
      description: description.trim(),
      status,
      priority,
      dueDate: dueDate || null, // null clears on edit; POST ignores falsy
      estimateMinutes: estimateMinutes ? parseInt(estimateMinutes, 10) : null // null clears on edit
    };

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
  const heading = isEdit ? (taskToEdit ? 'Edit task' : 'New task') : 'Task details';
  const ids = {
    title: `${uid}-title`,
    desc: `${uid}-desc`,
    status: `${uid}-status`,
    due: `${uid}-due`,
    priority: `${uid}-priority`,
    estimate: `${uid}-estimate`,
  };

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
          <form noValidate onSubmit={(e) => { e.preventDefault(); handleSave(); }}>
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
              />
            </div>

            <div className={FIELD}>
              <label htmlFor={ids.desc} className={FIELD_LABEL}>Details</label>
              <textarea
                id={ids.desc}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${FIELD_CONTROL} h-[72px] py-2.5 resize-y`}
                placeholder="Optional"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className={FIELD}>
                <label htmlFor={ids.status} className={FIELD_LABEL}>Status</label>
                <select
                  id={ids.status}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Task['status'])}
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
                      className={`focus-ring h-[38px] px-1 rounded-tm-sm border inline-flex items-center justify-center gap-1.5 text-sm font-medium transition-colors ${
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
                className={`${FIELD_CONTROL} h-[42px]`}
                placeholder="e.g. 30, 60, 120"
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
                Cancel
              </button>
              <button
                type="submit"
                disabled={!task.trim() || saving}
                className={`${BUTTON} bg-grad text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100`}
              >
                {saving ? 'Saving…' : taskToEdit ? 'Save changes' : 'Add task'}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default ModalComponent;
