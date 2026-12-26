'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/services/http';
import { Icon } from '@/components/ui/Icon';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import type { Messages } from '@/i18n/messages';
import type { ConversationResponse } from '@/types/chat';
import { useChat } from './ChatContext';
import { CHAT_PRIMARY_BTN, CHAT_SECONDARY_BTN } from './ConversationList';

// One request per target while it runs: React's development double effect (and a quick second click on
// "Message") reuse it instead of asking twice. Removed once it settles, so a later visit asks again.
const pending = new Map<string, Promise<ConversationResponse>>();

function resolveOnce(key: string, run: () => Promise<ConversationResponse>): Promise<ConversationResponse> {
  let request = pending.get(key);
  if (!request) {
    request = run().finally(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}

export function startConversation(target: { withUserId?: string; teamId?: string }, t: Messages): Promise<ConversationResponse> {
  if (target.withUserId) {
    const userId = target.withUserId;
    return resolveOnce(`dm:${userId}`, () =>
      apiFetch<ConversationResponse>(
        '/api/chat/conversations',
        { method: 'POST', body: { type: 'dm', userId } },
        t.chat.start.openFailed
      )
    );
  }
  const teamId = target.teamId ?? '';
  return resolveOnce(`team:${teamId}`, () =>
    apiFetch<ConversationResponse>(`/api/chat/team/${encodeURIComponent(teamId)}`, {}, t.chat.start.teamOpenFailed)
  );
}

/** /chat?with=<userId> (a profile's "Message") and /chat?team=<teamId> (the Team panel's "Open chat") */
function StartResolver({ withUserId, teamId }: { withUserId?: string; teamId?: string }) {
  const router = useRouter();
  const { upsertConversation } = useChat();
  const t = useT();
  // Read inside the effect without making a language switch open the conversation again
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  });
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    startConversation({ withUserId, teamId }, tRef.current).then(
      (response) => {
        if (!active) return;
        upsertConversation(response.conversation);
        // replace: Back from the conversation returns to where "Message" was pressed, not to this step
        router.replace(`/chat/${encodeURIComponent(response.conversation.id)}`);
      },
      (err: unknown) => {
        if (active) setError(err);
      }
    );
    return () => {
      active = false;
    };
  }, [withUserId, teamId, router, upsertConversation]);

  // Below 1024px the list is the page here, so this step shows as its own screen (above the list)
  return (
    <div className="fixed inset-0 z-[25] flex flex-col items-center justify-center gap-3 bg-canvas px-6 pb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom,0px))] text-center md:pb-0 lg:static lg:z-auto lg:flex-1 lg:bg-transparent">
      {error ? (
        <div role="alert" className="flex flex-col items-center gap-3">
          <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-white/[0.05] text-ink-faint">
            <Icon name="chat" className="h-5 w-5" />
          </span>
          <h2 className="font-display text-xl font-bold text-ink">
            {withUserId ? t.chat.start.openFailedTitle : t.chat.start.teamOpenFailedTitle}
          </h2>
          <p className="max-w-[42ch] text-sm text-ink-muted">{errorMessage(error, t.common.somethingWentWrong)}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <Link href="/chat" replace className={CHAT_PRIMARY_BTN}>
              {t.chat.backToChat}
            </Link>
            {withUserId && (
              <Link href={`/u/${encodeURIComponent(withUserId)}`} className={CHAT_SECONDARY_BTN}>
                {t.chat.viewProfile}
              </Link>
            )}
          </div>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-2.5 text-sm text-ink-muted">
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white/80 motion-safe:animate-spin"
          />
          {withUserId ? t.chat.start.opening : t.chat.start.openingTeam}
        </p>
      )}
    </div>
  );
}

/** From 1024px, the right column before a conversation is picked */
function NoConversationPane() {
  const { openNew, list } = useChat();
  const t = useT();
  const hasAny = (list.data?.conversations.length ?? 0) > 0;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-white/[0.05] text-ink-faint">
        <Icon name="chat" className="h-6 w-6" />
      </span>
      <h2 className="font-display text-xl font-bold text-ink">{hasAny ? t.chat.start.pickTitle : t.chat.start.noneTitle}</h2>
      <p className="max-w-[40ch] text-sm text-ink-muted">
        {hasAny ? t.chat.start.pickBody : t.chat.list.emptyBody}
      </p>
      <button type="button" onClick={() => openNew('dm')} className={`${CHAT_PRIMARY_BTN} mt-1`}>
        <Icon name="pencil" className="h-4 w-4" />
        {t.chat.newMessage}
      </button>
    </div>
  );
}

export default function ChatStart({ withUserId, teamId }: { withUserId?: string; teamId?: string }) {
  if (withUserId || teamId) return <StartResolver key={`${withUserId ?? ''}|${teamId ?? ''}`} withUserId={withUserId} teamId={teamId} />;
  return <NoConversationPane />;
}
