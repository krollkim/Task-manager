'use client';

import React, { forwardRef, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useMediaQuery } from '@/hooks/useBrowser';
import { MESSAGE_MAX } from '@/types/chat';
import { useLocale } from '@/i18n/LocaleContext';
import { formatNumber } from '@/utils/format';

/** The counter appears in the last 10% before the limit */
export const COUNTER_FROM = Math.floor(MESSAGE_MAX * 0.9);
const MAX_HEIGHT = 160;

export interface ComposerHandle {
  focus: () => void;
}

interface ComposerProps {
  /** Accessible name of the text box, e.g. "Message Dana" */
  label: string;
  onSend: (text: string) => void;
  disabled?: boolean;
}

/**
 * Auto-growing message box + send button. Enter sends and Shift+Enter starts a new line with a keyboard;
 * on a touch-first device (coarse pointer) Enter is a new line and the send button sends — a phone
 * keyboard has no Shift+Enter, so otherwise a message could never have two lines. Text being composed
 * with an input method (IME) never sends. A counter shows near the 4000-character limit; over it, the
 * button stays disabled.
 */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer({ label, onSend, disabled = false }, ref) {
  const [text, setText] = useState('');
  const { t, locale } = useLocale();
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const counterId = useId();
  const touchFirst = useMediaQuery('(pointer: coarse)');

  useImperativeHandle(ref, () => ({ focus: () => areaRef.current?.focus({ preventScroll: true }) }), []);

  // Grow with the text up to MAX_HEIGHT, then scroll inside (also shrinks back after sending)
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight, MAX_HEIGHT)}px`;
    area.style.overflowY = area.scrollHeight > MAX_HEIGHT ? 'auto' : 'hidden';
  }, [text]);

  const length = text.trim().length;
  const tooLong = length > MESSAGE_MAX;
  const canSend = !disabled && length > 0 && !tooLong;

  const submit = () => {
    if (!canSend) return;
    onSend(text.trim());
    setText('');
    areaRef.current?.focus({ preventScroll: true });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="border-t border-line px-3 pb-3 pt-2.5 md:px-4"
    >
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{label}</span>
          <textarea
            ref={areaRef}
            value={text}
            // The message keeps the direction it is written in (a Hebrew message in the English UI and back);
            // empty, it follows the page, so the placeholder and the caret sit on the UI's start side
            dir={text ? 'auto' : undefined}
            rows={1}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || touchFirst) return;
              e.preventDefault();
              submit();
            }}
            disabled={disabled}
            placeholder={t.chat.composer.placeholder}
            enterKeyHint={touchFirst ? 'enter' : 'send'}
            aria-describedby={length >= COUNTER_FROM ? counterId : undefined}
            aria-invalid={tooLong || undefined}
            className="block max-h-[160px] min-h-[44px] w-full resize-none rounded-tm border border-line bg-white/[0.04] px-3.5 py-[10px] text-base leading-[1.4] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-tone-blue/60 focus:ring-2 focus:ring-tone-blue/25 disabled:opacity-60 aria-[invalid=true]:border-tone-red/70 md:text-[15px] motion-reduce:transition-none"
          />
        </label>
        <button
          type="submit"
          disabled={!canSend}
          aria-label={t.chat.composer.send}
          title={t.chat.composer.sendShort}
          className="focus-ring grid h-11 w-11 flex-none place-items-center rounded-full bg-grad text-white shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none motion-reduce:transition-none"
        >
          {/* The paper plane points the way text runs */}
          <Icon name="send" className="h-[18px] w-[18px] rtl:-scale-x-100" />
        </button>
      </div>
      {length >= COUNTER_FROM && (
        <p id={counterId} className={`mt-1.5 text-end text-xs ${tooLong ? 'font-semibold text-tone-rose' : 'text-ink-muted'}`}>
          {tooLong
            ? t.chat.composer.tooLong(formatNumber(length, locale), formatNumber(MESSAGE_MAX, locale), formatNumber(length - MESSAGE_MAX, locale))
            : t.chat.composer.counter(formatNumber(length, locale), formatNumber(MESSAGE_MAX, locale))}
        </p>
      )}
    </form>
  );
});

export default Composer;
