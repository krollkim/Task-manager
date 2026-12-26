'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useIsClient } from '@/hooks/useBrowser';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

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
  const t = useT();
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

  // Same look as the app's other dialogs (ChatDialog, the task / meeting sheets): the navy blurred overlay,
  // a surface card with the strong border. Danger = an alert badge + a solid red confirm button — red-600,
  // not tone-red: white text on #ef4444 is 3.8:1, on #dc2626 4.8:1 (AA for 14px).
  const dialog = pending && (
    <div
      className="fixed inset-0 flex items-center justify-center p-4 bg-[rgba(8,11,18,0.6)] backdrop-blur-[6px]"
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
        className="w-full max-w-[420px] rounded-tm-lg border border-line-strong bg-surface p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] outline-none motion-safe:animate-[fadeIn_0.15s_ease-out] md:p-6"
      >
        <div className="flex items-start gap-3.5">
          {pending.danger && (
            <span aria-hidden="true" className="grid h-10 w-10 flex-none place-items-center rounded-full bg-tone-red/15 text-tone-red">
              <Icon name="alert" className="h-5 w-5" />
            </span>
          )}
          <div className={`min-w-0 flex-1 ${pending.danger ? 'pt-1.5' : ''}`}>
            <h2 id="confirm-dialog-title" className="font-display text-lg font-bold leading-snug text-ink break-words">
              {pending.title}
            </h2>
            {pending.message && (
              <p id="confirm-dialog-message" className="mt-1.5 text-sm leading-relaxed text-ink-muted break-words">
                {pending.message}
              </p>
            )}
          </div>
        </div>
        {/* Phones: two equal halves; from 640px: at the end (right in English, left in Hebrew), sized to their labels */}
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => close(false)}
            className="focus-ring h-10 whitespace-nowrap rounded-tm-sm border border-line-strong px-4 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.05] motion-reduce:transition-none"
          >
            {pending.cancelLabel || t.common.cancel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => close(true)}
            className={`focus-ring h-10 whitespace-nowrap rounded-tm-sm px-4 text-sm font-semibold text-white transition-[background-color,filter] motion-reduce:transition-none ${
              pending.danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-grad shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] hover:brightness-[1.08]'
            }`}
          >
            {pending.confirmLabel || t.shell.confirm}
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
