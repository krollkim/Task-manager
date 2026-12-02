'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { PulseResponse } from '@/types/social';

/**
 * Live updates (CLAUDE.md Stage 3, decision 1): while the tab is visible, poll GET /api/pulse for a
 * fingerprint of what the signed-in user may see, and bump `version` each time the fingerprint changes.
 *
 * Contract for consumers (stable — the implementation may change behind it):
 *   const { version } = usePulse();
 *   useEffect(() => { if (version > 0) refetch(); }, [version]);
 * `version` starts at 0 and only ever goes up by 1.
 *
 * Rules: every 5 s while visible; a hidden tab sends nothing; becoming visible asks at once and restarts
 * the period; one request at a time (a newer one aborts the older); the first answer is only a baseline;
 * a failure keeps the last fingerprint and never bumps; { signedIn: false } stops polling.
 * Raw fetch, not apiFetch: a background poll must never start the session-expiry flow.
 */
export interface PulseValue {
  version: number;
}

export const PULSE_PERIOD_MS = 5_000;
const PULSE_URL = '/api/pulse';

const PulseContext = createContext<PulseValue>({ version: 0 });

export function PulseProvider({ children }: { children: React.ReactNode }) {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let inFlight: AbortController | null = null;
    let last: string | null = null;

    const isVisible = () => document.visibilityState === 'visible';

    const schedule = () => {
      window.clearTimeout(timer);
      if (!stopped && isVisible()) timer = window.setTimeout(ask, PULSE_PERIOD_MS);
    };

    async function ask() {
      window.clearTimeout(timer);
      if (stopped || !isVisible()) return;
      inFlight?.abort();
      const mine = new AbortController();
      inFlight = mine;

      try {
        const response = await fetch(PULSE_URL, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          signal: mine.signal,
        });
        if (!response.ok) throw new Error(`Pulse HTTP ${response.status}`);
        const body = (await response.json()) as PulseResponse;
        if (inFlight !== mine) return; // a newer request (or hiding the tab) took over

        if (body?.signedIn === false) {
          stopped = true;
          return;
        }
        if (body?.signedIn === true && typeof body.fingerprint === 'string') {
          if (last !== null && body.fingerprint !== last) setVersion((v) => v + 1);
          last = body.fingerprint;
        }
      } catch {
        // Aborted → whoever aborted decides what comes next. Any other failure: keep `last`, try again later.
        if (mine.signal.aborted) return;
      }

      if (inFlight === mine) {
        inFlight = null;
        schedule();
      }
    }

    const handleVisibility = () => {
      if (isVisible()) {
        ask();
        return;
      }
      window.clearTimeout(timer);
      inFlight?.abort();
      inFlight = null;
    };

    document.addEventListener('visibilitychange', handleVisibility);
    ask();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      inFlight?.abort();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const value = useMemo<PulseValue>(() => ({ version }), [version]);
  return <PulseContext.Provider value={value}>{children}</PulseContext.Provider>;
}

export const usePulse = () => useContext(PulseContext);
