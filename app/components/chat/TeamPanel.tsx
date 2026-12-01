'use client';

import React, { useId, useState } from 'react';
import { useSocket } from '@/hooks/useSocket';
import { apiFetch } from '@/services/http';
import { Icon } from '@/components/ui/Icon';
import type { PresenceUser } from '@/types/types';

interface TeamPanelProps {
  onOpenChat: () => void;
  className?: string;
}

const MAX_VISIBLE_AVATARS = 5;

const CHIP =
  'focus-ring inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-white/[0.02] px-3 text-sm font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink';

const TeamPanel: React.FC<TeamPanelProps> = ({ onOpenChat, className = '' }) => {
  const socket = useSocket();
  const ids = useId();
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteStatus, setInviteStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [inviteLink, setInviteLink] = useState('');

  React.useEffect(() => {
    if (!socket || typeof socket.on !== 'function') return;

    // Listen for online users updates
    socket.on('onlineUsers', (users) => {
      setOnlineUsers(users);
    });

    // Listen for presence changes
    socket.on('userOnline', (user) => {
      setOnlineUsers((prev) => {
        const exists = prev.some((u) => u.userId === user.userId);
        return exists ? prev : [...prev, user];
      });
    });

    socket.on('userOffline', (userId) => {
      setOnlineUsers((prev) => prev.filter((u) => u.userId !== userId));
    });

    return () => {
      if (typeof socket.off === 'function') {
        socket.off('onlineUsers');
        socket.off('userOnline');
        socket.off('userOffline');
      }
    };
  }, [socket]);

  const visibleUsers = onlineUsers.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = onlineUsers.length - MAX_VISIBLE_AVATARS;
  const online = onlineUsers.length;

  const handleInvite = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inviteEmail || !inviteEmail.includes('@') || inviteStatus === 'loading') return;
    setInviteStatus('loading');
    try {
      // apiFetch: a 401 (session expired) signals auth:unauthorized → toast + /login
      const data = await apiFetch<{ inviteUrl: string }>(
        '/api/teams/invite',
        { method: 'POST', body: { email: inviteEmail } },
        'Invite failed'
      );
      setInviteLink(data.inviteUrl);
      setInviteStatus('success');
      setInviteEmail('');
    } catch {
      setInviteStatus('error');
    }
  };

  return (
    <section
      aria-labelledby={`${ids}-title`}
      className={`rounded-tm-lg border border-line bg-surface p-4 ${className}`}
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <h2
          id={`${ids}-title`}
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted"
        >
          <Icon name="user" className="h-[15px] w-[15px]" />
          Team
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
          <i
            aria-hidden="true"
            className={`h-[7px] w-[7px] rounded-full ${online > 0 ? 'bg-tone-green' : 'bg-ink-faint'}`}
          />
          {online} online
        </span>
      </div>

      {/* Avatar stack + status line */}
      <div className="flex items-center gap-3">
        <div className="flex" aria-hidden="true">
          {online === 0 ? (
            <>
              {(['user', 'user', 'plus'] as const).map((name, i) => (
                <span
                  key={i}
                  className={`grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-surface bg-surface-3 text-ink-faint ${
                    i > 0 ? '-ml-2' : ''
                  }`}
                >
                  <Icon name={name} className="h-3.5 w-3.5" />
                </span>
              ))}
            </>
          ) : (
            <>
              {visibleUsers.map((user, i) => (
                <span
                  key={user.userId}
                  title={user.name}
                  className={`relative grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-surface bg-grad-avatar text-xs font-semibold text-white ${
                    i > 0 ? '-ml-2' : ''
                  }`}
                >
                  {String(user.name ?? '?').charAt(0).toUpperCase()}
                </span>
              ))}
              {overflowCount > 0 && (
                <span className="-ml-2 grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-surface bg-surface-3 text-xs font-semibold text-ink-muted">
                  +{overflowCount}
                </span>
              )}
            </>
          )}
        </div>
        <p className="m-0 text-[13px] leading-snug text-ink-muted">
          {online === 0 ? (
            <>
              <b className="block font-semibold text-ink">No one online right now</b>
              Invite people to share tasks and chat.
            </>
          ) : (
            <>
              <b className="block font-semibold text-ink">
                {online} {online === 1 ? 'teammate' : 'teammates'} online
              </b>
              {visibleUsers.map((u) => u.name).filter(Boolean).join(', ')}
              {overflowCount > 0 ? ` and ${overflowCount} more` : ''}
            </>
          )}
        </p>
      </div>

      {/* Actions */}
      <div className="mt-3.5 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setShowInvite((v) => !v);
            setInviteStatus('idle');
            setInviteLink('');
          }}
          aria-expanded={showInvite}
          aria-controls={`${ids}-invite`}
          className={`${CHIP} ${showInvite ? 'border-line-strong bg-white/[0.08] text-ink' : ''}`}
        >
          <Icon name="plus" className="h-[15px] w-[15px]" />
          Invite
        </button>
        <button type="button" onClick={onOpenChat} className={CHIP}>
          <Icon name="chat" className="h-[15px] w-[15px]" />
          Open chat
        </button>
      </div>

      {/* Invite form */}
      {showInvite && (
        <form id={`${ids}-invite`} onSubmit={handleInvite} className="mt-3 flex flex-col gap-2">
          <label htmlFor={`${ids}-email`} className="text-xs font-medium text-ink-muted">
            Teammate&apos;s email
          </label>
          <div className="flex gap-2">
            <input
              id={`${ids}-email`}
              type="email"
              placeholder="teammate@email.com"
              autoComplete="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              autoFocus
              className="h-[38px] min-w-0 flex-1 rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-tone-lav"
            />
            <button
              type="submit"
              disabled={inviteStatus === 'loading' || !inviteEmail.includes('@')}
              className="focus-ring h-[38px] whitespace-nowrap rounded-tm-sm bg-grad px-3 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            >
              {inviteStatus === 'loading' ? 'Sending…' : 'Send invite'}
            </button>
          </div>
          <div aria-live="polite">
            {inviteStatus === 'success' && inviteLink && (
              <p className="break-all text-xs text-tone-green">
                Invite link: <span className="select-all">{inviteLink}</span>
              </p>
            )}
            {inviteStatus === 'error' && (
              <p className="text-xs text-rose-300" role="alert">
                Couldn&apos;t send the invite. Check the email and try again.
              </p>
            )}
          </div>
        </form>
      )}
    </section>
  );
};

export default TeamPanel;
