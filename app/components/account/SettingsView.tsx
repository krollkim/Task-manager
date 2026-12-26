'use client';

import React, { useEffect, useState } from 'react';
import PageContainer from '@/components/layout/PageContainer';
import PageHeader from '@/components/dashboard/PageHeader';
import { useAppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/components/auth/AuthContext';
import { AuthFormError } from '@/components/auth/AuthShell';
import { Icon } from '@/components/ui/Icon';
import { errorMessage } from '@/utils/error';
import { AccountSection } from './AccountSection';
import { ProfileSection } from './ProfileSection';
import { SettingsSection, secondaryButtonClass } from './SettingsSection';
import { LanguageChoice } from '@/components/common/LanguageSwitch';
import { useT } from '@/i18n/LocaleContext';

function SettingsSkeleton() {
  const t = useT();
  return (
    <div role="status" className="flex flex-col gap-5">
      <span className="sr-only">{t.account.settings.loading}</span>
      {[260, 200].map((height) => (
        <div
          key={height}
          aria-hidden="true"
          style={{ height }}
          className="rounded-tm-lg border border-line bg-surface motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}

/** /settings: profile (photo, color, name, bio), account (email, sign-in, password), log out */
export default function SettingsView() {
  const t = useT();
  const { user, refreshUser } = useAuth();
  const { logout } = useAppShell();
  const [loadError, setLoadError] = useState<{ error: unknown } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Read the account fresh on open (another tab or device may have changed it). Right after signing in
  // the session holds only id / name / email, so the form waits for the full account (signIn is set).
  useEffect(() => {
    // The error itself is kept (worded at render time): a language switch doesn't read the account again
    refreshUser().then(
      () => setLoadError(null),
      (error: unknown) => setLoadError({ error })
    );
  }, [refreshUser]);

  const retry = () => {
    setLoadError(null);
    refreshUser().catch((error: unknown) => setLoadError({ error }));
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout(); // toasts and goes to /login; on failure the user stays here, signed in
    setLoggingOut(false);
  };

  const ready = !!user?.signIn;

  return (
    <PageContainer>
      <PageHeader title={t.account.settings.title} />
      <div className="mx-auto w-full max-w-[760px] md:mx-0">
        {!ready ? (
          loadError ? (
            <div className="rounded-tm-lg border border-line bg-surface p-5">
              <AuthFormError message={errorMessage(loadError.error, t.account.settings.loadFailed)} />
              <button type="button" onClick={retry} className={`${secondaryButtonClass} mt-3`}>
                {t.common.tryAgain}
              </button>
            </div>
          ) : (
            <SettingsSkeleton />
          )
        ) : (
          <div className="flex flex-col gap-5">
            <ProfileSection key={user.id} user={user} />
            <AccountSection user={user} />
            <SettingsSection title={t.common.language.label} description={t.common.language.description}>
              <LanguageChoice />
            </SettingsSection>
            <SettingsSection title={t.account.settings.sessionTitle} description={t.account.settings.sessionDescription}>
              <button type="button" onClick={handleLogout} disabled={loggingOut} className={secondaryButtonClass}>
                <Icon name="logout" className="h-4 w-4 rtl:-scale-x-100" />
                {loggingOut ? t.account.settings.loggingOut : t.shell.logOut}
              </button>
            </SettingsSection>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
