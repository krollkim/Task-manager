'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Width of the plot box in CSS pixels (0 until the first measurement). The charts draw in real
 * pixels — viewBox = the measured size — so bar ends stay round, bars keep their ≤ 24px cap and
 * dots stay circles at any card width. Between a resize and the next measurement the SVG stretches
 * (preserveAspectRatio="none"); non-scaling strokes keep lines crisp during that frame.
 * The element must be mounted with the component that calls this hook.
 */
export function usePlotWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    // ResizeObserver reports once right after observe(), so the first width needs no extra read
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}
