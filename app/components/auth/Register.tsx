'use client';

import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from './AuthContext';
import GoogleLogin from './GoogleLogin';
import { AuthDivider, AuthFormError, AuthShell, AuthSubmitButton, authFooterLinkClass } from './AuthShell';
import { AuthField, PasswordField, isValidEmail } from './AuthField';
import { PASSWORD_MIN, passwordProblem } from '@/utils/passwordRules';
import { errorMessage } from '@/utils/error';
import { withNextPath } from '@/utils/nextPath';

type RegisterField = 'name' | 'email' | 'password';
type RegisterErrors = Partial<Record<RegisterField, string>>;

interface RegisterProps {
  /** Where to go after signing up (already checked by safeNextPath); /dashboard when null */
  next?: string | null;
}

const Register: React.FC<RegisterProps> = ({ next = null }) => {
  const [values, setValues] = useState<Record<RegisterField, string>>({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { register } = useAuth();

  const handleChange = (field: RegisterField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;

    // All three required, email must be valid, the password follows the shared rules (8+ characters)
    const nextErrors: RegisterErrors = {};
    if (!values.name.trim()) nextErrors.name = 'Enter your name.';
    if (!isValidEmail(values.email)) nextErrors.email = 'Enter a valid email address.';
    const weak = passwordProblem(values.password);
    if (weak) nextErrors.password = weak;

    // Commit aria-invalid / aria-describedby before moving focus, so the error is read out
    flushSync(() => {
      setErrors(nextErrors);
      setServerError('');
    });
    const firstInvalid = (['name', 'email', 'password'] as const).find((f) => nextErrors[f]);
    if (firstInvalid) {
      const fieldRefs = { name: nameRef, email: emailRef, password: passwordRef };
      return fieldRefs[firstInvalid].current?.focus();
    }

    setLoading(true);
    try {
      // Goes through AuthContext so the user is in state before /dashboard checks it
      await register({ name: values.name.trim(), email: values.email.trim(), password: values.password });
      router.replace(next ?? '/dashboard'); // stays "Creating account…" until the redirect lands
    } catch (err) {
      setServerError(errorMessage(err, 'Could not create your account. Please try again.'));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start organizing your tasks in minutes."
      footer={
        <>
          Already have an account?{' '}
          <Link href={withNextPath('/login', next)} className={authFooterLinkClass}>
            Sign in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={handleSubmit}>
        <AuthField
          ref={nameRef}
          label="Name"
          icon="user"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="Your name"
          required
          value={values.name}
          onChange={handleChange('name')}
          error={errors.name}
        />
        <AuthField
          ref={emailRef}
          label="Email"
          icon="mail"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          value={values.email}
          onChange={handleChange('email')}
          error={errors.email}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder={`At least ${PASSWORD_MIN} characters`}
          required
          value={values.password}
          onChange={handleChange('password')}
          error={errors.password}
        />
        <AuthFormError message={serverError} />
        <AuthSubmitButton loading={loading} label="Create account" loadingLabel="Creating account…" />
      </form>

      <AuthDivider />

      <GoogleLogin next={next} onError={(error) => setServerError(error.message)} />
    </AuthShell>
  );
};

export default Register;
