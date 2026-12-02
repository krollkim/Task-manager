'use client';

import React, { useId } from 'react';
import { Avatar, defaultAvatarColor } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { AVATAR_COLORS, type AvatarColor } from '@/types/user';
import { textButtonClass } from './SettingsSection';

const COLOR_LABELS: Record<AvatarColor, string> = {
  violet: 'Violet',
  blue: 'Blue',
  teal: 'Teal',
  green: 'Green',
  amber: 'Amber',
  rose: 'Rose',
  pink: 'Pink',
  slate: 'Slate',
};

interface AvatarColorPickerProps {
  userId: string;
  /** The name as typed — each swatch shows its first letter */
  name: string;
  /** null = no choice: the color picked from the user id (defaultAvatarColor) */
  value: AvatarColor | null;
  onChange: (color: AvatarColor | null) => void;
  disabled?: boolean;
}

/**
 * Native radio buttons (visually hidden) under round swatches: the browser provides the radio-group
 * keyboard behaviour (Tab into the group, arrows move and select) and screen readers hear "Blue, radio,
 * 2 of 8". With no choice made (null) none is checked — the swatch of the default color gets a dashed
 * ring instead, and "Use default" goes back to that state.
 */
export function AvatarColorPicker({ userId, name, value, onChange, disabled = false }: AvatarColorPickerProps) {
  const labelId = useId();
  const hintId = useId();
  const groupName = useId();
  const fallback = defaultAvatarColor(userId);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span id={labelId} className="text-[13px] font-medium text-ink-muted">
          Avatar color
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={disabled || value === null}
          className={textButtonClass}
        >
          Use default
        </button>
      </div>

      <div role="radiogroup" aria-labelledby={labelId} aria-describedby={hintId} className="flex flex-wrap gap-2.5">
        {AVATAR_COLORS.map((color) => {
          const checked = value === color;
          const isFallback = value === null && color === fallback;
          return (
            <label key={color} className={`relative ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
              <input
                type="radio"
                name={groupName}
                value={color}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(color)}
                className="peer sr-only"
              />
              <span
                className={`block rounded-full p-[3px] transition-shadow motion-reduce:transition-none peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/90 ${
                  checked
                    ? 'shadow-[0_0_0_2px_rgba(255,255,255,0.9)]'
                    : isFallback
                      ? 'outline-dashed outline-2 outline-offset-0 outline-white/40'
                      : 'hover:shadow-[0_0_0_2px_rgba(255,255,255,0.25)]'
                }`}
              >
                <Avatar user={{ id: userId, name, avatarColor: color }} size={40} />
              </span>
              {checked && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-white text-[#151b28] shadow"
                >
                  <Icon name="check" className="h-3 w-3" strokeWidth={3} />
                </span>
              )}
              <span className="sr-only">
                {COLOR_LABELS[color]}
                {color === fallback ? ' (default)' : ''}
              </span>
            </label>
          );
        })}
      </div>

      <p id={hintId} className="mt-2 text-xs text-ink-faint">
        {value === null
          ? `Using the default color (${COLOR_LABELS[fallback]}). Shown when you have no photo.`
          : 'Shown when you have no photo.'}
      </p>
    </div>
  );
}

export default AvatarColorPicker;
