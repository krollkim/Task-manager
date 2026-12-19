'use client';

import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from './AuthContext';
import GoogleLogin from './GoogleLogin';
import { AuthDivider, AuthFormError, AuthShell, AuthSubmitButton, authFooterLinkClass } from './AuthShell';
import { AuthField, PasswordField, isValidEmail } from './AuthField';
import { errorMessage } from '@/utils/error';
import { withNextPath } from '@/utils/nextPath';

type LoginErrors = Partial<Record<'email' | 'password', string>>;

interface LoginProps {
  /** Where to go after signing in (already checked by safeNextPath); /dashboard when null */
  next?: string | null;
}

const Login: React.FC<LoginProps> = ({ next = null }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;

    const nextErrors: LoginErrors = {};
    if (!isValidEmail(email)) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';

    // Commit aria-invalid / aria-describedby before moving focus, so the error is read out
    flushSync(() => {
      setErrors(nextErrors);
      setServerError('');
    });
    if (nextErrors.email) return emailRef.current?.focus();
    if (nextErrors.password) return passwordRef.current?.focus();

    setLoading(true);
    try {
      // Goes through AuthContext so the user is in state before /dashboard checks it
      await login({ email: email.trim(), password });
      router.replace(next ?? '/dashboard'); // stays "Signing in…" until the redirect lands
    } catch (err) {
      setServerError(errorMessage(err, 'Sign in failed. Please try again.'));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to continue managing your tasks."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href={withNextPath('/register', next)} className={authFooterLinkClass}>
            Create one
          </Link>
        </>
      }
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
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          error={errors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={errors.password}
          labelAction={
            <Link
              href={withNextPath('/forgot-password', next)}
              className="focus-ring touch-hit rounded font-medium text-tone-blue hover:underline"
            >
              Forgot password?
            </Link>
          }
        />
        <AuthFormError message={serverError} />
        <AuthSubmitButton loading={loading} label="Sign in" loadingLabel="Signing in…" />
      </form>

      <AuthDivider />

      <GoogleLogin next={next} onError={(error) => setServerError(error.message)} />
    </AuthShell>
  );
};

export default Login;
