/**
 * Time axis geometry for every chart on the Charts page. Buckets sit in equal slots across the
 * plot; marks (bars, line points), the HTML labels under the plot, the hover hit test and the
 * arrow keys all go through these functions, so the direction of time is decided in one place.
 */

/**
 * THE one switch for the direction of time. The UI is LTR today: oldest at the left, newest at
 * the right. If Hebrew / RTL comes back, read the document direction here (hydration-safe, e.g.
 * useSyncExternalStore in the caller) and every chart, label and key flips with it.
 */
export const timeRunsRightToLeft = (): boolean => false;

/** Center of bucket `index` of `count`, as a fraction of the plot width measured from the left */
export function slotCenter(index: number, count: number): number {
  const fromStart = (index + 0.5) / count;
  return timeRunsRightToLeft() ? 1 - fromStart : fromStart;
}

/** The bucket under a horizontal position (fraction of the width from the left edge) */
export function slotAt(fractionFromLeft: number, count: number): number {
  const fromStart = timeRunsRightToLeft() ? 1 - fractionFromLeft : fractionFromLeft;
  return Math.min(count - 1, Math.max(0, Math.floor(fromStart * count)));
}

/** Arrow keys move along the axis as drawn: → is later in LTR, earlier in RTL. 0 = not an arrow. */
export function stepForArrow(key: string): -1 | 0 | 1 {
  const forward = timeRunsRightToLeft() ? 'ArrowLeft' : 'ArrowRight';
  const back = timeRunsRightToLeft() ? 'ArrowRight' : 'ArrowLeft';
  return key === forward ? 1 : key === back ? -1 : 0;
}

/** Which buckets get an axis label: every `every`-th one counted back from the newest (always labelled) */
export function labelledIndexes(count: number, every: number): number[] {
  const list: number[] = [];
  for (let i = count - 1; i >= 0; i -= every) list.unshift(i);
  return list;
}
