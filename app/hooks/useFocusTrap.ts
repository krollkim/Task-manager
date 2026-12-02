import { useEffect, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal panel focus handling while `active`:
 * - on activate: remembers what had focus (the button that opened the panel) and focuses
 *   `[data-autofocus]` inside the panel, or its first focusable element
 * - Tab / Shift+Tab cycle inside the panel (also when focus drifted outside, e.g. after a click on text)
 * - on deactivate: focus goes back to the remembered element — unless something else already took it
 *   (a sheet opened from the panel focuses itself; that must not be undone)
 *
 * Use `data-autofocus` instead of React's `autoFocus`: autoFocus runs before effects, so the opener
 * could no longer be remembered.
 *
 * `fallback` (keep it stable — module-level): where focus goes when the opener is gone by then (e.g. the
 * panel was left through a link and the new page replaced the button that opened it).
 */
export function useFocusTrap(ref: RefObject<HTMLElement>, active: boolean, fallback?: () => HTMLElement | null) {
  useEffect(() => {
    if (!active) return;
    const opener = document.activeElement as HTMLElement | null;
    // The panel as of activation (by cleanup time ref.current may already be null — unmounted)
    const root = ref.current;
    if (!root) return;

    const focusables = () =>
      Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0 // skip hidden ones
      );

    const initial = root.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0];
    initial?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (!root.contains(current)) {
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
      const current = document.activeElement;
      const focusIsLost = !current || current === document.body || root.contains(current);
      if (!focusIsLost) return;
      if (opener && opener !== document.body && document.contains(opener)) opener.focus();
      else fallback?.()?.focus({ preventScroll: true });
    };
  }, [active, ref, fallback]);
}
