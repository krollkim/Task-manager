// Task tags (wave 7): short labels on any task, personal or team. One set of rules for both sides — the
// server (TaskAccessDataService) checks every write with it, the task sheet's tag input gives the same
// answers before anything is sent. Pure: no React, no Mongoose, so both import it.
// The sentences come from the dictionary (`m`, last parameter): the client passes useT(), the server
// getT(localeFromRequest(request)); without it, English.

import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

/**
 * Invisible characters dropped from a tag: zero-width space / word joiner / BOM (a tag made of them shows as
 * an empty pill, and "Design" + "Design​" would look like one tag but dedupe as two) and the bidi
 * embedding / override / isolate controls (U+202E can visually reorder a pill every teammate sees).
 * ZWJ (U+200D, emoji sequences) and ZWNJ (U+200C, Persian) are real text and stay.
 */
const INVISIBLE = /[​⁠﻿‪-‮⁦-⁩]/g;

/** What gets stored: NFC, invisible characters removed, inner whitespace (tabs, newlines, runs of spaces) collapsed to one space, trimmed */
export function cleanTag(raw: string): string {
  return raw.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

/** Case-insensitive identity: "Design" and "design" are the same tag */
export const tagKey = (tag: string) => cleanTag(tag).toLowerCase();

/** Characters as a person counts them: a Hebrew letter or an emoji counts once (not UTF-16 units) */
const tagLength = (tag: string) => Array.from(tag).length;

/** Why this already-cleaned tag can't be stored, or null */
export function tagProblem(tag: string, m: Messages = loadedMessages()): string | null {
  const rules = m.tasks.tagRules;
  if (!tag) return rules.empty;
  // The input splits on commas, so a stored comma could never be typed back
  if (tag.includes(',')) return rules.commas;
  // Control characters, C0 and C1 (whitespace ones are already spaces after cleanTag)
  if (/[\u0000-\u001f\u007f-\u009f]/.test(tag)) return rules.control;
  if (tagLength(tag) > MAX_TAG_LENGTH) return rules.tooLong(MAX_TAG_LENGTH);
  return null;
}

export type TagsResult = { tags: string[]; error?: undefined } | { tags?: undefined; error: string };

/**
 * A whole tag list as sent by a client → the list to store, or the first problem. Each tag cleaned, then
 * deduplicated case-insensitively (the first spelling wins, order kept), then the count is checked — so
 * eleven tags with one repeat are fine. null = no tags.
 */
export function normalizeTags(input: unknown, m: Messages = loadedMessages()): TagsResult {
  const rules = m.tasks.tagRules;
  if (input === null) return { tags: [] };
  if (!Array.isArray(input)) return { error: rules.notList };
  // A huge array is refused before any work on it
  if (input.length > MAX_TAGS * 10) return { error: rules.tooMany(MAX_TAGS) };
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== 'string') return { error: rules.notText };
    const tag = cleanTag(raw);
    const problem = tagProblem(tag, m);
    if (problem) return { error: tag ? rules.withTag(problem, tag) : problem };
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  if (tags.length > MAX_TAGS) return { error: rules.tooMany(MAX_TAGS) };
  return { tags };
}

/** Same values in the same order (works on Mongoose arrays too) */
export function sameList(a: ArrayLike<string> | null | undefined, b: ArrayLike<string> | null | undefined): boolean {
  const left = a ?? [];
  const right = b ?? [];
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

export type AddTagsResult = {
  tags: string[];
  added: string[];
  /** Tags typed again (any case) — skipped */
  duplicates: string[];
  error: string | null;
  /** The text from the part that failed on (kept in the input so it can be fixed); '' when all went in */
  rest: string;
};

/**
 * The tag input's "add": `raw` may hold several comma-separated tags (typed, or pasted "a, b, c"). Empty
 * parts are skipped, a tag already on the list (any case) is skipped, the first problem stops the rest and
 * comes back as `error` + `rest` (whatever was added before it stays added).
 */
export function addTags(current: readonly string[], raw: string, m: Messages = loadedMessages()): AddTagsResult {
  const tags = [...current];
  const added: string[] = [];
  const duplicates: string[] = [];
  const keys = new Set(tags.map((t) => t.toLowerCase()));
  const parts = raw.split(',');
  for (let i = 0; i < parts.length; i++) {
    const tag = cleanTag(parts[i]);
    if (!tag) continue;
    if (keys.has(tag.toLowerCase())) {
      duplicates.push(tag);
      continue;
    }
    const problem = tagProblem(tag, m) ?? (tags.length >= MAX_TAGS ? m.tasks.tagRules.tooMany(MAX_TAGS) : null);
    if (problem) return { tags, added, duplicates, error: problem, rest: parts.slice(i).join(',').trim() };
    keys.add(tag.toLowerCase());
    tags.push(tag);
    added.push(tag);
  }
  return { tags, added, duplicates, error: null, rest: '' };
}
