'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { TaskIcon } from '@/components/tasks/TaskIcons';
import { tagTone } from '@/components/tasks/tagColors';
import { MAX_TAGS, addTags, tagKey } from '@/components/tasks/tagRules';
import { useT } from '@/i18n/LocaleContext';

interface TagInputProps {
  /** The text input's id — the field's <label htmlFor> points at it */
  id: string;
  value: string[];
  onChange: (tags: string[]) => void;
  /** Tags already used in this scope (the board's), offered while typing */
  suggestions?: readonly string[];
  disabled?: boolean;
  /**
   * The text typed but not added yet. The sheet adds it on save (addTags) — so "design" typed and then a
   * click on Save still saves the tag, without the input committing on blur (a chip added on blur can
   * wrap the chip row and move Save from under the pointer before the click lands).
   */
  onDraftChange?: (text: string) => void;
}

const MAX_SUGGESTIONS = 6;
// Before paint in the browser; the server never opens the list (and would warn about a layout effect)
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const LIST_GAP = 4;

/** The nearest ancestor that scrolls vertically (the task sheet's content) — null when there is none */
function scrollParentOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/** Matches for the typed text: names starting with it first, then names containing it; A→Z within each */
function suggestionsFor(all: readonly string[], value: readonly string[], text: string): string[] {
  const taken = new Set(value.map(tagKey));
  const query = tagKey(text);
  const starts: string[] = [];
  const contains: string[] = [];
  for (const tag of all) {
    const key = tagKey(tag);
    if (taken.has(key)) continue;
    if (!query || key.startsWith(query)) starts.push(tag);
    else if (key.includes(query)) contains.push(tag);
  }
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
  return [...starts.sort(byName), ...contains.sort(byName)].slice(0, MAX_SUGGESTIONS);
}

/**
 * Tags field of the task sheet. Type and press Enter or comma to add (a pasted "a, b, c" adds all three),
 * Backspace in the empty input removes the last tag, each chip's ✕ removes it. Suggestions = the tags used
 * on the board, as a combobox listbox (↑ ↓ pick, Enter adds, Escape closes the list — not the sheet).
 * The rules are the server's (components/tasks/tagRules): ≤ 10 tags, 1–30 characters, no commas.
 */
export default function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
  disabled = false,
  onDraftChange,
}: TagInputProps) {
  const t = useT();
  const words = t.tasks.tags;
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setTextState] = useState('');
  const setText = (next: string) => {
    setTextState(next);
    onDraftChange?.(next);
  };
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [active, setActive] = useState(-1);
  // What the live region says ("Added tag design"); the counter lets a repeat announce again
  const [announcement, setAnnouncement] = useState({ text: '', n: 0 });

  const announce = (message: string) => setAnnouncement((prev) => ({ text: message, n: prev.n + 1 }));
  const full = value.length >= MAX_TAGS;
  const options = disabled || full ? [] : suggestionsFor(suggestions, value, text);
  const open = focused && listOpen && options.length > 0;
  const activeIndex = open && active < options.length ? active : -1;
  const listId = `${id}-suggestions`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  // The list floats inside the sheet, which scrolls. If it reached past the end of the sheet's content it
  // made the content taller, and closing it (on blur — a tap or click elsewhere) shrank it again between
  // the press and the release: the content jumped and the tap / click landed on something else (with touch
  // the release even comes first, so no "wait for the click" trick holds). So the list never reaches past
  // the content: it opens downwards when it fits below the field, upwards when it fits above, else on the
  // roomier side, cut to fit (it scrolls inside). Opening / closing then never changes the sheet's scroll
  // height, and a blur can close it at once. Measured before paint, with the list taken out, written
  // straight to its style (no render). The list stays inside the sheet, not portaled: the dialog is
  // aria-modal, and screen readers ignore what's outside it (the options are read via aria-activedescendant).
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useBrowserLayoutEffect(() => {
    const anchor = anchorRef.current;
    const list = listRef.current;
    if (!open || !anchor || !list) return;
    list.style.top = '';
    list.style.bottom = '';
    list.style.maxHeight = '';
    const scroller = scrollParentOf(anchor);
    if (!scroller) return;
    list.style.display = 'none';
    const contentHeight = scroller.scrollHeight;
    const origin = scroller.getBoundingClientRect().top + scroller.clientTop - scroller.scrollTop;
    const box = anchor.getBoundingClientRect();
    list.style.display = '';
    const needed = list.offsetHeight + LIST_GAP;
    const below = contentHeight - (box.bottom - origin);
    const above = box.top - origin;
    const up = needed > below && (needed <= above || above > below); // i18n-ok: a comparison, not text
    if (up) {
      list.style.top = 'auto';
      list.style.bottom = `calc(100% + ${LIST_GAP}px)`;
    }
    const room = (up ? above : below) - LIST_GAP;
    if (needed - LIST_GAP > room) list.style.maxHeight = `${Math.max(0, room)}px`;
  }, [open, options.length]);

  const commit = (raw: string) => {
    const result = addTags(value, raw, t);
    if (result.added.length > 0) {
      onChange(result.tags);
      announce(words.added(result.added));
    } else if (result.duplicates.length > 0 && !result.error) {
      announce(words.already(result.duplicates[0]));
    }
    setError(result.error);
    if (result.error) announce(result.error);
    setText(result.rest);
    setActive(-1);
    setListOpen(true);
  };

  const remove = (tag: string, refocus: boolean) => {
    onChange(value.filter((t) => t !== tag));
    setError(null);
    announce(words.removed(tag));
    if (refocus) inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (activeIndex >= 0) {
        e.preventDefault();
        commit(options[activeIndex]);
      } else if (text.trim()) {
        e.preventDefault(); // add the tag, don't submit the sheet
        commit(text);
      }
      // Empty input, nothing highlighted: Enter submits the sheet like in every other field
    } else if (e.key === ',') {
      e.preventDefault();
      if (text.trim()) commit(text);
    } else if (e.key === 'Backspace' && text === '' && value.length > 0) {
      e.preventDefault();
      remove(value[value.length - 1], false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (options.length === 0) return;
      e.preventDefault();
      setListOpen(true);
      const last = options.length - 1;
      if (e.key === 'ArrowDown') setActive(activeIndex < 0 || activeIndex >= last ? 0 : activeIndex + 1);
      else setActive(activeIndex <= 0 ? last : activeIndex - 1);
    } else if (e.key === 'Escape' && open) {
      // Close the list only — the sheet stays open (react-modal listens on its content)
      e.preventDefault();
      e.stopPropagation();
      setListOpen(false);
      setActive(-1);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setError(null);
    setListOpen(true);
    setActive(-1);
    // A pasted "a, b, c" (or a comma typed by a keyboard that skipped keydown): add what's before the last comma
    const cut = next.lastIndexOf(',');
    if (cut >= 0) {
      const result = addTags(value, next.slice(0, cut), t);
      if (result.added.length > 0) {
        onChange(result.tags);
        announce(words.added(result.added));
      }
      if (result.error) {
        setError(result.error);
        announce(result.error);
        setText(`${result.rest}${next.slice(cut)}`.replace(/,\s*$/, ''));
        return;
      }
      setText(next.slice(cut + 1).replace(/^\s+/, ''));
      return;
    }
    setText(next);
  };

  if (disabled) {
    // Read-only sheet: the tags as plain pills (or a dash), no input
    return value.length > 0 ? (
      <ul id={id} aria-label={words.label} className="flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <li key={tag} className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium ${tagTone(tag).pill}`}>
            <TaskIcon name="tag" className="h-3 w-3 opacity-80" />
            <span dir="auto">{tag}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p id={id} className="text-sm text-ink-faint">{words.none}</p>
    );
  }

  return (
    <div>
      <div ref={anchorRef} className="relative">
        {/* Looks like one input; a click on its empty part focuses the text field */}
        <div
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              e.preventDefault();
              inputRef.current?.focus();
            }
          }}
          className={`flex min-h-[42px] w-full flex-wrap items-center gap-1.5 rounded-tm-sm border bg-white/[0.04] px-2 py-1.5 transition-colors ${
            focused ? 'border-tone-primary ring-1 ring-tone-primary' : error ? 'border-tone-red/60' : 'border-line hover:border-line-strong'
          }`}
        >
          {value.map((tag) => (
            <span
              key={tag}
              className={`inline-flex h-7 max-w-full items-center gap-1 rounded-md border ps-2 pe-0.5 text-xs font-medium ${tagTone(tag).pill}`}
            >
              <TaskIcon name="tag" className="h-3 w-3 flex-none opacity-80" />
              <span dir="auto" className="truncate">{tag}</span>
              <button
                type="button"
                // A mouse press keeps focus in the text field (no blur → nothing moves before the click);
                // keyboard users still Tab to it
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => remove(tag, true)}
                aria-label={words.remove(tag)}
                title={words.remove(tag)}
                className="focus-ring touch-hit grid h-6 w-6 flex-none place-items-center rounded text-current opacity-80 hover:bg-white/10 hover:opacity-100"
              >
                <Icon name="x" className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
            aria-describedby={error ? `${errorId} ${hintId}` : hintId}
            aria-invalid={error ? true : undefined}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setActive(-1);
              // Text typed but not added stays in the input (the sheet saves it — onDraftChange)
              setFocused(false);
            }}
            // Full: no more typing — but leftover text (e.g. the rest of a paste that hit the limit) must stay
            // editable, or it could never be cleared and would block the save
            readOnly={full && text === ''}
            placeholder={full ? words.max(MAX_TAGS) : value.length === 0 ? words.placeholder : words.placeholderMore}
            autoComplete="off"
            enterKeyHint="enter"
            className="h-7 min-w-[6rem] flex-1 bg-transparent px-1 text-base text-ink outline-none placeholder:text-ink-faint md:text-sm"
          />
        </div>

        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={words.suggestions}
          hidden={!open}
          className="absolute inset-x-0 top-[calc(100%+4px)] z-20 max-h-56 overflow-y-auto rounded-tm-sm border border-line-strong bg-surface-3 p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]"
        >
          {options.map((tag, i) => (
            <li
              key={tag}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === activeIndex}
              // Keep focus in the input (a blur would close the list before the click)
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commit(tag)}
              className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm text-ink ${
                i === activeIndex ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
              }`}
            >
              <span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${tagTone(tag).dot}`} />
              <span dir="auto" className="truncate">{tag}</span>
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-red-300">
          {error}
        </p>
      )}
      <p id={hintId} className="mt-1.5 text-xs text-ink-faint">
        {full ? words.full(MAX_TAGS) : words.hint}{' '}
        <span className="tabular-nums">{value.length}/{MAX_TAGS}</span>
      </p>
      {/* One region that stays mounted (a new one isn't announced); every other message ends in a no-break
          space so the same words twice still count as a change */}
      <p className="sr-only" aria-live="polite">
        {announcement.text}
        {announcement.n % 2 ? ' ' : ''}
      </p>
    </div>
  );
}
