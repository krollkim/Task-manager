'use client';

import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';

// A dialog / drawer whose code is its own chunk (Phase B: the dashboard's sheets + palette; Stage 4: the ticket
// drawer on task boards). Moved here from Dashboard.tsx unchanged, plus two options: `closedProps` (what
// "closed" means for this dialog) and `prefetch`.

/** Runs `task` once the browser is idle after the first paint; Safari has no requestIdleCallback → a timeout */
function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(task, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(task, 1500);
  return () => window.clearTimeout(timer);
}

/** Catches a lazy dialog that couldn't load (its chunk failed — offline, a new deploy) so the page stays up */
class DialogErrorBoundary extends React.Component<
  { onError: (error: unknown) => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Calls `onMount` once its children have committed — inside a Suspense boundary: once the lazy content is in */
function AfterMount({ onMount, children }: { onMount: () => void; children: React.ReactNode }) {
  useEffect(() => onMount(), [onMount]);
  return <>{children}</>;
}

const CLOSED = { isOpen: false };

/**
 * A dialog that loads on demand. Its chunk is prefetched once the page is idle (unless `prefetch` is false);
 * the dialog mounts the first time it's wanted — prefetched, or opened — and stays mounted after that.
 *
 * It always mounts CLOSED (`closedProps`, default `{ isOpen: false }`) and gets the real props from the next
 * render on, so every open is a closed → open change: react-modal's open animation, focus into the dialog
 * and its return to the opener on close (react-modal registers the opener on that change; mounting a
 * react-modal already open makes React's dev double-mount register it twice). Opened before its chunk
 * arrived: nothing shows until it does (a Suspense fallback of null — the dialogs are overlays, so nothing
 * on the page moves), then it mounts closed and opens one render later. A dialog mounted later than another
 * has its react-modal portal later in <body>, so it shows on top of it (same z-index: the later portal wins).
 *
 * A chunk that fails to load: nothing renders, `onFailed` tells the user (and closes the dialog), the next
 * open tries again. The prefetch state lives here, not in the page, so a finished prefetch re-renders only
 * this dialog.
 */
export default function LazyDialog<P extends object>({
  load,
  open,
  onFailed,
  render,
  closedProps = CLOSED as unknown as Partial<P>,
  prefetch = true,
}: {
  load: () => Promise<{ default: React.ComponentType<P> }>;
  open: boolean;
  onFailed: () => void;
  render: (Dialog: React.ComponentType<P>) => React.ReactElement;
  /** The props that keep it closed on its first mount (default `{ isOpen: false }`) */
  closedProps?: Partial<P>;
  /** Load the chunk when the page is idle (default true); false → only when first opened */
  prefetch?: boolean;
}) {
  const [Dialog, setDialog] = useState(() => lazy(load));
  const [preloaded, setPreloaded] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The dialog has committed once (closed); from then on it gets the real props */
  const [live, setLive] = useState(false);
  const markLive = useCallback(() => setLive(true), []);

  // A failed prefetch is silent: opening the dialog requests the chunk again (and says so if that fails too)
  useEffect(() => {
    if (!prefetch) return;
    let active = true;
    const cancel = whenIdle(() => {
      load().then(
        () => {
          if (active) setPreloaded(true);
        },
        () => {}
      );
    });
    return () => {
      active = false;
      cancel();
    };
  }, [load, prefetch]);

  // Adjusted during render: a new open after a failure retries with a fresh lazy component (React.lazy keeps
  // a rejected load forever; webpack forgets a failed chunk, so a new import() requests it again)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && failed) {
      setFailed(false);
      setDialog(() => lazy(load));
    }
  }
  if ((open || preloaded) && !mounted && !failed) setMounted(true);
  if (!mounted || failed) return null;

  const dialog = render(Dialog);
  return (
    <DialogErrorBoundary
      onError={() => {
        setFailed(true);
        setMounted(false);
        setLive(false);
        onFailed();
      }}
    >
      <Suspense fallback={null}>
        <AfterMount onMount={markLive}>{live ? dialog : React.cloneElement(dialog, closedProps)}</AfterMount>
      </Suspense>
    </DialogErrorBoundary>
  );
}
