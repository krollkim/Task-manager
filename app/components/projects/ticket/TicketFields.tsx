'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { TeamMemberView } from '@/types/social';
import { TASK_EFFORTS, TASK_EFFORT_LABEL, TASK_TYPES, TASK_TYPE_LABEL, STAGE_GROUP_LABEL, type Milestone, type ProjectStage } from '@/types/project';
import { stageById } from '@/lib/projectRules';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import TagInput from '@/components/tasks/TagInput';
import { TagList } from '@/components/tasks/TagPills';
import { PRIORITY_ORDER, TASK_PRIORITY } from '@/components/tasks/taskVisuals';
import { PROJECT_COLOR_HEX, TASK_TYPE_ICON } from '@/components/projects/projectVisuals';
import { isSavableDay, stageGroups, type TicketFieldName, type TicketFieldValues } from './ticketFormat';

// The ticket's property fields — the same in the new-ticket form (values kept locally) and an open ticket
// (each change saves at once through onField). Read-only fields show their value as text (not a disabled
// control, whose dimmed text would fall under 4.5:1).

export interface TicketFieldsProps {
  idBase: string;
  values: TicketFieldValues;
  onField: <K extends TicketFieldName>(name: K, value: TicketFieldValues[K]) => void;
  stages: readonly ProjectStage[];
  milestones: readonly Milestone[];
  members: readonly TeamMemberView[];
  myId: string | undefined;
  /** Everything but the stage */
  canEdit: boolean;
  /** The stage (an assignee without edit rights may still move their task) */
  canChangeStage: boolean;
  tagSuggestions: readonly string[];
  onTagDraftChange?: (text: string) => void;
}

const LABEL = 'w-[6.5rem] flex-none pt-2 text-xs font-medium text-ink-muted sm:w-24';
const CONTROL =
  'h-10 w-full min-w-0 rounded-lg border border-line bg-white/[0.03] pr-2 text-base text-ink outline-none transition-colors hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:h-9 md:text-sm [&_optgroup]:bg-surface [&_option]:bg-surface [color-scheme:dark]';
const STATIC = 'flex min-h-10 min-w-0 items-center gap-2 text-base text-ink md:min-h-9 md:text-sm';
const ADORNMENT = 'pointer-events-none absolute left-2.5 top-1/2 grid -translate-y-1/2 place-items-center';

function Row({ label, htmlFor, wide = false, children }: { label: string; htmlFor?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex min-w-0 items-start gap-3 ${wide ? 'sm:col-span-2' : ''}`}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className={LABEL}>
          {label}
        </label>
      ) : (
        <span className={LABEL}>{label}</span>
      )}
      <div className="relative min-w-0 flex-1">{children}</div>
    </div>
  );
}

const Dot = ({ color, className = '' }: { color: string; className?: string }) => (
  <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 flex-none rounded-full ${className}`} style={{ backgroundColor: color }} />
);

/** A day picker that saves when the day is complete (typing a year goes through 0002, 0020…) or on leaving it */
function DateField({
  id,
  label,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<{ draft: string | null; value: string; onCommit: (value: string) => void }>({ draft: null, value, onCommit });
  useEffect(() => {
    pending.current = { draft, value, onCommit };
  });
  // Leaving with a typed day not saved yet (the drawer closed): save it
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      const { draft: last, value: stored, onCommit: commitLast } = pending.current;
      if (last !== null && last !== stored && isSavableDay(last)) commitLast(last);
    },
    []
  );

  const commit = (next: string) => {
    window.clearTimeout(timer.current);
    setDraft(null);
    if (next !== value && isSavableDay(next)) onCommit(next);
  };

  return (
    <div className="flex min-w-0 items-center gap-1">
      <input
        id={id}
        type="date"
        value={draft ?? value}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          window.clearTimeout(timer.current);
          if (isSavableDay(next)) timer.current = window.setTimeout(() => commit(next), 800);
        }}
        onBlur={() => {
          if (draft !== null) commit(draft);
        }}
        className={`${CONTROL} px-2.5`}
      />
      {(draft ?? value) && (
        <button
          type="button"
          onClick={() => commit('')}
          aria-label={`Clear ${label.toLowerCase()}`}
          title={`Clear ${label.toLowerCase()}`}
          className="focus-ring grid h-9 w-9 flex-none place-items-center rounded-lg text-ink-muted hover:bg-white/[0.06] hover:text-ink"
        >
          <Icon name="x" className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

const formatDay = (key: string) => {
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
};

export default function TicketFields({
  idBase,
  values,
  onField,
  stages,
  milestones,
  members,
  myId,
  canEdit,
  canChangeStage,
  tagSuggestions,
  onTagDraftChange,
}: TicketFieldsProps) {
  const id = (name: string) => `${idBase}-${name}`;
  const stage = stageById(stages, values.stageId);
  const priority = TASK_PRIORITY[values.priority];
  const milestone = milestones.find((m) => m._id === values.milestoneId);
  const sortedMembers = [...members].sort(
    (a, b) => Number(b.user.id === myId) - Number(a.user.id === myId) || a.user.name.localeCompare(b.user.name)
  );
  const assignee = sortedMembers.find((m) => m.user.id === values.assigneeId) ?? null;
  const formerAssignee = !!values.assigneeId && !assignee;

  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
      {/* Stage */}
      <Row label="Stage" htmlFor={canChangeStage ? id('stage') : undefined}>
        {canChangeStage ? (
          <>
            <span className={ADORNMENT}>
              <Dot color={stage ? PROJECT_COLOR_HEX[stage.color] : 'transparent'} />
            </span>
            <select
              id={id('stage')}
              value={values.stageId}
              onChange={(event) => onField('stageId', event.target.value)}
              className={`${CONTROL} pl-8`}
            >
              {stageGroups(stages).map((group) => (
                <optgroup key={group.group} label={group.label}>
                  {group.stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            {stage && <Dot color={PROJECT_COLOR_HEX[stage.color]} />}
            <span dir="auto" className="truncate">
              {stage ? stage.name : '—'}
            </span>
            {stage && <span className="flex-none text-xs text-ink-muted">· {STAGE_GROUP_LABEL[stage.group]}</span>}
          </p>
        )}
      </Row>

      {/* Priority */}
      <Row label="Priority" htmlFor={canEdit ? id('priority') : undefined}>
        {canEdit ? (
          <>
            <span className={ADORNMENT}>
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${priority.dot}`} />
            </span>
            <select
              id={id('priority')}
              value={values.priority}
              onChange={(event) => onField('priority', event.target.value as TicketFieldValues['priority'])}
              className={`${CONTROL} pl-8`}
            >
              {[...PRIORITY_ORDER].reverse().map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY[p].label}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none rounded-full ${priority.dot}`} />
            {priority.label}
          </p>
        )}
      </Row>

      {/* Type */}
      <Row label="Type" htmlFor={canEdit ? id('type') : undefined}>
        {canEdit ? (
          <>
            <span className={`${ADORNMENT} text-ink-muted`}>
              <Icon name={TASK_TYPE_ICON[values.taskType]} className="h-4 w-4" />
            </span>
            <select
              id={id('type')}
              value={values.taskType}
              onChange={(event) => onField('taskType', event.target.value as TicketFieldValues['taskType'])}
              className={`${CONTROL} pl-8`}
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TASK_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            <Icon name={TASK_TYPE_ICON[values.taskType]} className="h-4 w-4 text-ink-muted" />
            {TASK_TYPE_LABEL[values.taskType]}
          </p>
        )}
      </Row>

      {/* Effort */}
      <Row label="Effort" htmlFor={canEdit ? id('effort') : undefined}>
        {canEdit ? (
          <select
            id={id('effort')}
            value={values.effort}
            onChange={(event) => onField('effort', event.target.value as TicketFieldValues['effort'])}
            className={`${CONTROL} pl-2.5`}
          >
            <option value="">None</option>
            {TASK_EFFORTS.map((e) => (
              <option key={e} value={e}>
                {TASK_EFFORT_LABEL[e]}
              </option>
            ))}
          </select>
        ) : (
          <p className={STATIC}>{values.effort ? TASK_EFFORT_LABEL[values.effort] : <span className="text-ink-muted">None</span>}</p>
        )}
      </Row>

      {/* Milestone */}
      <Row label="Milestone" htmlFor={canEdit ? id('milestone') : undefined}>
        {canEdit ? (
          <>
            <span className={`${ADORNMENT} text-ink-muted`}>
              <Icon name="flag" className="h-4 w-4" />
            </span>
            <select
              id={id('milestone')}
              value={values.milestoneId}
              onChange={(event) => onField('milestoneId', event.target.value)}
              className={`${CONTROL} pl-8`}
            >
              <option value="">No milestone</option>
              {milestones.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            <Icon name="flag" className="h-4 w-4 flex-none text-ink-muted" />
            <span dir="auto" className="truncate">
              {milestone ? milestone.name : <span className="text-ink-muted">No milestone</span>}
            </span>
          </p>
        )}
      </Row>

      {/* Assignee */}
      <Row label="Assignee" htmlFor={canEdit ? id('assignee') : undefined}>
        {canEdit ? (
          <>
            <span className={ADORNMENT}>
              {assignee ? (
                <Avatar user={assignee.user} size={22} />
              ) : (
                <span className="grid h-[22px] w-[22px] place-items-center rounded-full border border-dashed border-line-strong text-ink-faint">
                  <Icon name="user" className="h-3 w-3" />
                </span>
              )}
            </span>
            <select
              id={id('assignee')}
              value={values.assigneeId}
              onChange={(event) => onField('assigneeId', event.target.value)}
              className={`${CONTROL} pl-10`}
            >
              <option value="">Unassigned</option>
              {sortedMembers.map((m) => (
                <option key={m.user.id} value={m.user.id}>
                  {m.user.name}
                  {m.user.id === myId ? ' (you)' : ''}
                </option>
              ))}
              {formerAssignee && <option value={values.assigneeId}>Former member</option>}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            {assignee ? <Avatar user={assignee.user} size={22} /> : null}
            <span dir="auto" className="truncate">
              {assignee ? `${assignee.user.name}${assignee.user.id === myId ? ' (you)' : ''}` : formerAssignee ? 'Former member' : <span className="text-ink-muted">Unassigned</span>}
            </span>
          </p>
        )}
      </Row>

      {/* Dates */}
      <Row label="Start date" htmlFor={canEdit ? id('start') : undefined}>
        {canEdit ? (
          <DateField id={id('start')} label="Start date" value={values.startDate} onCommit={(day) => onField('startDate', day)} />
        ) : (
          <p className={STATIC}>{values.startDate ? formatDay(values.startDate) : <span className="text-ink-muted">None</span>}</p>
        )}
      </Row>
      <Row label="Due date" htmlFor={canEdit ? id('due') : undefined}>
        {canEdit ? (
          <DateField id={id('due')} label="Due date" value={values.dueDate} onCommit={(day) => onField('dueDate', day)} />
        ) : (
          <p className={STATIC}>{values.dueDate ? formatDay(values.dueDate) : <span className="text-ink-muted">None</span>}</p>
        )}
      </Row>

      {/* Tags */}
      <Row label="Tags" htmlFor={canEdit ? id('tags') : undefined} wide>
        {canEdit ? (
          <TagInput
            id={id('tags')}
            value={values.tags}
            onChange={(tags) => onField('tags', tags)}
            onDraftChange={onTagDraftChange}
            suggestions={tagSuggestions}
          />
        ) : values.tags.length > 0 ? (
          <div className="pt-1.5">
            <TagList tags={values.tags} />
          </div>
        ) : (
          <p className={`${STATIC} text-ink-muted`}>No tags</p>
        )}
      </Row>
    </div>
  );
}
