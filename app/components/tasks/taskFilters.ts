import type { Task } from '@/types/types';
import { tagKey } from '@/components/tasks/tagRules';

// The board's tag filter and search (wave 7). Pure — no React — so the board and the tests share it.

export interface BoardTag {
  /** How it's shown: the first spelling met on the board ("Design" and "design" are one tag) */
  tag: string;
  key: string;
  /** Tasks on the board that have it */
  count: number;
}

const byName = (a: BoardTag, b: BoardTag) =>
  a.tag.localeCompare(b.tag, undefined, { sensitivity: 'base', numeric: true }) || a.key.localeCompare(b.key);

/** Every tag used on these tasks, once each (case-insensitive), A→Z, with how many tasks have it */
export function collectBoardTags(tasks: readonly Pick<Task, 'tags'>[]): BoardTag[] {
  const found = new Map<string, BoardTag>();
  for (const task of tasks) {
    // A task stores each tag once (the server dedupes), but count it once even if an old row repeats one
    const seenOnTask = new Set<string>();
    for (const tag of task.tags ?? []) {
      if (typeof tag !== 'string' || !tag.trim()) continue;
      const key = tagKey(tag);
      if (seenOnTask.has(key)) continue;
      seenOnTask.add(key);
      const entry = found.get(key);
      if (entry) entry.count++;
      else found.set(key, { tag: tag.trim(), key, count: 1 });
    }
  }
  return Array.from(found.values()).sort(byName);
}

/** Just the names (suggestions for the tag input) */
export const tagNames = (tags: readonly BoardTag[]) => tags.map((t) => t.tag);

/**
 * The selected tags that still exist on the board — a tag picked in one scope, or whose last task was
 * deleted / retagged, stops filtering instead of leaving an empty board with nothing to unselect.
 */
export function activeTagFilter(selected: readonly string[], boardTags: readonly BoardTag[]): string[] {
  const present = new Set(boardTags.map((t) => t.key));
  const seen = new Set<string>();
  return selected.filter((tag) => {
    const key = tagKey(tag);
    if (!present.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Tasks having ANY of the selected tags (none selected → every task) */
export function matchesTagFilter(task: Pick<Task, 'tags'>, selected: readonly string[]): boolean {
  if (selected.length === 0) return true;
  const wanted = new Set(selected.map(tagKey));
  return (task.tags ?? []).some((tag) => typeof tag === 'string' && wanted.has(tagKey(tag)));
}

/** The board search: title, details and tags, case-insensitive. `term` is already trimmed + lower-cased. */
export function matchesBoardSearch(task: Pick<Task, 'task' | 'description' | 'tags'>, term: string): boolean {
  if (!term) return true;
  return (
    (task.task ?? '').toLowerCase().includes(term) ||
    (task.description ?? '').toLowerCase().includes(term) ||
    (task.tags ?? []).some((tag) => typeof tag === 'string' && tag.toLowerCase().includes(term))
  );
}

/** Toggle one tag in a selection (case-insensitive), keeping the order the user picked them in */
export function toggleTag(selected: readonly string[], tag: string): string[] {
  const key = tagKey(tag);
  return selected.some((t) => tagKey(t) === key) ? selected.filter((t) => tagKey(t) !== key) : [...selected, tag];
}
