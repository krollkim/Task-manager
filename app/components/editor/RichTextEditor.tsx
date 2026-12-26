'use client';

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { TaskContent } from '@/types/project';
import { normalizeLinkInput } from '@/lib/projectRules';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useIsMac } from '@/hooks/useBrowser';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import { CONTENT_CLASS } from './contentStyles';
import {
  DEFAULT_HEADING_BASE,
  canonicalMarkup,
  cleanContent,
  contentKey,
  markBlockDirections,
  readContent,
  renderContentInto,
} from './contentDom';
import {
  EMPTY_FORMAT,
  applyLink,
  exitEmptyQuote,
  applyMarkdownShortcut,
  clearFormatting,
  formatStateIn,
  insertPlainText,
  preferParagraphs,
  rangeIn,
  removeLink,
  restoreRange,
  sameFormat,
  setBlock,
  toggleMark,
  type FormatState,
} from './editorCommands';

// Stage 4 decision 9 — the ticket's rich text editor, our own (no editor library): a contentEditable with a
// fixed set of structures (contentDom.ts) and commands (editorCommands.ts). The stored value is our JSON;
// the DOM is built from it, read back by a walker, cleaned by projectRules.checkContent before it leaves.
// Paste / drop = plain text. Autosave: on leaving the editor and after `idleMs` without typing, only when the
// content changed; one save at a time (a change during a save is saved right after). A new stored value
// (someone else's edit) replaces the text when the editor isn't in use; while it is, it's offered instead
// ("Updated elsewhere — show it") so nobody's typing is overwritten.

export interface RichTextEditorHandle {
  focus: () => void;
  /** The content as the editor holds it now (cleaned), null when empty or over the limits */
  read: () => TaskContent | null;
  /** Save now (autosave mode) */
  flush: () => void;
}

export interface RichTextEditorProps {
  /** The stored content */
  value: TaskContent | null | undefined;
  /** Autosave — the cleaned content (null = empty); rejects with Error(<the server's sentence>) */
  onSave?: (content: TaskContent | null) => Promise<unknown>;
  /** Without onSave (a form not created yet): the content after each pause / on leaving the editor */
  onChange?: (content: TaskContent | null) => void;
  /** Accessible name (or labelledBy: the id of a visible label) */
  label: string;
  labelledBy?: string;
  placeholder?: string;
  idleMs?: number;
  headingBase?: number;
  /** A save failed after the editor went away (the drawer closed) — the last chance to tell the user */
  onLostChanges?: (message: string) => void;
  id?: string;
  className?: string;
}

type SaveStatus = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'error'; message: string };

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface ToolButton {
  id: string;
  label: string;
  icon?: IconName;
  glyph?: React.ReactNode;
  shortcut?: string;
  keys?: string;
  pressed?: boolean;
  run: () => void;
  separatorBefore?: boolean;
}

const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(function RichTextEditor(
  {
    value,
    onSave,
    onChange,
    label,
    labelledBy,
    placeholder: placeholderProp,
    idleMs = 1500,
    headingBase = DEFAULT_HEADING_BASE,
    onLostChanges,
    id,
    className = '',
  },
  ref
) {
  const t = useT();
  const words = t.editor;
  const placeholder = placeholderProp ?? words.placeholder;
  const reactId = React.useId();
  const baseId = id ?? `rte${reactId.replace(/:/g, '')}`;
  const editorId = `${baseId}-text`;
  const isMac = useIsMac();
  const mod = isMac ? '⌘' : 'Ctrl+';

  const wrapperRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  // What the server has, as far as we know (contentKey); what is being sent right now
  const incoming = useMemo(() => cleanContent(value), [value]);
  const incomingKey = contentKey(incoming);
  const savedKeyRef = useRef(incomingKey);
  const inFlightKeyRef = useRef<string | null>(null);
  const queuedRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);
  const mountedRef = useRef(false);
  const focusedRef = useRef(false);
  const lastRangeRef = useRef<Range | null>(null);
  const dragFromInsideRef = useRef(false);
  const linkRangeRef = useRef<Range | null>(null);

  // The latest props, for callbacks that outlive a render (timers, the unmount flush)
  const latest = useRef({ onSave, onChange, onLostChanges, headingBase, t });
  useEffect(() => {
    latest.current = { onSave, onChange, onLostChanges, headingBase, t };
  });

  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const [focused, setFocused] = useState(false);
  const [empty, setEmpty] = useState(isEmptyContent(incoming));
  const [format, setFormat] = useState<FormatState>(EMPTY_FORMAT);
  const [remote, setRemote] = useState<{ content: TaskContent | null } | null>(null);
  const [linkField, setLinkField] = useState<{ draft: string; editing: boolean; error: string } | null>(null);
  const [activeTool, setActiveTool] = useState(0);

  const updateEmpty = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    setEmpty(root.textContent === '' && !root.querySelector('li, h1, h2, h3, h4, h5, h6, blockquote'));
  }, []);

  const updateFormat = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const range = rangeIn(root);
    if (!range) return;
    lastRangeRef.current = range.cloneRange();
    const next = formatStateIn(root, latest.current.headingBase);
    setFormat((prev) => (sameFormat(prev, next) ? prev : next));
  }, []);

  /** The DOM read back, cleaned — or the limit it broke */
  const readNow = useCallback(() => {
    const root = rootRef.current;
    return root ? readContent(root, latest.current.headingBase, latest.current.t) : { content: null };
  }, []);

  // ---------------------------------------------------------------------------------------------------
  // Saving

  const flush = useCallback(async (): Promise<void> => {
    window.clearTimeout(timerRef.current);
    const { onSave: save, onChange: change } = latest.current;
    const result = readNow();
    if (!save) {
      if (change && result.error === undefined) change(result.content);
      return;
    }
    if (inFlightKeyRef.current !== null) {
      queuedRef.current = true;
      return;
    }
    if (result.error !== undefined) {
      setStatus({ kind: 'error', message: result.error });
      return;
    }
    const key = contentKey(result.content);
    if (key === savedKeyRef.current) {
      setStatus((prev) => (prev.kind === 'error' ? { kind: 'idle' } : prev));
      return;
    }
    inFlightKeyRef.current = key;
    if (mountedRef.current) setStatus({ kind: 'saving' });
    try {
      await save(result.content);
      savedKeyRef.current = key;
      if (mountedRef.current) {
        setStatus({ kind: 'saved' });
        setRemote(null); // what we just saved is what the server holds now
      }
    } catch (error) {
      const message = errorMessage(error, latest.current.t.editor.saveFallback);
      if (mountedRef.current) setStatus({ kind: 'error', message });
      else latest.current.onLostChanges?.(message);
    } finally {
      inFlightKeyRef.current = null;
      if (queuedRef.current && mountedRef.current) {
        queuedRef.current = false;
        void flush();
      }
    }
  }, [readNow]);

  const scheduleSave = useCallback(() => {
    window.clearTimeout(timerRef.current);
    const { onSave: save } = latest.current;
    timerRef.current = window.setTimeout(() => void flush(), save ? idleMs : Math.min(idleMs, 400));
  }, [flush, idleMs]);

  /** After every edit (typing, a command, a paste) */
  const afterEdit = useCallback(() => {
    if (rootRef.current) markBlockDirections(rootRef.current);
    updateEmpty();
    updateFormat();
    setStatus((prev) => (prev.kind === 'saved' ? { kind: 'idle' } : prev));
    scheduleSave();
  }, [scheduleSave, updateEmpty, updateFormat]);

  // ---------------------------------------------------------------------------------------------------
  // The DOM: built once from the stored value (and again when it changes elsewhere — see below)

  useBrowserLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    mountedRef.current = true;
    renderContentInto(root, incoming, latest.current.headingBase);
    savedKeyRef.current = incomingKey;
    updateEmpty();
    return () => {
      mountedRef.current = false;
      window.clearTimeout(timerRef.current);
      // Leaving with unsaved text (the drawer closed mid-pause): save it on the way out
      const { onSave: save, onLostChanges: lost, headingBase: base, t: last } = latest.current;
      if (!save || inFlightKeyRef.current !== null) return;
      const result = readContent(root, base, last);
      if (result.error !== undefined) {
        lost?.(result.error);
        return;
      }
      if (contentKey(result.content) === savedKeyRef.current) return;
      save(result.content).catch((error: unknown) => lost?.(errorMessage(error, last.editor.saveFallback)));
    };
    // Mount only: later values arrive through the effect below
  }, []);

  /** Shows a stored value in place of the current text */
  const showContent = useCallback(
    (content: TaskContent | null) => {
      const root = rootRef.current;
      if (!root) return;
      window.clearTimeout(timerRef.current);
      renderContentInto(root, content, latest.current.headingBase);
      savedKeyRef.current = contentKey(content);
      setRemote(null);
      setStatus({ kind: 'idle' });
      updateEmpty();
    },
    [updateEmpty]
  );

  // A new stored value
  useEffect(() => {
    if (incomingKey === savedKeyRef.current) {
      // Back to what we have saved: a change held aside meanwhile (shown on blur) is out of date
      setRemote(null);
      return;
    }
    if (incomingKey === inFlightKeyRef.current) {
      savedKeyRef.current = incomingKey; // our own save, seen through a refresh before its answer
      return;
    }
    const current = readNow();
    const currentKey = current.error === undefined ? contentKey(current.content) : null;
    if (currentKey === incomingKey) {
      savedKeyRef.current = incomingKey;
      setRemote(null);
      return;
    }
    const untouched = currentKey === savedKeyRef.current;
    if (!focusedRef.current && untouched && inFlightKeyRef.current === null) showContent(incoming);
    else setRemote({ content: incoming });
  }, [incoming, incomingKey, readNow, showContent]);

  // ---------------------------------------------------------------------------------------------------
  // Selection → toolbar state

  useEffect(() => {
    const onSelection = () => updateFormat();
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, [updateFormat]);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => rootRef.current?.focus(),
      read: () => {
        const result = readNow();
        return result.error === undefined ? result.content : null;
      },
      flush: () => void flush(),
    }),
    [flush, readNow]
  );

  // ---------------------------------------------------------------------------------------------------
  // Commands

  /** Runs a command on the editor's selection (focus back in the editor first — the toolbar may have it) */
  const run = useCallback(
    (command: (root: HTMLDivElement) => void) => {
      const root = rootRef.current;
      if (!root) return;
      if (document.activeElement !== root) {
        // The selection usually still sits in the text while a tool has focus; else the last one seen there
        const range = rangeIn(root)?.cloneRange() ?? lastRangeRef.current;
        root.focus({ preventScroll: true });
        if (range && root.contains(range.commonAncestorContainer)) restoreRange(range);
      }
      preferParagraphs();
      command(root);
      afterEdit();
    },
    [afterEdit]
  );

  const openLinkField = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const range = rangeIn(root) ?? lastRangeRef.current;
    linkRangeRef.current = range ? range.cloneRange() : null;
    const link = range ? formatStateIn(root, latest.current.headingBase).link : null;
    setLinkField({ draft: link?.getAttribute('href') ?? '', editing: !!link, error: '' });
  }, []);

  useEffect(() => {
    if (linkField && document.activeElement !== linkInputRef.current) linkInputRef.current?.focus();
    // Only when the field opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!linkField]);

  const closeLinkField = useCallback((refocus: boolean) => {
    setLinkField(null);
    if (!refocus) return;
    const root = rootRef.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    restoreRange(linkRangeRef.current);
  }, []);

  const applyLinkField = () => {
    if (!linkField) return;
    const draft = linkField.draft.trim();
    if (!draft) {
      if (linkField.editing) {
        closeLinkField(true);
        run((root) => removeLink(root));
      } else closeLinkField(true);
      return;
    }
    const href = normalizeLinkInput(draft);
    if (!href) {
      setLinkField({ ...linkField, error: words.linkInvalid });
      return;
    }
    closeLinkField(true);
    run((root) => applyLink(root, href, draft));
  };

  const removeLinkField = () => {
    closeLinkField(true);
    run((root) => removeLink(root));
  };

  // ---------------------------------------------------------------------------------------------------
  // Events on the editable

  const handleInput = (event: React.FormEvent<HTMLDivElement>) => {
    const native = event.nativeEvent as InputEvent;
    const root = rootRef.current;
    if (root && native.inputType === 'insertText' && (native.data === ' ' || native.data === '\u00A0') && !native.isComposing) {
      applyMarkdownShortcut(root, headingBase);
    }
    afterEdit();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const modKey = event.ctrlKey || event.metaKey;
    if (event.key === 'Enter' && !event.shiftKey && !modKey && !event.altKey && !event.nativeEvent.isComposing) {
      // Enter on an empty quote line leaves the quote (Chrome would start another quote line)
      const root = rootRef.current;
      if (root && exitEmptyQuote(root)) {
        event.preventDefault();
        afterEdit();
      }
      return;
    }
    if (!modKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'k' && !event.shiftKey) {
      event.preventDefault();
      openLinkField();
    } else if ((key === 'b' || key === 'i' || key === 'u') && !event.shiftKey) {
      event.preventDefault();
      run(() => toggleMark(key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'underline'));
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    // Plain text only — formatting from other apps (Word, Docs, web pages) never enters the editor
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    insertPlainText(text);
    afterEdit();
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (dragFromInsideRef.current) return; // moving text inside the editor: the browser's own move
    event.preventDefault();
    const text = event.dataTransfer.getData('text/plain');
    if (!text) return;
    const root = rootRef.current;
    if (!root) return;
    const doc = document as Document & {
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    };
    root.focus({ preventScroll: true });
    let range: Range | null = doc.caretRangeFromPoint?.(event.clientX, event.clientY) ?? null;
    if (!range && doc.caretPositionFromPoint) {
      const position = doc.caretPositionFromPoint(event.clientX, event.clientY);
      if (position) {
        range = document.createRange();
        range.setStart(position.offsetNode, position.offset);
      }
    }
    if (range && root.contains(range.startContainer)) restoreRange(range);
    insertPlainText(text);
    afterEdit();
  };

  // Focus in / out of the whole editor (text, toolbar, link field)
  const handleFocus = () => {
    if (!focusedRef.current) {
      focusedRef.current = true;
      setFocused(true);
    }
  };

  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && wrapperRef.current?.contains(next)) return;
    focusedRef.current = false;
    setFocused(false);
    setLinkField(null);
    void flush();
    const root = rootRef.current;
    // The window itself lost focus (another tab / app): keep the DOM — and the caret — as they are
    if (!root || (typeof document.hasFocus === 'function' && !document.hasFocus())) return;
    const result = readNow();
    if (result.error !== undefined) return;
    const key = contentKey(result.content);
    if (remote && key === savedKeyRef.current && inFlightKeyRef.current === null) {
      showContent(remote.content);
      return;
    }
    // Back to the clean shape (drops whatever the browser left behind: stray spans, divs, attributes)
    if (root.innerHTML !== canonicalMarkup(document, result.content, headingBase)) {
      renderContentInto(root, result.content, headingBase);
      updateEmpty();
    }
  };

  // ---------------------------------------------------------------------------------------------------
  // Toolbar

  const block = format.block;
  const tools: ToolButton[] = [
    { id: 'bold', label: words.bold, icon: 'bold', shortcut: `${mod}B`, keys: 'Control+B', pressed: format.bold, run: () => run(() => toggleMark('bold')) },
    { id: 'italic', label: words.italic, icon: 'italic', shortcut: `${mod}I`, keys: 'Control+I', pressed: format.italic, run: () => run(() => toggleMark('italic')) },
    { id: 'underline', label: words.underline, icon: 'underline', shortcut: `${mod}U`, keys: 'Control+U', pressed: format.underline, run: () => run(() => toggleMark('underline')) },
    { id: 'link', label: words.link, icon: 'link', shortcut: `${mod}K`, keys: 'Control+K', pressed: !!format.link, run: openLinkField },
    ...([1, 2, 3] as const).map<ToolButton>((level) => ({
      id: `h${level}`,
      label: words.heading(level),
      glyph: (
        // "H1" is a symbol: it reads the same in a Hebrew toolbar (not "1H")
        <span dir="ltr" className="inline-flex items-baseline font-semibold" aria-hidden="true">
          <Icon name="heading" className="h-4 w-4 self-center" />
          <span className="text-[12px] leading-none">{level}</span>
        </span>
      ),
      pressed: block === `heading${level}`,
      run: () => run((root) => setBlock(root, `heading${level}`, headingBase)),
      separatorBefore: level === 1,
    })),
    { id: 'bullet', label: words.bulletList, icon: 'list', pressed: block === 'bullet', run: () => run((root) => setBlock(root, 'bullet', headingBase)), separatorBefore: true },
    { id: 'numbered', label: words.numberedList, icon: 'list-ordered', pressed: block === 'numbered', run: () => run((root) => setBlock(root, 'numbered', headingBase)) },
    { id: 'quote', label: words.quote, icon: 'quote', pressed: block === 'quote', run: () => run((root) => setBlock(root, 'quote', headingBase)) },
    {
      id: 'clear',
      label: words.clearFormatting,
      glyph: (
        // A symbol like "H1": the same in both directions
        <span dir="ltr" className="relative font-display text-[15px] font-semibold leading-none" aria-hidden="true">
          T<span className="absolute -bottom-1 -end-1.5 text-[11px]">×</span>
        </span>
      ),
      run: () => run((root) => clearFormatting(root, headingBase)),
      separatorBefore: true,
    },
  ];
  const focusedTool = Math.min(activeTool, tools.length - 1);

  const handleToolbarKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    let next: number | null = null;
    if (event.key in keys) {
      // Visual order: in a right-to-left page the arrows swap
      const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
      next = (focusedTool + keys[event.key] * (rtl ? -1 : 1) + tools.length) % tools.length;
    } else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tools.length - 1;
    if (next === null) return;
    event.preventDefault();
    setActiveTool(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-tool]')[next]?.focus();
  };

  const showLinkInfo = focused && !linkField && format.link;
  const linkHref = format.link?.getAttribute('href') ?? '';

  return (
    <div ref={wrapperRef} onFocus={handleFocus} onBlur={handleBlur} className={className}>
      <div
        role="toolbar"
        aria-label={words.toolbar}
        aria-controls={editorId}
        onKeyDown={handleToolbarKey}
        className="mb-2 flex flex-wrap items-center gap-0.5 rounded-tm-sm border border-line bg-white/[0.02] p-1"
      >
        {tools.map((tool, i) => (
          <React.Fragment key={tool.id}>
            {tool.separatorBefore && <span aria-hidden="true" className="mx-1 h-5 w-px bg-line-strong" />}
            <button
              type="button"
              data-tool={tool.id}
              tabIndex={i === focusedTool ? 0 : -1}
              aria-label={tool.label}
              aria-pressed={tool.pressed === undefined ? undefined : tool.pressed}
              aria-keyshortcuts={tool.keys}
              title={tool.shortcut ? words.withShortcut(tool.label, tool.shortcut) : tool.label}
              // Keep the caret / selection in the text while clicking
              onMouseDown={(event) => event.preventDefault()}
              // The toolbar's tab stop follows keyboard focus (a mouse click never focuses a tool)
              onFocus={() => setActiveTool(i)}
              onClick={tool.run}
              className={`focus-ring grid h-9 min-w-9 place-items-center rounded-lg px-1.5 text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink ${
                tool.pressed ? 'bg-tone-primary/25 text-ink' : ''
              }`}
            >
              {tool.icon ? <Icon name={tool.icon} className="h-[18px] w-[18px]" strokeWidth={tool.id === 'bold' ? 2.25 : 1.9} /> : tool.glyph}
            </button>
          </React.Fragment>
        ))}
      </div>

      {linkField && (
        <div role="group" aria-label={words.link} className="mb-2 rounded-tm-sm border border-line-strong bg-surface-2 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <label htmlFor={`${baseId}-link`} className="sr-only">
              {words.linkAddress}
            </label>
            <input
              ref={linkInputRef}
              id={`${baseId}-link`}
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              dir="auto"
              value={linkField.draft}
              placeholder={words.linkPlaceholder}
              aria-invalid={linkField.error ? true : undefined}
              aria-describedby={linkField.error ? `${baseId}-link-error` : undefined}
              onChange={(event) => setLinkField({ ...linkField, draft: event.target.value, error: '' })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyLinkField();
                } else if (event.key === 'Escape') {
                  // Close the field only — not the drawer around the editor
                  event.preventDefault();
                  event.stopPropagation();
                  closeLinkField(true);
                }
              }}
              className="h-9 min-w-0 flex-1 basis-48 rounded-lg border border-line bg-white/[0.04] px-2.5 text-base text-ink outline-none placeholder:text-ink-faint focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-sm"
            />
            <button
              type="button"
              onClick={applyLinkField}
              className="focus-ring h-9 rounded-lg bg-grad px-3 text-sm font-semibold text-white hover:brightness-110"
            >
              {linkField.editing ? words.updateLink : words.addLink}
            </button>
            {linkField.editing && (
              <button
                type="button"
                onClick={removeLinkField}
                className="focus-ring h-9 rounded-lg px-3 text-sm font-medium text-ink-muted hover:bg-white/[0.06] hover:text-ink"
              >
                {words.removeLink}
              </button>
            )}
            <button
              type="button"
              onClick={() => closeLinkField(true)}
              aria-label={t.common.cancel}
              className="focus-ring grid h-9 w-9 place-items-center rounded-lg text-ink-muted hover:bg-white/[0.06] hover:text-ink"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
          {linkField.error && (
            <p id={`${baseId}-link-error`} role="alert" className="mt-1.5 text-xs text-red-300">
              {linkField.error}
            </p>
          )}
        </div>
      )}

      {remote && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-tm-sm border border-tone-yellow/30 bg-tone-yellow/10 px-3 py-2 text-[13px] text-ink">
          <Icon name="info" className="h-4 w-4 flex-none text-tone-yellow" />
          <span className="min-w-0 flex-1">{words.remoteChanged}</span>
          <button
            type="button"
            onClick={() => {
              showContent(remote.content);
              rootRef.current?.focus();
            }}
            className="focus-ring h-8 rounded-lg border border-tone-yellow/40 px-2.5 text-[13px] font-semibold text-tone-yellow hover:bg-tone-yellow/10"
          >
            {words.showRemote}
          </button>
        </div>
      )}

      <div className="relative">
        <div
          ref={rootRef}
          id={editorId}
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label={labelledBy ? undefined : label}
          aria-labelledby={labelledBy}
          aria-placeholder={placeholder}
          spellCheck
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onDrop={handleDrop}
          onDragStart={() => {
            dragFromInsideRef.current = true;
          }}
          onDragEnd={() => {
            dragFromInsideRef.current = false;
          }}
          className={`min-h-[9rem] cursor-text whitespace-pre-wrap rounded-tm-sm border border-line bg-white/[0.03] px-3 py-2.5 outline-none transition-colors hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary ${CONTENT_CLASS}`}
        />
        {empty && (
          <p aria-hidden="true" className="pointer-events-none absolute end-3 start-3 top-2.5 select-none text-base leading-relaxed text-ink-faint md:text-[15px]">
            {placeholder}
          </p>
        )}
      </div>

      {showLinkInfo && linkHref && (
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
          <Icon name="link" className="h-3.5 w-3.5 flex-none" />
          <a
            href={linkHref}
            target="_blank"
            rel="noopener noreferrer"
            onMouseDown={(event) => event.preventDefault()}
            dir="auto"
            className="focus-ring min-w-0 max-w-full truncate rounded text-blue-300 underline underline-offset-2 hover:text-blue-200"
          >
            {linkHref}
          </a>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openLinkField}
            className="focus-ring rounded px-1 font-medium text-ink hover:underline"
          >
            {words.editLink}
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => run((root) => removeLink(root))}
            className="focus-ring rounded px-1 font-medium text-ink hover:underline"
          >
            {words.removeLinkShort}
          </button>
        </div>
      )}

      {onSave && (
        <div className="mt-1.5 flex min-h-6 flex-wrap items-center justify-end gap-2 text-xs">
          <span role="status" aria-live="polite" className={status.kind === 'error' ? 'text-red-300' : 'text-ink-faint'}>
            {status.kind === 'saving'
              ? words.saving
              : status.kind === 'saved'
                ? words.saved
                : status.kind === 'error'
                  ? status.message === words.saveFallback
                    ? status.message // the fallback already says it: not after "Couldn’t save —"
                    : words.saveFailed(status.message)
                  : ''}
          </span>
          {status.kind === 'error' && (
            <button
              type="button"
              onClick={() => void flush()}
              className="focus-ring h-7 rounded-lg border border-line-strong px-2.5 font-semibold text-ink hover:bg-white/[0.06]"
            >
              {words.retry}
            </button>
          )}
        </div>
      )}
    </div>
  );
});

function isEmptyContent(content: TaskContent | null) {
  return !content || content.blocks.length === 0;
}

export default RichTextEditor;
