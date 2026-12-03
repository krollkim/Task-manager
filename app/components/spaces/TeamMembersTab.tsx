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
import { canChangeRole, canManageTeam, canRemoveMember } from '@/lib/teamPermissions';
import { teamDisplayName } from '@/components/dashboard/taskScope';
import { RoleBadge } from '@/components/spaces/TeamBits';
import { CARD, SECTION_TITLE, SMALL_BTN, plural, sortMembers } from '@/components/spaces/spacesUi';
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

const formatDate = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

function InviteForm({ team, inputRef, onInvited }: { team: TeamView; inputRef: React.RefObject<HTMLInputElement>; onInvited: () => void }) {
  const ids = useId();
  const toast = useToast();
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
        'Couldn’t create the invite'
      );
      setLink(data.inviteUrl);
      setStatus('sent');
      setEmail('');
      onInvited();
    } catch (err) {
      setError(errorMessage(err, 'Couldn’t create the invite'));
      setStatus('error');
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Invite link copied');
    } catch {
      toast.error('Couldn’t copy — select the link and copy it yourself');
    }
  };

  return (
    <section aria-labelledby={`${ids}-title`} className={`${CARD} p-4 md:p-5`}>
      <h2 id={`${ids}-title`} className={SECTION_TITLE}>
        <Icon name="user-plus" className="h-[15px] w-[15px]" />
        Invite people
      </h2>
      <p className="mt-1.5 text-sm text-ink-muted">
        We make a link for the address — send it to them. Anyone with the link can join {teamDisplayName(team)} within 7 days.
      </p>
      <form onSubmit={send} className="mt-3 flex flex-col gap-2 md:flex-row xl:flex-col" noValidate>
        <label htmlFor={`${ids}-email`} className="sr-only">
          Email address
        </label>
        <input
          ref={inputRef}
          id={`${ids}-email`}
          type="email"
          autoComplete="email"
          placeholder="teammate@email.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === 'error') setStatus('idle');
          }}
          className="h-10 min-w-0 flex-none md:flex-1 xl:flex-none rounded-tm-sm border border-line bg-white/[0.04] px-3 text-base text-ink outline-none transition-colors placeholder:text-ink-faint hover:border-line-strong focus:border-tone-primary focus:ring-1 focus:ring-tone-primary md:text-sm"
        />
        <button
          type="submit"
          disabled={!valid || status === 'sending'}
          className="focus-ring inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-tm-sm bg-grad px-4 text-sm font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name="send" className="h-4 w-4" />
          {status === 'sending' ? 'Creating…' : 'Create invite'}
        </button>
      </form>
      <div aria-live="polite" className="mt-2">
        {status === 'sent' && link && (
          <div className="flex flex-col gap-2 rounded-tm-sm border border-tone-green/30 bg-tone-green/10 p-3 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-xs text-ink">
              <span className="mb-0.5 block font-semibold text-tone-green">Invite ready — send this link:</span>
              <span className="select-all break-all text-ink-muted">{link}</span>
            </p>
            <button type="button" onClick={copy} className={`${SMALL_BTN} border-line-strong text-ink hover:bg-white/[0.05]`}>
              <Icon name="copy" className="h-3.5 w-3.5" />
              Copy link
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
  const [busy, setBusy] = useState<string | null>(null);
  const inviteRef = useRef<HTMLInputElement>(null);

  const isAdmin = canManageTeam(team.role);
  const teamName = teamDisplayName(team);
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
        title: 'Give up admin rights?',
        message: `You won’t be able to manage ${teamName} any more — only the owner or another admin can make you an admin again.`,
        confirmLabel: 'Make me a member',
        danger: true,
      });
      if (!ok) return;
    }
    setBusy(member.user.id);
    try {
      await apiFetch(memberPath(member.user.id), { method: 'PATCH', body: { role: next } }, 'Couldn’t change the role');
      toast.success(
        isSelf ? 'You’re a member now' : `${member.user.name} is now ${next === 'admin' ? 'an admin' : 'a member'}`
      );
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, 'Couldn’t change the role'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (member: TeamMemberView) => {
    const isSelf = member.user.id === myId;
    const ok = await confirm(
      isSelf
        ? {
            title: `Leave ${teamName}?`,
            message: 'You’ll lose access to its tasks and chat, and tasks assigned to you become unassigned. To come back you’ll need a new invite.',
            confirmLabel: 'Leave team',
            danger: true,
          }
        : {
            title: `Remove ${member.user.name}?`,
            message: `${member.user.name} will lose access to ${teamName}’s tasks and chat. Tasks assigned to them become unassigned.`,
            confirmLabel: 'Remove',
            danger: true,
          }
    );
    if (!ok) return;
    setBusy(member.user.id);
    try {
      const result = await apiFetch<RemoveMemberResponse>(
        memberPath(member.user.id),
        { method: 'DELETE' },
        isSelf ? 'Couldn’t leave the team' : 'Couldn’t remove them'
      );
      if (isSelf) {
        toast.success(`You left ${teamName}`);
        router.push('/spaces');
        return;
      }
      const unassigned = result?.unassignedTasks ?? 0;
      toast.success(
        `${member.user.name} was removed${unassigned > 0 ? ` · ${plural(unassigned, 'task', 'tasks')} unassigned` : ''}`
      );
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error, isSelf ? 'Couldn’t leave the team' : 'Couldn’t remove them'));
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
            {plural(members.length, 'member', 'members')}
          </h2>
          <span className="text-xs text-ink-faint">{online} online</span>
        </div>
        <ul className="-mx-2 flex flex-col">
          {members.map((member) => {
            const isSelf = member.user.id === myId;
            const toAdmin = canChangeRole(team.role, member.role, 'admin');
            const toMember = canChangeRole(team.role, member.role, 'member');
            const removable = canRemoveMember(team.role, member.role, isSelf);
            const working = busy === member.user.id;
            const joined = formatDate(member.joinedAt);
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
                      {isSelf && <span className="flex-none text-xs text-ink-faint">(you)</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-faint">
                      {member.online ? (
                        <span className="text-tone-green">Online</span>
                      ) : (
                        'Offline'
                      )}
                      {joined && <> · Joined {joined}</>}
                    </span>
                  </span>
                </Link>
                <RoleBadge role={member.role} />
                {(toAdmin || toMember || removable) && (
                  <div className="ml-auto flex flex-wrap items-center gap-1.5 max-sm:w-full max-sm:pl-[52px]">
                    {toAdmin && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => changeRole(member, 'admin')}
                        aria-label={`Make ${member.user.name} an admin`}
                        className={`${SMALL_BTN} border-line-strong text-ink hover:bg-white/[0.05]`}
                      >
                        <Icon name="shield" className="h-3.5 w-3.5" />
                        Make admin
                      </button>
                    )}
                    {toMember && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => changeRole(member, 'member')}
                        aria-label={isSelf ? 'Make me a member' : `Make ${member.user.name} a member`}
                        className={`${SMALL_BTN} border-line-strong text-ink hover:bg-white/[0.05]`}
                      >
                        <Icon name="user" className="h-3.5 w-3.5" />
                        Make member
                      </button>
                    )}
                    {removable && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => remove(member)}
                        aria-label={isSelf ? `Leave ${teamName}` : `Remove ${member.user.name} from the team`}
                        className={`${SMALL_BTN} border-tone-red/40 text-red-300 hover:bg-tone-red/10`}
                      >
                        <Icon name={isSelf ? 'logout' : 'user-minus'} className="h-3.5 w-3.5" />
                        {isSelf ? 'Leave team' : 'Remove'}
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
                  Pending invites
                </h2>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {pendingInvites.map((invite) => (
                    <li key={invite.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-ink">{invite.email}</span>
                      <span className="flex-none text-xs text-ink-faint">
                        {invite.expiresAt ? `Expires ${formatDate(invite.expiresAt)}` : invite.createdAt ? relativeTime(invite.createdAt) : ''}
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
              About roles
            </h2>
            <p className="mt-2">
              The owner and admins manage {teamName}: they invite people, change roles and set what members may do
              with the shared tasks.
            </p>
            {team.owner && (
              <p className="mt-2">
                Owner: <span className="text-ink">{team.owner.name}</span>
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
