'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import SideDrawer from '@/components/ui/SideDrawer';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { DetailRows, FormSection, GeneralFields, LinkRows } from '@/components/projects/form/ProjectFields';
import { buildProjectFields, emptyProjectForm, fieldId, type FormProblem, type ProjectFormState } from '@/components/projects/projectForm';
import { projectHref } from '@/components/projects/projectUi';
import { PRIMARY_BTN, SECONDARY_BTN } from '@/components/spaces/spacesUi';
import type { TeamView } from '@/types/social';
import type { Project, ProjectCreateInput } from '@/types/project';
import { useT } from '@/i18n/LocaleContext';

const PREFIX = 'new-project';

/** The form inside the drawer — mounted per opening, so every opening starts empty */
function NewProjectForm({ team, myId, onCancel }: { team: TeamView; myId: string | undefined; onCancel: () => void }) {
  const t = useT();
  const w = t.projects.newProjectForm;
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<ProjectFormState>(() => emptyProjectForm(''));
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const built = buildProjectFields(form, t);
    if (built.problem) {
      setProblem(built.problem);
      setServerError('');
      const id = fieldId(PREFIX, built.problem);
      window.requestAnimationFrame(() => (document.getElementById(id) ?? document.getElementById(`${PREFIX}-${built.problem.field}-add`))?.focus());
      return;
    }
    setProblem(null);
    setServerError('');
    setSaving(true);
    try {
      const body: ProjectCreateInput = { teamId: team.workspaceId, ...built.value };
      const { project } = await apiFetch<{ project: Project }>('/api/projects', { method: 'POST', body }, w.createFailed);
      toast.success(w.created(project.name));
      router.push(projectHref(team.workspaceId, project._id));
    } catch (error) {
      setServerError(errorMessage(error, w.createFailed));
      setSaving(false);
    }
  };

  return (
    <form id={`${PREFIX}-form`} onSubmit={submit} noValidate className="flex min-h-full flex-col">
      <FormSection id={`${PREFIX}-general`} icon="folder" title={w.projectSection}>
        <GeneralFields
          idPrefix={PREFIX}
          form={form}
          onChange={setForm}
          problem={problem}
          members={team.members}
          myId={myId}
          disabled={saving}
        />
      </FormSection>
      <FormSection
        id={`${PREFIX}-details`}
        icon="list"
        title={w.detailsSection}
        description={w.detailsDescription}
      >
        <DetailRows idPrefix={PREFIX} form={form} onChange={setForm} problem={problem} disabled={saving} />
      </FormSection>
      <FormSection id={`${PREFIX}-links`} icon="link" title={w.linksSection}>
        <LinkRows idPrefix={PREFIX} form={form} onChange={setForm} problem={problem} disabled={saving} />
      </FormSection>

      {/* Stays in view at the bottom of the drawer while the fields scroll */}
      <div className="sticky bottom-0 z-10 mt-auto flex flex-col gap-2 border-t border-line bg-surface px-5 py-3 sm:flex-row sm:items-center sm:justify-end">
        <div aria-live="polite" className="min-w-0 flex-1 text-sm">
          {serverError && (
            <p role="alert" className="text-rose-300">
              {serverError}
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button type="button" onClick={onCancel} disabled={saving} className={SECONDARY_BTN}>
            {t.common.cancel}
          </button>
          <button type="submit" disabled={saving} className={PRIMARY_BTN}>
            <Icon name="plus" className="h-4 w-4" strokeWidth={2.2} />
            {saving ? w.creating : w.create}
          </button>
        </div>
      </div>
    </form>
  );
}

/**
 * "New project" (Projects tab): name, description, color, lead, start / target, details and links →
 * POST /api/projects (the server adds the default stages) → the new project's page.
 */
export default function NewProjectDrawer({
  isOpen,
  onClose,
  team,
  myId,
}: {
  isOpen: boolean;
  onClose: () => void;
  team: TeamView;
  myId: string | undefined;
}) {
  const t = useT();
  // A fresh form per opening (the drawer keeps its content mounted while it fades out)
  const [opening, setOpening] = useState(0);
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setOpening((n) => n + 1);
  }

  return (
    <SideDrawer
      isOpen={isOpen}
      onRequestClose={onClose}
      label={t.projects.newProject}
      onAfterOpen={() => document.getElementById(`${PREFIX}-name`)?.focus()}
    >
      <NewProjectForm key={opening} team={team} myId={myId} onCancel={onClose} />
    </SideDrawer>
  );
}
