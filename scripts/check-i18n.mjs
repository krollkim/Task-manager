#!/usr/bin/env node
// Stage 5 checks, no dependencies:  node scripts/check-i18n.mjs [--list] [folder or file ...]   (default: app)
//
//  1. Physical direction in styles: Tailwind classes (ml- pr- left- text-right border-l rounded-r translate-x
//     space-x …) and CSS (margin-left, right:, translateX(…)). Use logical ones (ms- pe- start- text-end
//     border-s rounded-e …, margin-inline-start, inset-inline-end) or an rtl: variant.
//  2. English UI text left in components (.tsx): JSX text, aria-label / placeholder / title / alt / label
//     attributes, toast and confirm calls with a literal string. A heuristic — it can miss text built in
//     code and flag a word that isn't UI; read the --list output, don't chase the number blindly.
//
// Not flagged: rtl: / ltr: variants (deliberate), safe-area insets (physical on purpose), centring with
// left-1/2 + -translate-x-1/2 (same in both directions), and any line marked `i18n-ok` (say why).
// Exit 1 when anything is found.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const args = process.argv.slice(2);
const list = args.includes('--list');
const roots = args.filter((arg) => !arg.startsWith('--'));
const ROOT = process.cwd();

const files = [];
const walk = (path) => {
  const stat = statSync(path);
  if (stat.isDirectory()) {
    for (const name of readdirSync(path)) if (name !== 'node_modules' && !name.startsWith('.')) walk(join(path, name));
  } else if (['.ts', '.tsx', '.css'].includes(extname(path))) files.push(path);
};
for (const root of roots.length ? roots : ['app']) walk(join(ROOT, root));

// A Tailwind token with optional variants and a leading ! or -
const PHYSICAL_CLASS =
  /(?<![\w\-[])((?:[\w\-[\]&:>*=.'"()]+:)*)!?-?((?:ml|mr|pl|pr|left|right|scroll-ml|scroll-mr|scroll-pl|scroll-pr|space-x|divide-x|translate-x)-[\w./[\]%()+,#-]+|(?:border-[lr]|rounded-(?:[lr]|tl|tr|bl|br))(?:-[\w./[\]%()+,#-]+)?|text-(?:left|right)|float-(?:left|right)|clear-(?:left|right))(?![\w-])/g;
const PHYSICAL_CSS = /\b(?:margin|padding|border|scroll-margin|scroll-padding)-(?:left|right)\b|(?<![\w-])(?:left|right)\s*:|translateX\(|border-(?:top|bottom)-(?:left|right)-radius/g;
const ALLOWED_TOKEN = /safe-area-inset|^left-1\/2$|^-?translate-x-1\/2$|^translate-x-0$/;

const TEXT_ATTR = /\b(?:aria-label|placeholder|title|alt|label)=(["'])(?=[^"']*[A-Za-z]{2})[^"']*\1/g;
const TOAST_CALL = /\btoast\.(?:success|error|info)\(\s*[`'"]|\bconfirm\w*\(\s*\{\s*title:\s*[`'"]/g;
const JSX_TEXT_INLINE = />\s*([A-Za-z][^<>{}]*[A-Za-z][^<>{}]*)</g;
const TEXT_LINE = /^[A-Z][A-Za-z0-9 ,.'’!?…:;()&/-]*$/;
const NOT_TEXT = new Set(['Task Manager', 'Ctrl K', 'Ctrl', 'K']);

const physical = [];
const english = [];
for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const isCss = file.endsWith('.css');
  lines.forEach((line, index) => {
    if (line.includes('i18n-ok')) return;
    const where = `${rel}:${index + 1}`;
    if (isCss) {
      for (const match of line.matchAll(PHYSICAL_CSS)) physical.push(`${where}  ${match[0]}`);
      return;
    }
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*') || code.startsWith('import ')) return;
    for (const match of line.matchAll(PHYSICAL_CLASS)) {
      const [, variants, token] = match;
      if (/(^|:)(rtl|ltr):/.test(variants) || ALLOWED_TOKEN.test(token)) continue;
      physical.push(`${where}  ${match[0].trim()}`);
    }
    if (!file.endsWith('.tsx')) return;
    for (const match of line.matchAll(TEXT_ATTR)) {
      if (!NOT_TEXT.has(match[0].slice(match[0].indexOf('=') + 2, -1))) english.push(`${where}  ${match[0]}`);
    }
    for (const match of line.matchAll(TOAST_CALL)) english.push(`${where}  ${match[0]}…`);
    for (const match of line.matchAll(JSX_TEXT_INLINE)) {
      const text = match[1].trim();
      if (!NOT_TEXT.has(text) && !/^[\w.]+$/.test(text)) english.push(`${where}  ${text}`);
    }
    if (TEXT_LINE.test(code) && code.includes(' ') && !NOT_TEXT.has(code)) english.push(`${where}  ${code}`);
  });
}

const summary = (hits) => {
  const perFile = new Map();
  for (const hit of hits) {
    const file = hit.slice(0, hit.indexOf(':'));
    perFile.set(file, (perFile.get(file) ?? 0) + 1);
  }
  return [...perFile].sort((a, b) => b[1] - a[1]);
};

for (const [title, hits] of [
  ['Physical direction', physical],
  ['English UI text', english],
]) {
  console.log(`\n${title}: ${hits.length}`);
  if (list) for (const hit of hits) console.log(`  ${hit}`);
  else for (const [file, count] of summary(hits)) console.log(`  ${String(count).padStart(4)}  ${file}`);
}
process.exitCode = physical.length || english.length ? 1 : 0;
