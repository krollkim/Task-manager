'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { PROJECT_COLOR_HEX, PROJECT_COLOR_LABEL } from '@/components/projects/projectVisuals';
import {
  DETAIL_LABEL_MAX,
  DETAIL_VALUE_MAX,
  LINK_LABEL_MAX,
  MAX_PROJECT_DETAILS,
  MAX_PROJECT_LINKS,
  PROJECT_COLORS,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_NAME_MAX,
  type ProjectColor,
} from '@/types/project';
import { newRowKey, type FormProblem, type ProjectFormState } from '@/components/projects/projectForm';
import { FIELD_DATE, FIELD_INPUT, FIELD_LABEL, FIELD_SELECT, FIELD_TEXTAREA, ICON_BTN } from '@/components/projects/projectUi';
import { SECTION_TITLE, SMALL_BTN, sortMembers } from '@/components/spaces/spacesUi';
import type { TeamMemberView } from '@/types/social';

// Stage 4 — the project form's fields (New project sheet, Project settings): General (name, description,
// color, lead, dates), Details rows (label / value) and Links rows (label / address). Ids follow
// `${idPrefix}-<field>` (rows: `${idPrefix}-details-<row>-label`) so a failed check can focus the field.

interface FieldsProps {
  idPrefix: string;
  form: ProjectFormState;
  onChange: (update: (form: ProjectFormState) => ProjectFormState) => void;
  disabled?: boolean;
  /** The check that failed last (its field shows it) */
  problem?: FormProblem | null;
}

const errorId = (prefix: string) => `${prefix}-problem`;

/** The failed check's sentence under its field */
function FieldError({ idPrefix, show, problem }: { idPrefix: string; show: boolean; problem?: FormProblem | null }) {
  if (!show || !problem) return null;
  return (
    <p id={errorId(idPrefix)} className="flex items-start gap-1.5 text-xs text-rose-300">
      <Icon name="alert" className="mt-px h-3.5 w-3.5 flex-none" />
      {problem.error}
    </p>
  );
}

const Counter = ({ value, max }: { value: string; max: number }) => {
  const n = Array.from(value.trim()).length;
  return <span className={`tabular-nums ${n > max ? 'text-rose-300' : 'text-ink-faint'}`}>{n}/{max}</span>;
};

/** Color as a radio group: a swatch + the color's name for each (the name is the accessible label) */
export function ColorRadioGroup({
  idPrefix,
  value,
  onChange,
  disabled,
  legend = 'Color',
}: {
  idPrefix: string;
  value: ProjectColor;
  onChange: (color: ProjectColor) => void;
  disabled?: boolean;
  legend?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5" disabled={disabled}>
      <legend className={`${FIELD_LABEL} mb-1.5`}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {PROJECT_COLORS.map((color) => (
          <label key={color} className="relative cursor-pointer">
            <input
              type="radio"
              name={`${idPrefix}-color`}
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
              className="peer sr-only"
            />
            <span className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-white/[0.03] pl-2 pr-3 text-[13px] text-ink-muted transition-colors hover:border-line-strong hover:text-ink peer-checked:border-white/60 peer-checked:bg-white/[0.08] peer-checked:font-semibold peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/90 peer-disabled:cursor-not-allowed peer-disabled:opacity-60 motion-reduce:transition-none">
              <span aria-hidden="true" className="h-4 w-4 rounded-full" style={{ backgroundColor: PROJECT_COLOR_HEX[color] }} />
              {PROJECT_COLOR_LABEL[color]}
            </span>
            <Icon
              name="check"
              aria-hidden="true"
              className="pointer-events-none absolute -right-0.5 -top-0.5 hidden h-3.5 w-3.5 rounded-full bg-white p-px text-[#151b28] peer-checked:block"
              strokeWidth={3}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Name, description, color, lead, start / target */
export function GeneralFields({ idPrefix, form, onChange, disabled, problem, members, myId }: FieldsProps & {
  members: TeamMemberView[];
  myId: string | undefined;
}) {
  const bad = (field: FormProblem['field']) => problem?.field === field && problem.row === undefined;
  const set = <K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) => onChange((f) => ({ ...f, [key]: value }));
  const sorted = sortMembers(members);
  const leadKnown = !form.leadId || sorted.some((m) => m.user.id === form.leadId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-name`} className={FIELD_LABEL}>
          Name <span className="text-ink-faint">(required)</span>
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          dir="auto"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          disabled={disabled}
          maxLength={PROJECT_NAME_MAX + 40}
          autoComplete="off"
          aria-invalid={bad('name') || undefined}
          aria-describedby={bad('name') ? errorId(idPrefix) : undefined}
          className={FIELD_INPUT}
        />
        <FieldError idPrefix={idPrefix} show={bad('name')} problem={problem} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-description`} className={FIELD_LABEL}>
          Description
        </label>
        <textarea
          id={`${idPrefix}-description`}
          dir="auto"
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          disabled={disabled}
          rows={3}
          aria-invalid={bad('description') || undefined}
          aria-describedby={`${idPrefix}-description-count${bad('description') ? ` ${errorId(idPrefix)}` : ''}`}
          className={FIELD_TEXTAREA}
        />
        <p id={`${idPrefix}-description-count`} className="flex justify-between gap-3 text-xs text-ink-faint">
          <span>What the project is about, in a sentence or two.</span>
          <Counter value={form.description} max={PROJECT_DESCRIPTION_MAX} />
        </p>
        <FieldError idPrefix={idPrefix} show={bad('description')} problem={problem} />
      </div>

      <ColorRadioGroup idPrefix={idPrefix} value={form.color} onChange={(color) => set('color', color)} disabled={disabled} />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${idPrefix}-lead`} className={FIELD_LABEL}>
          Lead
        </label>
        <select
          id={`${idPrefix}-lead`}
          value={form.leadId}
          onChange={(e) => set('leadId', e.target.value)}
          disabled={disabled}
          className={FIELD_SELECT}
        >
          <option value="">No lead</option>
          {sorted.map((member) => (
            <option key={member.user.id} value={member.user.id}>
              {member.user.name}
              {member.user.id === myId ? ' (you)' : ''}
            </option>
          ))}
          {!leadKnown && <option value={form.leadId}>Former member</option>}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${idPrefix}-startDate`} className={FIELD_LABEL}>
            Start date
          </label>
          <input
            id={`${idPrefix}-startDate`}
            type="date"
            value={form.startDate}
            onChange={(e) => set('startDate', e.target.value)}
            disabled={disabled}
            aria-invalid={bad('startDate') || undefined}
            aria-describedby={bad('startDate') ? errorId(idPrefix) : undefined}
            className={FIELD_DATE}
          />
          <FieldError idPrefix={idPrefix} show={bad('startDate')} problem={problem} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${idPrefix}-targetDate`} className={FIELD_LABEL}>
            Target date
          </label>
          <input
            id={`${idPrefix}-targetDate`}
            type="date"
            value={form.targetDate}
            min={form.startDate || undefined}
            onChange={(e) => set('targetDate', e.target.value)}
            disabled={disabled}
            aria-invalid={bad('targetDate') || undefined}
            aria-describedby={bad('targetDate') ? errorId(idPrefix) : undefined}
            className={FIELD_DATE}
          />
          <FieldError idPrefix={idPrefix} show={bad('targetDate')} problem={problem} />
        </div>
      </div>
    </div>
  );
}

type RowKind = 'details' | 'links';

/** Label / value rows (details) or label / address rows (links) */
function RowsEditor({ kind, idPrefix, form, onChange, disabled, problem }: FieldsProps & { kind: RowKind }) {
  const isLinks = kind === 'links';
  const rows = isLinks ? form.links : form.details;
  const max = isLinks ? MAX_PROJECT_LINKS : MAX_PROJECT_DETAILS;
  const second = isLinks ? 'url' : 'value';
  const firstLabel = isLinks ? 'Name' : 'Label';
  const secondLabel = isLinks ? 'Address' : 'Value';
  const noun = isLinks ? 'link' : 'detail';

  const setRow = (index: number, part: 'label' | 'value' | 'url', value: string) =>
    onChange((f) =>
      isLinks
        ? { ...f, links: f.links.map((row, i) => (i === index ? { ...row, [part]: value } : row)) }
        : { ...f, details: f.details.map((row, i) => (i === index ? { ...row, [part]: value } : row)) }
    );

  const removeRow = (index: number) => {
    onChange((f) => (isLinks ? { ...f, links: f.links.filter((_, i) => i !== index) } : { ...f, details: f.details.filter((_, i) => i !== index) }));
    // Focus stays in the list: the row that took its place, else the one above, else "Add"
    window.requestAnimationFrame(() => {
      const next =
        document.getElementById(`${idPrefix}-${kind}-${index}-label`) ??
        document.getElementById(`${idPrefix}-${kind}-${index - 1}-label`) ??
        document.getElementById(`${idPrefix}-${kind}-add`);
      next?.focus();
    });
  };

  const addRow = () => {
    const index = rows.length;
    onChange((f) =>
      isLinks
        ? { ...f, links: [...f.links, { key: newRowKey('link'), label: '', url: '' }] }
        : { ...f, details: [...f.details, { key: newRowKey('detail'), label: '', value: '' }] }
    );
    window.requestAnimationFrame(() => document.getElementById(`${idPrefix}-${kind}-${index}-label`)?.focus());
  };

  const listProblem = problem?.field === kind ? problem : null;

  return (
    <div className="flex flex-col gap-2.5">
      {rows.length === 0 && (
        <p className="text-sm text-ink-muted">
          {isLinks ? 'No links yet — add the site, a shared folder, an email…' : 'No details yet — add the client, a contact, a phone number…'}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {rows.map((row, index) => {
            const rowBad = listProblem?.row === index;
            const firstBad = rowBad && listProblem?.part === 'label';
            const secondBad = rowBad && listProblem?.part === second;
            const secondValue = isLinks ? (row as { url: string }).url : (row as { value: string }).value;
            return (
              <li key={row.key} className="flex flex-col gap-1.5">
                <div className="flex items-start gap-2">
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    <div className="min-w-0">
                      <label htmlFor={`${idPrefix}-${kind}-${index}-label`} className="sr-only">
                        {`${firstLabel} of ${noun} ${index + 1}`}
                      </label>
                      <input
                        id={`${idPrefix}-${kind}-${index}-label`}
                        type="text"
                        dir="auto"
                        value={row.label}
                        placeholder={isLinks ? 'Name (e.g. Site)' : 'Label (e.g. Client)'}
                        onChange={(e) => setRow(index, 'label', e.target.value)}
                        disabled={disabled}
                        maxLength={(isLinks ? LINK_LABEL_MAX : DETAIL_LABEL_MAX) + 20}
                        autoComplete="off"
                        aria-invalid={firstBad || undefined}
                        aria-describedby={firstBad ? errorId(idPrefix) : undefined}
                        className={FIELD_INPUT}
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${idPrefix}-${kind}-${index}-${second}`} className="sr-only">
                        {`${secondLabel} of ${noun} ${index + 1}`}
                      </label>
                      <input
                        id={`${idPrefix}-${kind}-${index}-${second}`}
                        type="text"
                        inputMode={isLinks ? 'url' : undefined}
                        dir="auto"
                        value={secondValue}
                        placeholder={isLinks ? 'https://… or name@example.com' : 'Value'}
                        onChange={(e) => setRow(index, second, e.target.value)}
                        disabled={disabled}
                        maxLength={isLinks ? 2048 : DETAIL_VALUE_MAX + 40}
                        autoComplete="off"
                        spellCheck={isLinks ? false : undefined}
                        aria-invalid={secondBad || undefined}
                        aria-describedby={secondBad ? errorId(idPrefix) : undefined}
                        className={FIELD_INPUT}
                      />
                    </div>
                  </div>
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => removeRow(index)}
                      aria-label={`Remove ${noun} ${index + 1}${row.label.trim() ? ` (${row.label.trim()})` : ''}`}
                      className={`${ICON_BTN} mt-px`}
                    >
                      <Icon name="trash" className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <FieldError idPrefix={idPrefix} show={rowBad} problem={listProblem} />
              </li>
            );
          })}
        </ul>
      )}
      {listProblem && listProblem.row === undefined && <FieldError idPrefix={idPrefix} show problem={listProblem} />}
      {!disabled && (
        <div>
          <button
            id={`${idPrefix}-${kind}-add`}
            type="button"
            onClick={addRow}
            disabled={rows.length >= max}
            className={`${SMALL_BTN} h-9 border-line-strong text-ink hover:bg-white/[0.05]`}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            {isLinks ? 'Add link' : 'Add detail'}
          </button>
          {rows.length >= max && (
            <span className="ml-2 text-xs text-ink-faint">
              At most {max} {noun}s
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function DetailRows(props: FieldsProps) {
  return <RowsEditor kind="details" {...props} />;
}

export function LinkRows(props: FieldsProps) {
  return <RowsEditor kind="links" {...props} />;
}

/** A titled block inside a drawer form */
export function FormSection({
  id,
  icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: React.ComponentProps<typeof Icon>['name'];
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-b border-line px-5 py-5 last:border-b-0">
      <div>
        <h3 id={id} className={SECTION_TITLE}>
          <Icon name={icon} className="h-[15px] w-[15px]" />
          {title}
        </h3>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}
