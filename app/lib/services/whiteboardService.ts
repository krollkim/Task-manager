import Whiteboard, { type PendingBatch } from '@/models/mongoDB/Whiteboard';
import WhiteboardElement, { type IWhiteboardElement } from '@/models/mongoDB/WhiteboardElement';
import { httpError, type ErrorText } from '@/lib/httpError';
import { MESSAGES, type Messages } from '@/i18n/messages';
import { canOnTeamTask } from '@/lib/teamPermissions';
import { getTeamName, requireTeamAccess, type TeamAccess } from '@/lib/services/teamService';
import { toIso } from '@/lib/services/peopleService';
import { v4 as uuidv4 } from 'uuid';
import type { mongo } from 'mongoose';
import {
  WB_LIMITS,
  isPointType,
  isTextType,
  isWbColor,
  isWbElementId,
  isWbElementType,
  normalizePoints,
  roundCoord,
  type WbElement,
  type WbElementData,
  type WhiteboardOpsRequest,
  type WhiteboardOpsResponse,
  type WhiteboardSyncResponse,
} from '@/types/whiteboard';

// Team whiteboards (CLAUDE.md Stage 3, wave 4). One board per team (= the workspace id), created lazily by
// the first write. Who may look: team members (anyone else gets the same 404 as a missing team). Who may
// write: canOnTeamTask(role, permissions, 'edit') — the owner and admins always, members while the team lets
// members edit. Sync without sockets: every write batch takes the board's next sequence number and stamps
// it on what it touched; readers ask for "everything with a higher number".

/** A batch that took a number this long ago and never released it crashed — readers stop waiting for it */
const PENDING_STALE_MS = 10_000;

// The writes below go through the native driver (an atomic pipeline update and a bulk write), which doesn't
// wait for Mongoose to build the indexes — the unique (boardId, elementId) index must exist before the first
// upsert, so wait for it once per process.
let indexesReady: Promise<unknown> | null = null;
const ensureIndexes = () => {
  indexesReady ??= Promise.all([Whiteboard.init(), WhiteboardElement.init()]).catch((error) => {
    indexesReady = null;
    throw error;
  });
  return indexesReady;
};

// ---------------------------------------------------------------------------------------------------------
// Access

export interface BoardAccess {
  access: TeamAccess;
  canEdit: boolean;
}

/** The caller's place on a team's board, or the team's 404 when they aren't in it */
export async function getBoardAccess(userId: string, teamId: unknown): Promise<BoardAccess> {
  const access = await requireTeamAccess(userId, teamId);
  return { access, canEdit: canOnTeamTask(access.role, access.permissions, 'edit') };
}

// ---------------------------------------------------------------------------------------------------------
// Validation — every field of every op, before anything is written

const bad = (message: ErrorText) => httpError(message, 400);

function finite(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw bad((m) => m.server.whiteboard.notFinite(path));
  if (value < min || value > max) throw bad((m) => m.server.whiteboard.outOfRange(path, min, max));
  return value;
}

/** One element of `upserts`, normalized to what is stored */
export function checkElement(raw: unknown, path: string): WbElementData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad((m) => m.server.whiteboard.notObject(path));
  const input = raw as Record<string, unknown>;
  if (!isWbElementId(input.id)) throw bad((m) => m.server.whiteboard.badId(path));
  if (!isWbElementType(input.type)) throw bad((m) => m.server.whiteboard.badType(path));
  if (!isWbColor(input.color)) throw bad((m) => m.server.whiteboard.badColor(path));
  const type = input.type;

  const x = finite(input.x, `${path}.x`, -WB_LIMITS.coordMax, WB_LIMITS.coordMax);
  const y = finite(input.y, `${path}.y`, -WB_LIMITS.coordMax, WB_LIMITS.coordMax);
  const strokeWidth = finite(input.strokeWidth, `${path}.strokeWidth`, WB_LIMITS.strokeMin, WB_LIMITS.strokeMax);
  const fontSize = finite(input.fontSize, `${path}.fontSize`, WB_LIMITS.fontMin, WB_LIMITS.fontMax);
  const z = finite(input.z, `${path}.z`, -WB_LIMITS.zMax, WB_LIMITS.zMax);

  let text = '';
  if (isTextType(type)) {
    if (input.text !== undefined && typeof input.text !== 'string') throw bad((m) => m.server.whiteboard.textNotString(path));
    text = typeof input.text === 'string' ? input.text.replace(/\r\n?/g, '\n') : '';
    if (text.length > WB_LIMITS.textMax) throw bad((m) => m.server.whiteboard.textTooLong(path, WB_LIMITS.textMax));
  }

  const base = { id: input.id, type, color: input.color, text, strokeWidth, fontSize, z };

  if (isPointType(type)) {
    const points = input.points;
    if (!Array.isArray(points)) throw bad((m) => m.server.whiteboard.pointsNotArray(path));
    if (points.length % 2 !== 0) throw bad((m) => m.server.whiteboard.pointsNotPairs(path));
    const count = points.length / 2;
    if (type === 'path' ? count < 1 || count > WB_LIMITS.pathPointsMax : count !== 2) {
      throw bad(
        type === 'path'
          ? (m) => m.server.whiteboard.pathPoints(path, WB_LIMITS.pathPointsMax)
          : (m) => m.server.whiteboard.linePoints(path)
      );
    }
    points.forEach((p, i) => finite(p, `${path}.points[${i}]`, -WB_LIMITS.sizeMax, WB_LIMITS.sizeMax));
    const shape = normalizePoints(x, y, points as number[]);
    // Shifting the origin to the points' corner may push it past the bound by at most sizeMax
    finite(shape.x, `${path}.x`, -WB_LIMITS.coordMax - WB_LIMITS.sizeMax, WB_LIMITS.coordMax + WB_LIMITS.sizeMax);
    finite(shape.y, `${path}.y`, -WB_LIMITS.coordMax - WB_LIMITS.sizeMax, WB_LIMITS.coordMax + WB_LIMITS.sizeMax);
    return { ...base, ...shape };
  }

  const w = finite(input.w, `${path}.w`, 0, WB_LIMITS.sizeMax);
  const h = finite(input.h, `${path}.h`, 0, WB_LIMITS.sizeMax);
  return { ...base, x: roundCoord(x), y: roundCoord(y), w: roundCoord(w), h: roundCoord(h), points: [] };
}

/** The body of POST …/ops: at most opsPerBatchMax ops, each id once, every element valid */
export function checkOps(body: unknown): WhiteboardOpsRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad((m) => m.server.whiteboard.badOpsBody);
  const { upserts = [], deletes = [] } = body as { upserts?: unknown; deletes?: unknown };
  if (!Array.isArray(upserts)) throw bad((m) => m.server.whiteboard.upsertsNotArray);
  if (!Array.isArray(deletes)) throw bad((m) => m.server.whiteboard.deletesNotArray);
  const total = upserts.length + deletes.length;
  if (total === 0) throw bad((m) => m.server.whiteboard.nothingToApply);
  if (total > WB_LIMITS.opsPerBatchMax) throw bad((m) => m.server.whiteboard.tooManyOps(WB_LIMITS.opsPerBatchMax));

  const elements = upserts.map((raw, i) => checkElement(raw, `upserts[${i}]`));
  deletes.forEach((id, i) => {
    if (!isWbElementId(id)) throw bad((m) => m.server.whiteboard.badDeleteId(i));
  });
  // One op per element per batch, so "which write wins" never depends on the order inside a batch
  const seen = new Set<string>();
  for (const id of [...elements.map((e) => e.id), ...(deletes as string[])]) {
    if (seen.has(id)) throw bad((m) => m.server.whiteboard.duplicateElement(id));
    seen.add(id);
  }
  return { upserts: elements, deletes: deletes as string[] };
}

/** ?since= — absent = a full load; otherwise a whole number ≥ 0 */
export function checkSince(value: string | null): number | null {
  if (value === null || value === '') return null;
  if (!/^\d{1,15}$/.test(value)) throw bad((m) => m.server.whiteboard.badSince);
  return Number(value);
}

// ---------------------------------------------------------------------------------------------------------
// Reading

type ElementRow = Pick<
  IWhiteboardElement,
  | 'elementId'
  | 'type'
  | 'x'
  | 'y'
  | 'w'
  | 'h'
  | 'points'
  | 'text'
  | 'color'
  | 'strokeWidth'
  | 'fontSize'
  | 'z'
  | 'version'
  | 'seq'
  | 'createdBy'
  | 'updatedBy'
  | 'createdAt'
  | 'updatedAt'
  | 'deletedAt'
>;

export const toElementView = (row: ElementRow): WbElement => ({
  id: row.elementId,
  type: row.type,
  x: row.x,
  y: row.y,
  w: row.w,
  h: row.h,
  points: row.points ?? [],
  text: row.text ?? '',
  color: row.color,
  strokeWidth: row.strokeWidth,
  fontSize: row.fontSize,
  z: row.z,
  version: row.version,
  seq: row.seq,
  createdBy: row.createdBy,
  updatedBy: row.updatedBy,
  createdAt: toIso(row.createdAt),
  updatedAt: toIso(row.updatedAt),
  deletedAt: toIso(row.deletedAt),
});

/**
 * The cursor a reader may move to: the board's seq, unless a batch with a lower-or-equal number is still
 * writing — then just below the oldest such batch (its elements may not all be visible yet). Batches that
 * crashed without releasing their number are ignored after PENDING_STALE_MS.
 */
export function safeCursor(seq: number, pending: readonly PendingBatch[] | undefined, now: number = Date.now()) {
  const live = (pending ?? []).filter((p) => now - new Date(p.at).getTime() < PENDING_STALE_MS);
  if (!live.length) return seq;
  return Math.min(seq, Math.min(...live.map((p) => p.seq)) - 1);
}

/**
 * GET: the board's info + a full load (since = null, or a cursor this board never reached — e.g. a board
 * deleted and made again) or the elements changed after `since`, tombstones included.
 * The board row is read BEFORE the elements: everything a finished batch wrote is then visible to the
 * element query, and the cursor never passes a batch still writing.
 */
export async function readBoard(
  userId: string,
  teamId: string,
  since: number | null,
  m: Messages = MESSAGES.en
): Promise<WhiteboardSyncResponse> {
  const { access, canEdit } = await getBoardAccess(userId, teamId);
  const board = await Whiteboard.findById(teamId).select('seq pending').lean();
  const seq = board?.seq ?? 0;
  const cursor = safeCursor(seq, board?.pending);
  const full = since === null || since > seq;

  const rows = await WhiteboardElement.find(
    full ? { boardId: teamId, deletedAt: null } : { boardId: teamId, seq: { $gt: since } }
  )
    .sort({ seq: 1 })
    .lean();

  return {
    board: {
      teamId,
      teamName: await getTeamName(teamId, access.customName, m),
      seq: cursor,
      canEdit,
      role: access.role,
    },
    elements: rows.map(toElementView),
    full,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Writing

// The native collections, typed with string ids (the untyped ones expect ObjectId filters)
type BoardDoc = { _id: string; seq: number; pending: PendingBatch[]; createdAt: Date; updatedAt: Date };
const boards = () => Whiteboard.collection as unknown as mongo.Collection<BoardDoc>;
type ElementDoc = Omit<WbElementData, 'id'> & {
  _id: string;
  boardId: string;
  elementId: string;
  version: number;
  seq: number;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};
const elementRows = () => WhiteboardElement.collection as unknown as mongo.Collection<ElementDoc>;

/** Take the board's next number (creating the board on its first write) and list it as pending */
async function reserveSeq(teamId: string): Promise<number> {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - PENDING_STALE_MS);
  // A pipeline update: the second stage sees the seq the first one just set, so the number and its pending
  // entry are written in one atomic step (two concurrent batches can never get the same number).
  const board = await boards().findOneAndUpdate(
    { _id: teamId },
    [
      {
        $set: {
          seq: { $add: [{ $ifNull: ['$seq', 0] }, 1] },
          createdAt: { $ifNull: ['$createdAt', now] },
          updatedAt: now,
        },
      },
      {
        $set: {
          pending: {
            $concatArrays: [
              { $filter: { input: { $ifNull: ['$pending', []] }, cond: { $gt: ['$$this.at', staleBefore] } } },
              [{ seq: '$seq', at: now }],
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: 'after', projection: { seq: 1 } }
  );
  if (!board || typeof board.seq !== 'number') throw httpError((m) => m.server.whiteboard.sequenceFailed, 500);
  return board.seq;
}

const releaseSeq = (teamId: string, seq: number) =>
  boards().updateOne({ _id: teamId }, { $pull: { pending: { seq } } });

/**
 * The ops of a failed bulk write worth retrying: those that lost on the unique key (two batches inserting one
 * new id at once). Empty when anything else failed — that's a real error.
 */
function duplicateKeyIndexes(error: unknown): number[] {
  const raw = (error as { writeErrors?: unknown } | null)?.writeErrors;
  const list = (Array.isArray(raw) ? raw : raw ? [raw] : []) as { code?: unknown; index?: unknown }[];
  if (!list.length || list.some((e) => e.code !== 11000)) return [];
  return list.map((e) => e.index).filter((i): i is number => typeof i === 'number');
}

/**
 * POST: apply a batch — upserts (whole elements, last write wins per element; an upsert brings a deleted
 * element back) and deletes (soft; deleting a missing / deleted element is a no-op). Read-only members: 403.
 * The board's live elements are capped: a batch that would push the count past liveElementsMax is refused
 * (400) — one that doesn't grow it (moves, edits, deletes) always passes, even on a full board.
 */
export async function applyOps(userId: string, teamId: string, ops: WhiteboardOpsRequest): Promise<WhiteboardOpsResponse> {
  const { canEdit } = await getBoardAccess(userId, teamId);
  if (!canEdit) throw httpError((m) => m.server.whiteboard.editDenied, 403);
  await ensureIndexes();

  const ids = [...ops.upserts.map((e) => e.id), ...ops.deletes];
  const [liveCount, liveRows] = await Promise.all([
    WhiteboardElement.countDocuments({ boardId: teamId, deletedAt: null }),
    WhiteboardElement.find({ boardId: teamId, elementId: { $in: ids }, deletedAt: null }).select('elementId').lean(),
  ]);
  const live = new Set(liveRows.map((r) => r.elementId));
  const growth = ops.upserts.filter((e) => !live.has(e.id)).length - ops.deletes.filter((id) => live.has(id)).length;
  if (growth > 0 && liveCount + growth > WB_LIMITS.liveElementsMax) {
    throw bad((m) => m.server.whiteboard.full(WB_LIMITS.liveElementsMax));
  }

  const seq = await reserveSeq(teamId);
  try {
    const now = new Date();
    const writes = [
      ...ops.upserts.map(({ id, ...data }) => ({
        updateOne: {
          filter: { boardId: teamId, elementId: id },
          update: {
            $set: { ...data, seq, updatedBy: userId, updatedAt: now, deletedAt: null },
            $inc: { version: 1 },
            $setOnInsert: { _id: uuidv4(), createdBy: userId, createdAt: now },
          },
          upsert: true,
        },
      })),
      ...ops.deletes.map((id) => ({
        updateOne: {
          filter: { boardId: teamId, elementId: id, deletedAt: null },
          update: { $set: { deletedAt: now, seq, updatedBy: userId, updatedAt: now }, $inc: { version: 1 } },
        },
      })),
    ];
    try {
      await elementRows().bulkWrite(writes, { ordered: false });
    } catch (error) {
      // Two batches inserted the same new element at the same moment: one insert lost on the unique index.
      // The row exists now, so the same upsert again is a plain update (last write wins, as for any write).
      const retry = duplicateKeyIndexes(error);
      if (!retry.length) throw error;
      await elementRows().bulkWrite(
        retry.map((i) => writes[i]),
        { ordered: false }
      );
    }
    return { seq, upserted: ops.upserts.length, deleted: ops.deletes.length };
  } finally {
    await releaseSeq(teamId, seq);
  }
}
