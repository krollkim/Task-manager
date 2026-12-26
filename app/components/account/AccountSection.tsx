'use client';

import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { AuthUser } from '@/components/auth/AuthContext';
import { PasswordField } from '@/components/auth/AuthField';
import { PASSWORD_MIN, passwordProblem } from '@/utils/passwordRules';
import { AuthFormError } from '@/components/auth/AuthShell';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/ToastProvider';
import { errorMessage } from '@/utils/error';
import { changePassword, errorField } from './accountApi';
import { ButtonSpinner, SettingsSection, primaryButtonClass } from './SettingsSection';
import { useLocale, useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import { formatDate } from '@/utils/format';

type PasswordFieldName = 'current' | 'next' | 'confirm';
type PasswordErrors = Partial<Record<PasswordFieldName, string>>;

const EMPTY = { current: '', next: '', confirm: '' };

/** "Password", "Google" or "Password and Google" */
function signInLabel(signIn: AuthUser['signIn'], t: Messages): string {
  if (!signIn) return '—';
  if (signIn.password && signIn.google) return t.account.details.method.both;
  return signIn.google ? t.account.details.method.google : t.account.details.method.password;
}

function ChangePasswordForm({ email }: { email: string }) {
  const toast = useToast();
  const t = useT();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const handleChange = (field: PasswordFieldName) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const showErrors = (nextErrors: PasswordErrors, message = '') => {
    // Commit aria-invalid / aria-describedby before moving focus, so the error is read out
    flushSync(() => {
      setErrors(nextErrors);
      setFormError(message);
    });
    if (nextErrors.current) currentRef.current?.focus();
    else if (nextErrors.next) nextRef.current?.focus();
    else if (nextErrors.confirm) confirmRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;

    // The sign-up rules (utils/passwordRules.ts: 8+ characters) + the usual change-password checks
    const nextErrors: PasswordErrors = {};
    if (!values.current) nextErrors.current = t.account.password.enterCurrent;
    const weak = passwordProblem(values.next, t.auth.password.emptyNew, t);
    if (weak) nextErrors.next = weak;
    else if (values.next === values.current) nextErrors.next = t.account.password.sameAsCurrent;
    if (values.next && values.confirm !== values.next) nextErrors.confirm = t.auth.errors.passwordsDontMatch;
    showErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await changePassword(values.current, values.next, t);
      setValues(EMPTY);
      toast.success(t.account.password.changed);
    } catch (error) {
      const message = errorMessage(error, t.account.password.changeFailed);
      const field = errorField(error);
      if (field === 'currentPassword') showErrors({ current: message });
      else if (field === 'newPassword') showErrors({ next: message });
      else showErrors({}, message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="max-w-[420px]">
      {/* Lets password managers file the new password under the right account */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordField
        ref={currentRef}
        label={t.account.password.current}
        name="current-password"
        autoComplete="current-password"
        value={values.current}
        onChange={handleChange('current')}
        error={errors.current}
      />
      <PasswordField
        ref={nextRef}
        label={t.auth.fields.newPassword}
        name="new-password"
        autoComplete="new-password"
        placeholder={t.auth.fields.newPasswordPlaceholder(PASSWORD_MIN)}
        value={values.next}
        onChange={handleChange('next')}
        error={errors.next}
      />
      <PasswordField
        ref={confirmRef}
        label={t.auth.fields.confirmNewPassword}
        name="confirm-password"
        autoComplete="new-password"
        value={values.confirm}
        onChange={handleChange('confirm')}
        error={errors.confirm}
      />
      <AuthFormError message={formError} />
      <button type="submit" disabled={saving} className={`${primaryButtonClass} mt-2`}>
        {saving ? <ButtonSpinner /> : <Icon name="lock" className="h-4 w-4" />}
        {saving ? t.account.password.changing : t.account.password.change}
      </button>
    </form>
  );
}

/** Email (read-only), how the account signs in, and the password form when there is a password */
export function AccountSection({ user }: { user: AuthUser }) {
  const { locale, t } = useLocale();
  const memberSince = user.createdAt
    ? formatDate(new Date(user.createdAt), locale, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  return (
    <SettingsSection title={t.account.details.title} description={t.account.details.description}>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[150px_minmax(0,1fr)]">
        <dt className="text-ink-faint">{t.account.details.email}</dt>
        <dd className="min-w-0 break-words text-ink">
          <bdi>{user.email}</bdi>
        </dd>
        <dt className="text-ink-faint">{t.account.details.signInMethod}</dt>
        <dd className="text-ink">{signInLabel(user.signIn, t)}</dd>
        {memberSince && (
          <>
            <dt className="text-ink-faint">{t.account.details.memberSince}</dt>
            <dd className="text-ink">{memberSince}</dd>
          </>
        )}
      </dl>

      <div className="mt-6 border-t border-line pt-5">
        <h3 className="mb-3 font-display text-[15px] font-semibold text-ink">{t.account.details.passwordHeading}</h3>
        {user.signIn?.password ? (
          <ChangePasswordForm email={user.email} />
        ) : (
          // Created by "Continue with Google": the stored password is random and nobody knows it, so a
          // change form would ask for something the user can't type
          <p className="flex items-start gap-2.5 rounded-xl border border-line bg-white/[0.03] px-3.5 py-3 text-sm text-ink-muted">
            <Icon name="info" className="mt-0.5 h-4 w-4 flex-none text-tone-blue" />
            <span>{t.account.details.googleOnly}</span>
          </p>
        )}
      </div>
    </SettingsSection>
  );
}

export default AccountSection;
