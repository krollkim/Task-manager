'use client';

import React, { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { useMediaQuery } from '@/hooks/useBrowser';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { PROJECT_COLOR_HEX } from '@/components/projects/projectVisuals';
import { MAX_MILESTONES, type Milestone } from '@/types/project';
import { daysBetween, milestoneSpan } from '@/lib/projectRules';
import { errorMessage } from '@/utils/error';
import { useLocale } from '@/i18n/LocaleContext';
import type { Locale } from '@/i18n/locale';
import type { Messages } from '@/i18n/messages';
import MilestoneSheet, { type SheetTarget } from './MilestoneSheet';
import {
  DEFAULT_ZOOM,
  TIMELINE_ZOOMS,
  WINDOW_CHUNK_PX,
  applySpanPatch,
  barGeometry,
  centeredOn,
  dayAtPx,
  dayStepForKey,
  daysForPointer,
  dragSpan,
  edgeStyle,
  farEdgeStyle,
  formatSpan,
  handleWidth,
  hiddenByToday,
  inWindow,
  isTodayTick,
  labelFits,
  passedThreshold,
  pxPerDayOf,
  renderWindow,
  sameSpan,
  scrollDelta,
  scrollLeftFor,
  scrolledFromStart,
  spanPatch,
  timelineRange,
  timelineTicks,
  todayPillShown,
  todayX,
  zoneAt,
  type DaySpan,
  type DragMode,
  type TimelineRange,
  type TimelineZoom,
} from './timelineScale';
import {
  STATE_TEXT_CLASS,
  barColors,
  buildMilestoneViews,
  datedRangeText,
  spanKeys,
  type DateOverrides,
  type MilestoneView,
} from './timelineModel';
import { PRIMARY_BTN, SECONDARY_BTN, SEG, segButton } from './timelineUi';

// Stage 4 — the project's milestones on a timeline (PT; CLAUDE.md "Timeline", decisions 7 + 10). Mounted by
// the project page with no props; everything comes from useProjectWorkspace(). A sticky names column + a
// horizontally scrolling time area: header ticks (HTML labels), a Today line, one bar per dated milestone
// filled by its progress, the state in words. Drag a bar (mouse / pen) to move it, its ends to resize; the
// milestone sheet is the touch / keyboard way (and ← / → on a focused row shift it by a day).
// Hand-drawn with positioned divs (no chart library). The direction of time follows the language (Hebrew:
// right → left, the names column on the right): timelineScale.edgeStyle & co. take the locale.

const HEADER_H = 60;
const UPPER_H = 24;
/** Saved moves stay drawn until the workspace has the new dates (or this long, whichever comes first) */
const SETTLED_TTL_MS = 15_000;
/** Keyboard moves are saved once the keys rest this long (one PATCH for several presses) */
const KEY_SAVE_DELAY_MS = 700;

interface Override {
  startDate: string | null;
  endDate: string | null;
  /** The stored dates when the move started: once the workspace has anything else, the override is done */
  from: { startDate: string | null; endDate: string | null };
  seq: number;
  settled: boolean;
}

interface DragState {
  id: string;
  pointerId: number;
  x: number;
  y: number;
  span: DaySpan;
  mode: DragMode;
  moved: boolean;
  preview: DaySpan;
}

// Layout effects measure and scroll; on the server (SSR of the page) a plain effect avoids React's warning
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface Latest {
  byId: Map<string, Milestone>;
  range: TimelineRange;
  ppd: number;
  width: number;
  todayKey: string;
  locale: Locale;
  t: Messages;
  updateMilestone: (id: string, patch: { startDate?: string | null; endDate?: string | null }) => Promise<Milestone>;
  toastError: (message: string) => void;
}

const dropIfSeq = (prev: Record<string, Override>, id: string, seq: number) => {
  if (prev[id]?.seq !== seq) return prev;
  const next = { ...prev };
  delete next[id];
  return next;
};

export default function ProjectTimeline() {
  const { project, milestones, tasks, todayKey, can, updateMilestone } = useProjectWorkspace();
  const toast = useToast();
  const { t, locale } = useLocale();
  const words = t.projects.timeline;
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const uid = useId();
  const canEdit = can.editProject;

  const [zoom, setZoom] = useState<TimelineZoom>(DEFAULT_ZOOM);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [drag, setDrag] = useState<{ id: string; span: DaySpan } | null>(null);
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [viewport, setViewport] = useState({ width: 0, from: 0, to: 4 * WINDOW_CHUNK_PX });
  const [announcement, setAnnouncement] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const observerRef = useRef<ResizeObserver | null>(null);
  const cornerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const seqRef = useRef(0);
  const keyMovesRef = useRef(new Map<string, { span: DaySpan; timer: number }>());
  const zoomAnchorRef = useRef<string | null>(null);
  const prevRangeRef = useRef<{ start: string; zoom: TimelineZoom } | null>(null);
  const didInitialScrollRef = useRef(false);
  // The latest values for event handlers and timers, so the callbacks below stay stable across renders
  const latestRef = useRef<Latest | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const orderRef = useRef<readonly string[]>([]);
  const openedRef = useRef<{ id: string | null; order: readonly string[] }>({ id: null, order: [] });

  const ppd = pxPerDayOf(zoom);
  const projectHex = PROJECT_COLOR_HEX[project.color] ?? PROJECT_COLOR_HEX.violet;

  // ----- Data
  const byId = useMemo(() => new Map(milestones.map((m) => [m._id, m])), [milestones]);

  const activeOverrides = useMemo(() => {
    const active: Record<string, { startDate: string | null; endDate: string | null }> = {};
    for (const [id, o] of Object.entries(overrides)) {
      const stored = byId.get(id);
      if (!stored) continue;
      // A saved move whose new dates have reached the workspace (or someone else's since) is done
      if (o.settled && (stored.startDate !== o.from.startDate || stored.endDate !== o.from.endDate)) continue;
      active[id] = { startDate: o.startDate, endDate: o.endDate };
    }
    return active as DateOverrides;
  }, [overrides, byId]);

  const views = useMemo(
    () => buildMilestoneViews(milestones, tasks, project.stages, todayKey, activeOverrides, locale, t),
    [milestones, tasks, project.stages, todayKey, activeOverrides, locale, t]
  );

  // While dragging, the dragged milestone shows its new dates everywhere (row text, state, bar)
  const shownViews = useMemo(() => {
    if (!drag) return views;
    const stored = byId.get(drag.id);
    if (!stored) return views;
    const base = { ...stored, ...activeOverrides[drag.id] };
    return buildMilestoneViews(
      milestones,
      tasks,
      project.stages,
      todayKey,
      { ...activeOverrides, [drag.id]: applySpanPatch(base, spanPatch(base, drag.span)) },
      locale,
      t
    );
  }, [drag, views, byId, activeOverrides, milestones, tasks, project.stages, todayKey, locale, t]);

  const dated = shownViews.filter((v) => v.span);
  const undated = shownViews.filter((v) => !v.span);
  const orderIds = useMemo(() => views.map((v) => v.milestone._id), [views]);
  useEffect(() => {
    orderRef.current = orderIds;
  }, [orderIds]);

  // The grid's range ignores a drag in progress (the grid mustn't shift under the pointer)
  const keys = useMemo(() => spanKeys(views), [views]);
  const fitted = useMemo(
    () => timelineRange(keys, todayKey, zoom, viewport.width, locale),
    [keys, todayKey, zoom, viewport.width, locale]
  );
  // While the page is open the grid only grows (per zoom): a teammate moving a milestone earlier adds days on
  // the left without taking any off the right, so the scroll compensation below always fits — the view stays
  // put instead of jumping (and a bar being dragged stays under the pointer)
  const [extent, setExtent] = useState<{ zoom: TimelineZoom; start: string; end: string } | null>(null);
  const sameZoom = extent !== null && extent.zoom === zoom;
  const rangeStart = sameZoom && extent.start < fitted.start ? extent.start : fitted.start;
  const rangeEnd = sameZoom && extent.end > fitted.end ? extent.end : fitted.end;
  if (!sameZoom || extent.start !== rangeStart || extent.end !== rangeEnd) setExtent({ zoom, start: rangeStart, end: rangeEnd });
  const range = useMemo(() => ({ start: rangeStart, end: rangeEnd, days: daysBetween(rangeStart, rangeEnd) + 1 }), [rangeStart, rangeEnd]);
  const ticks = useMemo(() => timelineTicks(range, zoom, locale, t), [range, zoom, locale, t]);
  const timeWidth = range.days * ppd;
  const todayPx = todayX(range, todayKey, ppd);
  const rangeText = datedRangeText(views, todayKey, locale);

  useIsomorphicLayoutEffect(() => {
    latestRef.current = { byId, range, ppd, width: viewport.width, todayKey, locale, t, updateMilestone, toastError: toast.error };
  });

  const announce = useCallback((text: string) => {
    // A trailing no-break space toggles so the same sentence twice is still announced
    setAnnouncement((prev) => (prev === text ? `${text}\u00a0` : text));
  }, []);

  // ----- Measuring + the rendered window
  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const width = Math.max(0, el.clientWidth - (cornerRef.current?.offsetWidth ?? 0));
    const { from, to } = renderWindow(scrolledFromStart(el.scrollLeft), width);
    setViewport((prev) => (prev.width === width && prev.from === from && prev.to === to ? prev : { width, from, to }));
  }, []);

  const attachScroller = useCallback(
    (el: HTMLDivElement | null) => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      scrollRef.current = el;
      if (el && typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => measure());
        observer.observe(el);
        observerRef.current = observer;
      }
    },
    [measure]
  );

  // First measurement → today in view; a new zoom keeps the day in the middle; the range growing at its
  // start (a milestone moved earlier) keeps what's on screen where it was
  useIsomorphicLayoutEffect(() => {
    const el = scrollRef.current;
    const prev = prevRangeRef.current;
    prevRangeRef.current = { start: range.start, zoom };
    if (!el || viewport.width === 0) return;
    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      el.scrollLeft = scrollLeftFor(todayPx, viewport.width, 1 / 3, locale);
      return;
    }
    if (prev && prev.zoom !== zoom && zoomAnchorRef.current) {
      const x = (daysBetween(range.start, zoomAnchorRef.current) + 0.5) * ppd;
      zoomAnchorRef.current = null;
      el.scrollLeft = scrollLeftFor(x, viewport.width, 0.5, locale);
    } else if (prev && prev.zoom === zoom && prev.start !== range.start) {
      el.scrollLeft += scrollDelta(daysBetween(range.start, prev.start) * ppd, locale);
    }
  }, [range.start, zoom, ppd, viewport.width, todayPx, locale]);

  // A switch of language flips the direction of time (and may move the week start): back to today, like the
  // first view — after the effect above, so this one wins
  const localeRef = useRef(locale);
  useIsomorphicLayoutEffect(() => {
    if (localeRef.current === locale) return;
    localeRef.current = locale;
    const el = scrollRef.current;
    if (el && viewport.width > 0) el.scrollLeft = scrollLeftFor(todayPx, viewport.width, 1 / 3, locale);
  }, [locale, todayPx, viewport.width]);

  const changeZoom = (next: TimelineZoom) => {
    if (next === zoom) return;
    const el = scrollRef.current;
    if (el && viewport.width > 0) zoomAnchorRef.current = dayAtPx(range, scrolledFromStart(el.scrollLeft) + viewport.width / 2, ppd);
    setZoom(next);
  };

  const jumpToToday = () => {
    scrollRef.current?.scrollTo({ left: scrollLeftFor(todayPx, viewport.width, 1 / 3, locale), behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  // ----- Saving a new span (drag, keyboard)
  const commitSpan = useCallback(
    async (id: string, span: DaySpan, fromKeyboard = false) => {
      const latest = latestRef.current;
      const stored = latest?.byId.get(id);
      if (!latest || !stored) return;
      const patch = spanPatch(stored, span);
      const dates = applySpanPatch(stored, patch);
      const from = { startDate: stored.startDate, endDate: stored.endDate };
      const seq = ++seqRef.current;
      if (dates.startDate === from.startDate && dates.endDate === from.endDate) {
        setOverrides((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        return;
      }
      setOverrides((prev) => ({ ...prev, [id]: { ...dates, from, seq, settled: false } }));
      // Each arrow key already announced its dates; a drag says them once, here
      if (!fromKeyboard) announce(`${stored.name}: ${formatSpan(span, latest.todayKey, latest.locale)}`);
      try {
        await latest.updateMilestone(id, patch);
        setOverrides((prev) => (prev[id]?.seq === seq ? { ...prev, [id]: { ...prev[id], settled: true } } : prev));
        window.setTimeout(() => setOverrides((prev) => dropIfSeq(prev, id, seq)), SETTLED_TTL_MS);
      } catch (error) {
        setOverrides((prev) => dropIfSeq(prev, id, seq));
        const words = latest.t.projects.timeline;
        latest.toastError(errorMessage(error, words.moveFailed));
        const back = milestoneSpan(from);
        announce(words.moveFailedAnnounce(stored.name, back ? formatSpan(back, latest.todayKey, latest.locale) : null));
      }
    },
    [announce]
  );

  const flushKeyMove = useCallback(
    (id: string) => {
      const pending = keyMovesRef.current.get(id);
      if (!pending) return;
      window.clearTimeout(pending.timer);
      keyMovesRef.current.delete(id);
      void commitSpan(id, pending.span, true);
    },
    [commitSpan]
  );

  // Leaving the page within the keyboard save delay still saves the move
  useEffect(() => {
    const moves = keyMovesRef.current;
    return () => {
      for (const id of [...moves.keys()]) flushKeyMove(id);
    };
  }, [flushKeyMove]);

  // ----- Rows: keyboard + focus
  const onRowKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, view: MilestoneView) => {
      const step = dayStepForKey(event.key, locale);
      if (step === 0 || !canEdit || !view.span || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const id = view.milestone._id;
      const stored = latestRef.current?.byId.get(id);
      if (!stored) return;
      const moves = keyMovesRef.current;
      const pending = moves.get(id) ?? { span: view.span, timer: 0 };
      window.clearTimeout(pending.timer);
      pending.span = dragSpan(pending.span, 'move', step * (event.shiftKey ? 7 : 1));
      const dates = applySpanPatch(stored, spanPatch(stored, pending.span));
      const seq = ++seqRef.current;
      setOverrides((prev) => ({
        ...prev,
        [id]: { ...dates, from: { startDate: stored.startDate, endDate: stored.endDate }, seq, settled: false },
      }));
      announce(`${view.milestone.name}: ${formatSpan(pending.span, todayKey, locale)}`);
      pending.timer = window.setTimeout(() => flushKeyMove(id), KEY_SAVE_DELAY_MS);
      moves.set(id, pending);
    },
    [announce, canEdit, flushKeyMove, todayKey, locale]
  );

  const onRowFocus = useCallback((event: React.FocusEvent<HTMLButtonElement>, view: MilestoneView) => {
    const el = scrollRef.current;
    const latest = latestRef.current;
    if (!el || !latest || !view.span || latest.width === 0) return;
    let keyboard = false;
    try {
      keyboard = event.currentTarget.matches(':focus-visible');
    } catch {
      keyboard = false;
    }
    if (!keyboard) return;
    // Tabbing through the rows brings each bar into view
    const geo = barGeometry(view.span, latest.range, latest.ppd);
    const from = scrolledFromStart(el.scrollLeft);
    const visible = geo.x >= from && geo.x + Math.min(geo.width, latest.width / 2) <= from + latest.width;
    if (!visible) el.scrollLeft = scrollLeftFor(geo.x, latest.width, 0.15, latest.locale);
  }, []);

  // ----- Bars: pointer drag
  const onBarPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, view: MilestoneView) => {
      suppressClickRef.current = false;
      if (!canEdit || !view.span || event.button !== 0 || event.pointerType === 'touch') return;
      flushKeyMove(view.milestone._id);
      const box = event.currentTarget.getBoundingClientRect();
      const mode = zoneAt(event.clientX - box.left, box.width, locale);
      event.preventDefault(); // no text selection while dragging
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // an untrusted / synthetic pointer — moves still arrive while over the bar
      }
      dragRef.current = {
        id: view.milestone._id,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        span: view.span,
        mode,
        moved: false,
        preview: view.span,
      };
    },
    [canEdit, flushKeyMove, locale]
  );

  const onBarPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      const dx = event.clientX - d.x;
      if (!d.moved && !passedThreshold(dx, event.clientY - d.y)) return;
      if (!d.moved) {
        d.moved = true;
        setDrag({ id: d.id, span: d.span });
      }
      const latest = latestRef.current;
      const next = dragSpan(d.span, d.mode, daysForPointer(dx, latest?.ppd ?? pxPerDayOf(DEFAULT_ZOOM), latest?.locale));
      if (!sameSpan(next, d.preview)) {
        d.preview = next;
        setDrag({ id: d.id, span: next });
      }
    },
    []
  );

  const endDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      dragRef.current = null;
      if (!d.moved) return; // a click: onClick opens the sheet
      suppressClickRef.current = true;
      setDrag(null);
      if (commit && !sameSpan(d.preview, d.span)) void commitSpan(d.id, d.preview);
    },
    [commitSpan]
  );
  const onBarPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => endDrag(event, true), [endDrag]);
  const onBarPointerCancel = useCallback((event: React.PointerEvent<HTMLDivElement>) => endDrag(event, false), [endDrag]);

  // Escape cancels a drag in progress
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !dragRef.current) return;
      dragRef.current = null;
      suppressClickRef.current = true;
      setDrag(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dragging]);

  // ----- The sheet
  const openSheet = useCallback((mode: 'create' | 'edit', id: string | null = null) => {
    openedRef.current = { id, order: orderRef.current };
    setSheet((prev) => ({ open: true, mode, id, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);
  const openMilestone = useCallback((id: string) => openSheet('edit', id), [openSheet]);
  const onBarClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>, id: string) => {
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }
      // The row's button takes focus first, so closing the sheet hands focus back to it (the bar has none)
      event.currentTarget.closest('li')?.querySelector('button')?.focus({ preventScroll: true });
      openMilestone(id);
    },
    [openMilestone]
  );
  const closeSheet = useCallback(() => setSheet((prev) => (prev ? { ...prev, open: false } : prev)), []);
  const afterSheetClose = useCallback(() => {
    setSheet((prev) => (prev && !prev.open ? null : prev));
    // react-modal has handed focus back to what opened the sheet. When that's gone — the milestone was
    // deleted, or the empty state's button gave way to the grid — focus would sit on <body>: a new milestone,
    // the one that was open, a neighbour (next, else previous) or the heading takes it instead
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      const root = sectionRef.current;
      if (!root) return;
      const { id, order } = openedRef.current;
      const now = orderRef.current;
      const at = id ? order.indexOf(id) : -1;
      const candidates = [
        ...now.filter((x) => !order.includes(x)),
        ...(at >= 0 ? [id as string, ...order.slice(at + 1), ...order.slice(0, at).reverse()] : now),
      ];
      for (const candidate of candidates) {
        const key = CSS.escape(candidate);
        const button = root.querySelector<HTMLElement>(`[data-milestone="${key}"] button, [data-milestone-chip="${key}"] button`);
        if (button) {
          button.focus();
          return;
        }
      }
      root.querySelector<HTMLElement>('h2')?.focus();
    });
  }, []);
  const sheetView = sheet?.mode === 'edit' ? views.find((v) => v.milestone._id === sheet.id) ?? null : null;

  // ----- Render
  const headingId = `${uid}-heading`;
  const hintId = `${uid}-hint`;
  const undatedId = `${uid}-undated`;
  const atLimit = milestones.length >= MAX_MILESTONES;
  const summary = [
    words.count(milestones.length),
    rangeText,
    undated.length > 0 && dated.length > 0 ? words.undatedCount(undated.length) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const newButton = canEdit && (
    <button
      type="button"
      onClick={() => openSheet('create')}
      disabled={atLimit}
      title={atLimit ? words.maxMilestones(MAX_MILESTONES) : undefined}
      className={PRIMARY_BTN}
    >
      <Icon name="plus" className="h-4 w-4" />
      {t.projects.newMilestone}
    </button>
  );

  const lowerTicks = inWindow(ticks.lower, ppd, viewport.from, viewport.to);
  const upperSegments = inWindow(ticks.upper, ppd, viewport.from, viewport.to);
  const lines = inWindow(ticks.lines, ppd, viewport.from, viewport.to);
  const weekends = inWindow(ticks.weekends, ppd, viewport.from, viewport.to);

  return (
    <section ref={sectionRef} aria-labelledby={headingId} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} tabIndex={-1} className="font-display text-lg font-bold text-ink focus:outline-none">
            {t.projects.milestones}
          </h2>
          {milestones.length > 0 && <p className="text-sm text-ink-muted">{summary}</p>}
        </div>
        {milestones.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {dated.length > 0 && (
              <>
                <div className={SEG} role="group" aria-label={words.zoomLabel}>
                  {TIMELINE_ZOOMS.map((z) => (
                    <button key={z.id} type="button" aria-pressed={zoom === z.id} onClick={() => changeZoom(z.id)} className={segButton(zoom === z.id)}>
                      {words.zoom[z.id]}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={jumpToToday} className={SECONDARY_BTN}>
                  <Icon name="today" className="h-4 w-4" />
                  {words.jumpToToday}
                </button>
              </>
            )}
            {newButton}
          </div>
        )}
      </div>

      {milestones.length === 0 ? (
        <div className="rounded-tm-lg border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-white/[0.05] text-ink-muted">
            <Icon name="flag" className="h-5 w-5" />
          </span>
          <p className="mt-3 font-display text-base font-semibold text-ink">{words.emptyTitle}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">{canEdit ? words.emptyCanEdit : words.emptyReadOnly}</p>
          {newButton && <div className="mt-4 flex justify-center">{newButton}</div>}
        </div>
      ) : (
        <div className="overflow-hidden rounded-tm-lg border border-line bg-surface shadow-card [--tl-name-w:148px] md:[--tl-name-w:224px] xl:[--tl-name-w:256px]">
          {dated.length === 0 ? (
            <p className="flex items-start gap-2 px-4 py-5 text-sm text-ink-muted">
              <Icon name="calendar" className="mt-0.5 h-4 w-4 flex-none" />
              {canEdit ? words.noneDatedCanEdit : words.noneDated}
            </p>
          ) : (
            <div ref={attachScroller} onScroll={measure} className="relative max-h-[min(72vh,680px)] overflow-auto overscroll-x-contain">
              <div className="relative" style={{ width: `calc(var(--tl-name-w) + ${timeWidth}px)` }}>
                {/* Header: corner + ticks (decorative — every row's button says its dates) */}
                <div className="sticky top-0 z-30 flex border-b border-line-strong bg-surface">
                  <div
                    ref={cornerRef}
                    className="sticky start-0 z-40 flex w-[var(--tl-name-w)] shrink-0 items-end border-e border-line bg-surface px-3 pb-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal"
                    style={{ height: HEADER_H }}
                  >
                    {t.projects.milestone}
                  </div>
                  <div aria-hidden="true" className="relative shrink-0 select-none" style={{ width: timeWidth, height: HEADER_H }}>
                    <span className="absolute inset-x-0 h-px bg-white/[0.07]" style={{ top: UPPER_H }} />
                    {upperSegments.map((segment) => (
                      <div
                        key={segment.key}
                        className="absolute top-0 border-line"
                        style={{
                          ...edgeStyle(segment.offset * ppd, locale),
                          width: segment.days * ppd,
                          height: UPPER_H,
                          borderInlineStartWidth: segment.offset > 0 ? 1 : 0,
                        }}
                      >
                        {labelFits(segment.label, segment.days * ppd) && (
                          <span className="sticky start-[var(--tl-name-w)] inline-block whitespace-nowrap px-2 pt-1 text-xs font-semibold text-ink">
                            {segment.label}
                          </span>
                        )}
                      </div>
                    ))}
                    {lowerTicks.map((tick) => {
                      if (isTodayTick(tick, zoom, todayKey)) {
                        // Weeks: today's own column is the label — "Today" over its date
                        return (
                          <span
                            key={tick.key}
                            className="absolute z-10 flex flex-col items-center whitespace-nowrap rounded-tm-sm border border-tone-pink/60 bg-[#3a2440] px-1 text-xs font-semibold leading-4 text-pink-100"
                            style={{ ...centeredOn(todayPx, locale), top: UPPER_H + 1 }}
                          >
                            <span>{words.today}</span>
                            <span className="tabular-nums">{tick.label}</span>
                          </span>
                        );
                      }
                      return tick.label && (zoom === 'weeks' || labelFits(tick.label, tick.days * ppd)) && !hiddenByToday(tick, ppd, zoom, todayPx) ? (
                        <span
                          key={tick.key}
                          className={`absolute flex flex-col whitespace-nowrap text-xs leading-4 ${
                            zoom === 'weeks' ? 'items-center' : 'px-1.5'
                          } ${tick.weekend ? 'text-ink-faint' : 'text-ink-muted'}`}
                          style={{ ...edgeStyle(tick.offset * ppd, locale), top: UPPER_H + 2, width: zoom === 'weeks' ? ppd : undefined }}
                        >
                          {tick.sub && <span className="text-[12px] leading-4">{tick.sub}</span>}
                          <span className="tabular-nums">{tick.label}</span>
                        </span>
                      ) : null;
                    })}
                    {todayPillShown(zoom) && (
                      <span
                        className="absolute bottom-1 z-10 whitespace-nowrap rounded-full border border-tone-pink/60 bg-[#3a2440] px-1.5 text-xs font-semibold leading-[18px] text-pink-100"
                        style={centeredOn(todayPx, locale)}
                      >
                        {words.today}
                      </span>
                    )}
                  </div>
                </div>

                {/* Body: grid lines + today line behind the rows */}
                <div className="relative">
                  <div aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ insetInlineStart: 'var(--tl-name-w)', width: timeWidth }}>
                    {weekends.map((band) => (
                      <span
                        key={band.key}
                        className="absolute inset-y-0 bg-white/[0.025]"
                        style={{ ...edgeStyle(band.offset * ppd, locale), width: band.days * ppd }}
                      />
                    ))}
                    {lines.map((line) => (
                      <span
                        key={line.key}
                        className={`absolute inset-y-0 w-px ${line.strong ? 'bg-white/[0.11]' : 'bg-white/[0.05]'}`}
                        style={edgeStyle(line.offset * ppd, locale)}
                      />
                    ))}
                    <span className="absolute inset-y-0 z-[1] w-0.5 bg-tone-pink/80" style={centeredOn(todayPx, locale)} />
                  </div>

                  <ol aria-label={words.listLabel} className="relative">
                    {dated.map((view) => (
                      <TimelineRow
                        key={view.milestone._id}
                        view={view}
                        rangeStart={range.start}
                        ppd={ppd}
                        timeWidth={timeWidth}
                        projectHex={projectHex}
                        canEdit={canEdit}
                        dragging={drag?.id === view.milestone._id}
                        hintId={canEdit ? hintId : undefined}
                        onOpen={openMilestone}
                        onKeyDown={onRowKeyDown}
                        onFocus={onRowFocus}
                        onBlur={flushKeyMove}
                        onBarPointerDown={onBarPointerDown}
                        onBarPointerMove={onBarPointerMove}
                        onBarPointerUp={onBarPointerUp}
                        onBarPointerCancel={onBarPointerCancel}
                        onBarClick={onBarClick}
                      />
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          )}

          {undated.length > 0 && (
            <div className="border-t border-line px-3 py-3">
              <p id={undatedId} className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal">
                {t.projects.undated}
              </p>
              <ul aria-labelledby={undatedId} className="flex flex-wrap gap-2">
                {undated.map((view) => (
                  <li key={view.milestone._id} className="min-w-0" data-milestone-chip={view.milestone._id}>
                    <button
                      type="button"
                      onClick={() => openMilestone(view.milestone._id)}
                      aria-label={view.label}
                      className="focus-ring inline-flex h-9 max-w-full items-center gap-2 rounded-full border border-line-strong bg-white/[0.04] pe-3 ps-1.5 text-sm text-ink transition-colors hover:bg-white/[0.08]"
                    >
                      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/[0.08] px-1 text-xs font-semibold tabular-nums text-ink-muted">
                        {view.number}
                      </span>
                      <span dir="auto" className="min-w-0 truncate font-medium">
                        {view.milestone.name}
                      </span>
                      <span className="whitespace-nowrap text-xs text-ink-muted">{view.percentText}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {canEdit && (
        <p id={hintId} className="sr-only">
          {words.keyboardHint}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {sheet && (
        <MilestoneSheet target={sheet} view={sheetView} orderIds={orderIds} onRequestClose={closeSheet} onAfterClose={afterSheetClose} />
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------

interface TimelineRowProps {
  view: MilestoneView;
  rangeStart: string;
  ppd: number;
  timeWidth: number;
  projectHex: string;
  canEdit: boolean;
  dragging: boolean;
  hintId: string | undefined;
  onOpen: (id: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>, view: MilestoneView) => void;
  onFocus: (event: React.FocusEvent<HTMLButtonElement>, view: MilestoneView) => void;
  onBlur: (id: string) => void;
  onBarPointerDown: (event: React.PointerEvent<HTMLDivElement>, view: MilestoneView) => void;
  onBarPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onBarPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
  onBarPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => void;
  onBarClick: (event: React.MouseEvent<HTMLDivElement>, id: string) => void;
}

/** One milestone: the sticky name cell (the row's one button) + its bar. Memoized — scrolling doesn't redraw rows. */
const TimelineRow = memo(function TimelineRow({
  view,
  rangeStart,
  ppd,
  timeWidth,
  projectHex,
  canEdit,
  dragging,
  hintId,
  onOpen,
  onKeyDown,
  onFocus,
  onBlur,
  onBarPointerDown,
  onBarPointerMove,
  onBarPointerUp,
  onBarPointerCancel,
  onBarClick,
}: TimelineRowProps) {
  const { t, locale } = useLocale();
  const { milestone, span, state, current } = view;
  if (!span) return null;
  const geo = barGeometry(span, { start: rangeStart }, ppd);
  const colors = barColors(state, projectHex);
  const ratio = view.progress.ratio ?? 0;
  const handle = canEdit ? handleWidth(geo.width) : 0;
  const tint = current ? 'shadow-[inset_0_0_0_999px_rgba(62,94,234,0.09)]' : '';

  return (
    <li className="group flex h-[60px] md:h-[52px]" data-milestone={milestone._id}>
      <div className={`sticky start-0 z-20 w-[var(--tl-name-w)] shrink-0 border-b border-e border-line bg-surface ${tint}`}>
        {current && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-tone-primary" />}
        <button
          type="button"
          onClick={() => onOpen(milestone._id)}
          onKeyDown={(event) => onKeyDown(event, view)}
          onFocus={(event) => onFocus(event, view)}
          onBlur={() => onBlur(milestone._id)}
          aria-label={view.label}
          aria-describedby={hintId}
          className="focus-ring flex h-full w-full items-center gap-2.5 px-3 text-start focus-visible:![outline-offset:-3px]"
        >
          <span
            aria-hidden="true"
            className={`grid h-6 min-w-6 shrink-0 place-items-center rounded-md px-1 text-xs font-semibold tabular-nums ${
              current ? 'bg-tone-primary/30 text-indigo-100' : 'bg-white/[0.06] text-ink-muted'
            }`}
          >
            {view.number}
          </span>
          <span aria-hidden="true" className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span dir="auto" className="truncate text-sm font-semibold text-ink">
                {milestone.name}
              </span>
              {current && (
                <span className="shrink-0 rounded-full bg-tone-primary/30 px-1.5 text-xs font-semibold leading-[18px] text-indigo-100">
                  {t.projects.now}
                </span>
              )}
            </span>
            <span className="block truncate text-xs leading-4 text-ink-muted">
              {view.rowDateText}
              <span className="hidden md:inline"> · {view.daysText}</span>
            </span>
            <span className="block text-xs leading-4 text-ink-muted md:hidden">{view.daysText}</span>
          </span>
        </button>
      </div>

      <div className={`relative shrink-0 border-b border-line ${tint}`} style={{ width: timeWidth }}>
        <div
          aria-hidden="true"
          data-bar={milestone._id}
          onPointerDown={(event) => onBarPointerDown(event, view)}
          onPointerMove={onBarPointerMove}
          onPointerUp={onBarPointerUp}
          onPointerCancel={onBarPointerCancel}
          onLostPointerCapture={onBarPointerCancel}
          onClick={(event) => onBarClick(event, milestone._id)}
          className={`group/bar absolute top-1/2 z-[2] h-[22px] -translate-y-1/2 select-none overflow-hidden rounded-md ${
            canEdit ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-pointer'
          } ${
            dragging
              ? 'ring-2 ring-white/80 shadow-card'
              : current
                ? 'ring-2 ring-white/40 group-focus-within:ring-white/90'
                : 'group-focus-within:ring-2 group-focus-within:ring-white/90'
          }`}
          style={{
            ...edgeStyle(geo.x, locale),
            width: geo.width,
            backgroundColor: colors.track,
            border: `${state === 'overdue' ? 2 : 1}px solid ${colors.border}`,
          }}
        >
          <span className="absolute inset-y-0" style={{ ...edgeStyle(0, locale), width: `${ratio * 100}%`, backgroundColor: colors.fill }} />
          {state === 'done' && geo.width >= 20 && (
            <Icon name="check" strokeWidth={2.5} className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0d2418]" style={edgeStyle(4, locale)} />
          )}
          {handle > 0 && (
            <>
              <span className="absolute inset-y-0 cursor-ew-resize" style={{ ...edgeStyle(0, locale), width: handle }}>
                <span className="absolute inset-x-0 inset-y-1 mx-auto w-0.5 rounded bg-white/0 transition-colors group-hover/bar:bg-white/75" />
              </span>
              <span className="absolute inset-y-0 cursor-ew-resize" style={{ ...farEdgeStyle(0, locale), width: handle }}>
                <span className="absolute inset-x-0 inset-y-1 mx-auto w-0.5 rounded bg-white/0 transition-colors group-hover/bar:bg-white/75" />
              </span>
            </>
          )}
        </div>

        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 z-[2] -translate-y-1/2 whitespace-nowrap text-xs"
          style={edgeStyle(geo.x + geo.width + 8, locale)}
        >
          {dragging ? (
            <span className="rounded-md border border-line-strong bg-surface-3 px-1.5 py-0.5 font-semibold tabular-nums text-ink">
              {view.rowDateText} · {view.daysText}
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              {state === 'done' && <Icon name="check" className="h-3.5 w-3.5 text-emerald-300" />}
              <span className="font-semibold tabular-nums text-ink">{view.percentText}</span>
              <span className="text-ink-faint">·</span>
              <span className={STATE_TEXT_CLASS[state]}>{t.projects.milestoneState[state]}</span>
            </span>
          )}
        </span>
      </div>
    </li>
  );
});
