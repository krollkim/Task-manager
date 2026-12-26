'use client';

import React, { useId, useState } from 'react';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useToast } from '@/components/ui/ToastProvider';
import { Icon } from '@/components/ui/Icon';
import { canManageTeam } from '@/lib/teamPermissions';
import { DEFAULT_TEAM_PERMISSIONS, TEAM_NAME_MAX, type TeamPermissions } from '@/types/team';
import { CARD, PRIMARY_BTN, SECONDARY_BTN, SECTION_TITLE } from '@/components/spaces/spacesUi';
import { useT } from '@/i18n/LocaleContext';
import { defaultTeamName } from '@/i18n/teamName';
import type { TeamResponse, TeamView } from '@/types/social';

interface SettingsForm {
  /** '' = the default name ("Dana’s team") */
  name: string;
  membersCanEdit: boolean;
  membersCanDelete: boolean;
}

const formOf = (team: TeamView): SettingsForm => {
  const permissions = { ...DEFAULT_TEAM_PERMISSIONS, ...(team.permissions ?? {}) };
  return {
    // customName is wave 2's field; an answer without it shows the name it has
    name: team.customName ?? team.name ?? '',
    membersCanEdit: permissions.membersCanEdit,
    // A read-only member deletes nothing (types/team.ts): a stored "delete on" under "edit off" counts as
    // off — the form holds what it shows, so the next save stores it and turning edit on can't revive it
    membersCanDelete: permissions.membersCanEdit && permissions.membersCanDelete,
  };
};

const sameForm = (a: SettingsForm, b: SettingsForm) =>
  a.name.trim() === b.name.trim() && a.membersCanEdit === b.membersCanEdit && a.membersCanDelete === b.membersCanDelete;

/** On / off switch (role="switch"), labelled and described by the row's text */
function Switch({
  checked,
  onChange,
  disabled,
  labelId,
  descriptionId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled: boolean;
  labelId: string;
  descriptionId: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={descriptionId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`focus-ring touch-hit relative inline-flex h-6 w-11 flex-none items-center rounded-full border transition-colors motion-reduce:transition-none disabled:cursor-not-allowed ${
        checked ? 'border-transparent bg-tone-primary' : 'border-line-strong bg-white/[0.06]'
      } ${disabled ? 'opacity-55' : ''}`}
    >
      <span
        aria-hidden="true"
        // The knob starts at the start edge and slides toward the end: right in English, left in Hebrew
        className={`absolute start-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
          checked ? 'translate-x-5 rtl:-translate-x-5' /* i18n-ok: has its rtl: twin */ : 'translate-x-0'
        }`}
      />
    </button>
  );
}

/**
 * Settings tab: the team's name and what plain members may do with its tasks (lib/teamPermissions). Owner
 * and admins edit them (one Save / Discard, like /settings); everyone else sees the same values read-only.
 * A change saved elsewhere (another admin) replaces the form while it has no unsaved edits.
 */
export default function TeamSettingsTab({ team, onSaved }: { team: TeamView; onSaved: (team: TeamView) => void }) {
  const ids = useId();
  const toast = useToast();
  const t = useT();
  const isAdmin = canManageTeam(team.role);

  const saved = formOf(team);
  const [form, setForm] = useState<SettingsForm>(saved);
  const [base, setBase] = useState<SettingsForm>(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // The saved values changed (our save, or another admin's): follow them unless the user is mid-edit
  if (!sameForm(base, saved)) {
    setBase(saved);
    if (sameForm(form, base)) setForm(saved);
  }

  const dirty = !sameForm(form, base);
  const nameTooLong = form.name.trim().length > TEAM_NAME_MAX;
  // The name the team has while nobody names it, in the current language ("Dana’s team" / "הצוות של Dana")
  const placeholder = defaultTeamName(team.owner?.name, t);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !dirty || saving || nameTooLong) return;
    setSaving(true);
    setError('');
    const permissions: TeamPermissions = {
      membersCanEdit: form.membersCanEdit,
      membersCanDelete: form.membersCanDelete,
    };
    try {
      const result = await apiFetch<TeamResponse>(
        `/api/teams/${encodeURIComponent(team.workspaceId)}`,
        { method: 'PATCH', body: { name: form.name.trim(), permissions } },
        t.spaces.settings.saveFailed
      );
      toast.success(t.spaces.settings.saved);
      // The page shows the answer at once; the form already holds those values, so it ends up clean
      setForm((prev) => ({ ...prev, name: prev.name.trim() }));
      if (result?.team) onSaved(result.team);
    } catch (err) {
      setError(errorMessage(err, t.spaces.settings.saveFailed));
    } finally {
      setSaving(false);
    }
  };

  const rows: {
    key: 'membersCanEdit' | 'membersCanDelete';
    label: string;
    description: string;
    disabled: boolean;
    note?: string;
  }[] = [
    {
      key: 'membersCanEdit',
      label: t.spaces.settings.canEdit,
      description: t.spaces.settings.canEditBody,
      disabled: !isAdmin,
    },
    {
      key: 'membersCanDelete',
      label: t.spaces.settings.canDelete,
      description: t.spaces.settings.canDeleteBody,
      disabled: !isAdmin || !form.membersCanEdit,
      note: !form.membersCanEdit ? t.spaces.settings.canDeleteNeedsEdit : undefined,
    },
  ];

  return (
    <form onSubmit={save} noValidate className="flex max-w-[720px] flex-col gap-4">
      {!isAdmin && (
        <p className="flex items-start gap-2 rounded-tm-sm border border-line bg-white/[0.03] px-3.5 py-3 text-sm text-ink-muted">
          <Icon name="lock" className="mt-0.5 h-4 w-4 flex-none text-ink-faint" />
          {t.spaces.settings.readOnly}
        </p>
      )}

      <section aria-labelledby={`${ids}-general`} className={`${CARD} p-4 md:p-5`}>
        <h2 id={`${ids}-general`} className={SECTION_TITLE}>
          <Icon name="settings" className="h-[15px] w-[15px]" />
          {t.spaces.settings.general}
        </h2>
        <div className="mt-3 flex flex-col gap-1.5">
          <label htmlFor={`${ids}-name`} className="text-xs font-medium text-ink-muted">
            {t.spaces.settings.name}
          </label>
          <input
            id={`${ids}-name`}
            type="text"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder={placeholder}
            disabled={!isAdmin}
            maxLength={TEAM_NAME_MAX + 20}
            aria-describedby={`${ids}-name-hint`}
            aria-invalid={nameTooLong || undefined}
            autoComplete="off"
            // Its own direction once typed; empty, the page's — so the placeholder sits on the UI's start side
            dir={form.name ? 'auto' : undefined}
            className="h-[42px] w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-base text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary disabled:cursor-not-allowed disabled:opacity-60 md:text-sm"
          />
          <p id={`${ids}-name-hint`} className={`flex justify-between gap-3 text-xs ${nameTooLong ? 'text-rose-300' : 'text-ink-faint'}`}>
            <span>{t.spaces.settings.nameHint(placeholder)}</span>
            <span className="tabular-nums">
              {form.name.trim().length}/{TEAM_NAME_MAX}
            </span>
          </p>
        </div>
      </section>

      <section aria-labelledby={`${ids}-perm`} className={`${CARD} p-4 md:p-5`}>
        <h2 id={`${ids}-perm`} className={SECTION_TITLE}>
          <Icon name="shield" className="h-[15px] w-[15px]" />
          {t.spaces.settings.permissions}
        </h2>
        <p className="mt-1.5 text-sm text-ink-muted">{t.spaces.settings.permissionsNote}</p>
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {rows.map((row) => (
            <li key={row.key} className="flex items-start justify-between gap-4 py-3.5">
              <div className="min-w-0">
                <p id={`${ids}-${row.key}`} className="text-[15px] font-semibold text-ink">
                  {row.label}
                </p>
                <p id={`${ids}-${row.key}-desc`} className="mt-0.5 text-sm text-ink-muted">
                  {row.description}
                  {row.note && <span className="mt-1 block text-xs text-ink-faint">{row.note}</span>}
                </p>
              </div>
              <Switch
                checked={form[row.key]}
                onChange={(next) =>
                  setForm((prev) =>
                    // Edit off takes delete off with it (not just shown off): it's saved that way, and
                    // turning edit back on leaves delete off until an admin turns it on on purpose
                    row.key === 'membersCanEdit' && !next
                      ? { ...prev, membersCanEdit: false, membersCanDelete: false }
                      : { ...prev, [row.key]: next }
                  )
                }
                disabled={row.disabled}
                labelId={`${ids}-${row.key}`}
                descriptionId={`${ids}-${row.key}-desc`}
              />
            </li>
          ))}
        </ul>
      </section>

      {isAdmin && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <div aria-live="polite" className="min-w-0 flex-1 text-sm">
            {error && (
              <p role="alert" className="text-rose-300">
                {error}
              </p>
            )}
          </div>
          <button type="button" onClick={() => { setForm(base); setError(''); }} disabled={!dirty || saving} className={SECONDARY_BTN}>
            {t.spaces.settings.discard}
          </button>
          <button type="submit" disabled={!dirty || saving || nameTooLong} className={PRIMARY_BTN}>
            <Icon name="save" className="h-4 w-4" />
            {saving ? t.spaces.settings.saving : t.spaces.settings.saveChanges}
          </button>
        </div>
      )}
    </form>
  );
}
