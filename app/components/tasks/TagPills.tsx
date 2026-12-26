'use client';

import React from 'react';
import { tagTone } from '@/components/tasks/tagColors';
import { TaskIcon } from '@/components/tasks/TaskIcons';
import { useT } from '@/i18n/LocaleContext';

// Tag pills: rounded-md (not the round status / priority pills) with a tag glyph, so a "green" tag never
// reads as "Completed". The label is always printed — the color only helps scanning.
const TAG_PILL = 'inline-flex max-w-[11rem] items-center gap-1 h-6 px-2 rounded-md border text-xs font-medium whitespace-nowrap';

/** One tag, read-only */
export function TagPill({ tag, className = '' }: { tag: string; className?: string }) {
  return (
    <span className={`${TAG_PILL} ${tagTone(tag).pill} ${className}`} title={tag}>
      <TaskIcon name="tag" className="h-3 w-3 flex-none opacity-80" />
      <span dir="auto" className="truncate">{tag}</span>
    </span>
  );
}

/**
 * A task's tags as a list ("Tags, list, 3 items" for screen readers). `max` shows that many and a "+N" pill
 * whose hidden text names the rest (board cards: 2, list rows: 3) — nothing is lost, only folded.
 */
export function TagList({ tags, max, className = '' }: { tags?: readonly string[] | null; max?: number; className?: string }) {
  const t = useT();
  const list = (tags ?? []).filter((tag) => typeof tag === 'string' && tag.trim());
  if (list.length === 0) return null;
  const limit = max && max > 0 && list.length > max ? max : list.length;
  const shown = list.slice(0, limit);
  const hidden = list.slice(limit);
  return (
    <ul aria-label={t.tasks.tags.label} className={`flex min-w-0 flex-wrap items-center gap-1 ${className}`}>
      {shown.map((tag) => (
        <li key={tag} className="flex min-w-0">
          <TagPill tag={tag} />
        </li>
      ))}
      {hidden.length > 0 && (
        <li className="flex">
          <span
            className={`${TAG_PILL} border-line bg-white/[0.04] text-ink-muted`}
            title={hidden.join(', ')}
          >
            <span aria-hidden="true">+{hidden.length}</span>
            <span className="sr-only">{t.tasks.tags.more(hidden.length, hidden.join(', '))}</span>
          </span>
        </li>
      )}
    </ul>
  );
}
