'use client';

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useIsClient } from '@/hooks/useBrowser';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ChatDialogProps {
  title: string;
  /** Short line under the title */
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Buttons row at the bottom (stays visible while the body scrolls) */
  footer?: React.ReactNode;
  /**
   * Asked when the dialog closes: true (default) = focus goes back to what had it before; false when the
   * close is a navigation and the next screen places focus itself.
   */
  shouldReturnFocus?: () => boolean;
}

/**
 * Modal dialog for the chat (new message, new group, members, rename): a portal on <body>, a sheet from
 * the bottom on phones and a centered card from 640px. Focus goes to `[data-autofocus]` (or the first
 * control), Tab stays inside, Escape / the backdrop / ✕ close, and focus returns to the opener.
 *
 * Only what is there on open counts: content that loads later and wants focus takes it itself when it
 * mounts (PeoplePicker's filter box does) — the opener remembered here is unaffected.
 *
 * Its own focus trap rather than useFocusTrap: Tab keys the confirm dialog (opened on top, e.g. "Remove
 * Dana?") already handled are skipped here (defaultPrevented), so focus isn't pulled back under it.
 */
export function ChatDialog({ title, description, onClose, children, footer, shouldReturnFocus }: ChatDialogProps) {
  const mounted = useIsClient();
  const t = useT();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);
  const shouldReturnFocusRef = useRef(shouldReturnFocus);
  useEffect(() => {
    onCloseRef.current = onClose;
    shouldReturnFocusRef.current = shouldReturnFocus;
  });

  useEffect(() => {
    if (!mounted) return;
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = () =>
      Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    (panel.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0] ?? panel).focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented) return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (!panel.contains(current)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && current === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && current === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (shouldReturnFocusRef.current && !shouldReturnFocusRef.current()) return;
      if (opener && opener !== document.body && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[rgba(8,11,18,0.6)] backdrop-blur-[6px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation(); // the phone menu listens for Escape on window too
            onCloseRef.current();
          }
        }}
        className="flex max-h-[88dvh] w-full flex-col rounded-t-tm-lg border border-line-strong bg-surface shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] outline-none motion-safe:animate-[fadeIn_0.15s_ease-out] sm:max-h-[min(640px,85dvh)] sm:max-w-[460px] sm:rounded-tm-lg"
      >
        <div className="flex items-start gap-3 border-b border-line px-5 pb-3.5 pt-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-lg font-bold text-ink">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-0.5 text-sm text-ink-muted">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label={t.common.close}
            className="focus-ring -me-1.5 grid h-9 w-9 flex-none place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
          >
            <Icon name="x" className="h-[18px] w-[18px]" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3.5 sm:pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export default ChatDialog;
