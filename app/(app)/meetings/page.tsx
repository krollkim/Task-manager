import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/locale';
import { Suspense } from 'react';
import MeetingsView from '@/components/meetings/MeetingsView';
import { PageTitle } from '@/i18n/PageTitle';

// The tab title in the request's language (the same choice the root layout makes for <html lang>)
export function generateMetadata(): Metadata {
  const locale = resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'));
  return { title: getT(locale).meetings.metaTitle };
}

// MeetingsView reads ?view= / ?range= with useSearchParams, which needs a Suspense boundary in Next 14.
// The (app) layout renders pages only after the session check (client side), so the fallback is never seen.
export default function MeetingsPage() {
  return (
    <Suspense fallback={null}>
      <PageTitle area="meetings" />
      <MeetingsView />
    </Suspense>
  );
}
