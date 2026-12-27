import type { ContentBlock, TaskContent, TextRun } from '@/types/project';
import { checkContent, isSafeHref } from '@/lib/projectRules';
import type { Messages } from '@/i18n/messages';
import { loadedMessages } from '@/i18n/messages/loaded';

// Stage 4 decision 9 — the editor's two directions between our content format and the editable DOM.
//
// Content → DOM: built with createElement / createTextNode only (never innerHTML with user text), in the
// shapes Chrome's own editing commands produce (<b> <i> <u> <a>, <p>, <hN>, <blockquote>, <ul>/<ol><li>),
// so typing and execCommand keep extending the same structures.
// DOM → content: a walker that keeps only our structures — paragraph, heading 1–3, quote, bullet / numbered
// list items, bold / italic / underline, links that pass isSafeHref, line breaks (<br> or a newline in the
// pre-wrapped text) — and turns everything else into plain text: unknown elements are read through for their
// text, attributes are never read except a link's href (and a <b> / <i> that says "normal"), script / style /
// media are dropped. Nested lists are flattened into their outer list. The result goes through
// projectRules.checkContent, so whatever the DOM holds, what leaves the editor is something the server accepts.

/** Content headings sit below the surrounding page's: level 1 → <h4>, 2 → <h5>, 3 → <h6> by default */
export const DEFAULT_HEADING_BASE = 4;

const headingTag = (level: 1 | 2 | 3, base: number) => `h${Math.min(6, Math.max(1, base + level - 1))}`;

// ---------------------------------------------------------------------------------------------------------
// Content → DOM

function runNode(doc: Document, run: TextRun): Node {
  const fragment = doc.createDocumentFragment();
  run.text.split('\n').forEach((part, i) => {
    if (i > 0) fragment.append(doc.createElement('br'));
    if (part) fragment.append(doc.createTextNode(part));
  });
  let node: Node = fragment;
  const wrap = (tag: string) => {
    const el = doc.createElement(tag);
    el.append(node);
    node = el;
  };
  if (run.underline) wrap('u');
  if (run.italic) wrap('i');
  if (run.bold) wrap('b');
  if (run.href && isSafeHref(run.href)) {
    const a = doc.createElement('a');
    a.setAttribute('href', run.href);
    a.append(node);
    node = a;
  }
  return node;
}

/** A block's inline content; an empty block or one ending in a line break gets the placeholder <br> browsers use */
function fillRuns<T extends HTMLElement>(el: T, runs: readonly TextRun[]): T {
  for (const run of runs) el.append(runNode(el.ownerDocument, run));
  const text = runs.map((run) => run.text).join('');
  if (text === '' || text.endsWith('\n')) el.append(el.ownerDocument.createElement('br'));
  return el;
}

function blockElement(doc: Document, tag: string): HTMLElement {
  const el = doc.createElement(tag);
  el.setAttribute('dir', 'auto');
  return el;
}

function blockNode(doc: Document, block: ContentBlock, base: number): HTMLElement {
  switch (block.type) {
    case 'paragraph':
      return fillRuns(blockElement(doc, 'p'), block.runs);
    case 'heading':
      return fillRuns(blockElement(doc, headingTag(block.level, base)), block.runs);
    case 'quote':
      return fillRuns(blockElement(doc, 'blockquote'), block.runs);
    case 'bullet':
    case 'numbered': {
      const list = doc.createElement(block.type === 'bullet' ? 'ul' : 'ol');
      const items = block.items.length > 0 ? block.items : [[]];
      for (const item of items) list.append(fillRuns(blockElement(doc, 'li'), item));
      return list;
    }
  }
}

/** An empty paragraph — where the caret goes in an empty editor */
export function emptyParagraph(doc: Document): HTMLElement {
  return fillRuns(blockElement(doc, 'p'), []);
}

/** Replaces the children of `root` with the content (no content → one empty paragraph) */
export function renderContentInto(root: HTMLElement, content: TaskContent | null | undefined, base = DEFAULT_HEADING_BASE) {
  const doc = root.ownerDocument;
  const nodes: Node[] = (content?.blocks ?? []).map((block) => blockNode(doc, block, base));
  if (nodes.length === 0) nodes.push(emptyParagraph(doc));
  root.replaceChildren(...nodes);
}

const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, blockquote, li, div';

/**
 * Blocks the browser's editing commands just made (a list, a heading, a quote) come without dir="auto": give
 * them one, so each block reads in its own text's direction while typing too (a Hebrew line next to an
 * English one). Only adds an attribute — the structure, the caret and the undo history stay as they are.
 */
export function markBlockDirections(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>(TEXT_BLOCKS).forEach((el) => {
    if (!el.hasAttribute('dir')) el.setAttribute('dir', 'auto');
  });
}

/** The DOM the content renders to, as HTML text (only to compare shapes — never inserted anywhere) */
export function canonicalMarkup(doc: Document, content: TaskContent | null | undefined, base = DEFAULT_HEADING_BASE) {
  const box = doc.createElement('div');
  renderContentInto(box, content, base);
  return box.innerHTML;
}

// ---------------------------------------------------------------------------------------------------------
// DOM → content

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

/** Dropped with everything inside (no text of theirs is content) */
const SKIP = new Set([
  'SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'APPLET', 'SVG', 'MATH',
  'CANVAS', 'VIDEO', 'AUDIO', 'IMG', 'PICTURE', 'SOURCE', 'TRACK', 'MAP', 'AREA', 'HEAD', 'TITLE', 'META',
  'LINK', 'BASE', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'BUTTON', 'DIALOG', 'PORTAL', 'SLOT', 'WBR', 'XML',
]);

/** Elements that start a new block (everything else is read as inline text) */
const BLOCK = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'DL', 'DT', 'DD', 'PRE',
  'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'ADDRESS',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'CAPTION', 'COLGROUP', 'DETAILS', 'SUMMARY', 'FORM',
  'FIELDSET', 'LEGEND', 'HR', 'CENTER', 'BODY', 'HTML', 'MENU', 'HGROUP', 'SEARCH', 'OPTGROUP',
]);

type Marks = Pick<TextRun, 'bold' | 'italic' | 'underline' | 'href'>;

const tagOf = (node: Node) => node.nodeName.toUpperCase();
const isElement = (node: Node): node is Element => node.nodeType === ELEMENT_NODE;
const isBlockElement = (node: Node) => isElement(node) && BLOCK.has(tagOf(node));
/** Dropped: the list above, and namespaced Office markup (<o:p>, <w:WordDocument>…) */
const isSkipped = (tag: string) => SKIP.has(tag) || tag.includes(':');

/** An inline element with a block somewhere inside (Google Docs wraps a whole paste in one <b>) */
function holdsBlock(el: Element): boolean {
  for (const child of Array.from(el.children)) {
    const tag = tagOf(child);
    if (isSkipped(tag)) continue;
    if (BLOCK.has(tag) || holdsBlock(child)) return true;
  }
  return false;
}

/** Collects text runs, merging neighbours with the same marks */
class RunBuilder {
  runs: TextRun[] = [];

  add(raw: string, marks: Marks) {
    // Non-breaking spaces browsers put in place of typed spaces are just spaces
    const text = raw.replace(/\u00A0/g, ' ');
    if (!text) return;
    const last = this.runs[this.runs.length - 1];
    if (last && !!last.bold === !!marks.bold && !!last.italic === !!marks.italic && !!last.underline === !!marks.underline && (last.href ?? '') === (marks.href ?? '')) {
      last.text += text;
      return;
    }
    const run: TextRun = { text };
    if (marks.bold) run.bold = true;
    if (marks.italic) run.italic = true;
    if (marks.underline) run.underline = true;
    if (marks.href) run.href = marks.href;
    this.runs.push(run);
  }

  get text() {
    return this.runs.map((run) => run.text).join('');
  }

  /** A line break between two blocks read as inline (a <p> inside a list item…) — never two in a row */
  separate() {
    const text = this.text;
    if (text && !text.endsWith('\n')) this.add('\n', {});
  }

  /**
   * The block's runs. A block's last line break never shows (browsers keep a placeholder <br> — or a newline in
   * pre-wrapped text — so an empty last line stays visible), so one trailing newline is dropped.
   */
  finish(): TextRun[] {
    const last = this.runs[this.runs.length - 1];
    if (last && last.text.endsWith('\n')) {
      last.text = last.text.slice(0, -1);
      if (!last.text) this.runs.pop();
    }
    return this.runs;
  }
}

/** <b style="font-weight: normal"> (what some apps wrap everything in) isn't bold */
const saysNormal = (el: Element, property: 'fontWeight' | 'fontStyle') => {
  const value = (el as HTMLElement).style?.[property];
  return !!value && /^(normal|lighter|[1-5]00)$/.test(value);
};

/** The marks inside an inline element */
function marksFor(el: Element, tag: string, marks: Marks): Marks {
  const next: Marks = { ...marks };
  if ((tag === 'B' || tag === 'STRONG') && !saysNormal(el, 'fontWeight')) next.bold = true;
  if ((tag === 'I' || tag === 'EM') && !saysNormal(el, 'fontStyle')) next.italic = true;
  if (tag === 'U' || tag === 'INS') next.underline = true;
  if (tag === 'A') {
    const href = el.getAttribute('href');
    if (isSafeHref(href)) next.href = href;
    else delete next.href; // an unsafe inner link is plain text, even inside a safe one
  }
  return next;
}

function readInline(node: Node, marks: Marks, out: RunBuilder) {
  if (node.nodeType === TEXT_NODE) {
    out.add((node as Text).data, marks);
    return;
  }
  if (!isElement(node)) return;
  const tag = tagOf(node);
  if (isSkipped(tag)) return;
  if (tag === 'BR') {
    out.add('\n', marks);
    return;
  }
  if (tag === 'HR') {
    out.separate();
    return;
  }
  const next = marksFor(node, tag, marks);
  const block = BLOCK.has(tag);
  if (block) out.separate();
  node.childNodes.forEach((child) => readInline(child, next, out));
  if (block) out.separate();
}

/** What inline text inside a container becomes */
type Context = { type: 'paragraph' } | { type: 'quote' } | { type: 'heading'; level: 1 | 2 | 3 };

function blockFor(context: Context, runs: TextRun[]): ContentBlock {
  return context.type === 'heading' ? { type: 'heading', level: context.level, runs } : { type: context.type, runs };
}

function headingLevel(tag: string, base: number): 1 | 2 | 3 {
  const n = Number(tag.slice(1)) - base + 1;
  return n >= 3 ? 3 : n === 2 ? 2 : 1;
}

/** A list's items, nested lists flattened into it (their items follow the item they were in) */
function readListItems(list: Element, items: TextRun[][]) {
  let loose = new RunBuilder(); // inline content sitting straight in the list (not in an <li>)
  const flushLoose = () => {
    if (loose.text.trim()) items.push(loose.finish());
    loose = new RunBuilder();
  };
  list.childNodes.forEach((child) => {
    if (isElement(child) && tagOf(child) === 'LI') {
      flushLoose();
      const runs = new RunBuilder();
      const nested: Element[] = [];
      child.childNodes.forEach((part) => {
        const tag = tagOf(part);
        if (tag === 'UL' || tag === 'OL') nested.push(part as Element);
        else readInline(part, {}, runs);
      });
      items.push(runs.finish());
      nested.forEach((inner) => readListItems(inner, items));
    } else if (isElement(child) && (tagOf(child) === 'UL' || tagOf(child) === 'OL')) {
      flushLoose();
      readListItems(child, items);
    } else {
      readInline(child, {}, loose);
    }
  });
  flushLoose();
}

/**
 * Blocks of a container. Inline content between blocks becomes a block of the context's type (when it holds
 * any text); block children are read with their own context: a heading → heading, a blockquote → quote, a
 * list → a list wherever it sits (Chrome puts lists inside <p> and <h*>), anything else keeps the context.
 * An explicit block element with nothing in it is an empty block (a blank line the user left). An inline
 * element with blocks inside is read through, as if its children sat in the container (its marks reach its
 * inline text only).
 */
function readBlocks(container: Element, context: Context, base: number, out: ContentBlock[], explicit: boolean) {
  const before = out.length;
  let inline = new RunBuilder();
  const flushInline = () => {
    if (inline.text.trim()) out.push(blockFor(context, inline.finish()));
    inline = new RunBuilder();
  };
  const visit = (child: Node, marks: Marks) => {
    if (isElement(child) && !isBlockElement(child) && !isSkipped(tagOf(child)) && holdsBlock(child)) {
      const next = marksFor(child, tagOf(child), marks);
      child.childNodes.forEach((part) => visit(part, next));
      return;
    }
    if (!isElement(child) || !isBlockElement(child)) {
      readInline(child, marks, inline);
      return;
    }
    flushInline();
    const tag = tagOf(child);
    if (tag === 'HR') return;
    if (tag === 'UL' || tag === 'OL') {
      const items: TextRun[][] = [];
      readListItems(child, items);
      out.push({ type: tag === 'UL' ? 'bullet' : 'numbered', items });
      return;
    }
    let inner: Context = context;
    if (/^H[1-6]$/.test(tag)) inner = { type: 'heading', level: headingLevel(tag, base) };
    else if (tag === 'BLOCKQUOTE') inner = { type: 'quote' };
    readBlocks(child, inner, base, out, true);
  };
  container.childNodes.forEach((child) => visit(child, {}));
  flushInline();
  if (explicit && out.length === before && context.type !== 'heading') out.push(blockFor(context, []));
}

/** The editable DOM → content as the walker reads it (before checkContent) */
export function readContentRaw(root: Element, base = DEFAULT_HEADING_BASE): TaskContent {
  const blocks: ContentBlock[] = [];
  readBlocks(root, { type: 'paragraph' }, base, blocks, false);
  return { v: 1, blocks };
}

export type ReadResult = { content: TaskContent | null; error?: undefined } | { content?: undefined; error: string };

/**
 * The editable DOM → content to store: the walker's reading, cleaned by checkContent (runs merged, empty
 * headings / lists and leading / trailing empty paragraphs dropped). Empty → null. An error only when the
 * content is over the limits (e.g. more than 100 KB).
 */
export function readContent(root: Element, base = DEFAULT_HEADING_BASE, m: Messages = loadedMessages()): ReadResult {
  const checked = checkContent(readContentRaw(root, base), m);
  return checked.error !== undefined ? { error: checked.error } : { content: checked.value ?? null };
}

/** Stored content in the same clean form (what the editor compares against) — invalid stored content → null */
export function cleanContent(content: TaskContent | null | undefined): TaskContent | null {
  if (!content) return null;
  const checked = checkContent(content);
  return checked.error !== undefined ? null : checked.value ?? null;
}

/** One string per content value, for "did it change?" */
export const contentKey = (content: TaskContent | null | undefined) => (content ? JSON.stringify(content) : '');
