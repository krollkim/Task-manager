import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import { errorResponse, messagesFor } from '@/lib/httpError';
import type { Model, QueryFilter } from 'mongoose';
import Task from '@/models/mongoDB/Task';
import Note from '@/models/mongoDB/Note';
import Meeting from '@/models/mongoDB/Meeting';
import Message from '@/models/mongoDB/Message';
import { visibleTaskFilter } from '@/models/TaskAccessDataService';
import { conversationIdsOf } from '@/lib/services/chatService';
import { loadPeople } from '@/lib/services/peopleService';

export const dynamic = 'force-dynamic';

const VALID_TYPES = ['tasks', 'notes', 'meetings', 'messages'] as const;
type SearchType = (typeof VALID_TYPES)[number];

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MIN_QUERY = 2;
const MAX_QUERY = 100;
const MAX_TERMS = 6;
const SNIPPET_LEN = 100;

type ResultType = 'task' | 'note' | 'meeting' | 'message';
/** A matched document as a plain object (lean) — its fields differ per collection */
type SearchDoc = Record<string, unknown>;
type SearchHit = SearchDoc & { type: ResultType; snippet: string; score: number };
/** What the user may see + every term in the name or body. The field names come from SEARCH_CONFIG at
 *  runtime, so the model's own filter type can't check them. */
type SearchFilter = Record<string, unknown>;

/** Who is searching */
interface SearchContext {
  userId: string;
}

// A collection's query: newest matches first, as plain objects (`projection` leaves fields out of the hits)
const newestMatches =
  <T>(model: Model<T>, projection?: string) =>
  (filter: SearchFilter): Promise<SearchDoc[]> => {
    const query = model.find(filter as QueryFilter<T>).sort({ createdAt: -1 }).limit(MAX_LIMIT);
    return (projection ? query.select(projection) : query).lean<SearchDoc[]>().exec();
  };

// How each collection is searched. `scope` limits every query to what the signed-in user may see;
// `primary` is the item's name (tasks use `task`, not `title`), `secondary` its body.
const SEARCH_CONFIG: Record<
  SearchType,
  {
    find: (filter: SearchFilter) => Promise<SearchDoc[]>;
    scope: (ctx: SearchContext) => Promise<SearchFilter>;
    primary: string;
    secondary?: string;
    type: ResultType;
  }
> = {
  // My personal tasks + every task of the teams I'm in now (the shared boards) — the task layer's own rule, so
  // search never shows a task the board wouldn't (a team task I created in a team I've since left included)
  // Stage 4: never the ticket content (large; the drawer loads a task in full)
  tasks: {
    find: newestMatches(Task, '-content'),
    scope: (ctx) => visibleTaskFilter(ctx.userId),
    primary: 'task',
    secondary: 'description',
    type: 'task',
  },
  notes: {
    find: newestMatches(Note),
    scope: async (ctx) => ({ userId: ctx.userId }),
    primary: 'title',
    secondary: 'content',
    type: 'note',
  },
  meetings: {
    find: newestMatches(Meeting),
    scope: async (ctx) => ({ userId: ctx.userId }),
    primary: 'title',
    secondary: 'description',
    type: 'meeting',
  },
  // Messages of the conversations I'm in (DMs, groups, my teams'). Documents left by the old socket stub
  // have no conversationId, so they never match.
  messages: {
    find: newestMatches(Message),
    scope: async (ctx) => ({ conversationId: { $in: await conversationIdsOf(ctx.userId) } }),
    primary: 'text',
    type: 'message',
  },
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// True when `term` starts a word inside `text` (Unicode-aware, so Hebrew works too)
function startsWord(text: string, term: string): boolean {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(term)}`, 'u').test(text);
}

// Name matches outrank body matches; an exact or leading phrase match ranks highest
function scoreMatch(primary: string, secondary: string, phrase: string, terms: string[]): number {
  const name = primary.toLowerCase();
  const body = secondary.toLowerCase();
  let score = 0;
  if (name === phrase) score += 10;
  else if (name.startsWith(phrase)) score += 6;
  else if (name.includes(phrase)) score += 4;
  for (const term of terms) {
    if (startsWord(name, term)) score += 2;
    else if (name.includes(term)) score += 1.5;
    else if (body.includes(term)) score += 0.5;
  }
  return score;
}

// One-line excerpt, centred on the first matched term when the text is long
function makeSnippet(text: string, terms: string[]): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= SNIPPET_LEN) return clean;
  const lower = clean.toLowerCase();
  const hits = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  const start = first > 30 ? first - 30 : 0;
  const end = Math.min(clean.length, start + SNIPPET_LEN);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
}

// GET /api/search?q=<query>&types=tasks,notes,meetings,messages&limit=20
// Case-insensitive substring search, so partial words match while typing ("zeph" finds "zephyr").
// Every whitespace-separated term must appear in the name or the body.
export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const user = await getAuthenticatedUser(request);
    if (!user) return respondUnauthorized(request);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().slice(0, MAX_QUERY);

    const rawTypes = searchParams.get('types')
      ? searchParams.get('types')!.split(',').map((t) => t.trim())
      : [...VALID_TYPES];
    const types = rawTypes.filter((t): t is SearchType => (VALID_TYPES as readonly string[]).includes(t));

    const rawLimit = parseInt(searchParams.get('limit') || '', 10);
    const limit = isNaN(rawLimit) || rawLimit < 1 ? DEFAULT_LIMIT : Math.min(rawLimit, MAX_LIMIT);

    const empty = { tasks: [], notes: [], meetings: [], messages: [], total: 0 };
    if (q.length < MIN_QUERY) {
      return NextResponse.json(empty, { status: 200 });
    }

    const phrase = q.toLowerCase();
    const terms = Array.from(new Set(phrase.split(/\s+/).filter(Boolean))).slice(0, MAX_TERMS);
    const userId = user.id;
    const ctx: SearchContext = { userId };

    const perType = await Promise.all(
      types.map(async (key) => {
        const { find, scope, primary, secondary, type } = SEARCH_CONFIG[key];
        const fields = secondary ? [primary, secondary] : [primary];
        const filter = {
          $and: [
            await scope(ctx),
            ...terms.map((term) => ({
              $or: fields.map((f) => ({ [f]: { $regex: escapeRegex(term), $options: 'i' } })),
            })),
          ],
        };
        const docs = await find(filter);
        return docs.map((doc): SearchHit => {
          const name = String(doc[primary] ?? '');
          const body = secondary ? String(doc[secondary] ?? '') : '';
          return {
            ...doc,
            type,
            snippet: makeSnippet(secondary ? body : name, terms),
            score: scoreMatch(name, body, phrase, terms),
          };
        });
      })
    );

    const allItems = perType
      .flat()
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    // Message hits name their sender (read now, so a rename shows) and carry their conversationId (the palette
    // opens /chat/<conversationId>); the sender's clientId is theirs alone
    const senders = await loadPeople(
      allItems.filter((item) => item.type === 'message').map((item) => String(item.senderId))
    );
    const buckets: Record<SearchType, SearchHit[]> = { tasks: [], notes: [], meetings: [], messages: [] };
    for (const item of allItems) {
      if (item.type === 'message') {
        const sender = senders.get(String(item.senderId))?.user;
        const hit: SearchHit = { ...item, senderName: sender?.name ?? messagesFor(request).server.people.deletedAccount };
        delete hit.clientId;
        buckets.messages.push(hit);
        continue;
      }
      buckets[`${item.type}s` as const].push(item);
    }

    return NextResponse.json({ ...buckets, total: allItems.length }, { status: 200 });
  } catch (error) {
    return errorResponse(error, request, (m) => m.server.search.failed);
  }
}
