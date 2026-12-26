'use client';

import React from 'react';
import Modal from 'react-modal';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

// Stage 4 — a panel that slides in from the side (the ticket, project settings). react-modal underneath, like
// every sheet in the app: the same stacking by mount order (z 9999; confirm 10000 and toasts 10001 stay
// above), focus kept inside, Escape and a click outside close it, focus goes back to the opener on close.
// Phones (< 768 px): full screen. Wider: a panel on the end edge (right in English, left in Hebrew), 520 px
// (md) or 760 px (lg), full height.
// Reduced motion: fades instead of sliding (globals.css .side-drawer*).

export interface SideDrawerProps {
  isOpen: boolean;
  onRequestClose: () => void;
  /** The accessible name — and the visible title unless `header` replaces the default header */
  label: string;
  size?: 'md' | 'lg';
  /** Replaces the default header (title + close button); keep a close button in it */
  header?: React.ReactNode;
  /** Stays at the bottom while the body scrolls */
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** After the close animation (e.g. to forget the item it showed) */
  onAfterClose?: () => void;
  /** Called once it's open — focus a field here (react-modal focuses the panel itself by default) */
  onAfterOpen?: () => void;
}

export default function SideDrawer({
  isOpen,
  onRequestClose,
  label,
  size = 'md',
  header,
  footer,
  children,
  onAfterClose,
  onAfterOpen,
}: SideDrawerProps) {
  const t = useT();
  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      onAfterOpen={onAfterOpen}
      onAfterClose={onAfterClose}
      contentLabel={label}
      closeTimeoutMS={250}
      ariaHideApp={false}
      className={{
        base: `side-drawer${size === 'lg' ? ' side-drawer--lg' : ''}`,
        afterOpen: 'side-drawer--after-open',
        beforeClose: 'side-drawer--before-close',
      }}
      overlayClassName={{
        base: 'side-drawer-overlay',
        afterOpen: 'side-drawer-overlay--after-open',
        beforeClose: 'side-drawer-overlay--before-close',
      }}
    >
      {header ?? (
        <div className="flex flex-none items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 dir="auto" className="min-w-0 truncate font-display text-lg font-bold text-ink">
            {label}
          </h2>
          <button
            type="button"
            onClick={onRequestClose}
            aria-label={t.common.close}
            className="focus-ring grid h-9 w-9 flex-none place-items-center rounded-tm-sm text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      {footer && <div className="flex-none border-t border-line px-5 py-3">{footer}</div>}
    </Modal>
  );
}
