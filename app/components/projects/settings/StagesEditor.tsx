'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { PROJECT_COLOR_HEX, PROJECT_COLOR_LABEL } from '@/components/projects/projectVisuals';
import { newRowKey } from '@/components/projects/projectForm';
import {
  addStage,
  isLastOfGroup,
  moveStage,
  removeStage,
  stageDeleteInfo,
  tasksInStage,
  updateStage,
  type StageDraft,
} from '@/components/projects/stagesDraft';
import { FIELD_INPUT, FIELD_SELECT, ICON_BTN } from '@/components/projects/projectUi';
import { SMALL_BTN } from '@/components/spaces/spacesUi';
import { MAX_STAGES, PROJECT_COLORS, STAGE_GROUPS, STAGE_GROUP_LABEL, STAGE_NAME_MAX, type ProjectStage } from '@/types/project';
import type { Task } from '@/types/types';

const quoted = (name: string) => `“${name.trim() || 'Untitled stage'}”`;

/**
 * The project's stages, in order (Project settings, managers only): name, group (To do / In progress /
 * Done), color, Move up / Move down, delete (the confirm says where its tasks go), Add stage. Changes stay in
 * the draft until the drawer's Save; the parent checks the draft with the server's rule before sending.
 */
export default function StagesEditor({
  idPrefix,
  stages,
  onChange,
  savedStages,
  tasks,
  disabled,
  error,
}: {
  idPrefix: string;
  stages: StageDraft[];
  onChange: (next: StageDraft[]) => void;
  savedStages: ProjectStage[];
  tasks: Task[];
  disabled?: boolean;
  /** The server rule's sentence (lib/projectRules.checkStages), or the save's error */
  error?: string;
}) {
  const confirm = useConfirm();
  const rowId = (key: string, part: string) => `${idPrefix}-stage-${key}-${part}`;

  /** After a re-render, focus `preferred`, else `fallback` (a disabled button can't hold focus) */
  const focusLater = (preferred: string, fallback?: string) =>
    window.requestAnimationFrame(() => {
      const first = document.getElementById(preferred) as HTMLButtonElement | null;
      if (first && !first.disabled) first.focus();
      else document.getElementById(fallback ?? '')?.focus();
    });

  const move = (index: number, delta: -1 | 1) => {
    const key = stages[index].key;
    onChange(moveStage(stages, index, delta));
    const part = delta < 0 ? 'up' : 'down';
    focusLater(rowId(key, part), rowId(key, delta < 0 ? 'down' : 'up'));
  };

  const remove = async (index: number) => {
    const stage = stages[index];
    const info = stageDeleteInfo(stages, index, tasks, savedStages);
    if (!info.canDelete) return;
    const ok = await confirm({
      title: `Delete the stage ${quoted(stage.name)}?`,
      message: info.message,
      confirmLabel: 'Delete stage',
      danger: true,
    });
    if (!ok) return;
    const next = removeStage(stages, index);
    onChange(next);
    const after = next[index] ?? next[index - 1];
    focusLater(after ? rowId(after.key, 'name') : `${idPrefix}-stage-add`, `${idPrefix}-stage-add`);
  };

  const add = () => {
    const key = newRowKey('stage');
    onChange(addStage(stages, key));
    focusLater(rowId(key, 'name'));
  };

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2.5">
        {stages.map((stage, index) => {
          const name = quoted(stage.name);
          const saved = stage.id ? savedStages.find((s) => s.id === stage.id) : undefined;
          const regrouped = saved && saved.group !== stage.group ? tasksInStage(stage.id, tasks, savedStages) : 0;
          const last = isLastOfGroup(stages, index);
          return (
            <li key={stage.key} className="rounded-tm border border-line bg-white/[0.02] p-2.5">
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                <span
                  aria-hidden="true"
                  className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold tabular-nums text-[#151b28]"
                  style={{ backgroundColor: PROJECT_COLOR_HEX[stage.color] }}
                >
                  {index + 1}
                </span>
                <div className={disabled ? 'col-span-2 min-w-0' : 'min-w-0'}>
                  <label htmlFor={rowId(stage.key, 'name')} className="sr-only">
                    {`Name of stage ${index + 1}`}
                  </label>
                  <input
                    id={rowId(stage.key, 'name')}
                    type="text"
                    dir="auto"
                    value={stage.name}
                    placeholder="Stage name"
                    onChange={(e) => onChange(updateStage(stages, index, { name: e.target.value }))}
                    disabled={disabled}
                    maxLength={STAGE_NAME_MAX + 10}
                    autoComplete="off"
                    className={FIELD_INPUT}
                  />
                </div>
                {!disabled && (
                  <div className="flex justify-end gap-1.5">
                    <button
                      id={rowId(stage.key, 'up')}
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${name} up`}
                      className={ICON_BTN}
                    >
                      <Icon name="chevron-up" className="h-4 w-4" />
                    </button>
                    <button
                      id={rowId(stage.key, 'down')}
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === stages.length - 1}
                      aria-label={`Move ${name} down`}
                      className={ICON_BTN}
                    >
                      <Icon name="chevron-down" className="h-4 w-4" />
                    </button>
                    <button
                      id={rowId(stage.key, 'delete')}
                      type="button"
                      onClick={() => remove(index)}
                      disabled={last}
                      aria-label={`Delete ${name}`}
                      aria-describedby={last ? rowId(stage.key, 'last') : undefined}
                      title={last ? `Every group needs at least one stage` : undefined}
                      className={`${ICON_BTN} hover:border-rose-400/40 hover:text-rose-200`}
                    >
                      <Icon name="trash" className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <div className="col-span-2 col-start-2 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <label htmlFor={rowId(stage.key, 'group')} className="sr-only">
                      {`Group of ${name}`}
                    </label>
                    <select
                      id={rowId(stage.key, 'group')}
                      value={stage.group}
                      onChange={(e) => onChange(updateStage(stages, index, { group: e.target.value as StageDraft['group'] }))}
                      disabled={disabled}
                      className={FIELD_SELECT}
                    >
                      {STAGE_GROUPS.map((group) => (
                        <option key={group} value={group}>
                          {STAGE_GROUP_LABEL[group]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label htmlFor={rowId(stage.key, 'color')} className="sr-only">
                      {`Color of ${name}`}
                    </label>
                    <select
                      id={rowId(stage.key, 'color')}
                      value={stage.color}
                      onChange={(e) => onChange(updateStage(stages, index, { color: e.target.value as StageDraft['color'] }))}
                      disabled={disabled}
                      className={FIELD_SELECT}
                    >
                      {PROJECT_COLORS.map((color) => (
                        <option key={color} value={color}>
                          {PROJECT_COLOR_LABEL[color]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              {last && !disabled && (
                <p id={rowId(stage.key, 'last')} className="mt-1.5 pl-9 text-xs text-ink-faint">
                  The only {STAGE_GROUP_LABEL[stage.group]} stage — every group needs one.
                </p>
              )}
              {regrouped > 0 && (
                <p className="mt-1.5 pl-9 text-xs text-tone-yellow">
                  {regrouped === 1 ? 'Its task moves' : `Its ${regrouped} tasks move`} to {STAGE_GROUP_LABEL[stage.group]} when you save.
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-rose-300">
          <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none" />
          {error}
        </p>
      )}

      {!disabled && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            id={`${idPrefix}-stage-add`}
            type="button"
            onClick={add}
            disabled={stages.length >= MAX_STAGES}
            className={`${SMALL_BTN} h-9 border-line-strong text-ink hover:bg-white/[0.05]`}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
            Add stage
          </button>
          <span className="text-xs text-ink-faint">
            {stages.length >= MAX_STAGES ? `At most ${MAX_STAGES} stages` : `${stages.length} of ${MAX_STAGES}`}
          </span>
        </div>
      )}
    </div>
  );
}
