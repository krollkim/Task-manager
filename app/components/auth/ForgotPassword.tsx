'use client';

import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { AuthFormError, AuthShell, AuthSubmitButton, authFooterLinkClass, authSecondaryButtonClass } from './AuthShell';
import { AuthField, isValidEmail } from './AuthField';
import { requestPasswordReset } from '@/services/AuthServices';
import { errorMessage } from '@/utils/error';
import { withNextPath } from '@/utils/nextPath';
import { useT } from '@/i18n/LocaleContext';
import { fillTemplate } from '@/components/ui/fillTemplate';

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
  const t = useT();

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
      setEmailError(invalid ? t.auth.errors.invalidEmail : '');
      setServerError('');
    });
    if (invalid) return emailRef.current?.focus();

    setLoading(true);
    try {
      await requestPasswordReset(email.trim(), next);
      setSentTo(email.trim());
    } catch (err) {
      setServerError(errorMessage(err, t.auth.forgot.failed));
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
      {t.auth.forgot.backToSignIn}
    </Link>
  );

  if (sentTo) {
    return (
      <AuthShell title={t.auth.forgot.sentTitle} subtitle={t.auth.forgot.sentSubtitle} footer={footer}>
        <p
          ref={sentRef}
          tabIndex={-1}
          className="break-words rounded-xl border border-line bg-white/[0.03] px-3.5 py-3 text-ink-muted outline-none"
        >
          {fillTemplate(t.auth.forgot.sent, {
            email: (
              <strong dir="ltr" className="font-semibold text-ink">
                {sentTo}
              </strong>
            ),
          })}
        </p>
        <button type="button" onClick={handleAgain} className={authSecondaryButtonClass}>
          {t.auth.forgot.again}
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t.auth.forgot.title}
      subtitle={t.auth.forgot.subtitle}
      footer={footer}
    >
      <form noValidate onSubmit={handleSubmit}>
        <AuthField
          ref={emailRef}
          label={t.auth.fields.email}
          icon="mail"
          name="email"
          type="email"
          autoComplete="email"
          dir="ltr"
          placeholder={t.auth.fields.emailPlaceholder}
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError('');
          }}
          error={emailError}
        />
        <AuthFormError message={serverError} />
        <AuthSubmitButton loading={loading} label={t.auth.forgot.submit} loadingLabel={t.auth.forgot.submitting} />
      </form>
    </AuthShell>
  );
};

export default ForgotPassword;
