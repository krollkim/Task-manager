import type { Metadata } from 'next';
import ChatThread from '@/components/chat/ChatThread';

export const metadata: Metadata = {
  title: 'Chat · Task Manager',
};

/** /chat/<conversationId> — one conversation (Next 14: params is a plain object) */
export default function ConversationPage({ params }: { params: { id: string } }) {
  // key: another conversation starts from its own state (messages, scroll, composer) instead of the last one's
  return <ChatThread key={params.id} conversationId={params.id} />;
}
