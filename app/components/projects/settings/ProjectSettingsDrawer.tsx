'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import SideDrawer from '@/components/ui/SideDrawer';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { DetailRows, FormSection, GeneralFields, LinkRows } from '@/components/projects/form/ProjectFields';
import StagesEditor from '@/components/projects/settings/StagesEditor';
import {
  buildProjectFields,
  changedFields,
  fieldId,
  formFromProject,
  sameProjectForm,
  type FormProblem,
  type ProjectFormState,
} from '@/components/projects/projectForm';
import { checkStageDraft, draftFromStages, sameStages, stagesPayload, type StageDraft } from '@/components/projects/stagesDraft';
import { DANGER_BTN } from '@/components/projects/projectUi';
import { PRIMARY_BTN, SECONDARY_BTN } from '@/components/spaces/spacesUi';
import type { ProjectDeleteResponse, ProjectUpdateInput } from '@/types/project';

const PREFIX = 'project-settings';

/** The drawer's content — mounted per opening, so it starts from the project as it is when opened */
function SettingsBody({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { project, team, myId, tasks, can, updateProject } = useProjectWorkspace();

  // What the form started from: a teammate's change to a field left untouched here isn't overwritten
  const [opened] = useState(() => project);
  const [baseForm] = useState<ProjectFormState>(() => formFromProject(project));
  const [form, setForm] = useState<ProjectFormState>(baseForm);
  const [stages, setStages] = useState<StageDraft[]>(() => draftFromStages(project.stages));
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [stageError, setStageError] = useState('');
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'archive' | 'delete'>('');

  const editable = can.editProject;
  const manager = can.manageProject;
  const archived = !!project.archivedAt;
  const formDirty = editable && !sameProjectForm(form, baseForm);
  const stagesDirty = manager && !archived && !sameStages(stages, opened.stages);
  const dirty = formDirty || stagesDirty;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || busy) return;
    const patch: ProjectUpdateInput = {};
    if (formDirty) {
      const built = buildProjectFields(form);
      if (built.problem) {
        setProblem(built.problem);
        setServerError('');
        const id = fieldId(PREFIX, built.problem);
        window.requestAnimationFrame(() => (document.getElementById(id) ?? document.getElementById(`${PREFIX}-${built.problem.field}-add`))?.focus());
        return;
      }
      Object.assign(patch, changedFields(opened, built.value));
    }
    setProblem(null);
    if (stagesDirty) {
      const stageProblem = checkStageDraft(stages, project.stages);
      if (stageProblem) {
        setStageError(stageProblem);
        setServerError('');
        window.requestAnimationFrame(() => document.getElementById(`${PREFIX}-stages`)?.scrollIntoView({ block: 'nearest' }));
        return;
      }
      patch.stages = stagesPayload(stages);
    }
    setStageError('');
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    setBusy('save');
    setServerError('');
    try {
      await updateProject(patch);
      toast.success('Project saved');
      onClose();
    } catch (error) {
      setServerError(errorMessage(error, 'Couldn’t save the project'));
      setBusy('');
    }
  };

  const toggleArchive = async () => {
    if (busy) return;
    if (!archived) {
      const ok = await confirm({
        title: `Archive “${project.name}”?`,
        message: 'It becomes read-only and leaves the projects list (“Show archived” still finds it). You can restore it any time.',
        confirmLabel: 'Archive project',
      });
      if (!ok) return;
    }
    setBusy('archive');
    setServerError('');
    try {
      await updateProject({ archived: !archived });
      toast.success(archived ? 'Project restored' : 'Project archived');
      onClose();
    } catch (error) {
      setServerError(errorMessage(error, archived ? 'Couldn’t restore the project' : 'Couldn’t archive the project'));
      setBusy('');
    }
  };

  const remove = async () => {
    if (busy) return;
    const n = tasks.length;
    const ok = await confirm({
      title: `Delete “${project.name}”?`,
      message:
        n === 0
          ? 'It has no tasks; its milestones are deleted. This can’t be undone.'
          : `Its ${n === 1 ? 'task moves' : `${n} tasks move`} to the team board; its milestones are deleted. This can’t be undone.`,
      confirmLabel: 'Delete project',
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    setServerError('');
    try {
      const answer = await apiFetch<ProjectDeleteResponse>(
        `/api/projects/${encodeURIComponent(project._id)}`,
        { method: 'DELETE' },
        'Couldn’t delete the project'
      );
      const moved = typeof answer?.movedTasks === 'number' ? answer.movedTasks : n;
      toast.success(moved > 0 ? `Project deleted — ${moved === 1 ? '1 task' : `${moved} tasks`} moved to the team board` : 'Project deleted');
      router.push(`/spaces/${encodeURIComponent(team.workspaceId)}?tab=projects`);
    } catch (error) {
      setServerError(errorMessage(error, 'Couldn’t delete the project'));
      setBusy('');
    }
  };

  const fieldsDisabled = !editable || !!busy;

  return (
    <form id={`${PREFIX}-form`} onSubmit={save} noValidate className="flex min-h-full flex-col">
      {archived && (
        <p className="mx-5 mt-5 flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3.5 py-3 text-sm text-ink-muted">
          <Icon name="archive" className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
          This project is archived, so it’s read-only. {manager ? 'Restore it to make changes.' : 'An admin can restore it.'}
        </p>
      )}
      {!archived && !editable && (
        <p className="mx-5 mt-5 flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3.5 py-3 text-sm text-ink-muted">
          <Icon name="lock" className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
          Only admins can change this project.
        </p>
      )}

      <FormSection id={`${PREFIX}-general`} icon="settings" title="General">
        <GeneralFields
          idPrefix={PREFIX}
          form={form}
          onChange={setForm}
          problem={problem}
          members={team.members}
          myId={myId}
          disabled={fieldsDisabled}
        />
      </FormSection>
      <FormSection id={`${PREFIX}-details`} icon="list" title="Details" description="Label / value rows the team keeps at hand.">
        <DetailRows idPrefix={PREFIX} form={form} onChange={setForm} problem={problem} disabled={fieldsDisabled} />
      </FormSection>
      <FormSection id={`${PREFIX}-links`} icon="link" title="Links">
        <LinkRows idPrefix={PREFIX} form={form} onChange={setForm} problem={problem} disabled={fieldsDisabled} />
      </FormSection>

      {manager && (
        <div id={`${PREFIX}-stages`}>
          <FormSection
            id={`${PREFIX}-stages-title`}
            icon="columns"
            title="Stages"
            description="Every task sits in one stage. Each stage belongs to a group — To do, In progress or Done — which is the task’s status everywhere else in the app."
          >
            <StagesEditor
              idPrefix={PREFIX}
              stages={stages}
              onChange={(next) => {
                setStages(next);
                setStageError('');
              }}
              savedStages={project.stages}
              tasks={tasks}
              disabled={archived || !!busy}
              error={stageError}
            />
          </FormSection>
        </div>
      )}

      {manager && (
        <FormSection id={`${PREFIX}-danger`} icon="shield" title="Archive or delete">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-ink-muted">
                {archived ? 'Restore it to the projects list and make it editable again.' : 'Read-only and hidden from the list; restore any time.'}
              </p>
              <button type="button" onClick={toggleArchive} disabled={!!busy} className={SECONDARY_BTN}>
                <Icon name={archived ? 'rotate-ccw' : 'archive'} className="h-4 w-4" />
                {busy === 'archive' ? (archived ? 'Restoring…' : 'Archiving…') : archived ? 'Restore project' : 'Archive project'}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-ink-muted">Its tasks move to the team board; its milestones are deleted.</p>
              <button type="button" onClick={remove} disabled={!!busy} className={DANGER_BTN}>
                <Icon name="trash" className="h-4 w-4" />
                {busy === 'delete' ? 'Deleting…' : 'Delete project'}
              </button>
            </div>
          </div>
        </FormSection>
      )}

      {/* Stays in view at the bottom while the sections scroll */}
      <div className="sticky bottom-0 z-10 mt-auto flex flex-col gap-2 border-t border-line bg-surface px-5 py-3 sm:flex-row sm:items-center sm:justify-end">
        <div aria-live="polite" className="min-w-0 flex-1 text-sm">
          {serverError && (
            <p role="alert" className="text-rose-300">
              {serverError}
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button type="button" onClick={onClose} disabled={busy === 'save'} className={SECONDARY_BTN}>
            {dirty ? 'Cancel' : 'Close'}
          </button>
          {(editable || (manager && !archived)) && (
            <button type="submit" disabled={!dirty || !!busy} className={PRIMARY_BTN}>
              <Icon name="save" className="h-4 w-4" />
              {busy === 'save' ? 'Saving…' : 'Save changes'}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

/**
 * Project settings (a side drawer): General, Details, Links (whoever may edit the project), Stages, Archive /
 * Restore and Delete (owner / admins). One Save for the fields and the stages; archive and delete act at once
 * after a confirm. Errors stay inline.
 */
export default function ProjectSettingsDrawer({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setOpening((n) => n + 1);
  }

  return (
    <SideDrawer isOpen={isOpen} onRequestClose={onClose} label="Project settings">
      <SettingsBody key={opening} onClose={onClose} />
    </SideDrawer>
  );
}
