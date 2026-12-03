import type { Metadata } from 'next';
import ChatStart from '@/components/chat/ChatStart';

export const metadata: Metadata = {
  title: 'Chat · Task Manager',
};

// Next 14: searchParams is a plain object. A repeated parameter arrives as an array — only a single value counts.
const single = (value: string | string[] | undefined) => (typeof value === 'string' && value ? value : undefined);

/**
 * /chat — the list (from the layout) and, from 1024px, a "pick a conversation" pane.
 * /chat?with=<userId> opens or starts a DM, /chat?team=<teamId> the team's conversation (then /chat/<id>).
 */
export default function ChatPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const withUserId = single(searchParams.with);
  return <ChatStart withUserId={withUserId} teamId={withUserId ? undefined : single(searchParams.team)} />;
}
