'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { TaskIcon } from '@/components/tasks/TaskIcons';
import { tagTone } from '@/components/tasks/tagColors';
import { tagKey } from '@/components/tasks/tagRules';
import { toggleTag, type BoardTag } from '@/components/tasks/taskFilters';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useLocale } from '@/i18n/LocaleContext';

interface TagFilterProps {
  /** Tags on the board (with counts) — the choices */
  tags: readonly BoardTag[];
  /** Selected tags (already limited to the board's) */
  value: readonly string[];
  onChange: (tags: string[]) => void;
}

// Same chip look as the status filter chips next to it
const CHIP =
  'focus-ring touch-hit flex-none whitespace-nowrap h-9 md:h-8 px-3 rounded-full border inline-flex items-center gap-1.5 text-sm font-medium transition-colors';
const PANEL_WIDTH = 288;
const PANEL_MAX_HEIGHT = 360;
// The panel's fixed parts, to size the scrolling list explicitly: header (title + hint, + the search field
// when there is one) and the Clear / Done row. Letting flex shrink the list under a max-height left the
// panel itself ~20px taller than its box (it scrolled, cutting off the title).
const HEADER_HEIGHT = 64;
const SEARCH_HEIGHT = 44;
const FOOTER_HEIGHT = 54;
// With more tags than this the panel gets a search field
const SEARCH_FROM = 8;
// Phones: keep the panel clear of the fixed bottom nav (70px + the home-indicator area) and its FAB
const PHONE_BOTTOM_INSET = 92;

/**
 * "Tags" chip next to the status chips: opens a small panel of checkboxes (tasks having ANY of the picked
 * tags stay on the board — together with the status chip and the search). The picked tags also show as
 * removable chips beside it, so an active filter is never hidden behind the button. The panel is a dialog
 * (focus goes in, Tab stays in, Escape / Done / a click outside close it, focus returns to the chip); it's
 * portaled because the chip row scrolls sideways on phones and would cut it off.
 */
export default function TagFilter({ tags, value, onChange }: TagFilterProps) {
  const { t, dir } = useLocale();
  const words = t.tasks.tags.filter;
  const uid = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const [listMaxHeight, setListMaxHeight] = useState(240);
  const [query, setQuery] = useState('');
  useFocusTrap(panelRef, open);
  // The selected-tag chips by key, to move focus to a neighbour when the focused one is removed
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());

  /** Remove one picked tag; focus goes to the next chip, else the previous one, else the Tags button */
  const removeTag = (tag: string) => {
    const keys = value.map(tagKey);
    const at = keys.indexOf(tagKey(tag));
    const neighbour = keys[at + 1] ?? keys[at - 1];
    // Focus first, while the chip still exists: once it unmounts focus would fall to <body>
    (neighbour ? chipRefs.current.get(neighbour) : buttonRef.current)?.focus();
    onChange(value.filter((other) => tagKey(other) !== tagKey(tag)));
  };

  /** Clear inside the panel: the button disables itself, so focus moves to the first tag first */
  const clearAll = () => {
    const first = panelRef.current?.querySelector<HTMLElement>('input[type="checkbox"]');
    const done = panelRef.current?.querySelector<HTMLElement>('[data-done]');
    (first ?? done)?.focus();
    onChange([]);
  };

  const selectedKeys = new Set(value.map(tagKey));
  const count = value.length;

  const openPanel = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const width = Math.min(PANEL_WIDTH, window.innerWidth - 32);
      // Lined up with the chip's start edge (its left in English, its right in Hebrew), kept 16px inside
      const start = dir === 'rtl' ? rect.right - width : rect.left;
      const left = Math.min(Math.max(16, start), window.innerWidth - width - 16);
      const bottomInset = window.innerWidth < 768 ? PHONE_BOTTOM_INSET : 12;
      const below = window.innerHeight - rect.bottom - bottomInset;
      // Not enough room below and more above → open upwards (anchored by its bottom edge)
      const up = below < 240 && rect.top > below;
      const room = up ? Math.min(PANEL_MAX_HEIGHT, rect.top - 12) : Math.min(PANEL_MAX_HEIGHT, Math.max(200, below));
      setPos(up ? { left, width, bottom: window.innerHeight - rect.top + 6 } : { left, width, top: rect.bottom + 6 });
      const fixedParts = HEADER_HEIGHT + (tags.length > SEARCH_FROM ? SEARCH_HEIGHT : 0) + FOOTER_HEIGHT;
      setListMaxHeight(Math.max(88, room - fixedParts));
    }
    setQuery('');
    setOpen(true);
  };

  // Escape closes; so does a resize or a page scroll (the panel is fixed and would drift off its chip)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onScroll = (e: Event) => {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const q = query.trim().toLowerCase();
  const shown = q ? tags.filter((item) => item.key.includes(q)) : tags;
  const panelId = `${uid}-tag-panel`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={count ? words.selected(count) : words.open}
        className={`${CHIP} ${
          count || open
            ? 'text-ink bg-white/[0.08] border-line-strong'
            : 'text-ink-muted bg-white/[0.02] border-line hover:text-ink hover:border-line-strong'
        }`}
      >
        <TaskIcon name="tag" className="h-3.5 w-3.5" />
        {words.button}
        {count > 0 && (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-grad px-1.5 text-xs font-semibold text-white tabular-nums">
            {count}
          </span>
        )}
        <Icon name="chevron-right" className={`h-3.5 w-3.5 transition-transform ${open ? '-rotate-90' : 'rotate-90'}`} />
      </button>

      {value.map((tag) => (
        <button
          key={tagKey(tag)}
          ref={(el) => {
            if (el) chipRefs.current.set(tagKey(tag), el);
            else chipRefs.current.delete(tagKey(tag));
          }}
          type="button"
          onClick={() => removeTag(tag)}
          aria-label={words.removeLabel(tag)}
          title={words.removeTitle(tag)}
          className={`focus-ring touch-hit flex-none inline-flex h-9 md:h-8 max-w-[12rem] items-center gap-1 rounded-md border ps-2 pe-1.5 text-sm font-medium transition-[filter] hover:brightness-125 ${tagTone(tag).pill}`}
        >
          <TaskIcon name="tag" className="h-3 w-3 flex-none opacity-80" />
          <span dir="auto" className="truncate">{tag}</span>
          <Icon name="x" className="h-3.5 w-3.5 flex-none" />
        </button>
      ))}

      {open &&
        createPortal(
          <>
            {/* Outside click closes (no focus jump: the trap hands focus back to the chip) */}
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label={words.title}
              style={pos}
              className="fixed z-50 flex flex-col rounded-tm border border-line-strong bg-surface-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7)]"
            >
              <div className="px-3.5 pt-3 pb-2">
                <p className="text-sm font-semibold text-ink">{words.title}</p>
                <p className="text-xs text-ink-faint">{words.hint}</p>
                {tags.length > SEARCH_FROM && (
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label={words.find}
                    placeholder={words.find}
                    data-autofocus
                    className="mt-2 h-9 w-full rounded-tm-sm border border-line bg-white/[0.04] px-3 text-base text-ink outline-none placeholder:text-ink-faint focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-sm"
                  />
                )}
              </div>
              {/* A div, not a fieldset: a fieldset won't shrink as a flex item, so the list overflowed the panel */}
              <div
                role="group"
                aria-label={t.tasks.tags.label}
                style={{ maxHeight: listMaxHeight }}
                className="overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:thin]"
              >
                {shown.length === 0 && <p className="px-2 py-3 text-sm text-ink-muted">{words.noMatch}</p>}
                {shown.map((item) => {
                  const checked = selectedKeys.has(item.key);
                  return (
                    <label
                      key={item.key}
                      className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-ink hover:bg-white/[0.05]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onChange(toggleTag(value, item.tag))}
                        className="focus-ring h-4 w-4 flex-none accent-tone-primary"
                      />
                      <span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${tagTone(item.tag).dot}`} />
                      <span dir="auto" className="min-w-0 flex-1 truncate ltr:text-left rtl:text-right">{item.tag}</span>
                      <span className="text-xs text-ink-faint tabular-nums">
                        {item.count}
                        <span className="sr-only"> {words.count(item.count)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-line px-2 py-2">
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={count === 0}
                  className="focus-ring h-9 rounded-tm-sm px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-white/[0.05] hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {words.clear}
                </button>
                <button
                  type="button"
                  data-done
                  onClick={() => setOpen(false)}
                  className="focus-ring h-9 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white hover:brightness-110"
                >
                  {words.done}
                </button>
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
}
