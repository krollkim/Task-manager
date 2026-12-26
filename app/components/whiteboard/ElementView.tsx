import React, { memo } from 'react';
import type { WbElementData } from '@/types/whiteboard';
import { arrowHead, pathData } from './geometry';
import { COLOR_STYLES, STICKY_INK } from './palette';

// One element in world units. memo + immutable elements = a pointer move re-renders only the elements it
// actually changes (the dragged ones), never the whole board.
// Text sits in a foreignObject so it wraps like HTML. Its div has no position / transform / opacity on
// purpose: WebKit draws foreignObject content with those in the wrong place inside a transformed <g>.
// The canvas isn't mirrored in Hebrew; text takes its own direction (dir="auto"), so a board looks the same
// whatever language the viewer's UI is in (Hebrew text starts on the right, English on the left).

const TEXT_BASE: React.CSSProperties = {
  width: '100%',
  height: '100%',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  lineHeight: 1.35,
  fontFamily: 'var(--font-body)',
};

const LABEL_INK = 'rgb(238 241 247)';

interface ElementViewProps {
  el: WbElementData;
  /** The text editor overlays this element: hide its own text */
  editing?: boolean;
}

function ElementViewImpl({ el, editing = false }: ElementViewProps) {
  const style = COLOR_STYLES[el.color] ?? COLOR_STYLES.ink;
  const text = editing ? '' : el.text;

  switch (el.type) {
    case 'sticky':
      return (
        <g data-wb-id={el.id}>
          {/* A flat offset shadow — a CSS / SVG blur filter on hundreds of notes costs every frame */}
          <rect x={el.x + 3} y={el.y + 5} width={el.w} height={el.h} rx={8} fill="rgba(0,0,0,0.35)" />
          <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={8} fill={style.sticky} />
          {text && (
            <foreignObject x={el.x} y={el.y} width={el.w} height={el.h}>
              <div dir="auto" style={{ ...TEXT_BASE, padding: 14, fontSize: el.fontSize, color: STICKY_INK, overflow: 'hidden' }}>
                {text}
              </div>
            </foreignObject>
          )}
        </g>
      );
    case 'text':
      return (
        <g data-wb-id={el.id}>
          {/* Invisible box so the text box can be grabbed between lines */}
          <rect x={el.x} y={el.y} width={el.w} height={el.h} fill="transparent" />
          <foreignObject x={el.x} y={el.y} width={el.w} height={Math.max(el.h, el.fontSize * 1.6)} overflow="visible">
            <div dir="auto" style={{ ...TEXT_BASE, padding: 4, fontSize: el.fontSize, color: style.stroke, fontWeight: 500 }}>
              {text || (editing ? '' : ' ')}
            </div>
          </foreignObject>
        </g>
      );
    case 'rect':
    case 'ellipse': {
      const shape =
        el.type === 'rect' ? (
          <rect x={el.x} y={el.y} width={el.w} height={el.h} rx={6} />
        ) : (
          <ellipse cx={el.x + el.w / 2} cy={el.y + el.h / 2} rx={el.w / 2} ry={el.h / 2} />
        );
      return (
        <g data-wb-id={el.id} stroke={style.stroke} strokeWidth={el.strokeWidth} fill={style.stroke} fillOpacity={0.12}>
          {shape}
          {text && (
            <foreignObject x={el.x} y={el.y} width={el.w} height={el.h}>
              <div
                dir="auto"
                style={{
                  ...TEXT_BASE,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: el.type === 'ellipse' ? '12% 16%' : 10,
                  fontSize: el.fontSize,
                  color: LABEL_INK,
                  overflow: 'hidden',
                }}
              >
                {text}
              </div>
            </foreignObject>
          )}
        </g>
      );
    }
    case 'line':
    case 'arrow': {
      const [ax, ay, bx, by] = el.points;
      const x1 = el.x + ax;
      const y1 = el.y + ay;
      const x2 = el.x + bx;
      const y2 = el.y + by;
      let ex = x2;
      let ey = y2;
      if (el.type === 'arrow') {
        // Stop the shaft inside the head, so its round cap doesn't poke out of the tip
        const length = Math.hypot(x2 - x1, y2 - y1);
        const back = Math.min(length, (8 + el.strokeWidth * 2.5) * 0.6);
        if (length > 0) {
          ex = x2 - ((x2 - x1) / length) * back;
          ey = y2 - ((y2 - y1) / length) * back;
        }
      }
      return (
        <g data-wb-id={el.id}>
          <line x1={x1} y1={y1} x2={ex} y2={ey} stroke={style.stroke} strokeWidth={el.strokeWidth} strokeLinecap="round" />
          {el.type === 'arrow' && (
            <polygon
              points={arrowHead(x1, y1, x2, y2, el.strokeWidth)}
              fill={style.stroke}
              stroke={style.stroke}
              strokeWidth={Math.max(1, el.strokeWidth / 2)}
              strokeLinejoin="round"
            />
          )}
        </g>
      );
    }
    case 'path':
      return (
        <path
          data-wb-id={el.id}
          d={pathData(el.points, el.x, el.y)}
          fill="none"
          stroke={style.stroke}
          strokeWidth={el.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    default:
      return null;
  }
}

const ElementView = memo(ElementViewImpl);
export default ElementView;
