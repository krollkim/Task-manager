import { WB_LIMITS, isPointType, normalizePoints, roundCoord, type WbElement, type WbElementData } from '@/types/whiteboard';

// Pure whiteboard geometry (no React, no DOM): viewport math, hit-testing, marquee, resize, paths.
// World units = board coordinates; screen = CSS pixels inside the canvas. screen = world × scale + (x, y).

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 4;
export const ZOOM_STEP = 1.25;

export const clampScale = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export const toWorld = (vp: Viewport, p: Point): Point => ({ x: (p.x - vp.x) / vp.scale, y: (p.y - vp.y) / vp.scale });
export const toScreen = (vp: Viewport, p: Point): Point => ({ x: p.x * vp.scale + vp.x, y: p.y * vp.scale + vp.y });

/** Zoom to `nextScale` (clamped) keeping the world point under `screenPoint` where it is */
export function zoomAt(vp: Viewport, screenPoint: Point, nextScale: number): Viewport {
  const scale = clampScale(nextScale);
  const world = toWorld(vp, screenPoint);
  return { scale, x: screenPoint.x - world.x * scale, y: screenPoint.y - world.y * scale };
}

/** Put a world point at the centre of a canvas of `size` without changing the zoom */
export const centreOn = (vp: Viewport, world: Point, size: { w: number; h: number }): Viewport => ({
  scale: vp.scale,
  x: size.w / 2 - world.x * vp.scale,
  y: size.h / 2 - world.y * vp.scale,
});

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * The viewport that shows `bounds` whole, centred, with `padding` screen pixels around (never above 100%).
 * `insets` = screen space covered by floating controls (the tool rail…), left out of the area fitted into.
 */
export function fitViewport(bounds: Box | null, size: { w: number; h: number }, padding = 48, insets: Insets = NO_INSETS): Viewport {
  const areaW = Math.max(1, size.w - insets.left - insets.right);
  const areaH = Math.max(1, size.h - insets.top - insets.bottom);
  const cx = insets.left + areaW / 2;
  const cy = insets.top + areaH / 2;
  if (!bounds || size.w <= 0 || size.h <= 0) return { x: cx, y: cy, scale: 1 };
  const availW = Math.max(1, areaW - padding * 2);
  const availH = Math.max(1, areaH - padding * 2);
  const scale = clampScale(Math.min(1, availW / Math.max(bounds.w, 1), availH / Math.max(bounds.h, 1)));
  return {
    scale,
    x: cx - (bounds.x + bounds.w / 2) * scale,
    y: cy - (bounds.y + bounds.h / 2) * scale,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Boxes

export function normalizeBox(a: Point, b: Point): Box {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

export const boxContains = (outer: Box, inner: Box) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

export const boxesIntersect = (a: Box, b: Box) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

export const boxCentre = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** An element's box in world units (point types: the box of their points) */
export const elementBounds = (el: WbElementData): Box => ({ x: el.x, y: el.y, w: el.w, h: el.h });

export function unionBounds(elements: Iterable<WbElementData>): Box | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.w);
    maxY = Math.max(maxY, el.y + el.h);
  }
  return Number.isFinite(minX) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : null;
}

/** The ids of the elements lying wholly inside a marquee (a big background shape the marquee only crosses
 *  isn't grabbed) */
export function marqueeSelect(elements: Iterable<WbElementData>, marquee: Box): string[] {
  const ids: string[] = [];
  for (const el of elements) if (boxContains(marquee, elementBounds(el))) ids.push(el.id);
  return ids;
}

// ---------------------------------------------------------------------------------------------------------
// Hit-testing

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Does world point `p` touch the element? `tolerance` is in world units (a few screen pixels / scale) */
export function hitTest(el: WbElementData, p: Point, tolerance: number): boolean {
  if (isPointType(el.type)) {
    const reach = el.strokeWidth / 2 + tolerance;
    // Cheap reject on the padded box first
    if (p.x < el.x - reach || p.x > el.x + el.w + reach || p.y < el.y - reach || p.y > el.y + el.h + reach) return false;
    const pts = el.points;
    if (pts.length === 2) return Math.hypot(p.x - (el.x + pts[0]), p.y - (el.y + pts[1])) <= reach;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const a = { x: el.x + pts[i], y: el.y + pts[i + 1] };
      const b = { x: el.x + pts[i + 2], y: el.y + pts[i + 3] };
      if (distToSegment(p, a, b) <= reach) return true;
    }
    return false;
  }
  if (el.type === 'ellipse') {
    const rx = el.w / 2 + tolerance;
    const ry = el.h / 2 + tolerance;
    if (rx <= 0 || ry <= 0) return false;
    const nx = (p.x - (el.x + el.w / 2)) / rx;
    const ny = (p.y - (el.y + el.h / 2)) / ry;
    return nx * nx + ny * ny <= 1;
  }
  // sticky / text / rect: the whole box (shapes have a tinted fill, so their inside is "them")
  return p.x >= el.x - tolerance && p.x <= el.x + el.w + tolerance && p.y >= el.y - tolerance && p.y <= el.y + el.h + tolerance;
}

/** Paint order: z, then id — the same on every client */
export const byPaintOrder = (a: WbElementData, b: WbElementData) => a.z - b.z || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The topmost element under `p` (`ordered` = bottom → top) */
export function topmostAt<T extends WbElementData>(ordered: readonly T[], p: Point, tolerance: number): T | null {
  for (let i = ordered.length - 1; i >= 0; i--) if (hitTest(ordered[i], p, tolerance)) return ordered[i];
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Moving and resizing

export type BoxHandle = 'nw' | 'ne' | 'sw' | 'se';
export type LineHandle = 'start' | 'end';
export type Handle = BoxHandle | LineHandle;

export const BOX_HANDLES: readonly BoxHandle[] = ['nw', 'ne', 'sw', 'se'];

/** Where an element's resize handles sit (world units) */
export function handlePositions(el: WbElementData): { handle: Handle; x: number; y: number }[] {
  if (el.type === 'line' || el.type === 'arrow') {
    return [
      { handle: 'start', x: el.x + el.points[0], y: el.y + el.points[1] },
      { handle: 'end', x: el.x + el.points[2], y: el.y + el.points[3] },
    ];
  }
  return [
    { handle: 'nw', x: el.x, y: el.y },
    { handle: 'ne', x: el.x + el.w, y: el.y },
    { handle: 'sw', x: el.x, y: el.y + el.h },
    { handle: 'se', x: el.x + el.w, y: el.y + el.h },
  ];
}

/** The handle of `el` under world point `p` (`radius` in world units) */
export function handleAt(el: WbElementData, p: Point, radius: number): Handle | null {
  for (const h of handlePositions(el)) if (Math.abs(p.x - h.x) <= radius && Math.abs(p.y - h.y) <= radius) return h.handle;
  return null;
}

export function translate<T extends WbElementData>(el: T, dx: number, dy: number): T {
  const bound = WB_LIMITS.coordMax;
  return {
    ...el,
    x: roundCoord(Math.max(-bound, Math.min(bound, el.x + dx))),
    y: roundCoord(Math.max(-bound, Math.min(bound, el.y + dy))),
  };
}

/**
 * The box after dragging a corner handle to `p`: the opposite corner stays put, dragging past it flips, the
 * size never drops below `minSize`; keepAspect (Shift) keeps the start box's proportions.
 */
export function resizeBox(start: Box, handle: BoxHandle, p: Point, keepAspect = false, minSize = 8): Box {
  const anchor = {
    x: handle === 'nw' || handle === 'sw' ? start.x + start.w : start.x,
    y: handle === 'nw' || handle === 'ne' ? start.y + start.h : start.y,
  };
  let w = Math.max(minSize, Math.abs(p.x - anchor.x));
  let h = Math.max(minSize, Math.abs(p.y - anchor.y));
  if (keepAspect && start.w > 0 && start.h > 0) {
    const ratio = start.w / start.h;
    if (w / h > ratio) h = w / ratio;
    else w = h * ratio;
  }
  const x = p.x < anchor.x ? anchor.x - w : anchor.x;
  const y = p.y < anchor.y ? anchor.y - h : anchor.y;
  return { x, y, w, h };
}

/** The element fitted into a new box — a freehand path is scaled, everything else just takes the box */
export function applyBox<T extends WbElementData>(el: T, box: Box): T {
  const limit = WB_LIMITS.sizeMax;
  const w = Math.min(limit, box.w);
  const h = Math.min(limit, box.h);
  if (el.type === 'path') {
    const sx = el.w > 0 ? w / el.w : 1;
    const sy = el.h > 0 ? h / el.h : 1;
    const points = el.points.map((v, i) => (i % 2 === 0 ? v * sx : v * sy));
    return { ...el, ...normalizePoints(box.x, box.y, points) };
  }
  return { ...el, x: roundCoord(box.x), y: roundCoord(box.y), w: roundCoord(w), h: roundCoord(h) };
}

/** A line / arrow with one end dragged to world point `p` */
export function moveEndpoint<T extends WbElementData>(el: T, handle: LineHandle, p: Point): T {
  const abs = [el.x + el.points[0], el.y + el.points[1], el.x + el.points[2], el.y + el.points[3]];
  if (handle === 'start') {
    abs[0] = p.x;
    abs[1] = p.y;
  } else {
    abs[2] = p.x;
    abs[3] = p.y;
  }
  return { ...el, ...normalizePoints(0, 0, abs) };
}

/** Absolute world coordinates of a point element's points */
export function absolutePoints(el: WbElementData): number[] {
  return el.points.map((v, i) => v + (i % 2 === 0 ? el.x : el.y));
}

// ---------------------------------------------------------------------------------------------------------
// Drawing

/**
 * A smooth SVG path through relative points (quadratic curves through the midpoints). One point = a dot
 * (a zero-length line with round caps).
 */
export function pathData(points: readonly number[], ox = 0, oy = 0): string {
  const n = Math.floor(points.length / 2);
  if (n === 0) return '';
  const px = (i: number) => roundCoord(points[i * 2] + ox);
  const py = (i: number) => roundCoord(points[i * 2 + 1] + oy);
  if (n === 1) return `M${px(0)} ${py(0)}l0.01 0`;
  if (n === 2) return `M${px(0)} ${py(0)}L${px(1)} ${py(1)}`;
  let d = `M${px(0)} ${py(0)}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = roundCoord((points[i * 2] + points[i * 2 + 2]) / 2 + ox);
    const my = roundCoord((points[i * 2 + 1] + points[i * 2 + 3]) / 2 + oy);
    d += `Q${px(i)} ${py(i)} ${mx} ${my}`;
  }
  return `${d}L${px(n - 1)} ${py(n - 1)}`;
}

/** The arrowhead triangle at (x2, y2) for a shaft from (x1, y1), sized by the stroke width */
export function arrowHead(x1: number, y1: number, x2: number, y2: number, strokeWidth: number): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = 8 + strokeWidth * 2.5;
  const spread = Math.PI / 7;
  const a = { x: x2 - size * Math.cos(angle - spread), y: y2 - size * Math.sin(angle - spread) };
  const b = { x: x2 - size * Math.cos(angle + spread), y: y2 - size * Math.sin(angle + spread) };
  return `${roundCoord(x2)},${roundCoord(y2)} ${roundCoord(a.x)},${roundCoord(a.y)} ${roundCoord(b.x)},${roundCoord(b.y)}`;
}

/**
 * Add a pen sample to absolute `points` unless it's closer than `minDistance` to the last one (keeps paths
 * light). Returns false when the path already holds the server's maximum number of points.
 */
export function appendSample(points: number[], p: Point, minDistance: number): boolean {
  const n = points.length;
  if (n >= WB_LIMITS.pathPointsMax * 2) return false;
  if (n >= 2 && Math.hypot(p.x - points[n - 2], p.y - points[n - 1]) < minDistance) return true;
  points.push(roundCoord(p.x), roundCoord(p.y));
  return true;
}

/** True when the element is (at least partly) inside the visible world box — off-screen ones can be skipped */
export const isVisible = (el: WbElementData, view: Box, margin: number) =>
  boxesIntersect({ x: el.x - margin, y: el.y - margin, w: el.w + margin * 2, h: el.h + margin * 2 }, view);

/** The world box the canvas shows */
export const visibleWorld = (vp: Viewport, size: { w: number; h: number }): Box => ({
  x: -vp.x / vp.scale,
  y: -vp.y / vp.scale,
  w: size.w / vp.scale,
  h: size.h / vp.scale,
});

/** Reading order for the outline: top to bottom, then left to right (rows within ~40 world units) */
export function readingOrder<T extends WbElement>(elements: readonly T[]): T[] {
  return [...elements].sort((a, b) => (Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x));
}
