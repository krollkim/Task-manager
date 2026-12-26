/**
 * Time axis geometry for every chart on the Charts page. Buckets sit in equal slots across the
 * plot; marks (bars, line points), the HTML labels under the plot, the hover hit test and the
 * arrow keys all go through these functions, so the direction of time is decided in one place.
 *
 * `rtl` = time runs right → left (Hebrew: oldest at the right, newest at the left). The caller reads
 * it from the language — timeRunsRightToLeft(locale) in '@/i18n/locale' — so it follows a switch at once.
 */

/** Center of bucket `index` of `count`, as a fraction of the plot width measured from the left */
export function slotCenter(index: number, count: number, rtl = false): number {
  const fromStart = (index + 0.5) / count;
  return rtl ? 1 - fromStart : fromStart;
}

/** The bucket under a horizontal position (fraction of the width from the left edge) */
export function slotAt(fractionFromLeft: number, count: number, rtl = false): number {
  const fromStart = rtl ? 1 - fractionFromLeft : fractionFromLeft;
  return Math.min(count - 1, Math.max(0, Math.floor(fromStart * count)));
}

/** Arrow keys move along the axis as drawn: → is later in LTR, earlier in RTL. 0 = not an arrow. */
export function stepForArrow(key: string, rtl = false): -1 | 0 | 1 {
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  return key === forward ? 1 : key === back ? -1 : 0;
}

/** Which buckets get an axis label: every `every`-th one counted back from the newest (always labelled) */
export function labelledIndexes(count: number, every: number): number[] {
  const list: number[] = [];
  for (let i = count - 1; i >= 0; i -= every) list.unshift(i);
  return list;
}
