import { ApiError, apiFetch, uiMessages, type ApiFetchInit } from '@/services/http';
import { errorMessage } from '@/utils/error';
import type {
  WbBoardInfo,
  WbElement,
  WhiteboardOpsRequest,
  WhiteboardOpsResponse,
  WhiteboardSyncResponse,
} from '@/types/whiteboard';
import { elementData } from './palette';

// The whiteboard's sync loop (CLAUDE.md Stage 3, wave 4) — no socket:
// - poll GET ?since=<cursor> every POLL_MS while the page is visible (hidden = no requests; asks at once when
//   visible again), one request at a time;
// - local changes are applied at once (optimistic) and flushed in batches, debounced, and right away when the
//   page is hidden / left / loses focus; a failed flush (offline, 5xx) keeps the changes and retries with
//   backoff; a refused one (400 / 403 / 413) drops them and reloads the board;
// - a remote update never overwrites an element the user is changing: one with unsent changes (ours will be
//   written after it, so ours wins on the server too), one being dragged / typed in right now, or one whose
//   write is on its way (held back, then applied only if the server stamped it after our write).
// Plain TS (no React) so the rules can be tested; useWhiteboardSync wires it to a component.

export const POLL_MS = 1500;
export const DEBOUNCE_MS = 300;
const MAX_BACKOFF_MS = 15_000;
/** A batch's JSON size budget — well under the server's 4 MB cap; keepalive requests (page hide) max 64 KB */
const BATCH_BYTES = 512 * 1024;
const KEEPALIVE_BYTES = 60 * 1024;
const MAX_OPS = 200;

export type LoadPhase = 'loading' | 'ready' | 'error' | 'gone';
export type SaveState = 'saved' | 'saving' | 'offline' | 'error';

export interface SyncSnapshot {
  phase: LoadPhase;
  loadError: string | null;
  /** Live elements (deleted ones are removed) */
  elements: ReadonlyMap<string, WbElement>;
  board: WbBoardInfo | null;
  save: SaveState;
  saveError: string | null;
  /** The last poll failed to reach the server */
  offline: boolean;
}

export interface LocalChange {
  id: string;
  /** null = delete */
  next: WbElement | null;
}

export type Fetcher = <T>(path: string, init?: ApiFetchInit, fallbackMessage?: string) => Promise<T>;

export interface SyncOptions {
  pollMs?: number;
  debounceMs?: number;
  fetcher?: Fetcher;
}

/** The engine's own messages in the page's language (the server's sentence wins when there is one) */
const texts = () => uiMessages().whiteboard.sync;
const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : 0);
const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';
/** Worth sending again later: no connection, a timeout, rate limiting or a server failure */
const isTransient = (status: number) => status === 0 || status === 408 || status === 429 || status >= 500;

export class WhiteboardSync {
  private readonly teamId: string;
  private readonly pollMs: number;
  private readonly debounceMs: number;
  private readonly fetcher: Fetcher;

  private snapshot: SyncSnapshot = {
    phase: 'loading',
    loadError: null,
    elements: new Map(),
    board: null,
    save: 'saved',
    saveError: null,
    offline: false,
  };
  private readonly listeners = new Set<() => void>();

  /** Poll from here: every change up to it has been received */
  private cursor = 0;
  private loaded = false;
  /** Bumped by a reload: an answer to an older request is dropped */
  private generation = 0;
  /** Per element: the newest server seq known to be reflected locally (or superseded by our own write) */
  private readonly knownSeq = new Map<string, number>();
  /** Changed locally, not sent yet */
  private readonly dirty = new Set<string>();
  /** In the batch on its way to the server */
  private readonly inflight = new Set<string>();
  /** Being changed right now (dragged, resized, typed in) */
  private active = new Set<string>();
  /** Remote updates held back while the element is active / in flight */
  private readonly deferred = new Map<string, WbElement>();

  private running = false;
  private visible = true;
  private polling = false;
  private flushing = false;
  private pollFailures = 0;
  private retryDelay = 0;
  private pollTimer: number | null = null;
  private flushTimer: number | null = null;
  private pollAbort: AbortController | null = null;

  constructor(teamId: string, options: SyncOptions = {}) {
    this.teamId = teamId;
    this.pollMs = options.pollMs ?? POLL_MS;
    this.debounceMs = options.debounceMs ?? DEBOUNCE_MS;
    this.fetcher = options.fetcher ?? apiFetch;
  }

  // ------------------------------------------------------------------------------------------- store API

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  private update(patch: Partial<SyncSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** Something unsaved: changes not sent yet or on their way */
  hasUnsaved = () => this.dirty.size > 0 || this.inflight.size > 0;

  // ------------------------------------------------------------------------------------------- lifecycle

  start = () => {
    if (this.running) return;
    this.running = true;
    this.visible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
    if (this.visible) void this.poll();
    if (this.dirty.size) this.scheduleFlush(0);
  };

  /** Stop polling (unmount). Unsent changes get one last keepalive flush. */
  stop = () => {
    if (!this.running) return;
    if (this.dirty.size) void this.flush(true);
    this.running = false;
    this.clearPollTimer();
    this.clearFlushTimer();
    // A new generation: the aborted poll's late finally must not touch the state of a restarted loop
    // (React's StrictMode runs effects mount → unmount → mount)
    this.generation++;
    this.polling = false;
    this.pollAbort?.abort();
    this.pollAbort = null;
  };

  /** Page shown / hidden: hidden = no polling and send what's pending now; shown = ask at once */
  setVisible = (visible: boolean) => {
    if (visible === this.visible) return;
    this.visible = visible;
    if (!this.running) return;
    if (visible) {
      void this.poll();
    } else {
      this.clearPollTimer();
      this.flushNow();
    }
  };

  /** Send pending changes now (focus left the page, the user clicked Retry…). keepalive: the page is going away. */
  flushNow = (keepalive = false) => {
    this.clearFlushTimer();
    if (keepalive) this.retryDelay = 0;
    void this.flush(keepalive);
  };

  /** The Retry button / back online: reload after a failed first load, otherwise send + ask now */
  retry = () => {
    if (!this.running) return;
    if (this.snapshot.phase === 'error') {
      this.update({ phase: 'loading', loadError: null });
      this.reload();
      return;
    }
    if (this.snapshot.phase === 'gone') return;
    this.retryDelay = 0;
    this.pollFailures = 0;
    this.flushNow();
    void this.poll();
  };

  // ------------------------------------------------------------------------------------------- local edits

  /** Apply local changes now (optimistic) and queue them for the server */
  commit = (changes: readonly LocalChange[]) => {
    if (!changes.length || this.snapshot.board?.canEdit === false) return;
    const elements = new Map(this.snapshot.elements);
    for (const { id, next } of changes) {
      if (next) elements.set(id, next);
      else elements.delete(id);
      this.dirty.add(id);
      // Our write will be stamped after anything we've been holding back for this element
      this.deferred.delete(id);
    }
    const offline = this.snapshot.save === 'offline';
    this.update({ elements, save: offline ? 'offline' : 'saving', saveError: offline ? this.snapshot.saveError : null });
    // Offline: the backoff timer already owns the next attempt — don't hammer the server on every edit
    if (!offline || this.flushTimer === null) this.scheduleFlush(this.debounceMs);
  };

  /** The elements being changed right now; remote updates to them wait until they're released */
  setActive = (ids: Iterable<string>) => {
    const next = new Set(ids);
    const released = [...this.active].filter((id) => !next.has(id));
    this.active = next;
    if (released.length && released.some((id) => this.deferred.has(id))) {
      const elements = new Map(this.snapshot.elements);
      released.forEach((id) => this.reconcile(id, elements));
      this.update({ elements });
    }
  };

  // ------------------------------------------------------------------------------------------- remote updates

  private applyRemote(el: WbElement, elements: Map<string, WbElement>) {
    this.knownSeq.set(el.id, el.seq);
    if (el.deletedAt) elements.delete(el.id);
    else elements.set(el.id, el);
  }

  /** One remote element through the rules above */
  private receive(el: WbElement, elements: Map<string, WbElement>) {
    if (el.seq <= (this.knownSeq.get(el.id) ?? 0)) return;
    if (this.dirty.has(el.id)) {
      // Our unsent write will be stamped after this one: ours wins, on the server too
      this.knownSeq.set(el.id, el.seq);
      return;
    }
    if (this.active.has(el.id) || this.inflight.has(el.id)) {
      const held = this.deferred.get(el.id);
      if (!held || held.seq < el.seq) this.deferred.set(el.id, el);
      return;
    }
    this.applyRemote(el, elements);
  }

  /** A held-back update, once its element is no longer protected */
  private reconcile(id: string, elements: Map<string, WbElement>) {
    const held = this.deferred.get(id);
    if (!held) return;
    if (this.dirty.has(id)) {
      this.deferred.delete(id);
      return;
    }
    if (this.active.has(id) || this.inflight.has(id)) return;
    this.deferred.delete(id);
    if (held.seq > (this.knownSeq.get(id) ?? 0)) this.applyRemote(held, elements);
  }

  private applyResponse(res: WhiteboardSyncResponse) {
    let elements: Map<string, WbElement>;
    if (res.full) {
      // Replace everything except what the user is changing (kept as it is locally)
      elements = new Map();
      this.knownSeq.clear();
      const protectedIds = new Set([...this.dirty, ...this.inflight, ...this.active]);
      for (const id of protectedIds) {
        const local = this.snapshot.elements.get(id);
        if (local) elements.set(id, local);
      }
      const seen = new Set<string>();
      for (const el of res.elements) {
        seen.add(el.id);
        this.receive(el, elements);
      }
      // Active (not dirty) elements the full load doesn't have were deleted remotely meanwhile
      for (const id of this.active) {
        const local = elements.get(id);
        if (local && !seen.has(id) && !this.dirty.has(id) && !this.inflight.has(id)) {
          this.deferred.set(id, { ...local, seq: res.board.seq, deletedAt: new Date(0).toISOString() });
        }
      }
      this.cursor = res.board.seq;
    } else {
      elements = new Map(this.snapshot.elements);
      for (const el of res.elements) this.receive(el, elements);
      this.cursor = Math.max(this.cursor, res.board.seq);
    }
    this.loaded = true;
    const lostEditing = !res.board.canEdit && this.snapshot.board?.canEdit !== false && this.hasUnsaved();
    this.update({ elements, board: res.board, phase: 'ready', loadError: null, offline: false });
    if (lostEditing) {
      // The team stopped letting this user edit while changes were pending: they'd be refused — drop them and
      // show the server's board
      this.dirty.clear();
      this.update({ save: 'error', saveError: texts().lostEditing });
      this.reload();
    }
  }

  // ------------------------------------------------------------------------------------------- polling

  private clearPollTimer() {
    if (this.pollTimer !== null) window.clearTimeout(this.pollTimer);
    this.pollTimer = null;
  }

  private schedulePoll(ms: number) {
    this.clearPollTimer();
    if (!this.running || !this.visible) return;
    this.pollTimer = window.setTimeout(() => {
      this.pollTimer = null;
      void this.poll();
    }, ms);
  }

  /** Next poll is a full load (after a refused write, or Retry after a failed first load) */
  private reload() {
    this.loaded = false;
    this.generation++;
    this.pollAbort?.abort();
    this.polling = false;
    void this.poll();
  }

  private async poll() {
    if (!this.running || !this.visible || this.polling || this.snapshot.phase === 'gone') return;
    this.clearPollTimer();
    this.polling = true;
    const generation = this.generation;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    this.pollAbort = controller;
    const base = `/api/whiteboards/${encodeURIComponent(this.teamId)}`;
    let next = this.pollMs;
    try {
      const res = await this.fetcher<WhiteboardSyncResponse>(
        this.loaded ? `${base}?since=${this.cursor}` : base,
        { cache: 'no-store', signal: controller?.signal },
        texts().loadFailed
      );
      if (generation !== this.generation || !this.running) return;
      this.pollFailures = 0;
      this.applyResponse(res);
    } catch (error) {
      if (isAbort(error) || generation !== this.generation || !this.running) return;
      const status = statusOf(error);
      if (status === 404) {
        this.update({ phase: 'gone', loadError: errorMessage(error, texts().notFound) });
        return;
      }
      // 401: the session-expiry flow (apiFetch) is taking the user to /login — nothing to retry
      if (status === 401) return;
      this.pollFailures++;
      next = Math.min(MAX_BACKOFF_MS, this.pollMs * 2 ** Math.min(this.pollFailures, 4));
      if (!this.loaded) {
        // The board can't be shown without its first load: say so, retry on Retry / back online
        this.update({ phase: 'error', loadError: errorMessage(error, texts().loadFailed) });
        return;
      }
      this.update({ offline: status === 0 || this.snapshot.offline });
    } finally {
      if (generation === this.generation) {
        this.polling = false;
        if (this.pollAbort === controller) this.pollAbort = null;
        if (this.running && this.snapshot.phase === 'ready') this.schedulePoll(next);
      }
    }
  }

  // ------------------------------------------------------------------------------------------- flushing

  private clearFlushTimer() {
    if (this.flushTimer !== null) window.clearTimeout(this.flushTimer);
    this.flushTimer = null;
  }

  private scheduleFlush(ms: number) {
    this.clearFlushTimer();
    if (!this.running) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush(false);
    }, ms);
  }

  /** The next batch: up to MAX_OPS changes within the byte budget (always at least one) */
  private takeBatch(budget: number) {
    const ids: string[] = [];
    const body: WhiteboardOpsRequest = { upserts: [], deletes: [] };
    let bytes = 32;
    for (const id of this.dirty) {
      const el = this.snapshot.elements.get(id);
      const op = el ? elementData(el) : null;
      const size = op ? JSON.stringify(op).length + 1 : id.length + 3;
      if (ids.length && (ids.length >= MAX_OPS || bytes + size > budget)) break;
      ids.push(id);
      bytes += size;
      if (op) body.upserts.push(op);
      else body.deletes.push(id);
    }
    return { ids, body };
  }

  private async flush(keepalive: boolean) {
    if ((!this.running && !keepalive) || this.flushing || !this.dirty.size || this.snapshot.phase === 'gone') return;
    if (this.snapshot.board?.canEdit === false) return;
    this.flushing = true;
    const { ids, body } = this.takeBatch(keepalive ? KEEPALIVE_BYTES : BATCH_BYTES);
    ids.forEach((id) => {
      this.dirty.delete(id);
      this.inflight.add(id);
    });
    if (this.snapshot.save !== 'offline') this.update({ save: 'saving' });
    let retryIn: number | null = null;
    try {
      const res = await this.fetcher<WhiteboardOpsResponse>(
        `/api/whiteboards/${encodeURIComponent(this.teamId)}/ops`,
        { method: 'POST', body, keepalive },
        texts().saveFailed
      );
      const elements = new Map(this.snapshot.elements);
      for (const id of ids) {
        this.inflight.delete(id);
        // The server holds our version at res.seq: its echo (and anything older) is already reflected
        this.knownSeq.set(id, Math.max(this.knownSeq.get(id) ?? 0, res.seq));
        this.reconcile(id, elements);
      }
      this.retryDelay = 0;
      this.update({ elements, save: this.hasUnsaved() ? 'saving' : 'saved', saveError: null });
    } catch (error) {
      ids.forEach((id) => this.inflight.delete(id));
      const status = statusOf(error);
      if (isTransient(status) || status === 401) {
        // Keep them: send the current content again later
        ids.forEach((id) => this.dirty.add(id));
        this.retryDelay = Math.min(MAX_BACKOFF_MS, this.retryDelay ? this.retryDelay * 2 : 1000);
        if (status !== 401) retryIn = this.retryDelay;
        this.update({ save: 'offline', saveError: errorMessage(error, texts().saveFailed) });
      } else if (status === 404) {
        this.update({ phase: 'gone', loadError: errorMessage(error, texts().notFound) });
      } else {
        // Refused (invalid, no permission, too big): sending them again won't help — reload the server's state
        const board = this.snapshot.board && status === 403 ? { ...this.snapshot.board, canEdit: false } : this.snapshot.board;
        if (status === 403) this.dirty.clear();
        this.update({ board, save: 'error', saveError: errorMessage(error, texts().someNotSaved) });
        if (this.running) this.reload();
      }
    } finally {
      this.flushing = false;
      if (retryIn !== null) this.scheduleFlush(retryIn);
      else if (this.dirty.size && this.snapshot.save !== 'offline') this.scheduleFlush(this.debounceMs);
    }
  }
}
