'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { WhiteboardSync, type SyncOptions } from './syncEngine';

/**
 * The team board's live state (syncEngine.ts has the rules): polls while the page is visible, flushes local
 * changes debounced and when the page is hidden / left / loses focus, warns before leaving with unsaved
 * changes. One engine per team id.
 */
export function useWhiteboardSync(teamId: string, options?: SyncOptions) {
  // A new engine only when the team changes (options are read once — tests pass fakes, the app passes none)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const engine = useMemo(() => new WhiteboardSync(teamId, options), [teamId]);
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  useEffect(() => {
    engine.start();
    const onVisibility = () => engine.setVisible(document.visibilityState !== 'hidden');
    const onOnline = () => engine.retry();
    // pagehide: the page is going away (tab closed, navigation) — keepalive lets the request outlive it
    const onPageHide = () => engine.flushNow(true);
    const onBlur = () => engine.flushNow();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!engine.hasUnsaved()) return;
      engine.flushNow(true);
      event.preventDefault();
      // Older browsers need returnValue set to show the "leave site?" prompt
      event.returnValue = '';
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('blur', onBlur);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('beforeunload', onBeforeUnload);
      engine.stop();
    };
  }, [engine]);

  return {
    snapshot,
    commit: engine.commit,
    setActive: engine.setActive,
    retry: engine.retry,
    flushNow: engine.flushNow,
  };
}
