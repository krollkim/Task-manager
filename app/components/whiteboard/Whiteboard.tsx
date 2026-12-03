'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Skeleton, SkeletonBlock } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/ToastProvider';
import { useIsMac, useMediaQuery } from '@/hooks/useBrowser';
import { isTextType, roundCoord, type WbColor, type WbElement } from '@/types/whiteboard';
import { useWhiteboardSync } from './useWhiteboardSync';
import type { SyncSnapshot } from './syncEngine';
import ElementView from './ElementView';
import { PhoneHistory, StyleBar, SyncStatus, ToolRail, ZoomControls } from './BoardControls';
import OutlinePanel from './OutlinePanel';
import ShortcutsHelp from './ShortcutsHelp';
import TextEditor from './TextEditor';
import { WbIcon } from './WhiteboardIcons';
import * as G from './geometry';
import { DEFAULT_SIZE, DEFAULT_STROKE, TYPE_LABEL, boxElement, newElementId, pointElement } from './palette';
import {
  TOOLS,
  TOOL_TYPE,
  recordChange,
  redoChanges,
  toolByCode,
  undoChanges,
  type History,
  type HistoryChange,
  type Tool,
} from './tools';

// The team whiteboard (CLAUDE.md Stage 3, wave 4): an SVG canvas you pan and zoom, with stickies, text,
// shapes, lines / arrows and freehand drawing, kept in sync with the team by polling (syncEngine.ts).
// Interaction state lives in refs while a pointer is down (gestures) and in one `preview` state for what the
// gesture shows; the store only sees the result when the pointer comes up — a drag re-renders the dragged
// elements, nothing else (ElementView is memoized and elements are immutable).

export interface WhiteboardProps {
  teamId: string;
  /** tab: a tall panel inside the team page with a link to the full-screen route; fullscreen: fills its parent */
  variant?: 'tab' | 'fullscreen';
}

type Preview =
  | { kind: 'move'; dx: number; dy: number; ids: string[] }
  | { kind: 'resize'; el: WbElement }
  | { kind: 'marquee'; box: G.Box }
  | { kind: 'draft'; el: WbElement };

type Gesture =
  /** tapClears: a finger on the empty board — lifting it without moving is a tap, which clears the selection */
  | { kind: 'pan'; pointerId: number; start: G.Point; vp: G.Viewport; tapClears?: boolean }
  | { kind: 'move'; pointerId: number; start: G.Point; vp: G.Viewport; ids: string[]; moved: boolean; tapEdit: string | null; touch: boolean }
  | { kind: 'resize'; pointerId: number; handle: G.Handle; start: WbElement; vp: G.Viewport }
  | { kind: 'marquee'; pointerId: number; start: G.Point; vp: G.Viewport; base: string[] }
  | { kind: 'shape'; pointerId: number; tool: Tool; start: G.Point; startScreen: G.Point; vp: G.Viewport; id: string; moved: boolean }
  | { kind: 'pen'; pointerId: number; vp: G.Viewport; points: number[]; id: string }
  | { kind: 'pinch'; a: number; b: number; dist: number; mid: G.Point; vp: G.Viewport };

const HANDLE_CURSOR: Record<G.Handle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  start: 'grab',
  end: 'grab',
};

const STROKED = new Set(['rect', 'ellipse', 'line', 'arrow', 'path']);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** The one value every item shares, or null */
const common = <T,>(values: T[]): T | null => (values.length && values.every((v) => v === values[0]) ? values[0] : null);

export function Whiteboard({ teamId, variant = 'tab' }: WhiteboardProps) {
  const sync = useWhiteboardSync(teamId);
  const { snapshot } = sync;
  const frame =
    variant === 'tab'
      ? 'h-[min(760px,calc(100dvh-220px))] min-h-[480px]'
      : 'h-full min-h-[360px]';

  return (
    <section
      aria-label="Team whiteboard"
      className={`relative flex flex-col overflow-hidden rounded-tm-lg border border-line bg-surface/40 ${frame}`}
    >
      {snapshot.phase === 'ready' && snapshot.board ? (
        <BoardEditor teamId={teamId} variant={variant} sync={sync} />
      ) : (
        <BoardState teamId={teamId} variant={variant} snapshot={snapshot} onRetry={sync.retry} />
      )}
    </section>
  );
}

export default Whiteboard;

/** Loading / failed / not available */
function BoardState({
  teamId,
  variant,
  snapshot,
  onRetry,
}: {
  teamId: string;
  variant: 'tab' | 'fullscreen';
  snapshot: SyncSnapshot;
  onRetry: () => void;
}) {
  if (snapshot.phase === 'loading') {
    // The board's frame while it loads: the header buttons, the dotted canvas, the tool rail (left from 768px,
    // a bar at the bottom on phones) and the zoom pill, where the loaded board puts them
    return (
      <>
        <BoardTitle teamId={teamId} variant={variant} teamName={null} count={null}>
          <SkeletonBlock className="h-9 w-9 flex-none rounded-tm-sm" />
          <SkeletonBlock className="hidden h-9 w-9 flex-none rounded-tm-sm sm:block" />
          {variant === 'tab' && <SkeletonBlock className="h-9 w-9 flex-none rounded-tm-sm" />}
        </BoardTitle>
        <Skeleton
          label="Loading the whiteboard…"
          className="relative min-h-0 flex-1 overflow-hidden bg-canvas/60 [background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:24px_24px]"
        >
          <SkeletonBlock className="absolute left-3 top-3 hidden h-[min(502px,calc(100%-24px))] w-[54px] rounded-tm md:block" />
          <SkeletonBlock className="absolute bottom-3 left-3 right-3 mx-auto h-[52px] max-w-[360px] rounded-tm md:hidden" />
          <SkeletonBlock className="absolute bottom-[68px] right-3 h-[48px] w-[176px] rounded-tm md:bottom-3" />
        </Skeleton>
      </>
    );
  }
  return (
    <>
      <BoardTitle teamId={teamId} variant={variant} teamName={null} count={null} />
      <div className="grid flex-1 place-items-center px-6 text-center" role="alert">
        {snapshot.phase === 'error' && (
          <div className="flex max-w-sm flex-col items-center gap-3">
            <Icon name="alert" className="h-8 w-8 text-tone-rose" />
            <p className="font-display text-base font-bold text-ink">Couldn’t load the whiteboard</p>
            <p className="text-sm text-ink-muted">{snapshot.loadError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="focus-ring mt-1 h-10 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        )}
        {snapshot.phase === 'gone' && (
          <div className="flex max-w-sm flex-col items-center gap-3">
            <WbIcon name="board" className="h-8 w-8 text-ink-faint" />
            <p className="font-display text-base font-bold text-ink">This whiteboard isn’t available</p>
            <p className="text-sm text-ink-muted">You’re not a member of this team, or the team no longer exists.</p>
            <Link href="/spaces" className="focus-ring rounded-tm-sm px-2 py-1 text-sm font-semibold text-tone-blue hover:underline">
              Back to Spaces
            </Link>
          </div>
        )}
      </div>
    </>
  );
}

/** The left side of the board's header */
function BoardTitle({
  teamId,
  variant,
  teamName,
  count,
  children,
}: {
  teamId: string;
  variant: 'tab' | 'fullscreen';
  teamName: string | null;
  count: number | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[52px] flex-none items-center gap-2 border-b border-line px-3 py-2 md:px-4">
      {variant === 'fullscreen' ? (
        <>
          <Link
            href={`/spaces/${encodeURIComponent(teamId)}?tab=whiteboard`}
            aria-label={teamName ? `Back to ${teamName}` : 'Back to the team'}
            className="focus-ring touch-hit grid h-9 w-9 flex-none place-items-center rounded-tm-sm text-ink-muted hover:bg-white/[0.06] hover:text-ink"
          >
            <Icon name="chevron-left" className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-base font-bold leading-tight text-ink md:text-lg">Whiteboard</h1>
            {teamName && <p className="truncate text-xs text-ink-faint">{teamName}</p>}
          </div>
        </>
      ) : (
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-base font-bold leading-tight text-ink">Whiteboard</h2>
          {count !== null && <p className="text-xs text-ink-faint">{plural(count, 'item')}</p>}
        </div>
      )}
      {children}
    </div>
  );
}

const headerButton = (pressed = false) =>
  `focus-ring touch-hit grid h-9 w-9 flex-none place-items-center rounded-tm-sm text-[18px] transition-colors ${
    pressed ? 'bg-white/[0.1] text-ink' : 'text-ink-muted hover:bg-white/[0.06] hover:text-ink'
  }`;

function BoardEditor({
  teamId,
  variant,
  sync,
}: {
  teamId: string;
  variant: 'tab' | 'fullscreen';
  sync: ReturnType<typeof useWhiteboardSync>;
}) {
  const { snapshot, commit, setActive, retry } = sync;
  const elements = snapshot.elements;
  const board = snapshot.board!;
  const canEdit = board.canEdit;
  const toast = useToast();
  const modKey = useIsMac() ? '⌘' : 'Ctrl';
  const uid = useId().replace(/:/g, '');
  // Same breakpoint as Tailwind's md (the controls' layout switches there)
  const isPhone = useMediaQuery('(max-width: 767.98px)');
  /** Touch-first device: no double-click, no hover */
  const coarse = useMediaQuery('(pointer: coarse)');
  /** Canvas space under the floating controls — "fit" keeps the board out from under them */
  const insets: G.Insets = isPhone ? { top: 8, right: 0, bottom: 120, left: 0 } : { top: 8, right: 0, bottom: 56, left: 64 };

  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [vp, setVp] = useState<G.Viewport>({ x: 0, y: 0, scale: 1 });
  const [fitted, setFitted] = useState(false);
  const [tool, setToolState] = useState<Tool>('select');
  const [color, setColor] = useState<WbColor>('yellow');
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE);
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [editing, setEditing] = useState<{ id: string; draft: WbElement | null } | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const [announcement, setAnnouncement] = useState('');

  const gestureRef = useRef<Gesture | null>(null);
  const pointersRef = useRef(new Map<number, G.Point>());
  const rectRef = useRef<DOMRect | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastMoveRef = useRef<{ p: G.Point; shift: boolean } | null>(null);
  const spaceRef = useRef(false);
  const historyRef = useRef<History>({ undo: [], redo: [] });
  /** The last pointer's type — a double-tap makes the browser fire a dblclick (a MouseEvent, no pointerType) */
  const lastPointerTypeRef = useRef('mouse');

  // ------------------------------------------------------------------------------------------ derived

  const ordered = useMemo(() => [...elements.values()].sort(G.byPaintOrder), [elements]);
  const liveSelected = useMemo(() => selected.filter((id) => elements.has(id)), [selected, elements]);
  const selectedSet = useMemo(() => new Set(liveSelected), [liveSelected]);
  const selectedEls = useMemo(
    () => liveSelected.map((id) => elements.get(id)).filter((el): el is WbElement => !!el),
    [liveSelected, elements]
  );
  const maxZ = ordered.length ? ordered[ordered.length - 1].z : 0;
  const minZ = ordered.length ? ordered[0].z : 0;
  const editingEl = editing ? editing.draft ?? elements.get(editing.id) ?? null : null;

  // First view: everything on the board, fitted, once the canvas has a size (adjusted during render, not in
  // an effect — the first painted frame is already right)
  if (!fitted && size.w > 0 && size.h > 0) {
    setFitted(true);
    setVp(G.fitViewport(G.unionBounds(elements.values()), size, 32, insets));
  }

  // Save status changes are announced (politely) — "saving" isn't, it would chatter on every edit
  const saveKey = snapshot.save === 'offline' || snapshot.offline ? 'offline' : snapshot.save;
  const [lastSaveKey, setLastSaveKey] = useState(saveKey);
  if (saveKey !== lastSaveKey) {
    setLastSaveKey(saveKey);
    if (saveKey === 'offline') setAnnouncement('Offline. Your changes are kept and will be saved when the connection is back.');
    else if (saveKey === 'error') setAnnouncement(snapshot.saveError ?? 'Some changes could not be saved.');
    else if (saveKey === 'saved' && (lastSaveKey === 'offline' || lastSaveKey === 'error')) setAnnouncement('All changes saved.');
  }

  const announce = (message: string) =>
    // The same text twice in a row wouldn't be read again — vary it invisibly
    setAnnouncement((previous) => (previous === message ? `${message} ` : message));

  useEffect(() => {
    if (snapshot.save === 'error' && snapshot.saveError) toast.error(snapshot.saveError);
    // toast is stable per provider; only a new error should toast
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.save, snapshot.saveError]);

  // Canvas size (the observer reports the first size right after it starts observing)
  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Wheel zoom at the pointer — a native listener: React's onWheel is passive and can't stop the page from
  // scrolling. In the team page's tab a plain wheel scrolls the page (the board is only part of it); Ctrl +
  // wheel and trackpad pinches (which arrive as Ctrl + wheel) zoom. Full screen: every wheel zooms.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      if (variant === 'tab' && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const factor = Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.0015));
      setVp((prev) => G.zoomAt(prev, point, prev.scale * factor));
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [variant]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    []
  );

  // ------------------------------------------------------------------------------------------ changes

  const syncHistoryCounts = () =>
    setHistoryCounts({ undo: historyRef.current.undo.length, redo: historyRef.current.redo.length });

  /** Apply changes made by this user: to the board (synced) and to the undo history */
  const apply = (changes: HistoryChange[], mergeKey?: string) => {
    if (!canEdit || !changes.length) return;
    commit(changes.map((c) => ({ id: c.id, next: c.after })));
    historyRef.current = recordChange(historyRef.current, changes, Date.now(), mergeKey);
    syncHistoryCounts();
  };

  const undo = () => {
    const entry = historyRef.current.undo[historyRef.current.undo.length - 1];
    if (!entry || !canEdit) return;
    historyRef.current = { undo: historyRef.current.undo.slice(0, -1), redo: [...historyRef.current.redo, entry] };
    commit(undoChanges(entry));
    setSelected(entry.changes.filter((c) => c.before).map((c) => c.id));
    syncHistoryCounts();
    announce('Undone');
  };

  const redo = () => {
    const entry = historyRef.current.redo[historyRef.current.redo.length - 1];
    if (!entry || !canEdit) return;
    historyRef.current = { undo: [...historyRef.current.undo, entry], redo: historyRef.current.redo.slice(0, -1) };
    commit(redoChanges(entry));
    setSelected(entry.changes.filter((c) => c.after).map((c) => c.id));
    syncHistoryCounts();
    announce('Redone');
  };

  const changeEach = (els: WbElement[], update: (el: WbElement) => WbElement | null): HistoryChange[] =>
    els.map((el) => ({ id: el.id, before: el, after: update(el) }));

  const deleteSelection = () => {
    if (!canEdit || !selectedEls.length) return;
    apply(changeEach(selectedEls, () => null));
    setSelected([]);
    announce(`Deleted ${plural(selectedEls.length, 'item')}`);
  };

  const duplicateSelection = () => {
    if (!canEdit || !selectedEls.length) return;
    const sorted = [...selectedEls].sort(G.byPaintOrder);
    const copies = sorted.map((el, i) => G.translate({ ...el, id: newElementId(), z: maxZ + 1 + i, version: 0, seq: 0 }, 24, 24));
    apply(copies.map((el) => ({ id: el.id, before: null, after: el })));
    setSelected(copies.map((el) => el.id));
    announce(`Duplicated ${plural(copies.length, 'item')}`);
  };

  const toFront = () => {
    if (!canEdit || !selectedEls.length) return;
    const sorted = [...selectedEls].sort(G.byPaintOrder);
    apply(sorted.map((el, i) => ({ id: el.id, before: el, after: { ...el, z: maxZ + 1 + i } })));
    announce('Brought to front');
  };

  const toBack = () => {
    if (!canEdit || !selectedEls.length) return;
    const sorted = [...selectedEls].sort(G.byPaintOrder);
    apply(sorted.map((el, i) => ({ id: el.id, before: el, after: { ...el, z: minZ - sorted.length + i } })));
    announce('Sent to back');
  };

  const nudge = (dx: number, dy: number) => {
    if (!canEdit || !selectedEls.length) return;
    apply(changeEach(selectedEls, (el) => G.translate(el, dx, dy)), `nudge:${liveSelected.join(',')}`);
  };

  const setStyleColor = (next: WbColor) => {
    setColor(next);
    const targets = selectedEls.filter((el) => el.color !== next);
    if (targets.length) apply(changeEach(targets, (el) => ({ ...el, color: next })));
  };

  const setStyleStroke = (next: number) => {
    setStrokeWidth(next);
    const targets = selectedEls.filter((el) => STROKED.has(el.type) && el.strokeWidth !== next);
    if (targets.length) apply(changeEach(targets, (el) => ({ ...el, strokeWidth: next })));
  };

  const setStyleFont = (next: number) => {
    const targets = selectedEls.filter((el) => isTextType(el.type) && el.fontSize !== next);
    if (targets.length) apply(changeEach(targets, (el) => ({ ...el, fontSize: next })));
  };

  const setTool = (next: Tool) => {
    setToolState(next);
    if (TOOLS.find((t) => t.tool === next)?.creates) setSelected([]);
  };

  // ------------------------------------------------------------------------------------------ viewport

  const centre = () => ({ x: size.w / 2, y: size.h / 2 });
  const zoomBy = (factor: number) => {
    const next = G.clampScale(vp.scale * factor);
    setVp(G.zoomAt(vp, centre(), next));
    announce(`Zoom ${Math.round(next * 100)}%`);
  };
  const zoomReset = () => {
    setVp(G.zoomAt(vp, centre(), 1));
    announce('Zoom 100%');
  };
  const fitAll = () => {
    const next = G.fitViewport(G.unionBounds(elements.values()), size, 32, insets);
    setVp(next);
    announce(`Showing everything, zoom ${Math.round(next.scale * 100)}%`);
  };

  // ------------------------------------------------------------------------------------------ text editing

  const focusCanvas = () => svgRef.current?.focus({ preventScroll: true });

  const openEditor = (el: WbElement, isDraft: boolean) => {
    if (!canEdit || !isTextType(el.type)) return;
    setEditing({ id: el.id, draft: isDraft ? el : null });
    setActive([el.id]);
    setSelected(isDraft ? [] : [el.id]);
    // Phones: text under 16px makes iOS zoom the whole page when the field gets focus — zoom the board instead
    if (window.matchMedia('(pointer: coarse)').matches && el.fontSize * vp.scale < 16) {
      const scale = G.clampScale(16 / el.fontSize);
      setVp(G.centreOn({ ...vp, scale }, G.boxCentre(G.elementBounds(el)), size));
    }
  };

  const finishEditing = (text: string, needed: number) => {
    const current = editing;
    setEditing(null);
    setActive([]);
    // Focus fell to <body> (the textarea is gone): back to the canvas, so shortcuts keep working
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) focusCanvas();
    });
    if (!current) return;
    const base = current.draft ?? elements.get(current.id);
    if (!base) return;
    const grownHeight = (el: WbElement) =>
      el.type === 'sticky'
        ? Math.max(el.h, needed)
        : el.type === 'text'
          ? Math.max(el.fontSize * 1.35 + 8, needed)
          : el.h;
    if (current.draft) {
      if (!text.trim()) return; // an empty new text box is just dropped
      const created = { ...base, text, h: roundCoord(grownHeight(base)) };
      apply([{ id: created.id, before: null, after: created }]);
      setSelected([created.id]);
      announce('Text added');
      return;
    }
    if (base.type === 'text' && !text.trim()) {
      apply([{ id: base.id, before: base, after: null }]);
      setSelected([]);
      announce('Empty text removed');
      return;
    }
    const h = roundCoord(grownHeight(base));
    if (text !== base.text || h !== base.h) apply([{ id: base.id, before: base, after: { ...base, text, h } }]);
  };

  // ------------------------------------------------------------------------------------------ creating

  /** A new element of the tool's type: from the dragged box / line when there is one, else the default size
   *  centred on the click */
  const createFrom = (g: Extract<Gesture, { kind: 'shape' }>, end: G.Point, shift: boolean): WbElement | null => {
    const type = TOOL_TYPE[g.tool];
    if (!type) return null;
    const options = { color, strokeWidth, z: maxZ + 1, id: g.id };
    if (type === 'line' || type === 'arrow') {
      if (!g.moved) {
        const half = DEFAULT_SIZE[type].w / 2;
        return pointElement(type, [g.start.x - half, g.start.y, g.start.x + half, g.start.y], options);
      }
      const p = shift ? snapAngle(g.start, end) : end;
      return pointElement(type, [g.start.x, g.start.y, p.x, p.y], options);
    }
    if (g.moved && (type === 'rect' || type === 'ellipse')) {
      let box = G.normalizeBox(g.start, end);
      if (shift) {
        const side = Math.max(box.w, box.h);
        box = { x: end.x < g.start.x ? g.start.x - side : g.start.x, y: end.y < g.start.y ? g.start.y - side : g.start.y, w: side, h: side };
      }
      return boxElement(type, { ...box, w: Math.max(8, box.w), h: Math.max(8, box.h) }, options);
    }
    const { w, h } = DEFAULT_SIZE[type];
    // Text starts where you click (it grows to the right); everything else is centred on the click
    const at = type === 'text' ? { x: g.start.x, y: g.start.y - h / 2 } : { x: g.start.x - w / 2, y: g.start.y - h / 2 };
    return boxElement(type, { ...at, w, h }, options);
  };

  // ------------------------------------------------------------------------------------------ pointer input

  const screenPoint = (event: { clientX: number; clientY: number }): G.Point => {
    const rect = rectRef.current ?? svgRef.current?.getBoundingClientRect();
    return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : { x: 0, y: 0 };
  };

  const cancelGesture = () => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (g && (g.kind === 'move' || g.kind === 'resize')) setActive([]);
    setPreview(null);
    setPanning(false);
  };

  const processFrame = () => {
    frameRef.current = null;
    const g = gestureRef.current;
    if (!g) return;
    if (g.kind === 'pinch') {
      const a = pointersRef.current.get(g.a);
      const b = pointersRef.current.get(g.b);
      if (!a || !b) return;
      const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoomed = G.zoomAt(g.vp, g.mid, g.vp.scale * (dist / g.dist));
      setVp({ ...zoomed, x: zoomed.x + mid.x - g.mid.x, y: zoomed.y + mid.y - g.mid.y });
      return;
    }
    const last = lastMoveRef.current;
    if (!last) return;
    const world = G.toWorld(g.vp, last.p);
    switch (g.kind) {
      case 'pan':
        setVp({ ...g.vp, x: g.vp.x + last.p.x - g.start.x, y: g.vp.y + last.p.y - g.start.y });
        return;
      case 'move': {
        const startScreen = G.toScreen(g.vp, g.start);
        if (!g.moved && Math.hypot(last.p.x - startScreen.x, last.p.y - startScreen.y) < (g.touch ? 8 : 3)) return;
        if (!g.moved) {
          g.moved = true;
          setActive(g.ids);
        }
        setPreview({ kind: 'move', dx: world.x - g.start.x, dy: world.y - g.start.y, ids: g.ids });
        return;
      }
      case 'resize': {
        const el =
          g.handle === 'start' || g.handle === 'end'
            ? G.moveEndpoint(g.start, g.handle, last.shift ? snapAngle(otherEnd(g.start, g.handle), world) : world)
            : G.applyBox(g.start, G.resizeBox(G.elementBounds(g.start), g.handle, world, last.shift || g.start.type === 'path'));
        setPreview({ kind: 'resize', el });
        return;
      }
      case 'marquee':
        setPreview({ kind: 'marquee', box: G.normalizeBox(g.start, world) });
        return;
      case 'shape': {
        if (!g.moved && Math.hypot(last.p.x - g.startScreen.x, last.p.y - g.startScreen.y) < 4) return;
        if (g.tool === 'sticky' || g.tool === 'text') return; // placed where you click, not dragged out
        g.moved = true;
        const el = createFrom(g, world, last.shift);
        if (el) setPreview({ kind: 'draft', el });
        return;
      }
      case 'pen':
        setPreview({ kind: 'draft', el: pointElement('path', g.points, { color, strokeWidth, z: maxZ + 1, id: g.id }) });
        return;
    }
  };

  const scheduleFrame = () => {
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(processFrame);
  };

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    // Touch / pen: cancelling pointerdown stops the compatibility mousedown the browser sends after a tap. That
    // mousedown would land wherever the finger was — after tap-to-edit zoomed the board, on the canvas — and
    // focus it, closing the editor that just opened. (Focus is managed here, so nothing else is lost.)
    if (event.pointerType !== 'mouse') event.preventDefault();
    if (document.activeElement !== svg) svg.focus({ preventScroll: true });
    rectRef.current = svg.getBoundingClientRect();
    const p = screenPoint(event);
    const world = G.toWorld(vp, p);
    const touch = event.pointerType === 'touch';
    lastPointerTypeRef.current = event.pointerType;
    pointersRef.current.set(event.pointerId, p);

    // A second finger: pinch-zoom + pan; whatever the first finger started is dropped
    if (touch && pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.entries()];
      cancelGesture();
      gestureRef.current = {
        kind: 'pinch',
        a: a[0],
        b: b[0],
        dist: Math.max(1, Math.hypot(b[1].x - a[1].x, b[1].y - a[1].y)),
        mid: { x: (a[1].x + b[1].x) / 2, y: (a[1].y + b[1].y) / 2 },
        vp,
      };
      svg.setPointerCapture(event.pointerId);
      return;
    }
    if (pointersRef.current.size > 2 || gestureRef.current) return;
    if (event.button !== 0 && event.button !== 1) return;
    svg.setPointerCapture(event.pointerId);
    lastMoveRef.current = { p, shift: event.shiftKey };
    const startPan = (tapClears = false) => {
      gestureRef.current = { kind: 'pan', pointerId: event.pointerId, start: p, vp, tapClears };
      setPanning(true);
    };

    if (event.button === 1 || tool === 'hand' || spaceRef.current) return startPan();

    if (tool === 'select' || !canEdit) {
      if (canEdit && selectedEls.length === 1) {
        const el = selectedEls[0];
        const handle = G.handleAt(el, world, (touch ? 16 : 8) / vp.scale);
        if (handle) {
          gestureRef.current = { kind: 'resize', pointerId: event.pointerId, handle, start: el, vp };
          setActive([el.id]);
          return;
        }
      }
      const hit = G.topmostAt(ordered, world, (touch ? 10 : 5) / vp.scale);
      if (hit) {
        const wasSelected = selectedSet.has(hit.id);
        let ids = liveSelected;
        if (event.shiftKey) {
          ids = wasSelected ? liveSelected.filter((id) => id !== hit.id) : [...liveSelected, hit.id];
          setSelected(ids);
          announce(`${plural(ids.length, 'item')} selected`);
          if (wasSelected) return;
        } else if (!wasSelected) {
          ids = [hit.id];
          setSelected(ids);
          announce(`${TYPE_LABEL[hit.type]} selected${hit.text ? `: ${hit.text.slice(0, 80)}` : ''}`);
        }
        if (!canEdit) return startPan(); // view only: select to read, drag to look around
        gestureRef.current = {
          kind: 'move',
          pointerId: event.pointerId,
          start: world,
          vp,
          ids,
          moved: false,
          // Touch has no double-click: tapping the selected note again edits it
          tapEdit: touch && wasSelected && liveSelected.length === 1 && isTextType(hit.type) ? hit.id : null,
          touch,
        };
        return;
      }
      // Empty canvas: a finger pans; a mouse draws a selection box
      if (touch) return startPan(true);
      const base = event.shiftKey ? liveSelected : [];
      if (!event.shiftKey && liveSelected.length) setSelected([]);
      gestureRef.current = { kind: 'marquee', pointerId: event.pointerId, start: world, vp, base };
      return;
    }

    if (tool === 'pen') {
      const points: number[] = [];
      G.appendSample(points, world, 0);
      const id = newElementId();
      gestureRef.current = { kind: 'pen', pointerId: event.pointerId, vp, points, id };
      setPreview({ kind: 'draft', el: pointElement('path', points, { color, strokeWidth, z: maxZ + 1, id }) });
      return;
    }
    gestureRef.current = { kind: 'shape', pointerId: event.pointerId, tool, start: world, startScreen: p, vp, id: newElementId(), moved: false };
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (pointersRef.current.has(event.pointerId)) pointersRef.current.set(event.pointerId, screenPoint(event));
    const g = gestureRef.current;
    if (!g) return;
    if (g.kind === 'pinch') return scheduleFrame();
    if (g.pointerId !== event.pointerId) return;
    if (g.kind === 'pen') {
      // Every sample the browser has (not one per frame) — fast strokes stay smooth
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length ? samples : [event.nativeEvent]) {
        G.appendSample(g.points, G.toWorld(g.vp, screenPoint(sample)), 1.5 / g.vp.scale);
      }
    }
    lastMoveRef.current = { p: screenPoint(event), shift: event.shiftKey };
    scheduleFrame();
  };

  const endPointer = (event: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(event.pointerId);
    const svg = svgRef.current;
    if (svg?.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    const g = gestureRef.current;
    if (!g) return;
    if (g.kind === 'pinch') {
      // The other finger lifting later starts nothing
      if (pointersRef.current.size === 0) gestureRef.current = null;
      return;
    }
    if (g.pointerId !== event.pointerId) return;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    gestureRef.current = null;
    const cancelled = event.type === 'pointercancel';
    const p = screenPoint(event);
    const world = G.toWorld(g.vp, p);
    const shift = event.shiftKey;
    rectRef.current = null;

    switch (g.kind) {
      case 'pan':
        setPanning(false);
        if (g.tapClears && !cancelled && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 8 && liveSelected.length) {
          setSelected([]);
          announce('Nothing selected');
        }
        break;
      case 'move': {
        if (g.moved && !cancelled) {
          const dx = world.x - g.start.x;
          const dy = world.y - g.start.y;
          const els = g.ids.map((id) => elements.get(id)).filter((el): el is WbElement => !!el);
          apply(changeEach(els, (el) => G.translate(el, dx, dy)));
          announce(`Moved ${plural(els.length, 'item')}`);
        } else if (!g.moved && g.tapEdit && !cancelled) {
          const el = elements.get(g.tapEdit);
          if (el) openEditor(el, false);
        }
        setActive([]);
        setPreview(null);
        break;
      }
      case 'resize': {
        const el =
          g.handle === 'start' || g.handle === 'end'
            ? G.moveEndpoint(g.start, g.handle, shift ? snapAngle(otherEnd(g.start, g.handle), world) : world)
            : G.applyBox(g.start, G.resizeBox(G.elementBounds(g.start), g.handle, world, shift || g.start.type === 'path'));
        if (!cancelled && preview?.kind === 'resize') {
          apply([{ id: el.id, before: g.start, after: el }]);
          announce(`Resized ${TYPE_LABEL[el.type].toLowerCase()}`);
        }
        setActive([]);
        setPreview(null);
        break;
      }
      case 'marquee': {
        const box = G.normalizeBox(g.start, world);
        if (!cancelled && box.w * g.vp.scale > 3 && box.h * g.vp.scale > 3) {
          const ids = Array.from(new Set([...g.base, ...G.marqueeSelect(ordered, box)]));
          setSelected(ids);
          announce(ids.length ? `${plural(ids.length, 'item')} selected` : 'Nothing selected');
        }
        setPreview(null);
        break;
      }
      case 'shape': {
        setPreview(null);
        if (cancelled) break;
        const el = createFrom(g, world, shift);
        if (!el) break;
        if (el.type === 'text') {
          openEditor(el, true); // committed when you finish typing (an empty one is dropped)
        } else {
          apply([{ id: el.id, before: null, after: el }]);
          if (el.type === 'sticky') openEditor(el, false);
          else setSelected([el.id]);
          announce(`${TYPE_LABEL[el.type]} added`);
        }
        setToolState('select');
        break;
      }
      case 'pen': {
        setPreview(null);
        if (cancelled || g.points.length < 2) break;
        const el = pointElement('path', g.points, { color, strokeWidth, z: maxZ + 1, id: g.id });
        apply([{ id: el.id, before: null, after: el }]);
        announce('Drawing added');
        break; // the pen stays on: drawings are usually several strokes
      }
    }
  };

  const onDoubleClick = (event: React.MouseEvent<SVGSVGElement>) => {
    // Touch edits by tapping a selected note (pointer up). The browser's dblclick for a double-tap would act a
    // second time — after tap-to-edit has already zoomed the board, so on whatever is now under the finger.
    if (!canEdit || tool !== 'select' || lastPointerTypeRef.current === 'touch') return;
    const world = G.toWorld(vp, screenPoint(event));
    const hit = G.topmostAt(ordered, world, 6 / vp.scale);
    if (hit) {
      if (isTextType(hit.type)) openEditor(hit, false);
      return;
    }
    // Double-click on empty board: a sticky right there
    const { w, h } = DEFAULT_SIZE.sticky;
    const el = boxElement('sticky', { x: world.x - w / 2, y: world.y - h / 2, w, h }, { color, strokeWidth, z: maxZ + 1 });
    apply([{ id: el.id, before: null, after: el }]);
    openEditor(el, false);
    announce('Sticky note added');
  };

  // ------------------------------------------------------------------------------------------ keyboard

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest('textarea, input, select, [contenteditable="true"]')) return;
    const onCanvas = target === svgRef.current;
    const mod = event.ctrlKey || event.metaKey;

    if (event.code === 'Space' && onCanvas) {
      // Held Space = pan (on a button, Space presses the button instead)
      event.preventDefault();
      if (!spaceRef.current) {
        spaceRef.current = true;
        setSpaceHeld(true);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (gestureRef.current) cancelGesture();
      else if (liveSelected.length) setSelected([]);
      else if (tool !== 'select') setToolState('select');
      else return;
      event.preventDefault();
      return;
    }
    if (mod && event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && event.code === 'KeyY') {
      event.preventDefault();
      redo();
      return;
    }
    if (mod && event.code === 'KeyD') {
      event.preventDefault();
      duplicateSelection();
      return;
    }
    if (mod && event.code === 'KeyA' && onCanvas) {
      event.preventDefault();
      setSelected(ordered.map((el) => el.id));
      announce(`${plural(ordered.length, 'item')} selected`);
      return;
    }
    if (mod || event.altKey) return;

    if ((event.key === 'Delete' || event.key === 'Backspace') && liveSelected.length) {
      event.preventDefault();
      deleteSelection();
      return;
    }
    if (event.key === '?') {
      event.preventDefault();
      setHelpOpen(true);
      return;
    }
    if (event.shiftKey && event.code === 'Digit1') return fitAll();
    if (event.shiftKey && event.code === 'Digit0') return zoomReset();
    if (event.code === 'Equal' || event.code === 'NumpadAdd') return zoomBy(G.ZOOM_STEP);
    if (event.code === 'Minus' || event.code === 'NumpadSubtract') return zoomBy(1 / G.ZOOM_STEP);
    if (event.code === 'BracketRight') return toFront();
    if (event.code === 'BracketLeft') return toBack();

    if (onCanvas && event.key.startsWith('Arrow') && liveSelected.length) {
      event.preventDefault();
      const step = event.shiftKey ? 1 : 10;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      nudge(dx, dy);
      return;
    }
    if (onCanvas && event.key === 'Enter' && selectedEls.length === 1) {
      event.preventDefault();
      openEditor(selectedEls[0], false);
      return;
    }
    if (!event.shiftKey) {
      const next = toolByCode(event.code);
      if (next && (canEdit || !next.creates)) {
        event.preventDefault();
        setTool(next.tool);
        announce(`${next.label} tool`);
      }
    }
  };

  const onKeyUp = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.code === 'Space' && spaceRef.current) {
      spaceRef.current = false;
      setSpaceHeld(false);
    }
  };

  // ------------------------------------------------------------------------------------------ render

  const s = vp.scale;
  const view = G.visibleWorld(vp, size);
  const margin = Math.max(view.w, view.h) * 0.25;
  const moveSet = preview?.kind === 'move' ? new Set(preview.ids) : null;
  const shownOf = (el: WbElement): WbElement => {
    if (moveSet?.has(el.id) && preview?.kind === 'move') return G.translate(el, preview.dx, preview.dy);
    if (preview?.kind === 'resize' && preview.el.id === el.id) return preview.el;
    return el;
  };
  const visible = ordered.filter((el) => selectedSet.has(el.id) || el.id === editing?.id || G.isVisible(el, view, margin));

  // Dot grid that thins out as you zoom out (a dot every 24, 48, 96… world units, never closer than 16px)
  let gridStep = 24;
  while (gridStep * s < 16) gridStep *= 2;
  const gridPx = gridStep * s;

  const currentTool = TOOLS.find((t) => t.tool === tool);
  const showStyleBar = canEdit && !editing && (selectedEls.length > 0 || !!currentTool?.creates);
  const styleColor = selectedEls.length ? common(selectedEls.map((el) => el.color)) : color;
  const strokedSelection = selectedEls.filter((el) => STROKED.has(el.type));
  const textSelection = selectedEls.filter((el) => isTextType(el.type));
  const showStroke = selectedEls.length ? strokedSelection.length > 0 : ['rect', 'ellipse', 'arrow', 'line', 'pen'].includes(tool);
  const cursor = panning
    ? 'cursor-grabbing'
    : spaceHeld || tool === 'hand'
      ? 'cursor-grab'
      : currentTool?.creates
        ? 'cursor-crosshair'
        : 'cursor-default';
  const single = selectedEls.length === 1 && canEdit && !editing && preview?.kind !== 'move' ? shownOf(selectedEls[0]) : null;
  const outlineId = `${uid}-outline`;
  const helpId = `${uid}-help`;
  const instructionsId = `${uid}-instructions`;

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown} onKeyUp={onKeyUp}>
      <BoardTitle teamId={teamId} variant={variant} teamName={board.teamName} count={elements.size}>
        <SyncStatus save={snapshot.save} offline={snapshot.offline} canEdit={canEdit} onRetry={retry} error={snapshot.saveError} />
        <button
          type="button"
          onClick={() => setOutlineOpen((open) => !open)}
          aria-expanded={outlineOpen}
          aria-controls={outlineId}
          aria-label="Outline — the board’s notes and text as a list"
          title="Outline"
          className={headerButton(outlineOpen)}
        >
          <WbIcon name="outline" />
        </button>
        <button
          type="button"
          onClick={() => setHelpOpen((open) => !open)}
          aria-expanded={helpOpen}
          aria-controls={helpId}
          aria-label="Keyboard shortcuts (?)"
          title="Keyboard shortcuts (?)"
          className={`${headerButton(helpOpen)} hidden sm:grid`}
        >
          <WbIcon name="keyboard" />
        </button>
        {variant === 'tab' && (
          <Link
            href={`/spaces/${encodeURIComponent(teamId)}/whiteboard`}
            aria-label="Open the whiteboard full screen"
            title="Full screen"
            className={headerButton()}
          >
            <WbIcon name="expand" />
          </Link>
        )}
      </BoardTitle>

      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden bg-canvas/60">
        <svg
          ref={svgRef}
          role="application"
          aria-roledescription="whiteboard"
          aria-label={`${board.teamName} whiteboard${canEdit ? '' : ' (view only)'}`}
          aria-describedby={instructionsId}
          tabIndex={0}
          className={`focus-ring absolute inset-0 h-full w-full touch-none select-none outline-none [-webkit-touch-callout:none] ${cursor}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onDoubleClick={onDoubleClick}
          onContextMenu={(event) => event.preventDefault()}
        >
          <defs>
            <pattern
              id={`${uid}-grid`}
              width={gridPx}
              height={gridPx}
              patternUnits="userSpaceOnUse"
              x={vp.x % gridPx}
              y={vp.y % gridPx}
            >
              <circle cx={1} cy={1} r={1} fill="rgba(255,255,255,0.09)" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${uid}-grid)`} />
          <g transform={`translate(${vp.x} ${vp.y}) scale(${s})`} aria-hidden="true">
            {visible.map((el) => (
              <ElementView key={el.id} el={shownOf(el)} editing={editingEl?.id === el.id} />
            ))}
            {preview?.kind === 'draft' && <ElementView el={preview.el} />}

            {/* Selection outlines (+ handles for a single selection) */}
            {selectedEls.map((el) => {
              if (el.id === editingEl?.id) return null; // the editor has its own ring
              const b = G.elementBounds(shownOf(el));
              const pad = 4 / s;
              return (
                <rect
                  key={`sel-${el.id}`}
                  x={b.x - pad}
                  y={b.y - pad}
                  width={b.w + pad * 2}
                  height={b.h + pad * 2}
                  fill="none"
                  stroke="rgb(105 163 249)"
                  strokeWidth={1.5 / s}
                  strokeDasharray={`${5 / s} ${4 / s}`}
                  pointerEvents="none"
                  className={canEdit ? 'cursor-move' : undefined}
                />
              );
            })}
            {single &&
              G.handlePositions(single).map((h) => {
                const isLine = h.handle === 'start' || h.handle === 'end';
                const r = (isLine ? 6 : 5) / s;
                return isLine ? (
                  <circle
                    key={h.handle}
                    cx={h.x}
                    cy={h.y}
                    r={r}
                    fill="#fff"
                    stroke="rgb(62 94 234)"
                    strokeWidth={2 / s}
                    style={{ cursor: HANDLE_CURSOR[h.handle] }}
                  />
                ) : (
                  <rect
                    key={h.handle}
                    x={h.x - r}
                    y={h.y - r}
                    width={r * 2}
                    height={r * 2}
                    rx={2 / s}
                    fill="#fff"
                    stroke="rgb(62 94 234)"
                    strokeWidth={2 / s}
                    style={{ cursor: HANDLE_CURSOR[h.handle] }}
                  />
                );
              })}
            {preview?.kind === 'marquee' && (
              <rect
                x={preview.box.x}
                y={preview.box.y}
                width={preview.box.w}
                height={preview.box.h}
                fill="rgba(105,163,249,0.1)"
                stroke="rgb(105 163 249)"
                strokeWidth={1 / s}
                strokeDasharray={`${4 / s} ${3 / s}`}
                pointerEvents="none"
              />
            )}
          </g>
        </svg>

        {editingEl && (
          <TextEditor key={editingEl.id} el={editingEl} vp={vp} onCommit={finishEditing} />
        )}

        {elements.size === 0 && !preview && !editing && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-6">
            <div className="max-w-xs text-center">
              <WbIcon name="board" className="mx-auto mb-3 h-10 w-10 text-ink-faint" />
              <p className="font-display text-base font-bold text-ink">This board is empty</p>
              <p className="mt-1 text-sm text-ink-muted">
                {canEdit ? (
                  `Pick a tool ${isPhone ? 'below' : 'on the left'} to add a sticky note, a shape or a drawing${
                    coarse ? '.' : ' — or double-click anywhere for a sticky.'
                  }`
                ) : (
                  'Nothing has been added yet. The team’s admins decide who can edit.'
                )}
              </p>
            </div>
          </div>
        )}

        <ToolRail
          tool={tool}
          onTool={(next) => {
            setTool(next);
            announce(`${TOOLS.find((t) => t.tool === next)?.label} tool`);
          }}
          canEdit={canEdit}
          canUndo={historyCounts.undo > 0}
          canRedo={historyCounts.redo > 0}
          onUndo={undo}
          onRedo={redo}
          modKey={modKey}
        />
        {canEdit && (
          <PhoneHistory
            canUndo={historyCounts.undo > 0}
            canRedo={historyCounts.redo > 0}
            onUndo={undo}
            onRedo={redo}
            modKey={modKey}
          />
        )}

        {showStyleBar && (
          <StyleBar
            color={styleColor}
            mixedColor={selectedEls.length > 0 && styleColor === null}
            onColor={setStyleColor}
            stroke={selectedEls.length ? common(strokedSelection.map((el) => el.strokeWidth)) : strokeWidth}
            onStroke={setStyleStroke}
            showStroke={showStroke}
            fontSize={common(textSelection.map((el) => el.fontSize))}
            onFontSize={setStyleFont}
            showFontSize={textSelection.length > 0}
            selectionCount={selectedEls.length}
            onFront={toFront}
            onBack={toBack}
            onDuplicate={duplicateSelection}
            onDelete={deleteSelection}
            modKey={modKey}
          />
        )}

        <ZoomControls
          scale={s}
          onZoomIn={() => zoomBy(G.ZOOM_STEP)}
          onZoomOut={() => zoomBy(1 / G.ZOOM_STEP)}
          onReset={zoomReset}
          onFit={fitAll}
        />

        {outlineOpen && (
          <OutlinePanel
            id={outlineId}
            elements={ordered}
            selectedIds={selectedSet}
            onPick={(el) => {
              setSelected([el.id]);
              const scale = Math.max(vp.scale, 0.6);
              setVp(G.centreOn({ ...vp, scale }, G.boxCentre(G.elementBounds(el)), size));
              announce(`${TYPE_LABEL[el.type]} selected${el.text ? `: ${el.text.slice(0, 80)}` : ''}`);
              // Narrow screens: the panel covers the board — close it to show the note
              if (size.w < 640) {
                setOutlineOpen(false);
                focusCanvas();
              }
            }}
            onClose={() => {
              setOutlineOpen(false);
              focusCanvas();
            }}
          />
        )}
        {helpOpen && <ShortcutsHelp id={helpId} modKey={modKey} onClose={() => setHelpOpen(false)} />}
      </div>

      <p id={instructionsId} className="sr-only">
        {canEdit
          ? 'Pick a tool with the toolbar or its letter key: V select, S sticky note, T text, R rectangle, O ellipse, A arrow, L line, P pen, H pan. Arrow keys move the selection, Enter edits its text, Delete removes it, Control Z undoes. The Outline button lists every note and text in reading order.'
          : 'View only. Drag to look around, use the zoom buttons, or open the Outline to read every note and text in order.'}
      </p>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

/** Snap the direction from `a` to `b` to the nearest 45° (Shift while drawing a line) */
function snapAngle(a: G.Point, b: G.Point): G.Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: a.x + length * Math.cos(angle), y: a.y + length * Math.sin(angle) };
}

/** The fixed end of a line while the other one is dragged */
function otherEnd(el: WbElement, handle: 'start' | 'end'): G.Point {
  return handle === 'start' ? { x: el.x + el.points[2], y: el.y + el.points[3] } : { x: el.x + el.points[0], y: el.y + el.points[1] };
}

