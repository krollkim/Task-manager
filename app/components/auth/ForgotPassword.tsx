'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { AuthFormError, AuthShell, AuthSubmitButton, authFooterLinkClass, authSecondaryButtonClass } from './AuthShell';
import { AuthField, isValidEmail } from './AuthField';
import { requestPasswordReset } from '@/services/AuthServices';
import { errorMessage } from '@/utils/error';
import { withNextPath } from '@/utils/nextPath';

interface ForgotPasswordProps {
  /** Where to continue after the reset (already checked by safeNextPath), carried in the emailed link */
  next?: string | null;
}

/** /forgot-password: asks for the address, then says to check the inbox — the same for every address. */
const ForgotPassword: React.FC<ForgotPasswordProps> = ({ next = null }) => {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);

  // The form is gone: move focus to the message that replaced it, which also reads it out
  useEffect(() => {
    if (sentTo) sentRef.current?.focus();
  }, [sentTo]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;

    const invalid = !isValidEmail(email);
    // Commit aria-invalid / aria-describedby before moving focus, so the error is read out
    flushSync(() => {
      setEmailError(invalid ? 'Enter a valid email address.' : '');
      setServerError('');
    });
    if (invalid) return emailRef.current?.focus();

    setLoading(true);
    try {
      await requestPasswordReset(email.trim(), next);
      setSentTo(email.trim());
    } catch (err) {
      setServerError(errorMessage(err, 'Could not send the link. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleAgain = () => {
    flushSync(() => setSentTo(null));
    emailRef.current?.focus();
  };

  const footer = (
    <Link href={withNextPath('/login', next)} className={authFooterLinkClass}>
      Back to sign in
    </Link>
  );

  if (sentTo) {
    return (
      <AuthShell title="Check your email" subtitle="The link works once, for 30 minutes." footer={footer}>
        <p
          ref={sentRef}
          tabIndex={-1}
          className="break-words rounded-xl border border-line bg-white/[0.03] px-3.5 py-3 text-ink-muted outline-none"
        >
          If there’s an account for <strong className="font-semibold text-ink">{sentTo}</strong>, a link to choose a new
          password is on its way. Nothing after a few minutes? Look in your spam folder.
        </p>
        <button type="button" onClick={handleAgain} className={authSecondaryButtonClass}>
          Try again or use another email
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we’ll send you a link to choose a new one."
      footer={footer}
    >
      <form noValidate onSubmit={handleSubmit}>
        <AuthField
          ref={emailRef}
          label="Email"
          icon="mail"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError('');
          }}
          error={emailError}
        />
        <AuthFormError message={serverError} />
        <AuthSubmitButton loading={loading} label="Send the link" loadingLabel="Sending…" />
      </form>
    </AuthShell>
  );
};

export default ForgotPassword;
