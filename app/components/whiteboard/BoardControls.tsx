'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { WB_COLORS, type WbColor } from '@/types/whiteboard';
import { useT } from '@/i18n/LocaleContext';
import { COLOR_STYLES, STROKE_WIDTHS, TEXT_SIZES } from './palette';
import { TOOLS, type Tool } from './tools';
import { WbIcon, type WbIconName } from './WhiteboardIcons';
import type { SaveState } from './syncEngine';

// The whiteboard's floating controls: tool rail, style bar, zoom, sync status. Presentational only — the
// board (Whiteboard.tsx) owns the state.

export const PANEL = 'bg-surface/95 backdrop-blur-[10px] border border-line-strong rounded-tm shadow-card';

const iconButton = (pressed = false) =>
  `focus-ring grid h-[38px] w-[38px] flex-none place-items-center rounded-tm-sm text-[18px] md:h-10 md:w-10 transition-colors disabled:pointer-events-none disabled:opacity-35 ${
    pressed
      ? 'bg-tone-primary text-white shadow-[0_4px_12px_-4px_rgba(62,94,234,0.8)]'
      : 'text-ink-muted hover:bg-white/[0.06] hover:text-ink'
  }`;

function RailButton({
  icon,
  label,
  shortcut,
  pressed,
  disabled,
  onClick,
  className = '',
  mirror = false,
}: {
  icon: WbIconName;
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
  /** Flip the icon in Hebrew (undo / redo point back / forward in the reading direction) */
  mirror?: boolean;
}) {
  const name = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={name}
      aria-keyshortcuts={shortcut?.replace(/Ctrl /g, 'Control+').replace(/ /g, '+')}
      title={name}
      className={`${iconButton(pressed)} ${className}`}
    >
      <WbIcon name={icon} className={mirror ? 'rtl:-scale-x-100' : undefined} />
    </button>
  );
}

/**
 * Tools + undo / redo. Vertical on the start edge from 768px (left in English, right in Hebrew); on phones a row at the bottom with the 8 tools that
 * fit 390px (Hand is left out for editors — one finger on the empty board already pans) and undo / redo in
 * their own cluster (PhoneHistory).
 */
export function ToolRail({
  tool,
  onTool,
  canEdit,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  modKey,
}: {
  tool: Tool;
  onTool: (tool: Tool) => void;
  canEdit: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  modKey: string;
}) {
  const t = useT().whiteboard;
  const tools = TOOLS.filter((item) => canEdit || !item.creates);
  return (
    <div
      className={`${PANEL} absolute bottom-3 end-3 start-3 z-20 mx-auto flex max-w-max gap-0.5 overflow-x-auto p-1.5 [scrollbar-width:none] md:bottom-auto md:end-auto md:top-3 md:mx-0 md:max-h-[calc(100%-24px)] md:flex-col md:gap-1 md:overflow-y-auto md:overflow-x-visible`}
    >
      <div role="group" aria-label={t.controls.tools} className="flex gap-0.5 md:flex-col md:gap-1">
        {tools.map((item) => (
          <RailButton
            key={item.tool}
            icon={item.icon}
            label={t.tools[item.tool]}
            shortcut={item.key}
            pressed={tool === item.tool}
            onClick={() => onTool(item.tool)}
            className={canEdit && item.tool === 'hand' && tool !== 'hand' ? 'max-md:hidden' : ''}
          />
        ))}
      </div>
      {canEdit && (
        <div className="hidden md:contents">
          <span aria-hidden className="mx-1 my-0.5 h-px flex-none bg-line-strong" />
          <div role="group" aria-label={t.controls.history} className="flex flex-col gap-1">
            <RailButton icon="undo" label={t.controls.undo} shortcut={`${modKey} Z`} disabled={!canUndo} onClick={onUndo} mirror />
            <RailButton icon="redo" label={t.controls.redo} shortcut={`${modKey} Shift Z`} disabled={!canRedo} onClick={onRedo} mirror />
          </div>
        </div>
      )}
    </div>
  );
}

/** Phones: undo / redo above the tool row, opposite the zoom controls */
export function PhoneHistory({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  modKey,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  modKey: string;
}) {
  const t = useT().whiteboard;
  return (
    <div role="group" aria-label={t.controls.history} className={`${PANEL} absolute bottom-[68px] start-3 z-20 flex gap-0.5 p-1 md:hidden`}>
      <RailButton icon="undo" label={t.controls.undo} shortcut={`${modKey} Z`} disabled={!canUndo} onClick={onUndo} mirror />
      <RailButton icon="redo" label={t.controls.redo} shortcut={`${modKey} Shift Z`} disabled={!canRedo} onClick={onRedo} mirror />
    </div>
  );
}

function Swatches({ value, onChange, mixed }: { value: WbColor | null; onChange: (color: WbColor) => void; mixed: boolean }) {
  const t = useT().whiteboard;
  return (
    <div role="radiogroup" aria-label={mixed ? t.controls.colorMixed : t.controls.color} className="flex flex-none items-center gap-1">
      {WB_COLORS.map((color) => {
        const checked = value === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={t.colors[color]}
            title={t.colors[color]}
            onClick={() => onChange(color)}
            className={`focus-ring touch-hit grid h-8 w-8 flex-none place-items-center rounded-full transition-transform hover:scale-110 motion-reduce:hover:scale-100 ${
              checked ? 'ring-2 ring-white ring-offset-2 ring-offset-surface' : ''
            }`}
          >
            <span aria-hidden className="block h-5 w-5 rounded-full border border-black/30" style={{ background: COLOR_STYLES[color].sticky }} />
          </button>
        );
      })}
    </div>
  );
}

function Segments<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { key: string; label: string; value: T; short?: React.ReactNode }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-none items-center gap-0.5 rounded-tm-sm bg-white/[0.04] p-0.5">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          aria-label={`${label}: ${option.label}`}
          title={option.label}
          onClick={() => onChange(option.value)}
          className={`focus-ring touch-hit grid h-8 min-w-8 place-items-center rounded-[8px] px-1.5 text-xs font-semibold transition-colors ${
            value === option.value ? 'bg-tone-primary text-white' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {option.short ?? option.key}
        </button>
      ))}
    </div>
  );
}

const Divider = () => <span aria-hidden className="h-6 w-px flex-none bg-line-strong" />;

/** Color / stroke / text size for the next element or the selection, plus the selection's actions */
export function StyleBar({
  color,
  mixedColor,
  onColor,
  stroke,
  onStroke,
  showStroke,
  fontSize,
  onFontSize,
  showFontSize,
  selectionCount,
  onFront,
  onBack,
  onDuplicate,
  onDelete,
  modKey,
}: {
  color: WbColor | null;
  mixedColor: boolean;
  onColor: (color: WbColor) => void;
  stroke: number | null;
  onStroke: (value: number) => void;
  showStroke: boolean;
  fontSize: number | null;
  onFontSize: (value: number) => void;
  showFontSize: boolean;
  selectionCount: number;
  onFront: () => void;
  onBack: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  modKey: string;
}) {
  const t = useT().whiteboard;
  return (
    <div
      role="group"
      aria-label={selectionCount ? t.controls.styleOfSelection(selectionCount) : t.controls.styleForNew}
      className={`${PANEL} absolute end-3 start-3 top-3 z-20 mx-auto flex max-w-max items-center gap-2 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] md:end-3 md:start-[72px]`}
    >
      <Swatches value={color} onChange={onColor} mixed={mixedColor} />
      {showStroke && (
        <>
          <Divider />
          <Segments
            label={t.controls.stroke}
            options={STROKE_WIDTHS.map((s) => ({
              ...s,
              label: t.strokes[s.key],
              short: <span aria-hidden className="block w-4 rounded-full bg-current" style={{ height: Math.max(2, s.value / 1.6) }} />,
            }))}
            value={stroke}
            onChange={onStroke}
          />
        </>
      )}
      {showFontSize && (
        <>
          <Divider />
          <Segments
            label={t.controls.textSize}
            options={TEXT_SIZES.map((s) => ({ ...s, label: t.textSizes[s.key] }))}
            value={fontSize}
            onChange={onFontSize}
          />
        </>
      )}
      {selectionCount > 0 && (
        <>
          <Divider />
          <div className="flex flex-none items-center gap-0.5">
            <RailButton icon="front" label={t.controls.bringToFront} shortcut="]" onClick={onFront} />
            <RailButton icon="back" label={t.controls.sendToBack} shortcut="[" onClick={onBack} />
            <button
              type="button"
              onClick={onDuplicate}
              aria-label={`${t.controls.duplicate} (${modKey} D)`}
              title={`${t.controls.duplicate} (${modKey} D)`}
              className={iconButton()}
            >
              <Icon name="copy" className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`${t.controls.delete} (Del)`}
              title={`${t.controls.delete} (Del)`}
              className={`${iconButton()} hover:!text-tone-rose`}
            >
              <Icon name="trash" className="h-[18px] w-[18px]" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** − 100% + fit */
export function ZoomControls({
  scale,
  onZoomIn,
  onZoomOut,
  onReset,
  onFit,
}: {
  scale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFit: () => void;
}) {
  const t = useT().whiteboard;
  return (
    <div
      role="group"
      aria-label={t.controls.zoom}
      className={`${PANEL} absolute bottom-[68px] end-3 z-20 flex items-center gap-0.5 p-1 md:bottom-3`}
    >
      <RailButton icon="minus" label={t.controls.zoomOut} shortcut="−" onClick={onZoomOut} />
      <button
        type="button"
        onClick={onReset}
        aria-label={`${t.controls.zoomLevel(Math.round(scale * 100))} (Shift 0)`}
        title={`${t.controls.resetZoom} (Shift 0)`}
        className="focus-ring h-10 min-w-[54px] rounded-tm-sm px-1 text-xs font-semibold tabular-nums text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
      >
        {Math.round(scale * 100)}%
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        aria-label={`${t.controls.zoomIn} (+)`}
        title={`${t.controls.zoomIn} (+)`}
        className={iconButton()}
      >
        <Icon name="plus" className="h-[18px] w-[18px]" />
      </button>
      <RailButton icon="fit" label={t.controls.fit} shortcut="Shift 1" onClick={onFit} />
    </div>
  );
}

/** Saved / Saving… / Offline — Retry / Not saved — Retry, and "View only" for read-only members */
export function SyncStatus({
  save,
  offline,
  canEdit,
  onRetry,
  error,
}: {
  save: SaveState;
  offline: boolean;
  canEdit: boolean;
  onRetry: () => void;
  error: string | null;
}) {
  const t = useT().whiteboard.sync;
  const chip = 'inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium';
  if (save === 'offline' || offline) {
    return (
      <button
        type="button"
        onClick={onRetry}
        title={error ?? t.offlineTitle}
        className={`focus-ring ${chip} bg-tone-yellow/15 text-tone-yellow hover:bg-tone-yellow/25`}
      >
        <WbIcon name="cloud-off" className="text-sm" />
        <span>{t.offline}</span>
        <span aria-hidden>·</span>
        <span className="underline underline-offset-2">{t.retry}</span>
      </button>
    );
  }
  if (!canEdit) {
    return (
      <span className={`${chip} bg-white/[0.06] text-ink-muted`} title={t.viewOnlyTitle}>
        <Icon name="eye" className="text-sm" />
        {t.viewOnly}
      </span>
    );
  }
  if (save === 'error') {
    return (
      <button type="button" onClick={onRetry} title={error ?? undefined} className={`focus-ring ${chip} bg-tone-rose/15 text-tone-rose hover:bg-tone-rose/25`}>
        <Icon name="alert" className="text-sm" />
        <span>{t.notSaved}</span>
      </button>
    );
  }
  if (save === 'saving') {
    return (
      <span className={`${chip} text-ink-muted`}>
        <span aria-hidden className="h-3 w-3 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
        {t.saving}
      </span>
    );
  }
  return (
    <span className={`${chip} text-ink-faint`}>
      <Icon name="check" className="text-sm text-tone-green" />
      {t.saved}
    </span>
  );
}
