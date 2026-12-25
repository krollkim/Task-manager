import { DEFAULT_HEADING_BASE } from './contentDom';

// The editor's commands on the live selection. Chrome's document.execCommand does the editing wherever it
// can (deprecated, still supported everywhere, and it keeps the browser's own undo / redo); the shape it
// leaves behind is whatever the browser likes — the walker in contentDom.ts reads it back into our format.
// Block commands first leave a list / heading / quote, so nothing nests (Chrome would put a list inside a
// heading, or a heading around a list).

export type BlockKind = 'paragraph' | 'heading1' | 'heading2' | 'heading3' | 'quote' | 'bullet' | 'numbered';

export interface FormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  block: BlockKind;
  /** The link the caret is in (the whole of it), or null */
  link: HTMLAnchorElement | null;
}

export const EMPTY_FORMAT: FormatState = { bold: false, italic: false, underline: false, block: 'paragraph', link: null };

export const sameFormat = (a: FormatState, b: FormatState) =>
  a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.block === b.block && a.link === b.link;

const exec = (command: string, value?: string) => {
  try {
    return document.execCommand(command, false, value);
  } catch {
    return false;
  }
};

const queryState = (command: string) => {
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
};

/** The selection's range when it lies inside `root`, else null */
export function rangeIn(root: HTMLElement): Range | null {
  const selection = root.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return root.contains(range.commonAncestorContainer) ? range : null;
}

export function restoreRange(range: Range | null) {
  if (!range) return;
  const selection = document.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

const elementOf = (node: Node | null): Element | null =>
  !node ? null : node.nodeType === 1 ? (node as Element) : node.parentElement;

/** The nearest ancestor of the caret (inside root) matching the selector */
function closestIn(root: HTMLElement, node: Node | null, selector: string): Element | null {
  const found = elementOf(node)?.closest(selector) ?? null;
  return found && found !== root && root.contains(found) ? found : null;
}

function blockKindAt(root: HTMLElement, node: Node | null, base: number): BlockKind {
  const li = closestIn(root, node, 'li');
  if (li) return li.parentElement?.nodeName === 'OL' ? 'numbered' : 'bullet';
  const heading = closestIn(root, node, 'h1, h2, h3, h4, h5, h6');
  if (heading) {
    const level = Number(heading.nodeName.slice(1)) - base + 1;
    return level >= 3 ? 'heading3' : level === 2 ? 'heading2' : 'heading1';
  }
  if (closestIn(root, node, 'blockquote')) return 'quote';
  return 'paragraph';
}

/** Marks / block / link at the caret (or the selection's start) */
export function formatStateIn(root: HTMLElement, base = DEFAULT_HEADING_BASE): FormatState {
  const range = rangeIn(root);
  if (!range) return EMPTY_FORMAT;
  const anchor = range.startContainer;
  return {
    bold: queryState('bold'),
    italic: queryState('italic'),
    underline: queryState('underline'),
    block: blockKindAt(root, anchor, base),
    link: (closestIn(root, anchor, 'a[href]') as HTMLAnchorElement | null) ?? (closestIn(root, range.endContainer, 'a[href]') as HTMLAnchorElement | null),
  };
}

export const toggleMark = (mark: 'bold' | 'italic' | 'underline') => exec(mark);

/** Out of a list (Chrome toggles the list it's in off) */
function leaveList(kind: BlockKind) {
  if (kind === 'bullet') exec('insertUnorderedList');
  else if (kind === 'numbered') exec('insertOrderedList');
}

const HEADING_LEVEL: Partial<Record<BlockKind, 1 | 2 | 3>> = { heading1: 1, heading2: 2, heading3: 3 };

/** Turns the caret's block(s) into `kind` — or back into a paragraph when they already are */
export function setBlock(root: HTMLElement, kind: BlockKind, base = DEFAULT_HEADING_BASE) {
  const current = formatStateIn(root, base).block;
  const target: BlockKind = current === kind ? 'paragraph' : kind;
  if (target === 'bullet' || target === 'numbered') {
    if (current === 'bullet' || current === 'numbered') {
      // Another list type: Chrome converts it; the same type was handled as "back to a paragraph" above
      exec(target === 'bullet' ? 'insertUnorderedList' : 'insertOrderedList');
      return;
    }
    if (current !== 'paragraph') exec('formatBlock', 'p');
    exec(target === 'bullet' ? 'insertUnorderedList' : 'insertOrderedList');
    return;
  }
  if (current === 'bullet' || current === 'numbered') {
    leaveList(current);
    if (target === 'paragraph') return;
  }
  if (target === 'paragraph') exec('formatBlock', 'p');
  else if (target === 'quote') exec('formatBlock', 'blockquote');
  else exec('formatBlock', `h${Math.min(6, base + (HEADING_LEVEL[target] ?? 1) - 1)}`);
}

/** Selects the whole link element (so link / unlink act on all of it, not just where the caret is) */
export function selectNode(node: Node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  restoreRange(range);
}

/**
 * Makes the selection a link to `href` (already checked by the caller). A collapsed caret inside a link edits
 * that link; a collapsed caret elsewhere inserts the address as typed (`label`, else `href`) as the link text.
 */
export function applyLink(root: HTMLElement, href: string, label?: string) {
  const range = rangeIn(root);
  if (!range) return;
  const link = formatStateIn(root).link;
  if (range.collapsed && link) {
    selectNode(link);
  } else if (range.collapsed) {
    const text = label?.trim() || href;
    exec('insertText', text);
    const selection = document.getSelection();
    // Back over the text just typed (Selection.modify: supported by every engine, not in a standard yet)
    const modify = (selection as Selection & { modify?: (a: string, d: string, g: string) => void } | null)?.modify;
    if (!selection || !modify) return;
    for (let i = 0; i < Array.from(text).length; i++) modify.call(selection, 'extend', 'backward', 'character');
  }
  exec('createLink', href);
  // Leave the caret after the link, so typing on doesn't extend it
  document.getSelection()?.collapseToEnd();
}

export function removeLink(root: HTMLElement) {
  const state = formatStateIn(root);
  if (state.link) selectNode(state.link);
  exec('unlink');
  document.getSelection()?.collapseToEnd();
}

/** Enter on an empty quote line: that line becomes a paragraph (returns whether it did) */
export function exitEmptyQuote(root: HTMLElement): boolean {
  const range = rangeIn(root);
  if (!range || !range.collapsed) return false;
  const quote = closestIn(root, range.startContainer, 'blockquote');
  if (!quote || (quote.textContent ?? '').replace(/\u00A0/g, ' ').trim()) return false;
  exec('formatBlock', 'p');
  return true;
}

/** Bold / italic / underline and links off; a heading or quote back to a paragraph (lists stay) */
export function clearFormatting(root: HTMLElement, base = DEFAULT_HEADING_BASE) {
  const range = rangeIn(root);
  if (!range) return;
  const state = formatStateIn(root, base);
  if (range.collapsed && state.link) selectNode(state.link);
  exec('removeFormat');
  exec('unlink');
  if (state.block !== 'paragraph' && state.block !== 'bullet' && state.block !== 'numbered') exec('formatBlock', 'p');
}

/** Plain text in at the caret (paste / drop): lines become paragraphs — Chrome splits them like Enter does */
export function insertPlainText(text: string) {
  const clean = text.replace(/\r\n?/g, '\n');
  if (clean) exec('insertText', clean);
}

/** Use <p> for new paragraphs (Chrome's default is <div>) */
export function preferParagraphs() {
  exec('defaultParagraphSeparator', 'p');
  exec('styleWithCSS', 'false');
}

// ---------------------------------------------------------------------------------------------------------
// Markdown-style shortcuts typed at the start of a paragraph: "# " "## " "### " "- " "* " "1. " "> "

const SHORTCUTS: Array<[RegExp, BlockKind]> = [
  [/^###[ \u00A0]$/, 'heading3'],
  [/^##[ \u00A0]$/, 'heading2'],
  [/^#[ \u00A0]$/, 'heading1'],
  [/^[-*][ \u00A0]$/, 'bullet'],
  [/^1[.)][ \u00A0]$/, 'numbered'],
  [/^>[ \u00A0]$/, 'quote'],
];

/**
 * The innermost block the caret is in, or root itself for loose text. Innermost: Chrome nests what follows a
 * list inside the paragraph the list was made in (<p><ul>…</ul><p>typed</p></p>) until the editor tidies up.
 */
function caretBlock(root: HTMLElement, node: Node): Element {
  let el = elementOf(node);
  while (el && el !== root && !/^(P|DIV|H[1-6]|BLOCKQUOTE|LI|UL|OL)$/.test(el.nodeName)) el = el.parentElement;
  return el ?? root;
}

/**
 * After a space was typed: if the paragraph's text before the caret is one of the shortcuts, remove it and
 * turn the paragraph into that block. Returns whether it did.
 */
export function applyMarkdownShortcut(root: HTMLElement, base = DEFAULT_HEADING_BASE): boolean {
  const range = rangeIn(root);
  if (!range || !range.collapsed) return false;
  if (formatStateIn(root, base).block !== 'paragraph') return false;
  const block = caretBlock(root, range.startContainer);
  if (block !== root && !/^(P|DIV)$/.test(block.nodeName)) return false;
  const before = document.createRange();
  if (block === root) {
    // Loose text straight in the editor: from the start of its text node
    if (range.startContainer.nodeType !== 3) return false;
    before.setStart(range.startContainer, 0);
  } else {
    before.setStart(block, 0);
  }
  before.setEnd(range.startContainer, range.startOffset);
  const typed = before.toString();
  const match = SHORTCUTS.find(([pattern]) => pattern.test(typed));
  if (!match) return false;
  restoreRange(before);
  exec('delete');
  setBlock(root, match[1], base);
  return true;
}
