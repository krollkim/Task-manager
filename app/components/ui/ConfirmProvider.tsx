'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsClient } from '@/hooks/useBrowser';

/**
 * Promise-based confirmation dialog.
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: 'Delete task?', message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true }))) return;
 * Esc / backdrop / Cancel → false, confirm button → true. Focus moves to the dialog and is restored on close.
 * Rendered in a portal on <body> above react-modal (z-index 9999), so it works from inside open modals.
 */

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface PendingConfirm extends ConfirmOptions {
  resolve: (result: boolean) => void;
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const mounted = useIsClient(); // portal target (document.body) exists
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      // A second confirm while one is open resolves the first as cancelled
      setPending(prev => {
        prev?.resolve(false);
        return { ...options, resolve };
      });
    });
  }, []);

  const close = useCallback((result: boolean) => {
    setPending(prev => {
      prev?.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pending) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // Destructive actions default focus to Cancel so a stray Enter doesn't delete
    (pending.danger ? cancelRef : confirmRef).current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      } else if (e.key === 'Tab') {
        // Keep focus inside the two buttons (also when focus drifted outside, e.g. after clicking the text)
        const first = cancelRef.current;
        const last = confirmRef.current;
        if (!first || !last) return;
        if (!dialogRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previouslyFocused?.focus?.();
    };
  }, [pending, close]);

  const dialog = pending && (
    <div
      className="fixed inset-0 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      style={{ zIndex: 10000 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby={pending.message ? 'confirm-dialog-message' : undefined}
        className="pro-card-gradient pro-rounded-lg pro-shadow-lg pro-fade-in w-full max-w-sm p-5 md:p-6"
      >
        <h2 id="confirm-dialog-title" className="text-lg font-semibold text-white">
          {pending.title}
        </h2>
        {pending.message && (
          <p id="confirm-dialog-message" className="mt-2 text-sm text-white/70">
            {pending.message}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => close(false)}
            className="px-4 py-2 text-sm text-white/80 rounded-lg border border-white/15 hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {pending.cancelLabel || 'Cancel'}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => close(true)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 ${
              pending.danger
                ? 'text-red-200 bg-red-500/20 border border-red-400/40 hover:bg-red-500/30 focus-visible:ring-red-300'
                : 'text-white bg-blue-500/30 border border-blue-400/40 hover:bg-blue-500/40 focus-visible:ring-blue-300'
            }`}
          >
            {pending.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {mounted && dialog && createPortal(dialog, document.body)}
    </ConfirmContext.Provider>
  );
};

export const useConfirm = (): ConfirmFn => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within a ConfirmProvider');
  return ctx;
};
