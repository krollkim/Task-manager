'use client';

import React, { useState, useEffect, useRef, useId } from 'react';
import Modal from 'react-modal';
import gsap from 'gsap';
import { Task, ModalProps, Meeting, Note } from '@/types/types';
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
} from '@/components/tasks/taskVisuals';
import { FULL_ACCESS, type TaskAccess } from '@/components/dashboard/taskScope';
import TagInput from '@/components/tasks/TagInput';
import { TagList } from '@/components/tasks/TagPills';
import TaskLinks, { type TaskLinkValue } from '@/components/tasks/TaskLinks';
import { useLinkTargets } from '@/components/tasks/useLinkTargets';
import { addTags, sameList } from '@/components/tasks/tagRules';
import { useLocale } from '@/i18n/LocaleContext';
import type { Locale } from '@/i18n/locale';
import { teamName } from '@/i18n/teamName';
import { formatDate } from '@/utils/format';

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
  /** Tags already used on the board — offered while typing a tag */
  tagSuggestions?: readonly string[];
  /** Links (personal tasks): open a linked note / meeting in the page's own sheet, when the page has one */
  onOpenNote?: (note: Note) => void;
  onOpenMeeting?: (meeting: Meeting) => void;
}

const NO_LINKS: TaskLinkValue = { noteIds: [], meetingId: null };

/** createdAt/updatedAt are timestamps (not calendar days) → local reading is correct. '' when missing/invalid. */
const formatMetaDate = (value: string | Date | undefined, locale: Locale) => {
  if (!value) return '';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '' : formatDate(d, locale, { month: 'short', day: 'numeric', year: 'numeric' });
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
  tagSuggestions,
  onOpenNote,
  onOpenMeeting,
}) => {
  const { t, locale } = useLocale();
  const words = t.tasks.sheet;
  const modalRef = useRef<HTMLDivElement>(null);
  const uid = useId();

  const [task, setTask] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<Task['status']>('todo');
  const [priority, setPriority] = useState<Task['priority']>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  // Typed in the tag field but not added with Enter / comma yet — added on save
  const [tagDraft, setTagDraft] = useState('');
  const [links, setLinks] = useState<TaskLinkValue>(NO_LINKS);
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
      setTagDraft('');
      if (taskToEdit) {
        setTask(taskToEdit.task || '');
        setDescription(taskToEdit.description || '');
        setStatus(taskToEdit.status || 'todo');
        setPriority(taskToEdit.priority || 'medium');
        setDueDate(taskToEdit.dueDate ? taskToEdit.dueDate.split('T')[0] : '');
        setEstimateMinutes(taskToEdit.estimateMinutes?.toString() || '');
        setAssigneeId(taskToEdit.assigneeId || '');
        setTags(Array.isArray(taskToEdit.tags) ? [...taskToEdit.tags] : []);
        setLinks({
          noteIds: Array.isArray(taskToEdit.linkedNoteIds) ? [...taskToEdit.linkedNoteIds] : [],
          meetingId: taskToEdit.linkedMeetingId || null,
        });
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
        setTags([]);
        setLinks(NO_LINKS);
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

  // Links are for personal tasks only (notes and meetings are personal — a teammate couldn't open them).
  // A team task is recognised by its own teamId too: its team may not be loaded yet (team = null).
  const isPersonal = taskToEdit ? !taskToEdit.teamId : !team;
  const linkTargets = useLinkTargets(isOpen && isPersonal);

  const handleSave = async () => {
    if (!task.trim() || saving) return;
    if (readOnly && !statusOnly) return;

    // A tag typed but not added yet counts (the user went straight to Save); a bad one stops the save
    let finalTags = tags;
    if (!readOnly && tagDraft.trim()) {
      const added = addTags(tags, tagDraft, t);
      if (added.error) {
        setSaveError(words.tagsError(added.error));
        return;
      }
      finalTags = added.tags;
    }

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
        estimateMinutes: estimateMinutes ? parseInt(estimateMinutes, 10) : null, // null clears on edit
        // The whole list every time (the server stores it only when it changed — an unchanged list is no edit)
        tags: finalTags,
      };
      if (isPersonal) {
        // Links go out only when the user changed them in this sheet — compared with the task as it was
        // opened, never with the note / meeting lists (those may be stale or failed to load, and filtering
        // the stored ids through them silently unlinked notes added elsewhere). Ids whose note / meeting was
        // deleted meanwhile are fine to send: the server drops those quietly.
        const beforeNotes = taskToEdit?.linkedNoteIds ?? [];
        const beforeMeeting = taskToEdit?.linkedMeetingId || null;
        if (!sameList(links.noteIds, beforeNotes)) updatedTask.linkedNoteIds = links.noteIds;
        if ((links.meetingId || null) !== beforeMeeting) updatedTask.linkedMeetingId = links.meetingId || null;
      }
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
      setSaveError(errorMessage(err, words.saveFailed));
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
    setTags([]);
    setLinks(NO_LINKS);
    closeModal();
  };

  // "Created … · Updated …" meta line for an existing task (Updated only when it was actually edited later)
  const createdLabel = formatMetaDate(taskToEdit?.createdAt, locale);
  const wasUpdated =
    !!taskToEdit?.updatedAt &&
    new Date(taskToEdit.updatedAt).getTime() - new Date(taskToEdit.createdAt).getTime() > 60_000;
  const updatedLabel = wasUpdated ? formatMetaDate(taskToEdit?.updatedAt, locale) : '';
  const metaLine = [createdLabel && words.created(createdLabel), updatedLabel && words.updated(updatedLabel)]
    .filter(Boolean)
    .join(' · ');

  const isEdit = modalMode === 'edit';
  const heading =
    isEdit && !readOnly ? (taskToEdit ? words.editTask : team ? words.newTeamTask : words.newTask) : words.details;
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
    tags: `${uid}-tags`,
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
  const previewStatusKey = taskToEdit?.status || 'todo';
  const previewStatus = TASK_STATUS[previewStatusKey];
  const previewPriorityKey = taskToEdit?.priority || 'medium';
  const previewPriority = TASK_PRIORITY[previewPriorityKey];
  const previewDue = taskToEdit?.dueDate ? getDueInfo(taskToEdit, t, locale) : null;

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
            aria-label={t.common.close}
            className="focus-ring -mt-1 -me-2 grid place-items-center w-9 h-9 rounded-tm-sm text-ink-muted hover:text-ink hover:bg-white/[0.06] transition-colors"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {modalMode === 'preview' ? (
          // Preview Mode
          <div>
            <h3 dir="auto" className="w-fit max-w-full text-[15px] font-semibold leading-[1.35] [overflow-wrap:anywhere]">
              {taskToEdit?.task}
            </h3>
            {taskToEdit && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className={`${PILL} ${previewStatus.pill}`}>{t.common.status[previewStatusKey]}</span>
                <span className={`${PILL} ${previewPriority.pill}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  {t.common.priority[previewPriorityKey]}
                </span>
                {previewDue && (
                  <span className={`${PILL} ${previewDue.tone}`}>
                    <Icon name={previewDue.icon} className="w-[13px] h-[13px]" />
                    {previewDue.label}
                  </span>
                )}
              </div>
            )}

            {taskToEdit?.tags && taskToEdit.tags.length > 0 && (
              <TagList tags={taskToEdit.tags} className="mt-2.5" />
            )}

            {taskToEdit?.description && (
              <div className="mt-4">
                <p className={`${FIELD_LABEL} mb-1`}>{words.description}</p>
                <p dir="auto" className="w-fit max-w-full text-sm text-ink-muted leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {taskToEdit.description}
                </p>
              </div>
            )}

            {metaLine && (
              <p className="mt-4 pt-3 border-t border-line text-xs text-ink-faint">{metaLine}</p>
            )}

            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={handleClose} className={BUTTON_GHOST}>{t.common.close}</button>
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
                  ? words.readOnlyAssignee
                  : words.readOnly}
              </p>
            )}

            {team && (
              <div className="grid grid-cols-1 gap-x-2.5 sm:grid-cols-2">
                <div className={FIELD}>
                  <span id={ids.team} className={FIELD_LABEL}>{words.team}</span>
                  <p
                    aria-labelledby={ids.team}
                    className="flex h-[42px] min-w-0 items-center gap-2 rounded-tm-sm border border-line bg-white/[0.02] px-3 text-sm text-ink"
                  >
                    <Icon name="users" className="h-4 w-4 flex-none text-tone-lav" />
                    <span dir="auto" className="truncate">{teamName(team, t)}</span>
                  </p>
                </div>
                <div className={FIELD}>
                  <label htmlFor={ids.assignee} className={FIELD_LABEL}>{t.tasks.assignee.label}</label>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2">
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
                      className={`${FIELD_CONTROL} h-[42px] ps-11 [&_option]:bg-surface`}
                    >
                      <option value="">{t.tasks.assignee.unassigned}</option>
                      {members.map((m) => (
                        <option key={m.user.id} value={m.user.id}>
                          {m.user.name}{m.user.id === myId ? t.tasks.assignee.youSuffix : ''}
                        </option>
                      ))}
                      {assigneeIsFormer && <option value={assigneeId}>{t.tasks.assignee.former}</option>}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className={FIELD}>
              <label htmlFor={ids.title} className={FIELD_LABEL}>{words.title}</label>
              <input
                id={ids.title}
                type="text"
                value={task}
                onChange={(e) => setTask(e.target.value)}
                className={`${FIELD_CONTROL} h-[42px]`}
                placeholder={words.titlePlaceholder}
                autoComplete="off"
                required
                disabled={readOnly}
              />
            </div>

            <div className={FIELD}>
              <label htmlFor={ids.desc} className={FIELD_LABEL}>{words.description}</label>
              <textarea
                id={ids.desc}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${FIELD_CONTROL} h-[72px] py-2.5 resize-y`}
                placeholder={readOnly ? '' : t.tasks.optional}
                disabled={readOnly}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className={FIELD}>
                <label htmlFor={ids.status} className={FIELD_LABEL}>{words.status}</label>
                <select
                  id={ids.status}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Task['status'])}
                  disabled={readOnly && !statusOnly}
                  className={`${FIELD_CONTROL} h-[42px] [&_option]:bg-surface`}
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>{t.common.status[s]}</option>
                  ))}
                </select>
              </div>
              <div className={FIELD}>
                <label htmlFor={ids.due} className={FIELD_LABEL}>{words.dueDate}</label>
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
              <span id={ids.priority} className={FIELD_LABEL}>{words.priority}</span>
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
                      {t.common.priority[p]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={FIELD}>
              <label htmlFor={ids.estimate} className={FIELD_LABEL}>
                {words.estimate} <span className="font-normal text-ink-faint">· {t.tasks.optional}</span>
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
                placeholder={readOnly ? '' : words.estimatePlaceholder}
              />
            </div>

            <div className={FIELD}>
              <label htmlFor={ids.tags} className={FIELD_LABEL}>
                {t.tasks.tags.label} {!readOnly && <span className="font-normal text-ink-faint">· {t.tasks.optional}</span>}
              </label>
              <TagInput
                // A fresh field per opened task: no half-typed text carried over from the last one
                key={formKey ?? 'closed'}
                id={ids.tags}
                value={tags}
                onChange={setTags}
                onDraftChange={setTagDraft}
                suggestions={tagSuggestions}
                disabled={readOnly}
              />
            </div>

            {isPersonal && (
              <TaskLinks
                idBase={uid}
                value={links}
                onChange={setLinks}
                targets={linkTargets}
                onOpenNote={onOpenNote}
                onOpenMeeting={onOpenMeeting}
              />
            )}

            {taskToEdit && metaLine && (
              <p className="mb-3 text-xs text-ink-faint">{metaLine}</p>
            )}

            {saveError && (
              <p className="mb-3 text-sm text-red-300" role="alert">{saveError}</p>
            )}

            {/* Footer */}
            <div className="flex justify-end gap-2 mt-1.5">
              <button type="button" onClick={handleClose} className={BUTTON_GHOST}>
                {readOnly && !statusOnly ? t.common.close : t.common.cancel}
              </button>
              {(!readOnly || statusOnly) && (
                <button
                  type="submit"
                  disabled={!task.trim() || saving || (statusOnly && !statusChanged)}
                  className={`${BUTTON} bg-grad text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100`}
                >
                  {saving ? words.saving : statusOnly ? words.saveStatus : taskToEdit ? words.saveChanges : words.add}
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
