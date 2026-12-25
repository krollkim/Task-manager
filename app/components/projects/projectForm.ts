import {
  DEFAULT_PROJECT_COLOR,
  DETAIL_LABEL_MAX,
  DETAIL_VALUE_MAX,
  LINK_LABEL_MAX,
  MAX_PROJECT_DETAILS,
  MAX_PROJECT_LINKS,
  type Project,
  type ProjectColor,
  type ProjectCreateInput,
  type ProjectDetail,
  type ProjectLink,
  type ProjectUpdateInput,
} from '@/types/project';
import {
  checkDetails,
  checkLinks,
  checkProjectDescription,
  checkProjectName,
  cleanText,
  isDateKey,
  planDateError,
  normalizeLinkInput,
} from '@/lib/projectRules';

// Stage 4 — the project form (New project sheet + Project settings → General, Details, Links). Pure: the form
// state, its checks (the same rules the server enforces, lib/projectRules) and what to send.

export interface DetailRow {
  /** React key only */
  key: string;
  label: string;
  value: string;
}

export interface LinkRow {
  key: string;
  label: string;
  /** As typed — normalized on save ("example.com" → https://example.com) */
  url: string;
}

export interface ProjectFormState {
  name: string;
  description: string;
  color: ProjectColor;
  /** '' = no lead */
  leadId: string;
  /** '' = not set; else YYYY-MM-DD (what <input type="date"> holds) */
  startDate: string;
  targetDate: string;
  details: DetailRow[];
  links: LinkRow[];
}

export type ProjectField = 'name' | 'description' | 'startDate' | 'targetDate' | 'details' | 'links';

/** Why the form can't be sent: the sentence, the field (to focus) and the row for list fields */
export interface FormProblem {
  error: string;
  field: ProjectField;
  row?: number;
  /** In a list row: which input */
  part?: 'label' | 'value' | 'url';
}

/** The id of the input a problem points at (ProjectFields: `${prefix}-<field>`, rows `${prefix}-<field>-<row>-<part>`) */
export const fieldId = (prefix: string, problem: Pick<FormProblem, 'field' | 'row' | 'part'>) =>
  problem.row === undefined ? `${prefix}-${problem.field}` : `${prefix}-${problem.field}-${problem.row}-${problem.part ?? 'label'}`;

let rowCounter = 0;
/** A fresh React key for a new row */
export const newRowKey = (prefix = 'row') => `${prefix}-${Date.now().toString(36)}-${(rowCounter++).toString(36)}`;

export const emptyProjectForm = (leadId = ''): ProjectFormState => ({
  name: '',
  description: '',
  color: DEFAULT_PROJECT_COLOR,
  leadId,
  startDate: '',
  targetDate: '',
  details: [],
  links: [],
});

export const formFromProject = (project: Project): ProjectFormState => ({
  name: project.name,
  description: project.description ?? '',
  color: project.color,
  leadId: project.leadId ?? '',
  startDate: project.startDate ?? '',
  targetDate: project.targetDate ?? '',
  details: (project.details ?? []).map((d, i) => ({ key: `detail-${i}`, label: d.label, value: d.value })),
  links: (project.links ?? []).map((l, i) => ({ key: `link-${i}`, label: l.label, url: l.url })),
});

/** The form's fields as the API wants them (create, or a full PATCH), or the first problem to show */
export type BuiltProject = Omit<ProjectCreateInput, 'teamId'> & {
  description: string;
  leadId: string | null;
  startDate: string | null;
  targetDate: string | null;
  details: ProjectDetail[];
  links: ProjectLink[];
};

const codePoints = (text: string) => Array.from(text).length;

export function buildProjectFields(form: ProjectFormState): { value: BuiltProject; problem?: undefined } | { value?: undefined; problem: FormProblem } {
  const name = checkProjectName(form.name);
  if (name.error !== undefined) return { problem: { error: name.error, field: 'name' } };
  const description = checkProjectDescription(form.description);
  if (description.error !== undefined) return { problem: { error: description.error, field: 'description' } };

  if (form.startDate && !isDateKey(form.startDate)) return { problem: { error: 'The start date must be a date', field: 'startDate' } };
  if (form.targetDate && !isDateKey(form.targetDate)) return { problem: { error: 'The target date must be a date', field: 'targetDate' } };
  const startOutside = planDateError(form.startDate, 'The start date');
  if (startOutside) return { problem: { error: startOutside, field: 'startDate' } };
  const targetOutside = planDateError(form.targetDate, 'The target date');
  if (targetOutside) return { problem: { error: targetOutside, field: 'targetDate' } };
  if (form.startDate && form.targetDate && form.targetDate < form.startDate) {
    return { problem: { error: 'The target date can’t be before the start date', field: 'targetDate' } };
  }

  // Details: row by row first, so the message can point at the row; then the shared check as the last word
  const details: ProjectDetail[] = [];
  for (let row = 0; row < form.details.length; row++) {
    const label = cleanText(form.details[row].label);
    const value = cleanText(form.details[row].value);
    if (!label && !value) continue; // an empty row is just dropped
    if (!label) return { problem: { error: 'Each detail needs a label', field: 'details', row, part: 'label' } };
    if (codePoints(label) > DETAIL_LABEL_MAX) {
      return { problem: { error: `A detail’s label can be at most ${DETAIL_LABEL_MAX} characters`, field: 'details', row, part: 'label' } };
    }
    if (codePoints(value) > DETAIL_VALUE_MAX) {
      return { problem: { error: `A detail’s value can be at most ${DETAIL_VALUE_MAX} characters`, field: 'details', row, part: 'value' } };
    }
    details.push({ label, value });
  }
  if (details.length > MAX_PROJECT_DETAILS) {
    return { problem: { error: `A project can have at most ${MAX_PROJECT_DETAILS} details`, field: 'details' } };
  }
  const detailsChecked = checkDetails(details);
  if (detailsChecked.error !== undefined) return { problem: { error: detailsChecked.error, field: 'details' } };

  const links: ProjectLink[] = [];
  for (let row = 0; row < form.links.length; row++) {
    const label = cleanText(form.links[row].label);
    const raw = form.links[row].url.trim();
    if (!label && !raw) continue;
    if (!raw) return { problem: { error: 'Add the link’s address', field: 'links', row, part: 'url' } };
    const url = normalizeLinkInput(raw);
    if (!url) {
      return {
        problem: { error: 'A link must be a web address (https://…) or an email address', field: 'links', row, part: 'url' },
      };
    }
    if (codePoints(label) > LINK_LABEL_MAX) {
      return { problem: { error: `A link’s name can be at most ${LINK_LABEL_MAX} characters`, field: 'links', row, part: 'label' } };
    }
    links.push({ label, url });
  }
  if (links.length > MAX_PROJECT_LINKS) return { problem: { error: `A project can have at most ${MAX_PROJECT_LINKS} links`, field: 'links' } };
  const linksChecked = checkLinks(links);
  if (linksChecked.error !== undefined) return { problem: { error: linksChecked.error, field: 'links' } };

  return {
    value: {
      name: name.value ?? '',
      description: description.value ?? '',
      color: form.color,
      leadId: form.leadId || null,
      startDate: form.startDate || null,
      targetDate: form.targetDate || null,
      details: detailsChecked.value ?? [],
      links: linksChecked.value ?? [],
    },
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * PATCH body: only what differs from the project as it is (fields left out keep their value on the server,
 * so a teammate's change to another field isn't overwritten). Nothing changed → {}.
 */
export function changedFields(project: Project, built: BuiltProject): ProjectUpdateInput {
  const patch: ProjectUpdateInput = {};
  if (built.name !== project.name) patch.name = built.name;
  if (built.description !== (project.description ?? '')) patch.description = built.description;
  if (built.color !== project.color) patch.color = built.color;
  if (built.leadId !== (project.leadId ?? null)) patch.leadId = built.leadId;
  if (built.startDate !== (project.startDate ?? null)) patch.startDate = built.startDate;
  if (built.targetDate !== (project.targetDate ?? null)) patch.targetDate = built.targetDate;
  if (!sameJson(built.details, project.details ?? [])) patch.details = built.details;
  if (!sameJson(built.links, project.links ?? [])) patch.links = built.links;
  return patch;
}

/** Two forms hold the same values (the rows' React keys don't count) */
export function sameProjectForm(a: ProjectFormState, b: ProjectFormState): boolean {
  const strip = (form: ProjectFormState) => ({
    ...form,
    details: form.details.map(({ label, value }) => ({ label, value })),
    links: form.links.map(({ label, url }) => ({ label, url })),
  });
  return sameJson(strip(a), strip(b));
}
