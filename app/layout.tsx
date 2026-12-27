import { Suspense } from 'react';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { AuthProvider } from '@/components/auth/AuthContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ConfirmProvider } from '@/components/ui/ConfirmProvider';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { LocaleAccountSync } from '@/i18n/LocaleAccountSync';
import { LOCALE_COOKIE, dirOf, resolveLocale } from '@/i18n/locale';
import './globals.css';

export const metadata: Metadata = {
  title: 'Task Manager',
  description: 'Collaborative task management and calendar app',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The saved choice, else the browser's languages → <html lang dir> right on the first paint (reading the
  // request makes every page render per request)
  const locale = resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'));

  return (
    <html lang={locale} dir={dirOf(locale)}>
      <head>
        {/* Plus Jakarta Sans (display) + Inter (body), like the design file; Heebo comes after them in the
            font stacks, so Latin letters look the same and Hebrew letters come from Heebo (globals.css) */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=Heebo:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>
        {/* Only the page's language comes with the page: the browser may wait for its dictionary while
            hydrating, and this boundary keeps the server's HTML on screen meanwhile (the server never waits) */}
        <Suspense fallback={null}>
          <LocaleProvider initialLocale={locale}>
            <ErrorBoundary>
              {/* Toast/Confirm wrap AuthProvider so auth can notify (e.g. session expired) */}
              <ToastProvider>
                <ConfirmProvider>
                  <AuthProvider>
                    <LocaleAccountSync />
                    {children}
                  </AuthProvider>
                </ConfirmProvider>
              </ToastProvider>
            </ErrorBoundary>
          </LocaleProvider>
        </Suspense>
      </body>
    </html>
  );
}
