'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Navbar from '@/components/common/Navbar';
import { useLiveResource } from '@/components/people/useLiveResource';
import { useT } from '@/i18n/LocaleContext';
import type { ConversationSummary, ConversationsResponse } from '@/types/chat';
import { ChatContext, type ChatContextValue, type NewConversationMode } from './ChatContext';
import ConversationList from './ConversationList';
import NewConversationDialog from './NewConversationDialog';

const byActivity = (a: ConversationSummary, b: ConversationSummary) =>
  new Date(b.activityAt).getTime() - new Date(a.activityAt).getTime();

/**
 * /chat and /chat/<id> share this frame (a layout stays mounted, so the list keeps its data and scroll
 * while you move between conversations).
 *
 * From 1024px: conversation list | thread side by side in one panel. Below: the list is the page, and a
 * conversation is its own screen — on phones it's a fixed screen between the top edge and the bottom
 * navigation (its header, with the back button, takes the top bar's place), on tablets it fills the
 * viewport under the top bar. Which pane shows below 1024px is pure CSS on the URL's id, so the first
 * render is already right (no media-query flash).
 *
 * The page frame is PageContainer's markup, not the component itself: the top bar has to disappear on the
 * phone thread screen (hidden, not covered — covered controls would stay in the tab order).
 */
export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id?: string }>();
  const activeId = typeof params?.id === 'string' && params.id ? params.id : null;
  const t = useT();
  const list = useLiveResource<ConversationsResponse>('/api/chat/conversations', t.chat.list.loadFailed);
  const { mutate } = list;
  const [dialog, setDialog] = useState<NewConversationMode | null>(null);

  const patchConversation = useCallback<ChatContextValue['patchConversation']>(
    (id, update) =>
      mutate((current) => ({
        ...current,
        conversations: current.conversations.map((c) => (c.id === id ? update(c) : c)).sort(byActivity),
      })),
    [mutate]
  );

  const upsertConversation = useCallback<ChatContextValue['upsertConversation']>(
    (conversation) =>
      mutate((current) => ({
        ...current,
        conversations: [conversation, ...current.conversations.filter((c) => c.id !== conversation.id)].sort(byActivity),
      })),
    [mutate]
  );

  const removeConversation = useCallback<ChatContextValue['removeConversation']>(
    (id) => mutate((current) => ({ ...current, conversations: current.conversations.filter((c) => c.id !== id) })),
    [mutate]
  );

  const value = useMemo<ChatContextValue>(
    () => ({ activeId, list, patchConversation, upsertConversation, removeConversation, openNew: setDialog }),
    [activeId, list, patchConversation, upsertConversation, removeConversation]
  );

  return (
    <ChatContext.Provider value={value}>
      <main className="min-w-0 px-4 pt-3 pb-6 md:px-7 md:pt-[22px] md:pb-10">
        <div className={activeId ? 'hidden md:contents' : 'contents'}>
          <Navbar />
        </div>
        {/* Height under the tablet / desktop top bar: 22px padding + 36px bar + 26px gap above, 40px below.
            Tablets fix the height only for a thread (the list scrolls with the page). Full class names —
            Tailwind only generates classes it finds written out. */}
        <div
          className={`${
            activeId ? 'md:h-[calc(100dvh-124px)] md:min-h-[420px]' : ''
          } lg:grid lg:h-[calc(100dvh-124px)] lg:min-h-[420px] lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] lg:overflow-hidden lg:rounded-tm-lg lg:border lg:border-line lg:bg-surface/50`}
        >
          <aside
            aria-label={t.chat.conversations}
            className={`${activeId ? 'hidden' : 'flex'} min-h-0 flex-col lg:flex lg:border-e lg:border-line`}
          >
            <ConversationList />
          </aside>
          <section className={`${activeId ? 'flex' : 'hidden'} min-h-0 flex-col md:h-full lg:flex`}>{children}</section>
        </div>
      </main>
      {dialog && <NewConversationDialog mode={dialog} onClose={() => setDialog(null)} />}
    </ChatContext.Provider>
  );
}
