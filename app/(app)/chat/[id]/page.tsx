import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { getT } from '@/i18n/server';
import { LOCALE_COOKIE, resolveLocale } from '@/i18n/locale';
import ChatThread from '@/components/chat/ChatThread';
import { PageTitle } from '@/i18n/PageTitle';

// The tab title in the request's language (the same choice the root layout makes for <html lang>)
export function generateMetadata(): Metadata {
  const locale = resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get('accept-language'));
  return { title: getT(locale).chat.metaTitle };
}

/** /chat/<conversationId> — one conversation (Next 14: params is a plain object) */
export default function ConversationPage({ params }: { params: { id: string } }) {
  // key: another conversation starts from its own state (messages, scroll, composer) instead of the last one's
  return (
    <>
      <PageTitle area="chat" />
      <ChatThread key={params.id} conversationId={params.id} />
    </>
  );
}
