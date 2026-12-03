'use client';

import { createContext, useContext } from 'react';
import type { LiveResource } from '@/components/people/useLiveResource';
import type { ConversationSummary, ConversationsResponse } from '@/types/chat';

export type NewConversationMode = 'dm' | 'group';

export interface ChatContextValue {
  /** The conversation in the URL (/chat/<id>), null on /chat */
  activeId: string | null;
  /** GET /api/chat/conversations — refetched on the pulse */
  list: LiveResource<ConversationsResponse>;
  /** Local change to one row after an action (sent, read, renamed…) — the next fetch replaces it */
  patchConversation: (id: string, update: (conversation: ConversationSummary) => ConversationSummary) => void;
  /** Adds (or replaces) a row — a conversation just created or opened from elsewhere */
  upsertConversation: (conversation: ConversationSummary) => void;
  /** Drops a row (left the group) */
  removeConversation: (id: string) => void;
  /** Opens the "New message" / "New group" dialog */
  openNew: (mode: NewConversationMode) => void;
}

export const ChatContext = createContext<ChatContextValue | null>(null);

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('useChat must be used inside the /chat layout');
  return value;
}
