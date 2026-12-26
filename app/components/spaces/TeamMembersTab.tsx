'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/services/http';
import { errorMessage } from '@/utils/error';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmProvider';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { relativeTime } from '@/components/people/time';
import { useLocale, useT } from '@/i18n/LocaleContext';
import { teamName as teamNameOf } from '@/i18n/teamName';
import type { Locale } from '@/i18n/locale';
import { formatDate as formatDateIn } from '@/utils/format';
import { canChangeRole, canManageTeam, canRemoveMember } from '@/lib/teamPermissions';
import { RoleBadge } from '@/components/spaces/TeamBits';
import { CARD, SECTION_TITLE, SMALL_BTN, sortMembers } from '@/components/spaces/spacesUi';
import type {
  InviteResponse,
  PendingInviteView,
  RemoveMemberResponse,
  TeamMemberView,
  TeamView,
} from '@/types/social';
import type { TeamRole } from '@/types/team';

interface TeamMembersTabProps {
  team: TeamView;
  myId: string | undefined;
  /** Owner / admins only (the server sends none to others) */
  pendingInvites: PendingInviteView[];
  /** After a change on the server — the page reloads the team */
  onChanged: () => void;
  /** Bumped by the header's "Invite" button → focus the invite field */
  focusInviteKey: number;
}

const formatDate = (iso: string | null | undefined, locale: Locale) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDateIn(d, locale);
};

function InviteForm({ team, inputRef, onInvited }: { team: TeamView; inputRef: React.RefObject<HTMLInputElement>; onInvited: () => void }) {
  const ids = useId();
  const toast = useToast();
  const t = useT();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');

  const valid = /\S+@\S+\.\S+/.test(email.trim());

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || status === 'sending') return;
    setStatus('sending');
    setError('');
    try {
      const data = await apiFetch<InviteResponse>(
        '/api/teams/invite',
        { method: 'POST', body: { email: email.trim(), teamId: team.workspaceId } },
        t.spaces.invite.failed
      );
      setLink(data.inviteUrl);
      setStatus('sent');
      setEmail('');
      onInvited();
    } catch (err) {
      setError(errorMessage(err, t.spaces.invite.failed));
      setStatus('error');
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t.spaces.invite.copied);
    } catch {
      toast.error(t.spaces.invite.copyFailed);
    }
  };

  return (
    <section aria-labelledby={`${ids}-title`} className={`${CARD} p-4 md:p-5`}>
      <h2 id={`${ids}-title`} className={SECTION_TITLE}>
        <Icon name="user-plus" className="h-[15px] w-[15px]" />
        {t.spaces.invite.title}
      </h2>
      <p className="mt-1.5 text-sm text-ink-muted">
        {t.spaces.invite.body(teamNameOf(team, t))}
      </p>
      <form onSubmit={send} className="mt-3 flex flex-col gap-2 md:flex-row xl:flex-col" noValidate>
        <label htmlFor={`${ids}-email`} className="sr-only">
          {t.spaces.invite.email}
        </label>
        <input
          ref={inputRef}
          id={`${ids}-email`}
          type="email"
          autoComplete="email"
          placeholder={t.spaces.invite.emailPlaceholder}
          // An address runs left to right; rtl:text-right keeps it in line with the Hebrew text around it
          dir="ltr"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === 'error') setStatus('idle');
          }}
          className="h-10 min-w-0 flex-none md:flex-1 xl:flex-none rounded-tm-sm border border-line bg-white/[0.04] px-3 text-base text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-sm rtl:text-right"
        />
        <button
          type="submit"
          disabled={!valid || status === 'sending'}
          className="focus-ring inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name="send" className="h-4 w-4" />
          {status === 'sending' ? t.spaces.invite.creating : t.spaces.invite.create}
        </button>
      </form>
      <div aria-live="polite" className="mt-2">
        {status === 'sent' && link && (
          <div className="flex flex-col gap-2 rounded-tm-sm border border-tone-green/30 bg-tone-green/10 p-3 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-xs text-ink">
              <span className="mb-0.5 block font-semibold text-tone-green">{t.spaces.invite.ready}</span>
              <span dir="ltr" className="block select-all break-all text-ink-muted rtl:text-right">
                {link}
              </span>
            </p>
            <button type="button" onClick={copy} className={`${SMALL_BTN} border-line-strong text-ink hover:bg-white/[0.05]`}>
              <Icon name="copy" className="h-3.5 w-3.5" />
              {t.spaces.invite.copy}
            </button>
          </div>
        )}
        {status === 'error' && error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Members tab: everyone in the team with their role. The owner and admins may make a member an admin and
 * back, and remove people (each asks first); anyone but the owner may leave. Admins also get the invite
 * form and the pending invites. What's offered follows lib/teamPermissions — the server enforces the same.
 */
export default function TeamMembersTab({ team, myId, pendingInvites, onChanged, focusInviteKey }: TeamMembersTabProps) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { t, locale } = useLocale();
  const [busy, setBusy] = useState<string | null>(null);
  const inviteRef = useRef<HTMLInputElement>(null);

  const isAdmin = canManageTeam(team.role);
  const teamName = teamNameOf(team, t);
  const members = sortMembers(team.members);
  const online = members.filter((m) => m.online).length;

  // The header's "Invite" button lands here → straight into the field
  useEffect(() => {
    if (focusInviteKey > 0) inviteRef.current?.focus();
  }, [focusInviteKey]);

  const memberPath = (userId: string) =>
    `/api/teams/${encodeURIComponent(team.workspaceId)}/members/${encodeURIComponent(userId)}`;

  const changeRole = async (member: TeamMemberView, next: TeamRole) => {
    const isSelf = member.user.id === myId;
    if (isSelf && next === 'member') {
      const ok = await confirm({
        title: t.spaces.membersTab.giveUpTitle,
        message: t.spaces.membersTab.giveUpMessage(teamName),
        confirmLabel: t.spaces.membersTab.makeMeMember,
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(member.user.id);
    try {
      await apiFetch(memberPath(member.user.id), { method: 'PATCH', body: { role: next } }, t.spaces.membersTab.roleFailed);
      toast.success(
        isSelf
          ? t.spaces.membersTab.nowMember
          : next === 'admin'
            ? t.spaces.membersTab.nowAdmin(member.user.name)
            : t.spaces.membersTab.nowPlainMember(member.user.name)
      );
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, t.spaces.membersTab.roleFailed));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (member: TeamMemberView) => {
    const isSelf = member.user.id === myId;
    const ok = await confirm(
      isSelf
        ? {
            title: t.spaces.membersTab.leaveTitle(teamName),
            message: t.spaces.membersTab.leaveMessage,
            confirmLabel: t.spaces.membersTab.leave,
            danger: true,
          }
        : {
            title: t.spaces.membersTab.removeTitle(member.user.name),
            message: t.spaces.membersTab.removeMessage(member.user.name, teamName),
            confirmLabel: t.spaces.membersTab.remove,
            danger: true,
          }
    );
    if (!ok) return;
    setBusy(member.user.id);
    try {
      const result = await apiFetch<RemoveMemberResponse>(
        memberPath(member.user.id),
        { method: 'DELETE' },
        isSelf ? t.spaces.membersTab.leaveFailed : t.spaces.membersTab.removeFailed
      );
      if (isSelf) {
        toast.success(t.spaces.membersTab.left(teamName));
        router.push('/spaces');
        return;
      }
      const unassigned = result?.unassignedTasks ?? 0;
      toast.success(
        `${t.spaces.membersTab.removed(member.user.name)}${unassigned > 0 ? t.spaces.membersTab.unassigned(unassigned) : ''}`
      );
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, isSelf ? t.spaces.membersTab.leaveFailed : t.spaces.membersTab.removeFailed));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-labelledby="team-members-title" className={`${CARD} p-4 md:p-5`}>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="team-members-title" className={SECTION_TITLE}>
            <Icon name="users" className="h-[15px] w-[15px]" />
            {t.spaces.memberCount(members.length)}
          </h2>
          <span className="text-xs text-ink-faint">{t.spaces.online(online)}</span>
        </div>
        <ul className="-mx-2 flex flex-col">
          {members.map((member) => {
            const isSelf = member.user.id === myId;
            const toAdmin = canChangeRole(team.role, member.role, 'admin');
            const toMember = canChangeRole(team.role, member.role, 'member');
            const removable = canRemoveMember(team.role, member.role, isSelf);
            const working = busy === member.user.id;
            const joined = formatDate(member.joinedAt, locale);
            return (
              <li
                key={member.user.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-tm-sm px-2 py-2.5 transition-colors hover:bg-white/[0.025]"
              >
                <Link
                  href={`/u/${member.user.id}`}
                  className="focus-ring flex min-w-0 flex-[1_1_220px] items-center gap-3 rounded-tm-sm"
                >
                  <Avatar user={member.user} size={40} online={member.online} />
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <b dir="auto" className="truncate font-semibold text-ink">
                        {member.user.name}
                      </b>
                      {isSelf && <span className="flex-none text-xs text-ink-faint">{t.spaces.membersTab.you}</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-faint">
                      {member.online ? (
                        <span className="text-tone-green">{t.spaces.membersTab.online}</span>
                      ) : (
                        t.spaces.membersTab.offline
                      )}
                      {joined && <> · {t.spaces.membersTab.joined(joined)}</>}
                    </span>
                  </span>
                </Link>
                <RoleBadge role={member.role} />
                {(toAdmin || toMember || removable) && (
                  <div className="ms-auto flex flex-wrap items-center gap-1.5 max-sm:w-full max-sm:ps-[52px]">
                    {toAdmin && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => changeRole(member, 'admin')}
                        aria-label={t.spaces.membersTab.makeAdminLabel(member.user.name)}
                        className={`${SMALL_BTN} border-line-strong text-ink hover:bg-white/[0.05]`}
                      >
                        <Icon name="shield" className="h-3.5 w-3.5" />
                        {t.spaces.membersTab.makeAdmin}
                      </button>
                    )}
                    {toMember && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => changeRole(member, 'member')}
                        aria-label={isSelf ? t.spaces.membersTab.makeMeMember : t.spaces.membersTab.makeMemberLabel(member.user.name)}
                        className={`${SMALL_BTN} border-line-strong text-ink hover:bg-white/[0.05]`}
                      >
                        <Icon name="user" className="h-3.5 w-3.5" />
                        {t.spaces.membersTab.makeMember}
                      </button>
                    )}
                    {removable && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => remove(member)}
                        aria-label={isSelf ? t.spaces.membersTab.leaveLabel(teamName) : t.spaces.membersTab.removeLabel(member.user.name)}
                        className={`${SMALL_BTN} border-tone-red/40 text-red-300 hover:bg-tone-red/10`}
                      >
                        <Icon name={isSelf ? 'logout' : 'user-minus'} className="h-3.5 w-3.5" />
                        {isSelf ? t.spaces.membersTab.leave : t.spaces.membersTab.remove}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        {isAdmin ? (
          <>
            <InviteForm team={team} inputRef={inviteRef} onInvited={onChanged} />
            {pendingInvites.length > 0 && (
              <section aria-labelledby="team-invites-title" className={`${CARD} p-4 md:p-5`}>
                <h2 id="team-invites-title" className={SECTION_TITLE}>
                  <Icon name="mail" className="h-[15px] w-[15px]" />
                  {t.spaces.membersTab.pendingInvites}
                </h2>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {pendingInvites.map((invite) => (
                    <li key={invite.id} className="flex items-center justify-between gap-3 text-sm">
                      <span dir="ltr" className="min-w-0 truncate text-ink">
                        {invite.email}
                      </span>
                      <span className="flex-none text-xs text-ink-faint">
                        {invite.expiresAt
                          ? t.spaces.membersTab.expires(formatDate(invite.expiresAt, locale))
                          : invite.createdAt
                            ? relativeTime(invite.createdAt, undefined, locale)
                            : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : (
          <section className={`${CARD} p-4 md:p-5 text-sm text-ink-muted`}>
            <h2 className={SECTION_TITLE}>
              <Icon name="info" className="h-[15px] w-[15px]" />
              {t.spaces.membersTab.aboutRoles}
            </h2>
            <p className="mt-2">{t.spaces.membersTab.aboutRolesBody(teamName)}</p>
            {team.owner && (
              <p className="mt-2">
                {t.spaces.membersTab.owner}{' '}
                <bdi className="text-ink">{team.owner.name}</bdi>
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
