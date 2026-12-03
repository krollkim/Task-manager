import ChatLayout from '@/components/chat/ChatLayout';

// /chat and /chat/<id>: the conversation list stays mounted while you move between conversations
export default function Layout({ children }: { children: React.ReactNode }) {
  return <ChatLayout>{children}</ChatLayout>;
}
