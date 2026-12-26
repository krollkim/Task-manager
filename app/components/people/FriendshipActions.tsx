'use client';

import React, { useState } from 'react';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Icon } from '@/components/ui/Icon';
import type { FriendStatus, FriendshipResponse } from '@/types/social';
import { useT } from '@/i18n/LocaleContext';

export const PRIMARY_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(150,42,234,0.8)] transition-[filter] hover:brightness-[1.08] disabled:cursor-progress disabled:opacity-70 motion-reduce:transition-none';
export const SECONDARY_BTN =
  'focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-tm-sm border border-line-strong px-4 text-sm font-semibold text-ink transition-colors hover:bg-white/[0.05] disabled:cursor-progress disabled:opacity-70 motion-reduce:transition-none';
const STATE_PILL =
  'inline-flex h-10 items-center gap-2 rounded-tm-sm bg-white/[0.05] px-3.5 text-sm font-semibold text-ink-muted';

interface FriendshipActionsProps {
  userId: string;
  name: string;
  status: FriendStatus;
  /** The new state after an action (the page updates at once; the pulse refetch confirms it) */
  onChange: (status: FriendStatus) => void;
}

type Action = 'add' | 'cancel' | 'accept' | 'decline' | 'unfriend';

/**
 * Every friendship state seen from the signed-in user:
 * none → Add friend · outgoing → Request sent + Cancel · incoming → Accept + Decline ·
 * friends → Friends + Unfriend (asks first).
 */
export function FriendshipActions({ userId, name, status, onChange }: FriendshipActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const t = useT();
  const f = t.people.friendship;
  const [busy, setBusy] = useState<Action | null>(null);
  const path = `/api/friends/${encodeURIComponent(userId)}`;

  const run = async (action: Action) => {
    if (busy) return;
    if (
      action === 'unfriend' &&
      !(await confirm({
        title: f.confirmTitle(name),
        message: f.confirmMessage,
        confirmLabel: f.unfriend,
        danger: true,
      }))
    ) {
      return;
    }

    setBusy(action);
    try {
      let next: FriendStatus;
      if (action === 'add') {
        next = (await apiFetch<FriendshipResponse>('/api/friends', { method: 'POST', body: { userId } }, f.sendFailed)).friendship;
        toast.success(next === 'friends' ? f.nowFriends(name) : f.requestSentTo(name));
      } else if (action === 'accept') {
        next = (await apiFetch<FriendshipResponse>(`${path}/accept`, { method: 'POST' }, f.acceptFailed)).friendship;
        toast.success(f.nowFriends(name));
      } else {
        next = (await apiFetch<FriendshipResponse>(path, { method: 'DELETE' }, f.updateFailed)).friendship;
        toast.info(action === 'cancel' ? f.requestCancelled : action === 'decline' ? f.declined(name) : f.unfriended(name));
      }
      onChange(next);
    } catch (error) {
      toast.error(errorMessage(error, t.common.somethingWentWrong));
    } finally {
      setBusy(null);
    }
  };

  if (status === 'outgoing') {
    return (
      <>
        <span className={STATE_PILL}>
          <Icon name="send" className="h-4 w-4 rtl:-scale-x-100" />
          {f.requestSent}
        </span>
        <button type="button" onClick={() => run('cancel')} disabled={!!busy} className={SECONDARY_BTN}>
          {busy === 'cancel' ? f.cancelling : f.cancelRequest}
        </button>
      </>
    );
  }

  if (status === 'incoming') {
    return (
      <>
        <button type="button" onClick={() => run('accept')} disabled={!!busy} className={PRIMARY_BTN}>
          <Icon name="user-check" className="h-4 w-4" />
          {busy === 'accept' ? f.accepting : f.accept}
        </button>
        <button type="button" onClick={() => run('decline')} disabled={!!busy} className={SECONDARY_BTN}>
          <Icon name="x" className="h-4 w-4" />
          {busy === 'decline' ? f.declining : f.decline}
        </button>
      </>
    );
  }

  if (status === 'friends') {
    return (
      <>
        <span className={STATE_PILL}>
          <Icon name="user-check" className="h-4 w-4 text-tone-green" />
          {f.friends}
        </span>
        <button type="button" onClick={() => run('unfriend')} disabled={!!busy} className={SECONDARY_BTN}>
          <Icon name="user-minus" className="h-4 w-4" />
          {busy === 'unfriend' ? f.removing : f.unfriend}
        </button>
      </>
    );
  }

  return (
    <button type="button" onClick={() => run('add')} disabled={!!busy} className={PRIMARY_BTN}>
      <Icon name="user-plus" className="h-4 w-4" />
      {busy === 'add' ? f.sending : f.add}
    </button>
  );
}

export default FriendshipActions;
