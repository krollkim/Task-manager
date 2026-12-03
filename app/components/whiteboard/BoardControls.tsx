'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { WB_COLORS, type WbColor } from '@/types/whiteboard';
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
}: {
  icon: WbIconName;
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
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
      <WbIcon name={icon} />
    </button>
  );
}

/**
 * Tools + undo / redo. Vertical on the left from 768px; on phones a row at the bottom with the 8 tools that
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
  const tools = TOOLS.filter((t) => canEdit || !t.creates);
  return (
    <div
      className={`${PANEL} absolute bottom-3 left-3 right-3 z-20 mx-auto flex max-w-max gap-0.5 overflow-x-auto p-1.5 [scrollbar-width:none] md:bottom-auto md:right-auto md:top-3 md:mx-0 md:max-h-[calc(100%-24px)] md:flex-col md:gap-1 md:overflow-y-auto md:overflow-x-visible`}
    >
      <div role="group" aria-label="Tools" className="flex gap-0.5 md:flex-col md:gap-1">
        {tools.map((t) => (
          <RailButton
            key={t.tool}
            icon={t.icon}
            label={t.label}
            shortcut={t.key}
            pressed={tool === t.tool}
            onClick={() => onTool(t.tool)}
            className={canEdit && t.tool === 'hand' && tool !== 'hand' ? 'max-md:hidden' : ''}
          />
        ))}
      </div>
      {canEdit && (
        <div className="hidden md:contents">
          <span aria-hidden className="mx-1 my-0.5 h-px flex-none bg-line-strong" />
          <div role="group" aria-label="History" className="flex flex-col gap-1">
            <RailButton icon="undo" label="Undo" shortcut={`${modKey} Z`} disabled={!canUndo} onClick={onUndo} />
            <RailButton icon="redo" label="Redo" shortcut={`${modKey} Shift Z`} disabled={!canRedo} onClick={onRedo} />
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
  return (
    <div role="group" aria-label="History" className={`${PANEL} absolute bottom-[68px] left-3 z-20 flex gap-0.5 p-1 md:hidden`}>
      <RailButton icon="undo" label="Undo" shortcut={`${modKey} Z`} disabled={!canUndo} onClick={onUndo} />
      <RailButton icon="redo" label="Redo" shortcut={`${modKey} Shift Z`} disabled={!canRedo} onClick={onRedo} />
    </div>
  );
}

function Swatches({ value, onChange, mixed }: { value: WbColor | null; onChange: (color: WbColor) => void; mixed: boolean }) {
  return (
    <div role="radiogroup" aria-label={mixed ? 'Color (mixed)' : 'Color'} className="flex flex-none items-center gap-1">
      {WB_COLORS.map((color) => {
        const checked = value === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={COLOR_STYLES[color].label}
            title={COLOR_STYLES[color].label}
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
  return (
    <div
      role="group"
      aria-label={selectionCount ? `Style of ${selectionCount} selected` : 'Style for new items'}
      className={`${PANEL} absolute left-3 right-3 top-3 z-20 mx-auto flex max-w-max items-center gap-2 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] md:left-[72px] md:right-3`}
    >
      <Swatches value={color} onChange={onColor} mixed={mixedColor} />
      {showStroke && (
        <>
          <Divider />
          <Segments
            label="Stroke"
            options={STROKE_WIDTHS.map((s) => ({
              ...s,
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
          <Segments label="Text size" options={TEXT_SIZES} value={fontSize} onChange={onFontSize} />
        </>
      )}
      {selectionCount > 0 && (
        <>
          <Divider />
          <div className="flex flex-none items-center gap-0.5">
            <RailButton icon="front" label="Bring to front" shortcut="]" onClick={onFront} />
            <RailButton icon="back" label="Send to back" shortcut="[" onClick={onBack} />
            <button
              type="button"
              onClick={onDuplicate}
              aria-label={`Duplicate (${modKey} D)`}
              title={`Duplicate (${modKey} D)`}
              className={iconButton()}
            >
              <Icon name="copy" className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete (Del)"
              title="Delete (Del)"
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
  return (
    <div
      role="group"
      aria-label="Zoom"
      className={`${PANEL} absolute bottom-[68px] right-3 z-20 flex items-center gap-0.5 p-1 md:bottom-3`}
    >
      <RailButton icon="minus" label="Zoom out" shortcut="−" onClick={onZoomOut} />
      <button
        type="button"
        onClick={onReset}
        aria-label={`Zoom ${Math.round(scale * 100)}% — reset to 100% (Shift 0)`}
        title="Reset to 100% (Shift 0)"
        className="focus-ring h-10 min-w-[54px] rounded-tm-sm px-1 text-xs font-semibold tabular-nums text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
      >
        {Math.round(scale * 100)}%
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        aria-label="Zoom in (+)"
        title="Zoom in (+)"
        className={iconButton()}
      >
        <Icon name="plus" className="h-[18px] w-[18px]" />
      </button>
      <RailButton icon="fit" label="Fit everything" shortcut="Shift 1" onClick={onFit} />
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
  const chip = 'inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium';
  if (save === 'offline' || offline) {
    return (
      <button
        type="button"
        onClick={onRetry}
        title={error ?? 'Can’t reach the server — your changes are kept and sent when it’s back'}
        className={`focus-ring ${chip} bg-tone-yellow/15 text-tone-yellow hover:bg-tone-yellow/25`}
      >
        <WbIcon name="cloud-off" className="text-sm" />
        <span>Offline</span>
        <span aria-hidden>·</span>
        <span className="underline underline-offset-2">Retry</span>
      </button>
    );
  }
  if (!canEdit) {
    return (
      <span className={`${chip} bg-white/[0.06] text-ink-muted`} title="The team’s admins decide who can edit">
        <Icon name="eye" className="text-sm" />
        View only
      </span>
    );
  }
  if (save === 'error') {
    return (
      <button type="button" onClick={onRetry} title={error ?? undefined} className={`focus-ring ${chip} bg-tone-rose/15 text-tone-rose hover:bg-tone-rose/25`}>
        <Icon name="alert" className="text-sm" />
        <span>Not saved</span>
      </button>
    );
  }
  if (save === 'saving') {
    return (
      <span className={`${chip} text-ink-muted`}>
        <span aria-hidden className="h-3 w-3 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />
        Saving…
      </span>
    );
  }
  return (
    <span className={`${chip} text-ink-faint`}>
      <Icon name="check" className="text-sm text-tone-green" />
      Saved
    </span>
  );
}
