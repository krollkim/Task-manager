'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from './AuthContext';
import {
  AuthFormError,
  AuthPending,
  AuthShell,
  AuthSubmitButton,
  authFooterLinkClass,
  authPrimaryButtonClass,
} from './AuthShell';
import { PasswordField } from './AuthField';
import { useToast } from '@/components/ui/ToastProvider';
import { checkResetLink, isResetLinkGone } from '@/services/AuthServices';
import { PASSWORD_MIN, passwordProblem } from '@/utils/passwordRules';
import { errorMessage } from '@/utils/error';
import { withNextPath } from '@/utils/nextPath';

interface ResetPasswordProps {
  token: string;
  /** Where to go afterwards (already checked by safeNextPath); /dashboard when null */
  next?: string | null;
}

type ResetField = 'password' | 'confirm';
type ResetErrors = Partial<Record<ResetField, string>>;

type LinkState = { kind: 'ready'; email: string } | { kind: 'gone' } | { kind: 'failed'; message: string };

/** /reset-password/<token>, from the email: checks the link, then sets the new password and signs in. */
const ResetPassword: React.FC<ResetPasswordProps> = ({ token, next = null }) => {
  const [attempt, setAttempt] = useState(0);
  const [checked, setChecked] = useState<{ attempt: number; link: LinkState } | null>(null);
  const [values, setValues] = useState<Record<ResetField, string>>({ password: '', confirm: '' });
  const [errors, setErrors] = useState<ResetErrors>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const toast = useToast();
  const { resetPassword, isLoading: checkingSession } = useAuth();

  // Checked before anything is typed: a dead link says so right away. Checking doesn't use it up.
  useEffect(() => {
    let active = true;
    checkResetLink(token)
      .then(
        (email): LinkState => ({ kind: 'ready', email }),
        (error): LinkState =>
          isResetLinkGone(error)
            ? { kind: 'gone' }
            : { kind: 'failed', message: errorMessage(error, 'Could not check the link.') }
      )
      .then((link) => {
        if (active) setChecked({ attempt, link });
      });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  const link = checked?.attempt === attempt ? checked.link : null; // "Try again" shows the spinner again

  const handleChange = (field: ResetField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;

    const nextErrors: ResetErrors = {};
    const weak = passwordProblem(values.password, 'Enter a new password.');
    if (weak) nextErrors.password = weak;
    else if (values.confirm !== values.password) nextErrors.confirm = 'The passwords don’t match.';

    // Commit aria-invalid / aria-describedby before moving focus, so the error is read out
    flushSync(() => {
      setErrors(nextErrors);
      setServerError('');
    });
    if (nextErrors.password) return passwordRef.current?.focus();
    if (nextErrors.confirm) return confirmRef.current?.focus();

    setLoading(true);
    try {
      // Goes through AuthContext so the user is in state before /dashboard checks it
      await resetPassword(token, values.password);
      toast.success('Password changed — you’re signed in');
      router.replace(next ?? '/dashboard'); // stays "Saving…" until the redirect lands
    } catch (err) {
      if (isResetLinkGone(err)) setChecked({ attempt, link: { kind: 'gone' } });
      else setServerError(errorMessage(err, 'Could not change your password. Please try again.'));
      setLoading(false);
    }
  };

  const footer = (
    <Link href={withNextPath('/login', next)} className={authFooterLinkClass}>
      Back to sign in
    </Link>
  );

  if (!link || checkingSession) return <AuthPending />;

  if (link.kind === 'gone') {
    return (
      <AuthShell
        title="This link no longer works"
        subtitle="It was already used, or it’s more than 30 minutes old."
        footer={footer}
      >
        <Link href={withNextPath('/forgot-password', next)} className={authPrimaryButtonClass}>
          Send me a new link
        </Link>
      </AuthShell>
    );
  }

  if (link.kind === 'failed') {
    return (
      <AuthShell title="Couldn’t check the link" subtitle={link.message} footer={footer}>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={authPrimaryButtonClass}>
          Try again
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle={`For ${link.email}`} footer={footer}>
      <form noValidate onSubmit={handleSubmit}>
        {/* Lets password managers file the new password under the right account */}
        <input type="email" name="username" autoComplete="username" value={link.email} readOnly hidden />
        <PasswordField
          ref={passwordRef}
          label="New password"
          name="new-password"
          autoComplete="new-password"
          placeholder={`At least ${PASSWORD_MIN} characters`}
          required
          value={values.password}
          onChange={handleChange('password')}
          error={errors.password}
        />
        <PasswordField
          ref={confirmRef}
          label="Confirm new password"
          name="confirm-password"
          autoComplete="new-password"
          required
          value={values.confirm}
          onChange={handleChange('confirm')}
          error={errors.confirm}
        />
        <AuthFormError message={serverError} />
        <AuthSubmitButton loading={loading} label="Save and sign in" loadingLabel="Saving…" />
      </form>
    </AuthShell>
  );
};

export default ResetPassword;
