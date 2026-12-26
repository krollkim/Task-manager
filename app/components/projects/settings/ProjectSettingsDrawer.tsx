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
import { useT } from '@/i18n/LocaleContext';

const PREFIX = 'project-settings';

/** The drawer's content — mounted per opening, so it starts from the project as it is when opened */
function SettingsBody({ onClose }: { onClose: () => void }) {
  const t = useT();
  const w = t.projects.settings;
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
      const built = buildProjectFields(form, t);
      if (built.problem) {
        setProblem(built.problem);
        setServerError('');
        const id = fieldId(PREFIX, built.problem);
        window.requestAnimationFrame(() => (document.getElementById(id) ?? document.getElementById(`${PREFIX}-${built.problem.field}-add`))?.focus());
        return;
      }
      Object.assign(patch, changedFields(opened, built.value)); // i18n-ok: code, not text
    }
    setProblem(null);
    if (stagesDirty) {
      const stageProblem = checkStageDraft(stages, project.stages, t);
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
      toast.success(w.saved);
      onClose();
    } catch (error) {
      setServerError(errorMessage(error, t.projects.errors.saveProject));
      setBusy('');
    }
  };

  const toggleArchive = async () => {
    if (busy) return;
    if (!archived) {
      const ok = await confirm({
        title: w.archiveTitle(project.name),
        message: w.archiveMessage,
        confirmLabel: w.archiveConfirm,
      });
      if (!ok) return;
    }
    setBusy('archive');
    setServerError('');
    try {
      await updateProject({ archived: !archived });
      toast.success(archived ? t.projects.page.restored : w.archivedToast);
      onClose();
    } catch (error) {
      setServerError(errorMessage(error, archived ? t.projects.page.restoreFailed : w.archiveFailed));
      setBusy('');
    }
  };

  const remove = async () => {
    if (busy) return;
    const n = tasks.length;
    const ok = await confirm({
      title: w.deleteTitle(project.name),
      message: w.deleteMessage(n),
      confirmLabel: w.deleteConfirm,
      danger: true,
    });
    if (!ok) return;
    setBusy('delete');
    setServerError('');
    try {
      const answer = await apiFetch<ProjectDeleteResponse>(
        `/api/projects/${encodeURIComponent(project._id)}`,
        { method: 'DELETE' },
        w.deleteFailed
      );
      const moved = typeof answer?.movedTasks === 'number' ? answer.movedTasks : n;
      toast.success(w.deleted(moved));
      router.push(`/spaces/${encodeURIComponent(team.workspaceId)}?tab=projects`);
    } catch (error) {
      setServerError(errorMessage(error, w.deleteFailed));
      setBusy('');
    }
  };

  const fieldsDisabled = !editable || !!busy;

  return (
    <form id={`${PREFIX}-form`} onSubmit={save} noValidate className="flex min-h-full flex-col">
      {archived && (
        <p className="mx-5 mt-5 flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3.5 py-3 text-sm text-ink-muted">
          <Icon name="archive" className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
          {w.archivedNotice(manager)}
        </p>
      )}
      {!archived && !editable && (
        <p className="mx-5 mt-5 flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3.5 py-3 text-sm text-ink-muted">
          <Icon name="lock" className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
          {w.adminsOnly}
        </p>
      )}

      <FormSection id={`${PREFIX}-general`} icon="settings" title={w.general}>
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
      <FormSection id={`${PREFIX}-details`} icon="list" title={t.projects.newProjectForm.detailsSection} description={w.detailsDescription}>
        <DetailRows idPrefix={PREFIX} form={form} onChange={setForm} problem={problem} disabled={fieldsDisabled} />
      </FormSection>
      <FormSection id={`${PREFIX}-links`} icon="link" title={t.projects.newProjectForm.linksSection}>
        <LinkRows idPrefix={PREFIX} form={form} onChange={setForm} problem={problem} disabled={fieldsDisabled} />
      </FormSection>

      {manager && (
        <div id={`${PREFIX}-stages`}>
          <FormSection
            id={`${PREFIX}-stages-title`}
            icon="columns"
            title={w.stages}
            description={w.stagesDescription}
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
        <FormSection id={`${PREFIX}-danger`} icon="shield" title={w.danger}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-ink-muted">
                {archived ? w.restoreHelp : w.archiveHelp}
              </p>
              <button type="button" onClick={toggleArchive} disabled={!!busy} className={SECONDARY_BTN}>
                <Icon name={archived ? 'rotate-ccw' : 'archive'} className="h-4 w-4" />
                {busy === 'archive' ? (archived ? t.projects.page.restoring : w.archiving) : archived ? w.restoreProject : w.archiveProject}
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-ink-muted">{w.deleteHelp}</p>
              <button type="button" onClick={remove} disabled={!!busy} className={DANGER_BTN}>
                <Icon name="trash" className="h-4 w-4" />
                {busy === 'delete' ? w.deleting : w.deleteProject}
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
            {dirty ? t.common.cancel : t.common.close}
          </button>
          {(editable || (manager && !archived)) && (
            <button type="submit" disabled={!dirty || !!busy} className={PRIMARY_BTN}>
              <Icon name="save" className="h-4 w-4" />
              {busy === 'save' ? w.saving : w.saveChanges}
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
  const t = useT();
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setOpening((n) => n + 1);
  }

  return (
    <SideDrawer isOpen={isOpen} onRequestClose={onClose} label={t.projects.page.settings}>
      <SettingsBody key={opening} onClose={onClose} />
    </SideDrawer>
  );
}
