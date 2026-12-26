// Pure helpers for the chat UI (no React): message grouping, day labels, list previews, safe links,
// merging server pages with optimistic messages, and the people you can message.
import type { ChatMessageView, ConversationSummary } from '@/types/chat';
import type { FriendsResponse, TeamsResponse } from '@/types/social';
import type { PublicUser } from '@/types/user';
import type { Messages } from '@/i18n/messages';
import type { Locale } from '@/i18n/locale';
import { formatDate, formatTime } from '@/utils/format';

/** An optimistic message the server hasn't confirmed yet */
export type LocalStatus = 'sending' | 'failed';

export interface ThreadMessage extends ChatMessageView {
  /** Set only on optimistic messages (id = `local:<clientId>`); confirmed messages have none */
  local?: LocalStatus;
  /** Why the last send failed (failed messages only) */
  sendError?: string;
}

/** Consecutive messages from one sender within this gap share one avatar / name */
export const GROUP_GAP_MS = 5 * 60 * 1000;

const time = (iso: string) => new Date(iso).getTime();
const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day, "2026-12-02" */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "Today", "Yesterday", "Monday, December 1" — or "Monday, December 1, 2025" in another year (in `locale`) */
export function dayLabel(iso: string, t: Messages, locale: Locale, now: Date = new Date()): string {
  const d = new Date(iso);
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  // Rounded: a day with a DST change is 23 or 25 hours long
  const daysAgo = Math.round((midnight(now) - midnight(d)) / 86_400_000);
  if (daysAgo === 0) return t.chat.day.today;
  if (daysAgo === 1) return t.chat.day.yesterday;
  return formatDate(d, locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** "10:42 AM" (English) / "10:42" (Hebrew) */
export const timeOfDay = (iso: string, locale: Locale) => formatTime(new Date(iso), locale);

/** "Tuesday, December 2, 2026 at 10:42 AM" — tooltips */
export const fullDateTime = (iso: string, locale: Locale) =>
  formatDate(new Date(iso), locale, { dateStyle: 'full', timeStyle: 'short' });

/** The list's times: "just now", "5m ago", "3h ago", "2d ago", then a date ("Dec 2", "Dec 2, 2025" in another year) */
export function relativeTime(iso: string, t: Messages, locale: Locale, now: number = Date.now()): string {
  const then = new Date(iso);
  const seconds = Math.round((now - then.getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return t.chat.ago.justNow;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t.chat.ago.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t.chat.ago.hours(hours);
  const days = Math.floor(hours / 24);
  if (days < 7) return t.chat.ago.days(days);
  const sameYear = then.getFullYear() === new Date(now).getFullYear();
  return formatDate(then, locale, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export interface MessageGroup {
  key: string;
  sender: PublicUser;
  mine: boolean;
  messages: ThreadMessage[];
}

export interface DaySection {
  key: string;
  label: string;
  groups: MessageGroup[];
}

/**
 * Day sections, each made of sender groups: a new group starts when the sender changes, when more than
 * five minutes passed since the previous message, or on a new day. Input order is kept (oldest first).
 */
export function groupMessages(
  messages: ThreadMessage[],
  myId: string | undefined,
  t: Messages,
  locale: Locale,
  now: Date = new Date()
): DaySection[] {
  const sections: DaySection[] = [];
  let section: DaySection | null = null;
  let group: MessageGroup | null = null;
  let previous: ThreadMessage | null = null;

  for (const message of messages) {
    const day = dayKey(message.createdAt);
    if (!section || section.key !== day) {
      section = { key: day, label: dayLabel(message.createdAt, t, locale, now), groups: [] };
      sections.push(section);
      group = null;
    }
    const sameSender = previous && previous.sender.id === message.sender.id;
    const closeInTime = previous && time(message.createdAt) - time(previous.createdAt) <= GROUP_GAP_MS;
    if (!group || !sameSender || !closeInTime) {
      group = { key: message.id, sender: message.sender, mine: message.sender.id === myId, messages: [] };
      section.groups.push(group);
    }
    group.messages.push(message);
    previous = message;
  }
  return sections;
}

/** Whitespace (line breaks included) folded to single spaces — previews are one line */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** The list's second line: "You: …" for yours, "Dana: …" in groups / teams, the text alone in a DM */
export function previewText(conversation: ConversationSummary, myId: string | undefined, t: Messages): string {
  const last = conversation.lastMessage;
  if (!last) return t.chat.list.noMessages;
  const text = oneLine(last.text);
  if (last.senderId === myId) return t.chat.list.youSaid(text);
  if (conversation.type !== 'dm') return t.chat.list.theySaid(firstName(last.senderName), text);
  return text;
}

/** Unread badge text */
export const unreadBadge = (count: number) => (count > 99 ? '99+' : String(count));

/** The list's filter box: title or any listed person's name, case-insensitive */
export function matchesFilter(conversation: ConversationSummary, query: string): boolean {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return true;
  if (conversation.title.toLocaleLowerCase().includes(q)) return true;
  return conversation.people.some((p) => p.name.toLocaleLowerCase().includes(q));
}

// ---- Links ----

export type TextPart = { kind: 'text'; text: string } | { kind: 'link'; text: string; href: string };

const URL_RE = /\bhttps?:\/\/[^\s<>]+/gi;
// Punctuation that usually ends a sentence rather than the URL ("see https://x.com/a.")
const TRAILING = /[.,!?;:'"’”)\]}>*_~]$/;

const count = (text: string, ch: string) => text.split(ch).length - 1;

/** Drops sentence punctuation from the end, but keeps a ")" that closes a "(" inside the URL */
function trimUrl(url: string): string {
  let out = url;
  while (out.length > 0 && TRAILING.test(out)) {
    if (out.endsWith(')') && count(out, '(') >= count(out, ')')) break;
    out = out.slice(0, -1);
  }
  return out;
}

/**
 * Splits message text into plain text and http(s) links. Only absolute http / https URLs become links
 * (so `javascript:` and friends never do); React renders every part as text, never as HTML.
 */
export function linkify(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_RE)) {
    const start = match.index ?? 0;
    const url = trimUrl(match[0]);
    let href: string | null = null;
    try {
      const parsed = new URL(url);
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname) href = parsed.href;
    } catch {
      href = null;
    }
    if (!href) continue;
    if (start > cursor) parts.push({ kind: 'text', text: text.slice(cursor, start) });
    parts.push({ kind: 'link', text: url, href });
    cursor = start + url.length;
  }
  if (cursor < text.length) parts.push({ kind: 'text', text: text.slice(cursor) });
  return parts;
}

// ---- Thread state ----

export const isLocal = (message: ThreadMessage) => !!message.local;

/** Newest confirmed message id — the `?after=` cursor */
export function lastServerId(messages: ThreadMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) if (!messages[i].local) return messages[i].id;
  return null;
}

/** Oldest confirmed message id — the `?before=` cursor */
export function firstServerId(messages: ThreadMessage[]): string | null {
  return messages.find((m) => !m.local)?.id ?? null;
}

/** The server's thread order: createdAt, then id as the tie-break (Mongo compares the string ids the same way) */
const threadOrder = (a: ChatMessageView, b: ChatMessageView) =>
  time(a.createdAt) - time(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Adds server messages (a newer page, an older page, a POST answer) to the thread: known ids are skipped,
 * confirmed messages stay in the server's order (time, then id — pages fetched separately agree), and an
 * optimistic message whose clientId came back is replaced by the confirmed one. Messages still waiting
 * (sending / failed) stay at the end, in the order they were written.
 */
export function mergeMessages(list: ThreadMessage[], incoming: ChatMessageView[]): ThreadMessage[] {
  const known = new Set(list.filter((m) => !m.local).map((m) => m.id));
  const confirmed = new Set(incoming.map((m) => m.clientId).filter((id): id is string => !!id));
  const fresh: ThreadMessage[] = [];
  for (const message of incoming) {
    if (known.has(message.id)) continue;
    known.add(message.id);
    fresh.push(message);
  }
  const server = [...list.filter((m) => !m.local), ...fresh].sort(threadOrder);
  const waiting = list.filter((m) => m.local && !(m.clientId && confirmed.has(m.clientId)));
  return [...server, ...waiting];
}

// ---- People you can message ----

/** Friends + everyone in your teams, once each, you excluded, by name */
export function mergeContacts(
  friends: FriendsResponse | null,
  teams: TeamsResponse | null,
  myId: string | undefined
): PublicUser[] {
  const byId = new Map<string, PublicUser>();
  for (const entry of friends?.friends ?? []) byId.set(entry.user.id, entry.user);
  for (const team of teams?.teams ?? []) {
    for (const member of team.members) if (!byId.has(member.user.id)) byId.set(member.user.id, member.user);
  }
  if (myId) byId.delete(myId);
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/** A fresh id for an optimistic message (echoed back by the server, so the two can be matched) */
export function newClientId(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
