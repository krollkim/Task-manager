'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectStage } from '@/types/project';
import { useLocale } from '@/i18n/LocaleContext';
import { Icon } from '@/components/ui/Icon';
import { StageIcon } from '@/components/projects/board/BoardPieces';
import { MENU_ITEM, POPUP_PANEL } from '@/components/projects/board/boardVisuals';

const MENU_WIDTH = 224;

/**
 * "Move to…" on a board card — the keyboard / touch way to change a task's stage (dragging needs a mouse).
 * A menu button (`data-move-menu`, so the board can put focus back on it after the card moved column);
 * the menu lists every stage, the current one checked. ↑ ↓ Home End move, Enter picks, Escape / Tab /
 * a click outside / a scroll close it, focus goes back to the button. The menu lines up with the button's
 * start edge (its left in English, its right in Hebrew).
 */
export default function MoveToMenu({
  title,
  stages,
  currentId,
  onMove,
}: {
  /** The task's title (the menu's name) */
  title: string;
  stages: readonly ProjectStage[];
  currentId: string | undefined;
  onMove: (stageId: string) => void;
}) {
  const { t, dir } = useLocale();
  const words = t.projects.board.moveMenu;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>({});

  /** Closes; focus goes back to the button (without scrolling when the menu closed by itself or by a click outside) */
  const close = (scrollToButton = true) => {
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: !scrollToButton });
  };

  const openMenu = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const height = stages.length * 40 + 44;
      const anchor = dir === 'rtl' ? rect.right - MENU_WIDTH : rect.left;
      const left = Math.min(Math.max(8, anchor), window.innerWidth - MENU_WIDTH - 8);
      const up = rect.bottom + 4 + height > window.innerHeight && rect.top > height;
      setPos(up ? { left, bottom: window.innerHeight - rect.top + 4, width: MENU_WIDTH } : { left, top: rect.bottom + 4, width: MENU_WIDTH });
    }
    setOpen(true);
  };

  // Focus into the menu (the current stage, else the first) once it's on screen
  useEffect(() => {
    if (!open) return;
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);
    (items.find((el) => el.getAttribute('aria-checked') === 'true') ?? items[0])?.focus();
    // A scroll or resize closes it (it's fixed and would drift off its button); focus inside goes back to the button
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      const hadFocus = !!menuRef.current?.contains(document.activeElement);
      setOpen(false);
      if (hadFocus) buttonRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      close();
      return;
    }
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'));
    const at = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === 'ArrowDown') next = at < 0 ? 0 : (at + 1) % items.length;
    else if (e.key === 'ArrowUp') next = at < 0 ? items.length - 1 : (at - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    items[next]?.focus();
  };

  const pick = (stageId: string) => {
    close();
    if (stageId !== currentId) onMove(stageId);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-move-menu
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else openMenu();
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={words.buttonLabel(title)}
        title={words.title}
        className={`focus-ring touch-hit inline-flex h-8 flex-none items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink motion-reduce:transition-none ${
          open ? 'bg-white/[0.06] text-ink' : ''
        }`}
      >
        <Icon name="arrow-up-down" className="h-3.5 w-3.5" />
        {words.button}
      </button>
      {open &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onClick={() => close(false)} />
            <div
              ref={menuRef}
              role="menu"
              aria-label={words.menuLabel(title)}
              onKeyDown={onMenuKeyDown}
              className={POPUP_PANEL}
              style={pos}
            >
              <p className="px-2.5 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-ink-faint rtl:tracking-normal" aria-hidden="true">
                {words.heading}
              </p>
              {stages.map((stage) => {
                const current = stage.id === currentId;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={current}
                    onClick={() => pick(stage.id)}
                    className={`${MENU_ITEM} ${current ? 'bg-white/[0.05]' : ''}`}
                  >
                    <StageIcon stage={stage} />
                    {/* Hugs its text (not flex-1), so an English stage name in a Hebrew menu stays next to its icon */}
                    <span className="min-w-0 truncate" dir="auto">
                      {stage.name}
                    </span>
                    <span className="sr-only">, {t.projects.group[stage.group]}</span>
                    {current && <Icon name="check" className="ms-auto h-3.5 w-3.5 flex-none text-ink-muted" />}
                  </button>
                );
              })}
            </div>
          </>,
          document.body
        )}
    </>
  );
}
