'use client';

import React, { useState } from 'react';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Icon } from '@/components/ui/Icon';
import type { FriendStatus, FriendshipResponse } from '@/types/social';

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
  const [busy, setBusy] = useState<Action | null>(null);
  const path = `/api/friends/${encodeURIComponent(userId)}`;

  const run = async (action: Action) => {
    if (busy) return;
    if (
      action === 'unfriend' &&
      !(await confirm({
        title: `Unfriend ${name}?`,
        message: 'You can send a new friend request later.',
        confirmLabel: 'Unfriend',
        danger: true,
      }))
    ) {
      return;
    }

    setBusy(action);
    try {
      let next: FriendStatus;
      if (action === 'add') {
        next = (await apiFetch<FriendshipResponse>('/api/friends', { method: 'POST', body: { userId } }, 'Could not send the request')).friendship;
        toast.success(next === 'friends' ? `You and ${name} are now friends` : `Friend request sent to ${name}`);
      } else if (action === 'accept') {
        next = (await apiFetch<FriendshipResponse>(`${path}/accept`, { method: 'POST' }, 'Could not accept the request')).friendship;
        toast.success(`You and ${name} are now friends`);
      } else {
        next = (await apiFetch<FriendshipResponse>(path, { method: 'DELETE' }, 'Could not update the friendship')).friendship;
        toast.info(
          action === 'cancel' ? 'Friend request cancelled' : action === 'decline' ? `Declined ${name}’s request` : `You unfriended ${name}`
        );
      }
      onChange(next);
    } catch (error) {
      toast.error(errorMessage(error, 'Something went wrong'));
    } finally {
      setBusy(null);
    }
  };

  if (status === 'outgoing') {
    return (
      <>
        <span className={STATE_PILL}>
          <Icon name="send" className="h-4 w-4" />
          Request sent
        </span>
        <button type="button" onClick={() => run('cancel')} disabled={!!busy} className={SECONDARY_BTN}>
          {busy === 'cancel' ? 'Cancelling…' : 'Cancel request'}
        </button>
      </>
    );
  }

  if (status === 'incoming') {
    return (
      <>
        <button type="button" onClick={() => run('accept')} disabled={!!busy} className={PRIMARY_BTN}>
          <Icon name="user-check" className="h-4 w-4" />
          {busy === 'accept' ? 'Accepting…' : 'Accept request'}
        </button>
        <button type="button" onClick={() => run('decline')} disabled={!!busy} className={SECONDARY_BTN}>
          <Icon name="x" className="h-4 w-4" />
          {busy === 'decline' ? 'Declining…' : 'Decline'}
        </button>
      </>
    );
  }

  if (status === 'friends') {
    return (
      <>
        <span className={STATE_PILL}>
          <Icon name="user-check" className="h-4 w-4 text-tone-green" />
          Friends
        </span>
        <button type="button" onClick={() => run('unfriend')} disabled={!!busy} className={SECONDARY_BTN}>
          <Icon name="user-minus" className="h-4 w-4" />
          {busy === 'unfriend' ? 'Removing…' : 'Unfriend'}
        </button>
      </>
    );
  }

  return (
    <button type="button" onClick={() => run('add')} disabled={!!busy} className={PRIMARY_BTN}>
      <Icon name="user-plus" className="h-4 w-4" />
      {busy === 'add' ? 'Sending…' : 'Add friend'}
    </button>
  );
}

export default FriendshipActions;
