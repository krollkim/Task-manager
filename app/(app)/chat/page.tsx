import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/locale';
import ChatStart from '@/components/chat/ChatStart';
import { PageTitle } from '@/i18n/PageTitle';

// The tab title in the request's language (the same choice the root layout makes for <html lang>)
export function generateMetadata(): Metadata {
  const locale = resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'));
  return { title: getT(locale).chat.metaTitle };
}

// Next 14: searchParams is a plain object. A repeated parameter arrives as an array — only a single value counts.
const single = (value: string | string[] | undefined) => (typeof value === 'string' && value ? value : undefined);

/**
 * /chat — the list (from the layout) and, from 1024px, a "pick a conversation" pane.
 * /chat?with=<userId> opens or starts a DM, /chat?team=<teamId> the team's conversation (then /chat/<id>).
 */
export default function ChatPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const withUserId = single(searchParams.with);
  return (
    <>
      <PageTitle area="chat" />
      <ChatStart withUserId={withUserId} teamId={withUserId ? undefined : single(searchParams.team)} />
    </>
  );
}
