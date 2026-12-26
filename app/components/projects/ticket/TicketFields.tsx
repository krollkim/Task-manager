'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { TeamMemberView } from '@/types/social';
import { TASK_EFFORTS, TASK_EFFORT_LABEL, TASK_TYPES, type Milestone, type ProjectStage } from '@/types/project';
import { stageById } from '@/lib/projectRules';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import TagInput from '@/components/tasks/TagInput';
import { TagList } from '@/components/tasks/TagPills';
import { PRIORITY_ORDER, TASK_PRIORITY } from '@/components/tasks/taskVisuals';
import { PROJECT_COLOR_HEX, TASK_TYPE_ICON } from '@/components/projects/projectVisuals';
import { formatDay } from '@/components/projects/projectUi';
import { useLocale } from '@/i18n/LocaleContext';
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
  'h-10 w-full min-w-0 rounded-lg border border-line bg-white/[0.03] pe-2 text-base text-ink outline-none transition-colors hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:h-9 md:text-sm [&_optgroup]:bg-surface [&_option]:bg-surface [color-scheme:dark]';
const STATIC = 'flex min-h-10 min-w-0 items-center gap-2 text-base text-ink md:min-h-9 md:text-sm';
const ADORNMENT = 'pointer-events-none absolute start-2.5 top-1/2 grid -translate-y-1/2 place-items-center';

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
  clearLabel,
  value,
  onCommit,
}: {
  id: string;
  /** The clear button's name ("Clear due date") */
  clearLabel: string;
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
          aria-label={clearLabel}
          title={clearLabel}
          className="focus-ring grid h-9 w-9 flex-none place-items-center rounded-lg text-ink-muted hover:bg-white/[0.06] hover:text-ink"
        >
          <Icon name="x" className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}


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
  const { locale, t } = useLocale();
  const words = t.projects.ticket;
  const label = words.fields;
  const id = (name: string) => `${idBase}-${name}`;
  /** "Tue, Dec 1" this year, with the year otherwise */
  const dayText = (key: string) => (key ? formatDay(key, locale, { weekday: true, year: Number(key.slice(0, 4)) !== new Date().getFullYear() }) : '');
  const youSuffix = (name: string, mine: boolean) => (mine ? t.projects.you(name) : name);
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
      <Row label={label.stage} htmlFor={canChangeStage ? id('stage') : undefined}>
        {canChangeStage ? (
          <>
            <span className={ADORNMENT}>
              <Dot color={stage ? PROJECT_COLOR_HEX[stage.color] : 'transparent'} />
            </span>
            <select
              id={id('stage')}
              value={values.stageId}
              onChange={(event) => onField('stageId', event.target.value)}
              className={`${CONTROL} ps-8`}
            >
              {stageGroups(stages, t).map((group) => (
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
            {stage && <span className="flex-none text-xs text-ink-muted">· {t.projects.group[stage.group]}</span>}
          </p>
        )}
      </Row>

      {/* Priority */}
      <Row label={label.priority} htmlFor={canEdit ? id('priority') : undefined}>
        {canEdit ? (
          <>
            <span className={ADORNMENT}>
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${priority.dot}`} />
            </span>
            <select
              id={id('priority')}
              value={values.priority}
              onChange={(event) => onField('priority', event.target.value as TicketFieldValues['priority'])}
              className={`${CONTROL} ps-8`}
            >
              {[...PRIORITY_ORDER].reverse().map((p) => (
                <option key={p} value={p}>
                  {t.common.priority[p]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none rounded-full ${priority.dot}`} />
            {t.common.priority[values.priority]}
          </p>
        )}
      </Row>

      {/* Type */}
      <Row label={label.type} htmlFor={canEdit ? id('type') : undefined}>
        {canEdit ? (
          <>
            <span className={`${ADORNMENT} text-ink-muted`}>
              <Icon name={TASK_TYPE_ICON[values.taskType]} className="h-4 w-4" />
            </span>
            <select
              id={id('type')}
              value={values.taskType}
              onChange={(event) => onField('taskType', event.target.value as TicketFieldValues['taskType'])}
              className={`${CONTROL} ps-8`}
            >
              {TASK_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t.projects.taskType[type]}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            <Icon name={TASK_TYPE_ICON[values.taskType]} className="h-4 w-4 text-ink-muted" />
            {t.projects.taskType[values.taskType]}
          </p>
        )}
      </Row>

      {/* Effort */}
      <Row label={label.effort} htmlFor={canEdit ? id('effort') : undefined}>
        {canEdit ? (
          <select
            id={id('effort')}
            value={values.effort}
            onChange={(event) => onField('effort', event.target.value as TicketFieldValues['effort'])}
            className={`${CONTROL} ps-2.5`}
          >
            <option value="">{t.projects.none}</option>
            {TASK_EFFORTS.map((e) => (
              <option key={e} value={e}>
                {TASK_EFFORT_LABEL[e]}
              </option>
            ))}
          </select>
        ) : (
          <p className={STATIC}>{values.effort ? TASK_EFFORT_LABEL[values.effort] : <span className="text-ink-muted">{t.projects.none}</span>}</p>
        )}
      </Row>

      {/* Milestone */}
      <Row label={label.milestone} htmlFor={canEdit ? id('milestone') : undefined}>
        {canEdit ? (
          <>
            <span className={`${ADORNMENT} text-ink-muted`}>
              <Icon name="flag" className="h-4 w-4" />
            </span>
            <select
              id={id('milestone')}
              value={values.milestoneId}
              onChange={(event) => onField('milestoneId', event.target.value)}
              className={`${CONTROL} ps-8`}
            >
              <option value="">{t.projects.noMilestone}</option>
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
              {milestone ? milestone.name : <span className="text-ink-muted">{t.projects.noMilestone}</span>}
            </span>
          </p>
        )}
      </Row>

      {/* Assignee */}
      <Row label={label.assignee} htmlFor={canEdit ? id('assignee') : undefined}>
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
              className={`${CONTROL} ps-10`}
            >
              <option value="">{t.projects.unassigned}</option>
              {sortedMembers.map((m) => (
                <option key={m.user.id} value={m.user.id}>
                  {youSuffix(m.user.name, m.user.id === myId)}
                </option>
              ))}
              {formerAssignee && <option value={values.assigneeId}>{t.projects.formerMember}</option>}
            </select>
          </>
        ) : (
          <p className={STATIC}>
            {assignee ? <Avatar user={assignee.user} size={22} /> : null}
            <span dir="auto" className="truncate">
              {assignee ? (
                youSuffix(assignee.user.name, assignee.user.id === myId)
              ) : formerAssignee ? (
                t.projects.formerMember
              ) : (
                <span className="text-ink-muted">{t.projects.unassigned}</span>
              )}
            </span>
          </p>
        )}
      </Row>

      {/* Dates */}
      <Row label={label.startDate} htmlFor={canEdit ? id('start') : undefined}>
        {canEdit ? (
          <DateField id={id('start')} clearLabel={words.clearStartDate} value={values.startDate} onCommit={(day) => onField('startDate', day)} />
        ) : (
          <p className={STATIC}>{values.startDate ? dayText(values.startDate) : <span className="text-ink-muted">{t.projects.none}</span>}</p>
        )}
      </Row>
      <Row label={label.dueDate} htmlFor={canEdit ? id('due') : undefined}>
        {canEdit ? (
          <DateField id={id('due')} clearLabel={words.clearDueDate} value={values.dueDate} onCommit={(day) => onField('dueDate', day)} />
        ) : (
          <p className={STATIC}>{values.dueDate ? dayText(values.dueDate) : <span className="text-ink-muted">{t.projects.none}</span>}</p>
        )}
      </Row>

      {/* Tags */}
      <Row label={label.tags} htmlFor={canEdit ? id('tags') : undefined} wide>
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
          <p className={`${STATIC} text-ink-muted`}>{words.noTags}</p>
        )}
      </Row>
    </div>
  );
}
