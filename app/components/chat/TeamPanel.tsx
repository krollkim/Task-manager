'use client';

import React, { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/services/http';
import { useAuth } from '@/hooks/useAuth';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Avatar';
import { Skeleton, SkeletonBlock, SkeletonLine } from '@/components/ui/Skeleton';
import { useLiveResource } from '@/components/people/useLiveResource';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';
import type { InviteResponse, TeamMemberView, TeamsResponse } from '@/types/social';

interface TeamPanelProps {
  className?: string;
}

const MAX_VISIBLE_AVATARS = 5;

const CHIP =
  'focus-ring inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-white/[0.02] px-3 text-sm font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink';

/** Everyone I share a team with — once each (people can share several teams), me excluded, online first */
function teammatesOf(data: TeamsResponse | null, myId: string | undefined): TeamMemberView[] {
  const byId = new Map<string, TeamMemberView>();
  for (const team of data?.teams ?? []) {
    for (const member of team.members) {
      if (member.user.id !== myId && !byId.has(member.user.id)) byId.set(member.user.id, member);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Number(b.online) - Number(a.online) || a.user.name.localeCompare(b.user.name)
  );
}


const TeamPanel: React.FC<TeamPanelProps> = ({ className = '' }) => {
  const ids = useId();
  const { user } = useAuth();
  const t = useT();
  // Shown when the server gives no reason of its own
  const inviteFailed = t.chat.teamPanel.inviteFailed;
  // Refetches by itself when the pulse reports a change (someone joined, someone came online).
  // GET /api/teams — the same list the dashboard's scope filter reads (one shape, the wave 2 contract)
  const team = useLiveResource<TeamsResponse>('/api/teams', t.chat.teamPanel.loadFailed);
  // "Open chat" = your own team's conversation (the invite below also goes to your own team)
  const chatHref = user?.id ? `/chat?team=${encodeURIComponent(user.id)}` : '/chat';
  // Your own team (workspace id = your user id) has someone besides you — teammates from other teams don't
  // count: "Open chat" opens your team's conversation
  const ownTeamHasOthers = !!team.data?.teams.some(
    (entry) => entry.workspaceId === user?.id && entry.members.some((member) => member.user.id !== user?.id)
  );
  const teammates = useMemo(() => teammatesOf(team.data, user?.id), [team.data, user?.id]);
  const online = teammates.filter((p) => p.online).length;
  const visible = teammates.slice(0, MAX_VISIBLE_AVATARS);
  const overflowCount = teammates.length - visible.length;

  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteStatus, setInviteStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteError, setInviteError] = useState('');

  const handleInvite = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inviteEmail || !inviteEmail.includes('@') || inviteStatus === 'loading') return;
    setInviteStatus('loading');
    setInviteError('');
    try {
      // apiFetch: a 401 (session expired) signals auth:unauthorized → toast + /login
      const data = await apiFetch<InviteResponse>(
        '/api/teams/invite',
        { method: 'POST', body: { email: inviteEmail } },
        inviteFailed
      );
      setInviteLink(data.inviteUrl);
      setInviteStatus('success');
      setInviteEmail('');
    } catch (err) {
      // The server's reason (403, a bad address…) like the Members tab's invite form; the generic line
      // only when there is none
      setInviteError(errorMessage(err, inviteFailed));
      setInviteStatus('error');
    }
  };

  let status: React.ReactNode;
  if (team.error && !team.data) {
    status = (
      <>
        <b className="block font-semibold text-ink">{t.chat.teamPanel.loadFailedTitle}</b>
        <button
          type="button"
          onClick={team.reload}
          className="focus-ring touch-hit rounded text-[13px] font-semibold text-tone-lav hover:underline"
        >
          {t.common.tryAgain}
        </button>
      </>
    );
  } else if (teammates.length === 0) {
    status = (
      <>
        <b className="block font-semibold text-ink">{t.chat.teamPanel.noneTitle}</b>
        {t.chat.teamPanel.noneBody}
      </>
    );
  } else {
    status = (
      <>
        <b className="block font-semibold text-ink">{t.chat.teamPanel.summary(teammates.length, online)}</b>
        {t.chat.teamPanel.names(
          visible.map((p) => p.user.name),
          overflowCount
        )}
      </>
    );
  }

  return (
    <section
      aria-labelledby={`${ids}-title`}
      className={`rounded-tm-lg border border-line bg-surface p-4 ${className}`}
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <h2
          id={`${ids}-title`}
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted rtl:tracking-normal"
        >
          <Icon name="users" className="h-[15px] w-[15px]" />
          {t.chat.teamPanel.title}
        </h2>
        {/* Not while loading: "0 online" would be a guess */}
        {!team.loading && (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-faint">
            <i
              aria-hidden="true"
              className={`h-[7px] w-[7px] rounded-full ${online > 0 ? 'bg-tone-green' : 'bg-ink-faint'}`}
            />
            {t.chat.teamPanel.online(online)}
          </span>
        )}
      </div>

      {/* Avatar stack + status line (loading: the same row as placeholders — 3 avatars, 2 lines of text) */}
      {team.loading ? (
        <Skeleton label={t.chat.teamPanel.loading} className="flex items-center gap-3">
          <span className="flex flex-none">
            {[0, 1, 2].map((i) => (
              <SkeletonBlock
                key={i}
                className={`h-[30px] w-[30px] rounded-full border-2 border-surface ${i > 0 ? '-ms-2' : ''}`}
              />
            ))}
          </span>
          <span className="min-w-0 flex-1 text-[13px] leading-snug">
            <SkeletonLine lineClassName="h-[1.375em]" className="h-3 w-28" />
            <SkeletonLine lineClassName="h-[1.375em]" className="h-2.5 w-40 max-w-full" />
          </span>
        </Skeleton>
      ) : (
        <div className="flex items-center gap-3">
          {teammates.length === 0 ? (
            <div className="flex flex-none" aria-hidden="true">
              {(['user', 'user', 'plus'] as const).map((name, i) => (
                <span
                  key={i}
                  className={`grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-surface bg-surface-3 text-ink-faint ${
                    i > 0 ? '-ms-2' : ''
                  }`}
                >
                  <Icon name={name} className="h-3.5 w-3.5" />
                </span>
              ))}
            </div>
          ) : (
            <ul className="flex flex-none items-center" aria-label={t.chat.teamPanel.teammates}>
              {visible.map((person, i) => (
                <li key={person.user.id} className={i > 0 ? '-ms-2' : ''}>
                  <Link
                    href={`/u/${person.user.id}`}
                    aria-label={person.online ? t.chat.teamPanel.personOnline(person.user.name) : person.user.name}
                    className="focus-ring relative block rounded-full ring-2 ring-surface transition-transform hover:z-10 hover:-translate-y-0.5 focus-visible:z-10 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <Avatar user={person.user} size={30} online={person.online} />
                  </Link>
                </li>
              ))}
              {overflowCount > 0 && (
                <li className="-ms-2">
                  <span
                    role="img"
                    aria-label={t.chat.teamPanel.andMore(overflowCount)}
                    className="grid h-[30px] min-w-[30px] place-items-center rounded-full bg-surface-3 px-1 text-xs font-semibold text-ink-muted ring-2 ring-surface"
                  >
                    +{overflowCount}
                  </span>
                </li>
              )}
            </ul>
          )}
          <p className="m-0 min-w-0 text-[13px] leading-snug text-ink-muted">{status}</p>
        </div>
      )}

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
          <Icon name="user-plus" className="h-[15px] w-[15px]" />
          {t.chat.teamPanel.invite}
        </button>
        {/* Only with someone to talk to: alone in your team, its conversation has nobody in it (the chat list
            hides those too) */}
        {ownTeamHasOthers && (
          <Link href={chatHref} className={CHIP}>
            <Icon name="chat" className="h-[15px] w-[15px]" />
            {t.chat.teamPanel.openChat}
          </Link>
        )}
      </div>

      {/* Invite form */}
      {showInvite && (
        <form id={`${ids}-invite`} onSubmit={handleInvite} className="mt-3 flex flex-col gap-2">
          <label htmlFor={`${ids}-email`} className="text-xs font-medium text-ink-muted">
            {t.chat.teamPanel.emailLabel}
          </label>
          <div className="flex gap-2">
            <input
              id={`${ids}-email`}
              type="email"
              placeholder={t.chat.teamPanel.emailPlaceholder}
              // An address runs left to right; rtl:text-right keeps it in line with the Hebrew label
              dir="ltr"
              autoComplete="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              autoFocus
              className="h-[38px] min-w-0 flex-1 rounded-tm-sm border border-line bg-white/[0.04] px-3 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-tone-lav rtl:text-right"
            />
            <button
              type="submit"
              disabled={inviteStatus === 'loading' || !inviteEmail.includes('@')}
              className="focus-ring h-[38px] whitespace-nowrap rounded-tm-sm bg-grad px-3 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            >
              {inviteStatus === 'loading' ? t.chat.teamPanel.sending : t.chat.teamPanel.sendInvite}
            </button>
          </div>
          <div aria-live="polite">
            {inviteStatus === 'success' && inviteLink && (
              <p className="break-all text-xs text-tone-green">
                {t.chat.teamPanel.inviteLink}{' '}
                <span dir="ltr" className="select-all">
                  {inviteLink}
                </span>
              </p>
            )}
            {inviteStatus === 'error' && (
              <p className="text-xs text-rose-300" role="alert">
                {inviteError || inviteFailed}
              </p>
            )}
          </div>
        </form>
      )}
    </section>
  );
};

export default TeamPanel;
