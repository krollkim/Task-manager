'use client';

import React, { useEffect, useRef, useState } from 'react';
import { WB_LIMITS, type WbElementData } from '@/types/whiteboard';
import type { Viewport } from './geometry';
import { useT } from '@/i18n/LocaleContext';
import { COLOR_STYLES, STICKY_INK } from './palette';

/**
 * A textarea laid exactly over the element being edited (same box, font and padding, scaled by the zoom).
 * Escape, Ctrl/⌘ Enter and clicking outside (blur) all commit — nothing typed is ever thrown away.
 * `onCommit` gets the text and the height the content needs, in world units (stickies and text boxes grow).
 * Mounted with key = the element id, so its draft starts from the element's text.
 */
export default function TextEditor({
  el,
  vp,
  onCommit,
}: {
  el: WbElementData;
  vp: Viewport;
  onCommit: (text: string, neededHeight: number) => void;
}) {
  const t = useT().whiteboard;
  const [value, setValue] = useState(el.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
  }, []);

  const commit = () => {
    if (done.current) return;
    done.current = true;
    const area = ref.current;
    onCommit(value, area ? area.scrollHeight / vp.scale : el.h);
  };

  const s = vp.scale;
  const isSticky = el.type === 'sticky';
  const isLabel = el.type === 'rect' || el.type === 'ellipse';
  const style: React.CSSProperties = {
    // Canvas coordinates: the board isn't mirrored in Hebrew, so the box sits where the element is
    left: vp.x + el.x * s, // i18n-ok — a canvas coordinate, not layout
    top: vp.y + el.y * s,
    width: Math.max(40, el.w * s),
    height: Math.max(el.fontSize * 1.6 * s, el.h * s),
    fontSize: el.fontSize * s,
    lineHeight: 1.35,
    padding: (isSticky ? 14 : isLabel ? 10 : 4) * s,
    color: isSticky ? STICKY_INK : isLabel ? 'rgb(238 241 247)' : COLOR_STYLES[el.color].stroke,
    background: isSticky ? COLOR_STYLES[el.color].sticky : isLabel ? 'rgba(21,27,40,0.85)' : 'transparent',
    borderRadius: (isSticky ? 8 : 6) * s,
    // The text's own direction (dir="auto" below): Hebrew starts on the right, English on the left
    textAlign: isLabel ? 'center' : 'start',
    fontWeight: el.type === 'text' ? 500 : 400,
  };

  return (
    <textarea
      ref={ref}
      value={value}
      maxLength={WB_LIMITS.textMax}
      dir="auto"
      aria-label={t.editorLabel(el.type)}
      spellCheck
      onChange={(event) => {
        setValue(event.target.value);
        // Text boxes grow with what's typed (stickies and shapes keep their size and scroll)
        if (el.type === 'text') {
          const area = event.target;
          area.style.height = 'auto';
          area.style.height = `${Math.max(area.scrollHeight, el.fontSize * 1.6 * s)}px`;
        }
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        // Typing must never reach the board's shortcuts
        event.stopPropagation();
        if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
          event.preventDefault();
          commit();
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
      className="absolute z-10 resize-none overflow-auto border-0 outline-none ring-2 ring-tone-blue/80 [font-family:var(--font-body)] [overflow-wrap:anywhere] [white-space:pre-wrap]"
      style={style}
    />
  );
}
