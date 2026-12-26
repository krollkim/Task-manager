import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import SettingsView from '@/components/account/SettingsView';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/locale';
import { getT } from '@/i18n/server';

// The tab title in the request's language (the same choice the root layout makes for <html lang>)
export function generateMetadata(): Metadata {
  const locale = resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'));
  return { title: getT(locale).account.metaTitle };
}

export default function SettingsPage() {
  return <SettingsView />;
}
