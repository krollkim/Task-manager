// How ticket content looks — one set of classes for the editor (contentEditable) and the read-only view, so
// a ticket reads the same while editing and after. Headings are h4 / h5 / h6 by default (below the drawer's
// h2 title and h3 section headings), sized for a side panel. Logical borders / padding (border-s, ps) so a
// Hebrew block (dir="auto") gets its quote bar on the right. A list item indents on its own start side
// (margin on the <li>, not padding on the list): a Hebrew item's marker sits on the right even in an English
// list, and an English item's on the left in a Hebrew page.

export const CONTENT_CLASS = [
  'space-y-2.5 text-base leading-relaxed text-ink md:text-[15px] [overflow-wrap:anywhere]',
  // While editing, Chrome nests blocks inside a paragraph (a list made in a <p>, what's typed after it) until
  // the editor tidies up on leaving: the same gap between those (inline children ignore a top margin)
  '[&_p>*+*]:mt-2.5 [&_div>*+*]:mt-2.5',
  '[&_h4]:pt-1.5 [&_h4]:font-display [&_h4]:text-lg [&_h4]:font-bold [&_h4]:leading-snug',
  '[&_h5]:pt-1 [&_h5]:font-display [&_h5]:text-base [&_h5]:font-bold [&_h5]:leading-snug',
  '[&_h6]:text-[15px] [&_h6]:font-semibold [&_h6]:leading-snug [&_h6]:text-ink',
  '[&_blockquote]:border-s-2 [&_blockquote]:border-line-strong [&_blockquote]:ps-3 [&_blockquote]:text-ink-muted',
  '[&_ul]:list-disc [&_ol]:list-decimal [&_li]:ms-6 [&_li+li]:mt-1 [&_li]:ps-0.5',
  '[&_a]:text-blue-300 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-blue-200',
  '[&_b]:font-bold [&_strong]:font-bold [&_u]:underline [&_u]:underline-offset-2',
].join(' ');
