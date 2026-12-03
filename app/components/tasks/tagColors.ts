import { tagKey } from '@/components/tasks/tagRules';

// A tag's color comes from its text, so "design" looks the same on every card, board and device without
// storing anything. Color is never the only signal: the label is always printed on the pill.
// Tones from the design palette; pill text uses a lighter shade where the token itself is under 4.5:1 on its
// own 12% tint over the card (measured on surface-2: blue 5.6, yellow 6.2, green 5.5, rose 5.7, pink 6.1,
// purple 6.6, indigo 5.7). Lavender is left out (4.5 — and it's the team badge's color).
// Full class strings so Tailwind's JIT sees every one.
const TAG_TONES = [
  { pill: 'bg-tone-blue/[0.12] border-tone-blue/30 text-blue-300', dot: 'bg-tone-blue' },
  { pill: 'bg-tone-yellow/[0.12] border-tone-yellow/30 text-tone-yellow', dot: 'bg-tone-yellow' },
  { pill: 'bg-tone-green/[0.12] border-tone-green/30 text-tone-green', dot: 'bg-tone-green' },
  { pill: 'bg-tone-rose/[0.12] border-tone-rose/30 text-rose-300', dot: 'bg-tone-rose' },
  { pill: 'bg-tone-pink/[0.12] border-tone-pink/30 text-pink-300', dot: 'bg-tone-pink' },
  { pill: 'bg-tone-purple/[0.12] border-tone-purple/40 text-purple-300', dot: 'bg-tone-purple' },
  { pill: 'bg-tone-indigo/[0.12] border-tone-indigo/40 text-indigo-300', dot: 'bg-tone-indigo' },
] as const;

export type TagTone = (typeof TAG_TONES)[number];

/** FNV-1a over UTF-16 units: tiny, stable across runs and machines, spreads short words well */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The same tone for every spelling of a tag ("Design" = "design") */
export const tagTone = (tag: string): TagTone => TAG_TONES[hash(tagKey(tag)) % TAG_TONES.length];

export const TAG_TONE_COUNT = TAG_TONES.length;
