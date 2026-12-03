import { v4 as uuidv4 } from 'uuid';
import {
  WB_LIMITS,
  normalizePoints,
  roundCoord,
  type WbColor,
  type WbElement,
  type WbElementData,
  type WbElementType,
} from '@/types/whiteboard';

// Whiteboard look + element factory (pure, no React). Colors are palette keys on the wire; this file maps
// them to the app's tone tokens (app/globals.css) — strokes in the token color, stickies in a lighter tint of
// it with dark text (every sticky tint keeps ≥ 7:1 against #151b28).

export interface ColorStyle {
  label: string;
  /** Strokes, shape outlines and text on the dark canvas */
  stroke: string;
  /** Sticky note paper */
  sticky: string;
}

export const COLOR_STYLES: Record<WbColor, ColorStyle> = {
  yellow: { label: 'Yellow', stroke: 'rgb(247 206 30)', sticky: '#f7d75e' },
  pink: { label: 'Pink', stroke: 'rgb(236 72 153)', sticky: '#f49ac8' },
  blue: { label: 'Blue', stroke: 'rgb(105 163 249)', sticky: '#9cc3fb' },
  green: { label: 'Green', stroke: 'rgb(62 223 128)', sticky: '#8be8b0' },
  // The meeting purple (#a855f7), not tone-purple (#962aea): the darker one is ~2.6:1 on the canvas
  purple: { label: 'Purple', stroke: 'rgb(168 85 247)', sticky: '#c79af5' },
  lav: { label: 'Lavender', stroke: 'rgb(180 168 217)', sticky: '#d3caef' },
  ink: { label: 'White', stroke: 'rgb(238 241 247)', sticky: '#e9ecf2' },
};

/** Text on sticky paper */
export const STICKY_INK = '#151b28';

export const TEXT_SIZES = [
  { key: 'S', label: 'Small', value: 14 },
  { key: 'M', label: 'Medium', value: 18 },
  { key: 'L', label: 'Large', value: 28 },
  { key: 'XL', label: 'Extra large', value: 44 },
] as const;

export const STROKE_WIDTHS = [
  { key: 'thin', label: 'Thin', value: 2 },
  { key: 'medium', label: 'Medium', value: 4 },
  { key: 'bold', label: 'Bold', value: 8 },
] as const;

export const DEFAULT_STROKE = 4;

export const DEFAULT_SIZE: Record<WbElementType, { w: number; h: number; fontSize: number }> = {
  sticky: { w: 200, h: 200, fontSize: 18 },
  text: { w: 280, h: 44, fontSize: 28 },
  rect: { w: 200, h: 130, fontSize: 18 },
  ellipse: { w: 200, h: 130, fontSize: 18 },
  line: { w: 200, h: 0, fontSize: 18 },
  arrow: { w: 200, h: 0, fontSize: 18 },
  path: { w: 0, h: 0, fontSize: 18 },
};

export const TYPE_LABEL: Record<WbElementType, string> = {
  sticky: 'Sticky note',
  text: 'Text',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  arrow: 'Arrow',
  path: 'Drawing',
};

export const newElementId = () => uuidv4();

/** A local element before the server has seen it (meta fields are filled in by the server's echo) */
export function localElement(data: WbElementData): WbElement {
  return { ...data, version: 0, seq: 0, createdBy: '', updatedBy: '', createdAt: null, updatedAt: null, deletedAt: null };
}

/** The data part of an element — what goes over the wire */
export function elementData(el: WbElementData): WbElementData {
  return {
    id: el.id,
    type: el.type,
    x: el.x,
    y: el.y,
    w: el.w,
    h: el.h,
    points: el.points,
    text: el.text,
    color: el.color,
    strokeWidth: el.strokeWidth,
    fontSize: el.fontSize,
    z: el.z,
  };
}

const clampStroke = (value: number) => Math.min(WB_LIMITS.strokeMax, Math.max(WB_LIMITS.strokeMin, value));

interface NewElementOptions {
  color: WbColor;
  strokeWidth: number;
  z: number;
  id?: string;
}

/** A box element (sticky / text / rect / ellipse) with its top-left at (x, y) */
export function boxElement(
  type: WbElementType,
  box: { x: number; y: number; w: number; h: number },
  options: NewElementOptions
): WbElement {
  return localElement({
    id: options.id ?? newElementId(),
    type,
    x: roundCoord(box.x),
    y: roundCoord(box.y),
    w: roundCoord(Math.max(1, box.w)),
    h: roundCoord(Math.max(1, box.h)),
    points: [],
    text: '',
    color: options.color,
    strokeWidth: clampStroke(type === 'sticky' || type === 'text' ? 2 : options.strokeWidth),
    fontSize: DEFAULT_SIZE[type].fontSize,
    z: options.z,
  });
}

/** A point element (line / arrow / path) from absolute world points [x0, y0, x1, y1, …] */
export function pointElement(type: WbElementType, absolute: readonly number[], options: NewElementOptions): WbElement {
  const shape = normalizePoints(0, 0, absolute);
  return localElement({
    id: options.id ?? newElementId(),
    type,
    ...shape,
    text: '',
    color: options.color,
    strokeWidth: clampStroke(options.strokeWidth),
    fontSize: DEFAULT_SIZE[type].fontSize,
    z: options.z,
  });
}
