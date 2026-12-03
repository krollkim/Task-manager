'use client';

import React, { useRef } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { SHORTCUT_GROUPS } from './tools';

/** The shortcuts popover: focus moves in, Tab stays inside, Escape / the close button closes (focus returns to
 *  the button that opened it — useFocusTrap remembers it). */
export default function ShortcutsHelp({ id, onClose, modKey }: { id: string; onClose: () => void; modKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);

  return (
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={`${id}-title`}
      className="absolute right-3 top-3 z-40 flex max-h-[calc(100%-24px)] w-[min(340px,calc(100%-24px))] flex-col rounded-tm border border-line-strong bg-surface shadow-card"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h3 id={`${id}-title`} className="flex-1 font-display text-sm font-bold text-ink">
          Keyboard shortcuts
        </h3>
        <button
          data-autofocus
          type="button"
          onClick={onClose}
          aria-label="Close shortcuts"
          className="focus-ring touch-hit grid h-8 w-8 place-items-center rounded-tm-sm text-ink-muted hover:bg-white/[0.06] hover:text-ink"
        >
          <Icon name="x" className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto px-4 py-3">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} className="mb-3 last:mb-0">
            <h4 className="mb-1.5 text-xs uppercase tracking-[0.08em] text-ink-faint">{group.title}</h4>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              {group.items.map(([keys, action]) => (
                <React.Fragment key={action}>
                  <dt>
                    <kbd className="inline-block whitespace-nowrap rounded-md border border-line-strong bg-white/[0.04] px-1.5 py-0.5 font-sans text-xs text-ink">
                      {keys.replace(/Ctrl/g, modKey)}
                    </kbd>
                  </dt>
                  <dd className="text-ink-muted">{action}</dd>
                </React.Fragment>
              ))}
            </dl>
          </section>
        ))}
        <p className="mt-3 text-xs text-ink-faint">
          Touch: tap to select, drag to move, two fingers to pan and zoom, tap a selected note to edit it.
        </p>
      </div>
    </div>
  );
}
