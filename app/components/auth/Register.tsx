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
import { useT } from '@/i18n/LocaleContext';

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
  const t = useT();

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
    if (!values.name.trim()) nextErrors.name = t.auth.errors.enterName;
    if (!isValidEmail(values.email)) nextErrors.email = t.auth.errors.invalidEmail;
    const weak = passwordProblem(values.password, undefined, t);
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
      setServerError(errorMessage(err, t.auth.register.failed));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t.auth.register.title}
      subtitle={t.auth.register.subtitle}
      footer={
        <>
          {t.auth.register.haveAccount}{' '}
          <Link href={withNextPath('/login', next)} className={authFooterLinkClass}>
            {t.auth.register.signIn}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={handleSubmit}>
        <AuthField
          ref={nameRef}
          label={t.auth.fields.name}
          icon="user"
          name="name"
          type="text"
          autoComplete="name"
          dir="auto"
          placeholder={t.auth.fields.namePlaceholder}
          required
          value={values.name}
          onChange={handleChange('name')}
          error={errors.name}
        />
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
          value={values.email}
          onChange={handleChange('email')}
          error={errors.email}
        />
        <PasswordField
          ref={passwordRef}
          label={t.auth.fields.password}
          name="password"
          autoComplete="new-password"
          placeholder={t.auth.fields.newPasswordPlaceholder(PASSWORD_MIN)}
          required
          value={values.password}
          onChange={handleChange('password')}
          error={errors.password}
        />
        <AuthFormError message={serverError} />
        <AuthSubmitButton loading={loading} label={t.auth.register.submit} loadingLabel={t.auth.register.submitting} />
      </form>

      <AuthDivider />

      <GoogleLogin next={next} onError={(error) => setServerError(error.message)} />
    </AuthShell>
  );
};

export default Register;
