'use client';

import React, { useCallback, useId, useMemo, useRef, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { fullDateTime, linkify, timeOfDay, type DaySection, type ThreadMessage } from './chatFormat';
import { MenuPopup, useMenuPopup, type ThreadMenuItem } from './ThreadMenu';
import type { ConvertMessageRequest } from '@/types/chat';
import { useLocale } from '@/i18n/LocaleContext';

export type ConvertTarget = ConvertMessageRequest['to'];

/** How long a finger rests on a message before its actions open (touch only) */
export const LONG_PRESS_MS = 500;

/**
 * Message text as plain text: React escapes it (no HTML ever), `whitespace-pre-wrap` keeps line breaks,
 * and http(s) URLs become links that open in a new tab without access to this page (noopener) or the
 * address it came from (noreferrer).
 */
export function MessageText({ text, mine }: { text: string; mine: boolean }) {
  const parts = useMemo(() => linkify(text), [text]);
  return (
    <>
      {parts.map((part, i) =>
        part.kind === 'link' ? (
          <a
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`focus-ring rounded-sm underline underline-offset-2 ${
              mine ? 'text-white decoration-white/60 hover:decoration-white' : 'text-tone-blue decoration-tone-blue/50 hover:decoration-tone-blue'
            }`}
          >
            {part.text}
          </a>
        ) : (
          <React.Fragment key={i}>{part.text}</React.Fragment>
        )
      )}
    </>
  );
}

interface RowActions {
  onRetry: (localId: string) => void;
  onDiscard: (localId: string) => void;
  onConvert: (message: ThreadMessage, to: ConvertTarget) => void;
  onCopy: (message: ThreadMessage) => void;
}

interface MessageListProps extends RowActions {
  sections: DaySection[];
}

interface RovingProps {
  /** This message's actions button is the one Tab stops at */
  tabStop: boolean;
  onActionFocus: (id: string) => void;
  /** ↑ ↓ Home End on an actions button move to another message's button */
  onActionKey: (id: string, key: 'prev' | 'next' | 'first' | 'last') => void;
}

function MessageRow({
  message,
  mine,
  lastInGroup,
  tabStop,
  onActionFocus,
  onActionKey,
  onRetry,
  onDiscard,
  onConvert,
  onCopy,
}: { message: ThreadMessage; mine: boolean; lastInGroup: boolean } & RowActions & RovingProps) {
  const failed = message.local === 'failed';
  const sending = message.local === 'sending';
  const confirmed = !message.local;
  const { t, locale } = useLocale();
  const time = timeOfDay(message.createdAt, locale);
  const when = fullDateTime(message.createdAt, locale);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuUp, setMenuUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusOnOpenRef = useRef<'first' | 'last'>('first');
  const pressRef = useRef<{ timer: number; x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);
  const menuId = useId();
  useMenuPopup(menuOpen, setMenuOpen, wrapRef, menuRef, focusOnOpenRef);

  const openMenu = () => {
    // Near the bottom of the thread the menu opens upwards, so it isn't cut off by the composer
    const button = buttonRef.current;
    const scroller = button?.closest<HTMLElement>('[data-chat-scroll]');
    if (button && scroller) {
      const box = scroller.getBoundingClientRect();
      setMenuUp(button.getBoundingClientRect().top - box.top > box.height / 2);
    }
    focusOnOpenRef.current = 'first';
    setMenuOpen(true);
  };
  const closeMenu = (returnFocus: boolean) => {
    setMenuOpen(false);
    if (returnFocus) buttonRef.current?.focus({ preventScroll: true });
  };

  const cancelPress = () => {
    if (pressRef.current) window.clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };

  const items: ThreadMenuItem[] = [
    { kind: 'action', id: 'task', label: t.chat.message.createTask, icon: 'tasks', run: () => onConvert(message, 'task') },
    { kind: 'action', id: 'note', label: t.chat.message.saveAsNote, icon: 'note', run: () => onConvert(message, 'note') },
    { kind: 'action', id: 'copy', label: t.chat.message.copyText, icon: 'copy', run: () => onCopy(message) },
  ];

  // Bubbles: yours on the gradient (end side — right in English, left in Hebrew), others on a surface (start
  // side); the last bubble of a run gets the "tail" corner on the sender's side
  const bubble = mine
    ? `bg-grad text-white ${lastInGroup ? 'rounded-[18px] rounded-ee-[6px]' : 'rounded-[18px]'}`
    : `bg-surface-2 text-ink ${lastInGroup ? 'rounded-[18px] rounded-es-[6px]' : 'rounded-[18px]'}`;

  return (
    <li className={`group/msg flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <div
        ref={wrapRef}
        className={`relative flex max-w-full items-center gap-1.5 ${mine ? 'flex-row-reverse' : ''}`}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (menuOpen && next && !e.currentTarget.contains(next)) setMenuOpen(false);
        }}
      >
        <div
          title={when}
          // Touch: a long press opens the actions (no hover there); the text isn't selectable on touch so
          // the press doesn't start a selection — "Copy text" is in the menu instead
          onPointerDown={(e) => {
            if (e.pointerType !== 'touch' || !confirmed) return;
            longPressedRef.current = false;
            const timer = window.setTimeout(() => {
              pressRef.current = null;
              longPressedRef.current = true;
              openMenu();
            }, LONG_PRESS_MS);
            pressRef.current = { timer, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const press = pressRef.current;
            if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress();
          }}
          onPointerUp={cancelPress}
          onPointerCancel={cancelPress}
          onContextMenu={(e) => {
            if (longPressedRef.current || pressRef.current) e.preventDefault();
          }}
          onClickCapture={(e) => {
            // The finger lifting after a long press must not also follow a link in the message
            if (longPressedRef.current) {
              e.preventDefault();
              e.stopPropagation();
              longPressedRef.current = false;
            }
          }}
          className={`min-w-0 max-w-[min(36rem,calc(100vw-8.5rem))] whitespace-pre-wrap break-words px-3.5 py-2 text-[15px] leading-[1.45] [overflow-wrap:anywhere] [@media(pointer:coarse)]:select-none [@media(pointer:coarse)]:[-webkit-touch-callout:none] ${bubble} ${
            sending ? 'opacity-60' : ''
          } ${failed ? 'opacity-80 ring-2 ring-tone-red/70' : ''}`}
        >
          {/* Screen readers hear who and when with every message (the visible name / time are per run / on hover) */}
          <span className="sr-only">
            {t.chat.message.spokenPrefix(mine ? t.chat.message.you : message.sender.name, time, sending ? 'sending' : failed ? 'failed' : null)}
          </span>
          {/* The message keeps its own direction: a Hebrew message reads right to left in the English UI and
              an English one left to right in the Hebrew UI (its own paragraph, so it's aligned that way too) */}
          <span dir="auto" className="block">
            <MessageText text={message.text} mine={mine} />
          </span>
        </div>
        <time
          aria-hidden="true"
          dateTime={message.createdAt}
          className={`flex-none whitespace-nowrap text-xs text-ink-faint transition-opacity group-focus-within/msg:opacity-100 group-hover/msg:opacity-100 motion-reduce:transition-none ${
            menuOpen ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {sending ? t.chat.message.sending : time}
        </time>
        {confirmed && (
          <button
            ref={buttonRef}
            type="button"
            data-msg-action={message.id}
            tabIndex={tabStop ? 0 : -1}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            aria-label={mine ? t.chat.message.actionsMine(time) : t.chat.message.actionsTheirs(message.sender.name, time)}
            title={t.chat.message.actions}
            onFocus={() => onActionFocus(message.id)}
            onClick={() => (menuOpen ? closeMenu(false) : openMenu())}
            onKeyDown={(e) => {
              const move =
                e.key === 'ArrowUp' ? 'prev' : e.key === 'ArrowDown' ? 'next' : e.key === 'Home' ? 'first' : e.key === 'End' ? 'last' : null;
              if (move && !menuOpen) {
                e.preventDefault();
                onActionKey(message.id, move);
              } else if (e.key === 'Escape' && menuOpen) {
                e.preventDefault();
                e.stopPropagation();
                closeMenu(true);
              }
            }}
            // Shown on hover (hover-capable pointers only — a tap would leave a sticky, unexpected button),
            // on keyboard focus, and while its menu is open. Touch opens the menu with a long press instead.
            className={`focus-ring grid h-8 w-8 flex-none place-items-center rounded-full text-ink-muted transition-opacity hover:bg-white/[0.06] hover:text-ink focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:group-hover/msg:opacity-100 ${
              menuOpen ? 'bg-white/[0.06] text-ink opacity-100' : 'pointer-events-none opacity-0 [@media(hover:hover)]:pointer-events-auto'
            }`}
          >
            <Icon name="more-horizontal" className="h-[18px] w-[18px]" />
          </button>
        )}
        {menuOpen && (
          <MenuPopup
            id={menuId}
            label={t.chat.message.actions}
            heading={when}
            items={items}
            menuRef={menuRef}
            onClose={closeMenu}
            className={`absolute w-[230px] ${menuUp ? 'bottom-[calc(100%+4px)]' : 'top-[calc(100%+4px)]'} ${
              mine ? 'end-0' : 'start-0'
            }`}
          />
        )}
      </div>
      {failed && (
        <div className="mt-1 flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1 text-tone-rose">
            <Icon name="alert" className="h-3.5 w-3.5" />
            {message.sendError || t.chat.thread.notSent}
          </span>
          <button
            type="button"
            onClick={() => onRetry(message.id)}
            className="focus-ring touch-hit rounded-sm font-semibold text-ink underline underline-offset-2 hover:text-white"
          >
            {t.chat.message.retry}
          </button>
          <button
            type="button"
            onClick={() => onDiscard(message.id)}
            className="focus-ring touch-hit rounded-sm text-ink-muted underline underline-offset-2 hover:text-ink"
          >
            {t.chat.message.discard}
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * The thread's messages: one section per day (a sticky "Today" / "Yesterday" / date label), and in it runs
 * of messages from one sender within five minutes — others with their avatar and name once per run on the
 * left, yours on the right. Each message's time shows on hover / focus (tooltip: full date).
 *
 * Message actions (Create task, Save as note, Copy text) use one Tab stop for the whole thread (roving
 * tabindex): Tab lands on the newest message's ⋯ button, ↑ ↓ Home End move between messages, Enter /
 * Space opens the menu. Pending / failed messages have Retry / Discard instead.
 */
export function MessageList({ sections, onRetry, onDiscard, onConvert, onCopy }: MessageListProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [roving, setRoving] = useState<string | null>(null);

  const confirmedIds = useMemo(
    () => sections.flatMap((s) => s.groups.flatMap((g) => g.messages.filter((m) => !m.local).map((m) => m.id))),
    [sections]
  );
  // The remembered message, or the newest one when it's gone (or nothing was focused yet)
  const tabStopId = roving && confirmedIds.includes(roving) ? roving : confirmedIds[confirmedIds.length - 1] ?? null;

  const onActionKey = useCallback((id: string, key: 'prev' | 'next' | 'first' | 'last') => {
    const buttons = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[data-msg-action]') ?? []);
    if (buttons.length === 0) return;
    const index = buttons.findIndex((b) => b.dataset.msgAction === id);
    const target =
      key === 'first'
        ? buttons[0]
        : key === 'last'
        ? buttons[buttons.length - 1]
        : buttons[Math.min(buttons.length - 1, Math.max(0, index + (key === 'next' ? 1 : -1)))];
    target?.focus();
  }, []);

  return (
    <div ref={rootRef} className="flex flex-col gap-1 pb-2">
      {sections.map((section) => (
        <section key={section.key} aria-label={section.label} className="flex flex-col gap-3">
          <h3 className="sticky top-2 z-[1] mx-auto mt-3 rounded-full border border-line bg-canvas/90 px-3 py-1 text-xs font-semibold text-ink-muted backdrop-blur-sm">
            {section.label}
          </h3>
          {section.groups.map((group) => (
            <div key={group.key} className={`flex gap-2.5 ${group.mine ? 'justify-end' : ''}`}>
              {!group.mine && <Avatar user={group.sender} size={32} className="mt-0.5" />}
              <div className={`flex min-w-0 flex-col ${group.mine ? 'items-end' : 'flex-1 items-start'}`}>
                {!group.mine && (
                  <p dir="auto" className="mb-1 ms-1 max-w-full truncate text-xs font-semibold text-ink-muted">
                    {group.sender.name}
                  </p>
                )}
                <ul className={`flex w-full flex-col gap-1 ${group.mine ? 'items-end' : 'items-start'}`}>
                  {group.messages.map((message, i) => (
                    <MessageRow
                      key={message.id}
                      message={message}
                      mine={group.mine}
                      lastInGroup={i === group.messages.length - 1}
                      tabStop={message.id === tabStopId}
                      onActionFocus={setRoving}
                      onActionKey={onActionKey}
                      onRetry={onRetry}
                      onDiscard={onDiscard}
                      onConvert={onConvert}
                      onCopy={onCopy}
                    />
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export default MessageList;
