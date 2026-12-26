'use client';

import React, { useMemo, useRef, useEffect } from 'react';
import { Icon } from '@/components/ui/Icon';
import { isTextType, type WbElement } from '@/types/whiteboard';
import { readingOrder } from './geometry';
import { useT } from '@/i18n/LocaleContext';
import { COLOR_STYLES } from './palette';

/**
 * The board's words as a list — stickies, text boxes and labelled shapes in reading order (top to bottom,
 * left to right). It's how a keyboard or screen-reader user reads the board: each item is a button that
 * selects the element and centres the canvas on it.
 */
export default function OutlinePanel({
  id,
  elements,
  selectedIds,
  onPick,
  onClose,
}: {
  id: string;
  elements: readonly WbElement[];
  selectedIds: ReadonlySet<string>;
  onPick: (el: WbElement) => void;
  onClose: () => void;
}) {
  const items = useMemo(
    () => readingOrder(elements.filter((el) => el.type === 'sticky' || el.type === 'text' || (isTextType(el.type) && el.text.trim()))),
    [elements]
  );
  const t = useT().whiteboard;
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Opening the panel moves focus into it (the heading), so the list is read next
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <aside
      id={id}
      aria-labelledby={`${id}-title`}
      className="absolute inset-y-0 end-0 z-30 flex w-[min(320px,100%)] flex-col border-s border-line-strong bg-surface/[0.97] shadow-card backdrop-blur-[10px]"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h3 ref={headingRef} id={`${id}-title`} tabIndex={-1} className="flex-1 font-display text-sm font-bold text-ink outline-none">
          {t.outline} <span className="font-body font-normal text-ink-faint">· {items.length}</span>
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.outlinePanel.close}
          className="focus-ring touch-hit grid h-8 w-8 place-items-center rounded-tm-sm text-ink-muted hover:bg-white/[0.06] hover:text-ink"
        >
          <Icon name="x" className="h-4 w-4" />
        </button>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-sm text-ink-muted">{t.outlinePanel.empty}</p>
      ) : (
        <ol className="min-h-0 flex-1 overflow-y-auto px-2 py-2" aria-label={t.outlinePanel.list}>
          {items.map((el) => {
            const text = el.text.trim();
            const selected = selectedIds.has(el.id);
            return (
              <li key={el.id}>
                <button
                  type="button"
                  onClick={() => onPick(el)}
                  aria-current={selected ? 'true' : undefined}
                  className={`focus-ring flex w-full items-start gap-2.5 rounded-tm-sm px-2.5 py-2 text-start transition-colors hover:bg-white/[0.05] ${
                    selected ? 'bg-tone-primary/20' : ''
                  }`}
                >
                  <span
                    aria-hidden
                    className="mt-1 h-3 w-3 flex-none rounded-[3px] border border-black/30"
                    style={{ background: el.type === 'sticky' ? COLOR_STYLES[el.color].sticky : COLOR_STYLES[el.color].stroke }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-ink-faint">
                      {t.types[el.type]} · {t.colors[el.color]}
                    </span>
                    <span
                      dir={text ? 'auto' : undefined}
                      className={`line-clamp-3 whitespace-pre-line break-words text-sm ${text ? 'text-ink' : 'italic text-ink-faint'}`}
                    >
                      {text || t.outlinePanel.emptyItem}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
