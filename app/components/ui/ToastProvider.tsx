'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';
import { useIsClient } from '@/hooks/useBrowser';
import { useT } from '@/i18n/LocaleContext';

/**
 * App-wide notifications.
 *   const toast = useToast();
 *   toast.success('Task saved'); toast.error('Could not delete note'); toast.info('Session expired');
 * Rendered in a portal on <body> above react-modal (z-index 9999) so it shows over open modals.
 */

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

export interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const MAX_VISIBLE = 4;
const DURATION_MS: Record<ToastKind, number> = { success: 3500, info: 4000, error: 6000 };
const KIND_STYLE: Record<ToastKind, { accent: string; icon: IconName; iconColor: string }> = {
  success: { accent: 'border-s-emerald-400', icon: 'check', iconColor: 'text-emerald-300' },
  error: { accent: 'border-s-red-400', icon: 'alert', iconColor: 'text-red-300' },
  info: { accent: 'border-s-blue-400', icon: 'info', iconColor: 'text-blue-300' },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useT();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const mounted = useIsClient(); // portal target (document.body) exists
  const nextId = useRef(0);
  const timers = useRef(new Map<number, number>());

  // Unmount: no toast timer may fire afterwards
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(t => window.clearTimeout(t));
  }, []);

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t) window.clearTimeout(t);
    timers.current.delete(id);
    setToasts(list => list.filter(x => x.id !== id));
  }, []);

  const push = useCallback((kind: ToastKind, message: string) => {
    const id = ++nextId.current;
    setToasts(list => [...list.slice(-(MAX_VISIBLE - 1)), { id, kind, message }]);
    timers.current.set(id, window.setTimeout(() => dismiss(id), DURATION_MS[kind]));
  }, [dismiss]);

  const api = useMemo<ToastApi>(() => ({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
    info: (m) => push('info', m),
  }), [push]);

  const stack = (
    <div
      aria-live="polite"
      // Phones: centred (both insets 0 + auto margins); from 768px: the end corner (right in English, left
      // in Hebrew). Logical insets only, so globals.css can move it to the start edge while a drawer is open.
      className="toast-stack fixed bottom-[calc(var(--bottom-nav-h)+82px+env(safe-area-inset-bottom,0px))] md:bottom-6 start-0 end-0 mx-auto md:start-auto md:end-6 md:mx-0 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
      style={{ zIndex: 10001 }}
    >
      {toasts.map(item => {
        const s = KIND_STYLE[item.kind];
        return (
          <div
            key={item.id}
            className={`pointer-events-auto pro-glass pro-rounded pro-shadow-lg pro-slide-in border-s-4 ${s.accent} bg-slate-900/85 px-4 py-3 flex items-start gap-3 text-sm text-white`}
          >
            <Icon name={s.icon} className={`w-5 h-5 ${s.iconColor}`} />
            <p className="flex-1 leading-5 break-words">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label={t.common.dismissNotification}
              className="text-white/60 hover:text-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <Icon name="x" className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted && createPortal(stack, document.body)}
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastApi => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
};
