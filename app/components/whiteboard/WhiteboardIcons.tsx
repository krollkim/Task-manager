import React from 'react';

// Whiteboard-only line icons, drawn like components/ui/Icon.tsx (24×24 grid, currentColor, 1em, aria-hidden).
// Kept here rather than in the shared set: nothing else in the app uses them.

const GLYPHS = {
  select: <path d="M5 3.5 18.5 10l-6 1.6-2.6 5.9z" />,
  hand: (
    <>
      <path d="M18 11V6a2 2 0 0 0-4 0v5" />
      <path d="M14 10V4a2 2 0 0 0-4 0v6" />
      <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </>
  ),
  sticky: (
    <>
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z" />
      <path d="M15 3v4a2 2 0 0 0 2 2h4" />
    </>
  ),
  text: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  rect: <rect x="3.5" y="5.5" width="17" height="13" rx="2" />,
  ellipse: <ellipse cx="12" cy="12" rx="9" ry="7" />,
  arrow: <path d="M5 19 19 5M10 5h9v9" />,
  line: <path d="M5 19 19 5" />,
  pen: (
    <>
      <path d="M21.17 6.81a1 1 0 0 0-3.98-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z" />
      <path d="m15 5 4 4" />
    </>
  ),
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  redo: <path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />,
  minus: <path d="M5 12h14" />,
  fit: <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />,
  outline: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  keyboard: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M10 13h4M7 16h10" />
    </>
  ),
  expand: <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />,
  // To the top / to the bottom of the stack (arrow + bar), so they don't read like "duplicate"
  front: <path d="M5 4h14M12 20V9M7 13l5-5 5 5" />,
  back: <path d="M5 20h14M12 4v11M7 11l5 5 5-5" />,
  'cloud-off': (
    <>
      <path d="m2 2 20 20" />
      <path d="M5.78 5.78A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.31-.2" />
      <path d="M21.53 16.28A4.5 4.5 0 0 0 17.5 10h-1.79A7 7 0 0 0 9.69 5.07" />
    </>
  ),
  board: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4M6 8h5M6 12h8" />
    </>
  ),
} satisfies Record<string, React.ReactNode>;

export type WbIconName = keyof typeof GLYPHS;

export function WbIcon({ name, className }: { name: WbIconName; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={`inline-block shrink-0${className ? ` ${className}` : ''}`}
    >
      {GLYPHS[name]}
    </svg>
  );
}
