'use client';

import React, { forwardRef, useId, useState } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useT } from '@/i18n/LocaleContext';

/**
 * Sign-in / sign-up form field (docs/design/Task Manager Sign In.html):
 * label → 46px input box with a leading icon (+ optional end slot) → inline error.
 * The error is tied to the input with aria-invalid + aria-describedby.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value: string): boolean => EMAIL_PATTERN.test(value.trim());

interface AuthFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label: string;
  icon: IconName;
  /** Inline validation message; when set the field renders as invalid. */
  error?: string;
  /** Slot at the end of the input box (e.g. the password eye toggle). */
  trailing?: React.ReactNode;
  /** Link at the far end of the label row (e.g. "Forgot password?"); Tab reaches it after the input. */
  labelAction?: React.ReactNode;
}

export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(
  ({ label, icon, error, trailing, labelAction, id, ...inputProps }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-error`;

    return (
      <div className="relative mb-3.5">
        <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-medium text-ink-muted">
          {label}
        </label>
        <div
          className={`flex h-[46px] items-center gap-2.5 rounded-xl border bg-white/[0.04] ps-3.5 pe-1.5 text-ink-faint transition-[border-color,box-shadow] duration-150 focus-within:text-ink-muted focus-within:shadow-[0_0_0_3px_rgba(105,163,249,0.14)] motion-reduce:transition-none ${
            error
              ? 'border-tone-rose/60'
              : 'border-line hover:border-line-strong focus-within:border-tone-blue/60 focus-within:hover:border-tone-blue/60'
          }`}
        >
          <Icon name={icon} className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            // 15px per the design; 16px on phones so iOS doesn't zoom in on focus. rtl:text-right: a field whose
            // content runs left to right (an email, dir="ltr") still lines up with the Hebrew labels
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-faint rtl:text-right max-[480px]:text-base"
            {...inputProps}
          />
          {trailing}
        </div>
        {labelAction && <div className="absolute end-0 top-0 text-[13px]">{labelAction}</div>}
        {error && (
          // rose-400 (#fb7185): ≥4.9:1 on the card; the design's #f0607a lands just under 4.5:1 there
          <p id={errorId} className="mt-1.5 text-[12.5px] text-rose-400">
            {error}
          </p>
        )}
      </div>
    );
  }
);
AuthField.displayName = 'AuthField';

type PasswordFieldProps = Omit<AuthFieldProps, 'type' | 'trailing' | 'icon'>;

/** AuthField with a lock icon and a show/hide toggle (aria-pressed, label switches). */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>((props, ref) => {
  const [visible, setVisible] = useState(false);
  const t = useT();

  return (
    <AuthField
      {...props}
      ref={ref}
      icon="lock"
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t.auth.fields.hidePassword : t.auth.fields.showPassword}
          aria-pressed={visible}
          className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink-faint transition-colors hover:bg-white/[0.06] hover:text-ink motion-reduce:transition-none"
        >
          <Icon name={visible ? 'eye-off' : 'eye'} className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>
      }
    />
  );
});
PasswordField.displayName = 'PasswordField';
