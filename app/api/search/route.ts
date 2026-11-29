import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { getAuthenticatedUser, respondUnauthorized } from '@/lib/auth';
import Task from '@/models/mongoDB/Task';
import Note from '@/models/mongoDB/Note';
import Meeting from '@/models/mongoDB/Meeting';
import Message from '@/models/mongoDB/Message';

const VALID_TYPES = ['tasks', 'notes', 'meetings', 'messages'] as const;
type SearchType = (typeof VALID_TYPES)[number];

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MIN_QUERY = 2;
const MAX_QUERY = 100;
const MAX_TERMS = 6;
const SNIPPET_LEN = 100;

// How each collection is searched. `owner` scopes every query to the logged-in user;
// `primary` is the item's name (tasks use `task`, not `title`), `secondary` its body.
const SEARCH_CONFIG: Record<
  SearchType,
  { model: any; owner: string; primary: string; secondary?: string; type: string }
> = {
  tasks: { model: Task, owner: 'userId', primary: 'task', secondary: 'description', type: 'task' },
  notes: { model: Note, owner: 'userId', primary: 'title', secondary: 'content', type: 'note' },
  meetings: { model: Meeting, owner: 'userId', primary: 'title', secondary: 'description', type: 'meeting' },
  // No room membership exists yet, so only the user's own messages are searchable
  messages: { model: Message, owner: 'senderId', primary: 'text', type: 'message' },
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
    if (!user) return respondUnauthorized();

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

    const perType = await Promise.all(
      types.map(async (key) => {
        const { model, owner, primary, secondary, type } = SEARCH_CONFIG[key];
        const fields = secondary ? [primary, secondary] : [primary];
        const filter = {
          [owner]: userId,
          $and: terms.map((term) => ({
            $or: fields.map((f) => ({ [f]: { $regex: escapeRegex(term), $options: 'i' } })),
          })),
        };
        const docs: any[] = await model.find(filter).sort({ createdAt: -1 }).limit(MAX_LIMIT).lean();
        return docs.map((doc) => {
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

    const response: Record<string, any> = { tasks: [], notes: [], meetings: [], messages: [], total: 0 };
    for (const item of allItems) {
      response[`${item.type}s`].push(item);
    }
    response.total = allItems.length;

    return NextResponse.json(response, { status: 200 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Search failed' }, { status: 500 });
  }
}
