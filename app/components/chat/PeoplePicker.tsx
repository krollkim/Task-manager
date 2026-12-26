'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import type { PublicUser } from '@/types/user';

interface PeoplePickerProps {
  people: PublicUser[] | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  /** People who can't be picked here (already in the group) */
  excludeIds?: string[];
  /** single: each row is a button (onPick); multi: each row is a checkbox (selected / onToggle) */
  mode: 'single' | 'multi';
  onPick?: (person: PublicUser) => void;
  /** single: the row whose action is running (spinner, other rows disabled) */
  busyId?: string | null;
  selected?: ReadonlySet<string>;
  onToggle?: (person: PublicUser) => void;
  /** The filter box takes focus when the dialog opens — or when it appears later (the people were loading) */
  autoFocus?: boolean;
  /** Shown when there's nobody to pick (default: the dictionary's 'no one to message yet') */
  emptyText?: string;
}

const isTextEntry = (el: Element) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLElement && el.isContentEditable) ||
  (el instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'submit', 'reset', 'image', 'file', 'range', 'color'].includes(el.type));

/** Friends + teammates with a filter box, as buttons (pick one) or checkboxes (pick several). */
export function PeoplePicker({
  people,
  loading,
  error,
  onRetry,
  excludeIds = [],
  mode,
  onPick,
  busyId = null,
  selected,
  onToggle,
  autoFocus = false,
  emptyText,
}: PeoplePickerProps) {
  const t = useT();
  const [query, setQuery] = useState('');
  const filterId = useId();
  const listId = useId();
  const filterRef = useRef<HTMLInputElement>(null);

  const available = useMemo(
    () => (people ?? []).filter((p) => !excludeIds.includes(p.id)),
    [people, excludeIds]
  );
  const showsFilter = !loading && !!people && available.length > 0;

  // The people load after the dialog opened, so the dialog's `[data-autofocus]` lookup found no filter box
  // and focused its first control (✕). Take focus when the box appears — only from where the dialog put it
  // (or from nowhere: the "Try again" button that was pressed is gone), never from a field being typed in.
  // Mounted in the same commit as the dialog, focus is still on the opener (outside) → left alone: the
  // dialog's own effect runs after this one, remembers the opener and focuses the box itself.
  useEffect(() => {
    const input = filterRef.current;
    if (!autoFocus || !showsFilter || !input) return;
    const active = document.activeElement;
    const lost = !active || active === document.body;
    const dialog = input.closest('[role="dialog"]');
    const onDialogControl = !!dialog && !!active && dialog.contains(active) && active !== input && !isTextEntry(active);
    if (lost || onDialogControl) input.focus();
  }, [autoFocus, showsFilter]);
  const q = query.trim().toLocaleLowerCase();
  const shown = q ? available.filter((p) => p.name.toLocaleLowerCase().includes(q)) : available;

  if (loading) {
    return (
      <div role="status" className="flex flex-col gap-2 py-1">
        <span className="sr-only">{t.chat.people.loading}</span>
        {[0, 1, 2].map((i) => (
          <div key={i} aria-hidden="true" className="flex items-center gap-3 py-1.5">
            <span className="h-9 w-9 rounded-full bg-surface-3 motion-safe:animate-pulse" />
            <span className="h-4 w-1/2 rounded bg-surface-3 motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (!people) {
    return (
      <div role="alert" className="rounded-tm border border-tone-red/30 bg-tone-red/10 p-3.5 text-sm text-ink">
        <p>{errorMessage(error, t.chat.people.loadFailed)}</p>
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring mt-2.5 inline-flex h-9 items-center rounded-tm-sm border border-line-strong px-3 text-sm font-semibold text-ink hover:bg-white/[0.05]"
        >
          {t.common.tryAgain}
        </button>
      </div>
    );
  }

  if (available.length === 0) {
    return <p className="py-4 text-center text-sm text-ink-muted">{emptyText ?? t.chat.people.empty}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={filterId}
        className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-white/[0.04] px-3.5 text-ink-faint focus-within:border-tone-blue/60 focus-within:ring-2 focus-within:ring-tone-blue/25"
      >
        <Icon name="search" className="h-[18px] w-[18px]" />
        <span className="sr-only">{t.chat.people.search}</span>
        <input
          ref={filterRef}
          id={filterId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.chat.people.search}
          autoComplete="off"
          aria-controls={listId}
          data-autofocus={autoFocus ? '' : undefined}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-faint sm:text-sm"
        />
      </label>

      {shown.length === 0 ? (
        <p role="status" className="py-4 text-center text-sm text-ink-muted">
          {t.chat.people.noMatch(query.trim())}
        </p>
      ) : (
        <ul id={listId} aria-label={t.chat.people.list} className="-mx-2 flex flex-col">
          {shown.map((person) =>
            mode === 'single' ? (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!busyId) onPick?.(person);
                  }}
                  // aria-disabled, not disabled: the pressed row keeps focus while its request runs
                  aria-disabled={!!busyId || undefined}
                  aria-busy={busyId === person.id || undefined}
                  className="focus-ring flex w-full items-center gap-3 rounded-tm-sm px-2 py-2 text-start transition-colors hover:bg-white/[0.05] aria-disabled:cursor-progress motion-reduce:transition-none"
                >
                  <Avatar user={person} size={36} />
                  <span dir="auto" className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink ltr:text-left rtl:text-right">
                    {person.name}
                  </span>
                  {busyId === person.id ? (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 flex-none rounded-full border-2 border-white/25 border-t-white motion-safe:animate-spin"
                    />
                  ) : (
                    <Icon name="chevron-right" className="h-4 w-4 flex-none text-ink-faint rtl:-scale-x-100" />
                  )}
                </button>
              </li>
            ) : (
              <li key={person.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-tm-sm px-2 py-2 transition-colors hover:bg-white/[0.05] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tone-blue/60 motion-reduce:transition-none">
                  <input
                    type="checkbox"
                    checked={selected?.has(person.id) ?? false}
                    onChange={() => onToggle?.(person)}
                    className="h-[18px] w-[18px] flex-none cursor-pointer accent-[rgb(var(--c-primary))]"
                  />
                  <Avatar user={person} size={36} />
                  <span dir="auto" className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink ltr:text-left rtl:text-right">
                    {person.name}
                  </span>
                </label>
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}

export default PeoplePicker;
