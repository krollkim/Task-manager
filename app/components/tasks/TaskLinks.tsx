'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Meeting, Note } from '@/types/types';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { TaskIcon } from '@/components/tasks/TaskIcons';
import { formatLocalDate } from '@/utils/date';
import type { LinkTargets } from '@/components/tasks/useLinkTargets';
import { useLocale, useT } from '@/i18n/LocaleContext';
import {
  meetingChoices,
  meetingWhen,
  noteChoices,
  noteWhen,
  resolveMeeting,
  resolveNotes,
  type MeetingGroup,
} from '@/components/tasks/linkChoices';

export interface TaskLinkValue {
  noteIds: string[];
  meetingId: string | null;
}

interface TaskLinksProps {
  /** Prefix for the element ids inside (the sheet's useId) */
  idBase: string;
  value: TaskLinkValue;
  onChange: (value: TaskLinkValue) => void;
  targets: LinkTargets;
  /** Where the page can show a note / meeting sheet (the dashboard): the titles become buttons */
  onOpenNote?: (note: Note) => void;
  onOpenMeeting?: (meeting: Meeting) => void;
}

type PickerKind = 'note' | 'meeting';

const MAX_OPTIONS = 50;
const ROW = 'flex min-h-10 items-center gap-2 rounded-tm-sm border ps-2.5 pe-1 py-1';
const SMALL_BUTTON =
  'focus-ring inline-flex h-9 items-center gap-1.5 rounded-tm-sm border border-line-strong px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-white/[0.05] hover:text-ink disabled:cursor-not-allowed disabled:opacity-50';
const REMOVE_BUTTON =
  'focus-ring touch-hit grid h-8 w-8 flex-none place-items-center rounded-lg text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink';

interface PickerOption {
  id: string;
  title: string;
  detail: string;
  group?: MeetingGroup;
  pick: () => void;
}

/**
 * The search + list used to pick a note or a meeting: a combobox input over a listbox shown inline (inside
 * the scrolling sheet a floating list would be cut off). ↑ ↓ move, Enter picks, Escape closes the picker
 * only (the sheet stays) and focus goes back to the button that opened it.
 */
function LinkPicker({
  idBase,
  kind,
  options,
  query,
  onQuery,
  onClose,
  emptyText,
  truncated,
  inputRef,
}: {
  idBase: string;
  kind: PickerKind;
  options: PickerOption[];
  query: string;
  onQuery: (query: string) => void;
  onClose: () => void;
  emptyText: string;
  truncated: boolean;
  /** The search field — the parent puts focus back here when a row it was on goes away */
  inputRef: React.RefObject<HTMLInputElement>;
}) {
  const t = useT();
  const words = t.tasks.links;
  const [active, setActive] = useState(0);
  const listId = `${idBase}-${kind}-options`;
  const activeIndex = options.length === 0 ? -1 : Math.min(active, options.length - 1);
  useEffect(() => {
    inputRef.current?.focus();
  }, [inputRef]);

  // Keep the highlighted option in view while arrowing through a long list
  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, listId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (options.length === 0) return;
      e.preventDefault();
      const last = options.length - 1;
      setActive(e.key === 'ArrowDown' ? (activeIndex >= last ? 0 : activeIndex + 1) : activeIndex <= 0 ? last : activeIndex - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // pick, never submit the sheet from here
      if (activeIndex >= 0) options[activeIndex].pick();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // react-modal would close the whole sheet
      onClose();
    }
  };

  return (
    <div className="rounded-tm-sm border border-line-strong bg-white/[0.02] p-2">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Icon
            name="search"
            className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
            aria-label={kind === 'note' ? words.searchNotes : words.searchMeetings}
            placeholder={kind === 'note' ? words.searchNotes : words.searchMeetings}
            value={query}
            onChange={(e) => {
              onQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            className="h-10 w-full rounded-tm-sm border border-line bg-white/[0.04] ps-8 pe-3 text-base text-ink outline-none placeholder:text-ink-faint focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-sm"
          />
        </div>
        <button type="button" onClick={onClose} className={SMALL_BUTTON}>
          {t.common.cancel}
        </button>
      </div>

      <div
        id={listId}
        role="listbox"
        aria-label={kind === 'note' ? words.notes : words.meetings}
        className="mt-1.5 max-h-56 overflow-y-auto [scrollbar-width:thin]"
      >
        {options.map((option, i) => {
          // A heading where the group changes (meetings: Upcoming / Repeating / Past)
          const heading =
            option.group && option.group !== options[i - 1]?.group ? words.groups[option.group] : null;
          return (
            <React.Fragment key={option.id}>
              {heading && (
                <div
                  role="presentation"
                  className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.06em] rtl:tracking-normal text-ink-faint"
                >
                  {heading}
                </div>
              )}
              <div
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => i !== activeIndex && setActive(i)}
                onClick={option.pick}
                className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 ${
                  i === activeIndex ? 'bg-white/[0.08]' : ''
                }`}
              >
                <Icon
                  name={kind}
                  className={`h-4 w-4 flex-none ${kind === 'note' ? 'text-type-note' : 'text-type-meeting'}`}
                />
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block truncate ltr:text-left rtl:text-right text-sm text-ink">{option.title}</span>
                  {option.detail && <span className="block truncate text-xs text-ink-faint">{option.detail}</span>}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
      {options.length === 0 && <p className="px-2 py-3 text-sm text-ink-muted">{emptyText}</p>}
      {truncated && (
        <p className="px-2 pt-1.5 text-xs text-ink-faint">{words.truncated(MAX_OPTIONS)}</p>
      )}
    </div>
  );
}

/**
 * The task sheet's "Links" section (personal tasks): the notes and the one meeting this task links to, as
 * rows whose title opens that note / meeting where the page can (the dashboard), each with a remove button;
 * "Link a note" / "Link a meeting" open a picker. An id whose note / meeting is gone (deleted) shows
 * nothing — and the sheet saves only the ids that still resolve.
 */
export default function TaskLinks({ idBase, value, onChange, targets, onOpenNote, onOpenMeeting }: TaskLinksProps) {
  const { t, locale } = useLocale();
  const words = t.tasks.links;
  const [picker, setPicker] = useState<PickerKind | null>(null);
  const [query, setQuery] = useState('');
  const noteButtonRef = useRef<HTMLButtonElement>(null);
  const meetingButtonRef = useRef<HTMLButtonElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  // Focus target after the picker closes (the button that opened it) — applied once it's rendered again
  const focusAfterRef = useRef<PickerKind | null>(null);
  // Opened a note / meeting sheet from here: reload the lists when focus comes back (it may have been
  // renamed or deleted there)
  const reloadOnReturnRef = useRef(false);
  const [announcement, setAnnouncement] = useState({ text: '', n: 0 });
  const announce = (text: string) => setAnnouncement((prev) => ({ text, n: prev.n + 1 }));

  useEffect(() => {
    if (picker !== null || !focusAfterRef.current) return;
    const kind = focusAfterRef.current;
    focusAfterRef.current = null;
    (kind === 'note' ? noteButtonRef : meetingButtonRef).current?.focus();
  }, [picker]);

  const notes = resolveNotes(value.noteIds, targets.notes);
  const meeting = resolveMeeting(value.meetingId, targets.meetings);
  const storedLinkCount = value.noteIds.length + (value.meetingId ? 1 : 0);
  const hasStoredLinks = storedLinkCount > 0;

  const openPicker = (kind: PickerKind) => {
    setQuery('');
    setPicker(kind);
  };
  const closePicker = () => {
    focusAfterRef.current = picker;
    setPicker(null);
  };

  const linkNote = (note: Note) => {
    onChange({ ...value, noteIds: [...value.noteIds.filter((id) => id !== note._id), note._id] });
    announce(words.linkedNote(note.title));
    closePicker();
  };
  const linkMeeting = (target: Meeting) => {
    onChange({ ...value, meetingId: target._id });
    announce(words.linkedMeeting(target.title));
    closePicker();
  };
  // The ✕ that had focus goes away with its row: focus moves on deliberately — to the open picker's search
  // field, else to the button that adds that kind of link (never to <body>)
  const refocusAfterUnlink = (kind: PickerKind) =>
    (picker ? pickerInputRef : kind === 'note' ? noteButtonRef : meetingButtonRef).current?.focus();

  const unlinkNote = (note: Note) => {
    onChange({ ...value, noteIds: value.noteIds.filter((id) => id !== note._id) });
    announce(words.unlinkedNote(note.title));
    refocusAfterUnlink('note');
  };
  const unlinkMeeting = (target: Meeting) => {
    onChange({ ...value, meetingId: null });
    announce(words.unlinkedMeeting(target.title));
    refocusAfterUnlink('meeting');
  };

  const openExternal = (open: () => void) => {
    reloadOnReturnRef.current = true;
    open();
  };

  const todayKey = formatLocalDate(new Date());
  let options: PickerOption[] = [];
  let total = 0;
  if (picker === 'note') {
    const list = noteChoices(targets.notes, value.noteIds, query);
    total = list.length;
    options = list.slice(0, MAX_OPTIONS).map((note) => ({
      id: note._id,
      title: note.title || words.untitledNote,
      detail: noteWhen(note, locale),
      pick: () => linkNote(note),
    }));
  } else if (picker === 'meeting') {
    const list = meetingChoices(targets.meetings, value.meetingId, query, todayKey);
    total = list.length;
    options = list.slice(0, MAX_OPTIONS).map(({ meeting: m, group }) => ({
      id: m._id,
      title: m.title || words.untitledMeeting,
      detail: meetingWhen(m, t, locale),
      group,
      pick: () => linkMeeting(m),
    }));
  }
  const emptyText =
    picker === 'note'
      ? query.trim()
        ? words.noNotesMatch
        : targets.notes.length === 0
        ? words.noNotes
        : words.allNotesLinked
      : query.trim()
      ? words.noMeetingsMatch
      : words.noMeetings;

  const waiting = !targets.ready;

  return (
    <div
      role="group"
      aria-labelledby={`${idBase}-links-label`}
      className="mb-3 flex flex-col gap-2"
      onFocus={() => {
        if (!reloadOnReturnRef.current) return;
        reloadOnReturnRef.current = false;
        targets.reload();
      }}
    >
      <span id={`${idBase}-links-label`} className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <TaskIcon name="link" className="h-3.5 w-3.5" />
        <span>
          {words.label} <span className="font-normal text-ink-faint">· {t.tasks.optional}</span>
        </span>
      </span>

      {waiting && targets.loading &&
        (hasStoredLinks ? (
          // Rows shaped like the link rows that are coming (at most 2), so the sheet doesn't jump
          <Skeleton label={words.loading} className="flex flex-col gap-1.5">
            {Array.from({ length: Math.min(2, storedLinkCount) }, (_, i) => (
              <span key={i} className={`${ROW} border-line`}>
                <SkeletonBlock className="h-4 w-4 flex-none rounded" />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5 py-1">
                  <SkeletonBlock className={`h-4 rounded ${i ? 'w-1/3' : 'w-1/2'}`} />
                  <SkeletonBlock className="h-3 w-2/5 rounded" />
                </span>
              </span>
            ))}
          </Skeleton>
        ) : (
          <p role="status" className="text-sm text-ink-faint">
            {words.loadingTargets}
          </p>
        ))}
      {targets.error && !targets.loading && (
        <p role="alert" className="flex flex-wrap items-center gap-x-2 text-sm text-red-300">
          {waiting ? words.loadFailed : words.refreshFailed}
          <button
            type="button"
            onClick={targets.reload}
            className="focus-ring touch-hit rounded font-medium text-ink underline-offset-2 hover:underline"
          >
            {words.retry}
          </button>
        </p>
      )}

      {(meeting || notes.length > 0) && (
        <ul aria-label={words.list} className="flex flex-col gap-1.5">
          {meeting && (
            <li className={`${ROW} border-type-meeting/30 bg-type-meeting/[0.08]`}>
              <Icon name="meeting" className="h-4 w-4 flex-none text-type-meeting" />
              <span className="min-w-0 flex-1">
                {onOpenMeeting ? (
                  <button
                    type="button"
                    onClick={() => openExternal(() => onOpenMeeting(meeting))}
                    aria-label={words.openMeeting(meeting.title)}
                    dir="auto"
                    className="focus-ring block max-w-full truncate rounded ltr:text-left rtl:text-right text-sm font-medium text-ink underline-offset-2 hover:underline"
                  >
                    {meeting.title}
                  </button>
                ) : (
                  <span dir="auto" className="block truncate ltr:text-left rtl:text-right text-sm font-medium text-ink">{meeting.title}</span>
                )}
                <span className="block truncate text-xs text-ink-faint">{words.meetingLine(meetingWhen(meeting, t, locale))}</span>
              </span>
              <button
                type="button"
                onClick={() => unlinkMeeting(meeting)}
                aria-label={words.removeMeeting(meeting.title)}
                title={words.remove}
                className={REMOVE_BUTTON}
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </li>
          )}
          {notes.map((note) => (
            <li key={note._id} className={`${ROW} border-type-note/25 bg-type-note/[0.06]`}>
              <Icon name="note" className="h-4 w-4 flex-none text-type-note" />
              <span className="min-w-0 flex-1">
                {onOpenNote ? (
                  <button
                    type="button"
                    onClick={() => openExternal(() => onOpenNote(note))}
                    aria-label={words.openNote(note.title)}
                    dir="auto"
                    className="focus-ring block max-w-full truncate rounded ltr:text-left rtl:text-right text-sm font-medium text-ink underline-offset-2 hover:underline"
                  >
                    {note.title}
                  </button>
                ) : (
                  <span dir="auto" className="block truncate ltr:text-left rtl:text-right text-sm font-medium text-ink">{note.title}</span>
                )}
                <span className="block truncate text-xs text-ink-faint">
                  {words.noteLine(noteWhen(note, locale))}
                </span>
              </span>
              <button
                type="button"
                onClick={() => unlinkNote(note)}
                aria-label={words.removeNote(note.title)}
                title={words.remove}
                className={REMOVE_BUTTON}
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {picker ? (
        <LinkPicker
          inputRef={pickerInputRef}
          idBase={idBase}
          kind={picker}
          options={options}
          query={query}
          onQuery={setQuery}
          onClose={closePicker}
          emptyText={emptyText}
          truncated={total > MAX_OPTIONS}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            ref={noteButtonRef}
            type="button"
            onClick={() => openPicker('note')}
            disabled={waiting}
            className={SMALL_BUTTON}
          >
            <Icon name="plus" className="h-4 w-4" />
            {words.linkNote}
          </button>
          <button
            ref={meetingButtonRef}
            type="button"
            onClick={() => openPicker('meeting')}
            disabled={waiting}
            className={SMALL_BUTTON}
          >
            <Icon name={meeting ? 'pencil' : 'plus'} className="h-4 w-4" />
            {meeting ? words.changeMeeting : words.linkMeeting}
          </button>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {announcement.text}
        {announcement.n % 2 ? ' ' : ''}
      </p>
    </div>
  );
}
