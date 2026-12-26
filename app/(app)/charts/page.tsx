import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/locale';
import ChartsView from '@/components/charts/ChartsView';
import { PageTitle } from '@/i18n/PageTitle';

// The tab title in the request's language (the same choice the root layout makes for <html lang>)
export function generateMetadata(): Metadata {
  const locale = resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'));
  return { title: getT(locale).charts.metaTitle };
}

export default function ChartsPage() {
  return (
    <>
      <PageTitle area="charts" />
      <ChartsView />
    </>
  );
}
