'use client';

import React from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { useProjectWorkspace } from '@/components/projects/projectWorkspace';
import { OverviewCard } from '@/components/projects/overview/OverviewCard';
import { formatDay, leadOf } from '@/components/projects/projectUi';
import { SMALL_BTN } from '@/components/spaces/spacesUi';
import { isSafeHref } from '@/lib/projectRules';

/** "mailto:dana@example.com" → "dana@example.com"; "https://example.com/x" → "example.com/x" */
const linkText = (url: string) => url.replace(/^mailto:/i, '').replace(/^https?:\/\//i, '').replace(/\/$/, '');

/**
 * Details: lead, start / target, the team's own label / value rows and the links (new tab; mailto opens the
 * mail app). "Edit" opens Project settings for whoever may edit the project.
 */
export default function DetailsCard({ onEdit, className = '' }: { onEdit: () => void; className?: string }) {
  const { project, team, myId, can } = useProjectWorkspace();
  const lead = leadOf(project.leadId, team.members, myId);
  const links = (project.links ?? []).filter((l) => isSafeHref(l.url));
  const details = project.details ?? [];

  return (
    <OverviewCard
      icon="info"
      title="Details"
      className={className}
      actions={
        can.editProject && (
          <button type="button" onClick={onEdit} className={`${SMALL_BTN} h-9 border-line-strong text-ink hover:bg-white/[0.05]`}>
            <Icon name="pencil" className="h-3.5 w-3.5" />
            Edit
            <span className="sr-only"> project details</span>
          </button>
        )
      }
    >
      <dl className="flex flex-col divide-y divide-line text-sm">
        <div className="flex items-center justify-between gap-3 pb-2.5">
          <dt className="flex-none text-ink-muted">Lead</dt>
          <dd className="flex min-w-0 items-center gap-2 text-right text-ink">
            {lead.user && <Avatar user={lead.user} size={24} />}
            <span dir="auto" className={`truncate ${lead.user ? '' : 'text-ink-muted'}`}>
              {lead.label}
            </span>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="flex-none text-ink-muted">Start</dt>
          <dd className={project.startDate ? 'text-ink' : 'text-ink-muted'}>{project.startDate ? formatDay(project.startDate) : 'Not set'}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="flex-none text-ink-muted">Target</dt>
          <dd className={project.targetDate ? 'text-ink' : 'text-ink-muted'}>{project.targetDate ? formatDay(project.targetDate) : 'Not set'}</dd>
        </div>
        {details.map((detail, i) => (
          <div key={`${detail.label}-${i}`} className="flex items-start justify-between gap-3 py-2.5">
            <dt dir="auto" className="min-w-0 max-w-[45%] flex-none break-words text-ink-muted">
              {detail.label}
            </dt>
            <dd dir="auto" className="min-w-0 break-words text-right text-ink">
              {detail.value || <span className="text-ink-faint">—</span>}
            </dd>
          </div>
        ))}
      </dl>

      {links.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-faint">Links</h3>
          <ul className="-mx-2 flex flex-col">
            {links.map((link, i) => {
              const mail = link.url.toLowerCase().startsWith('mailto:');
              return (
                <li key={`${link.url}-${i}`}>
                  <a
                    href={link.url}
                    {...(mail ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    className="focus-ring group flex min-h-10 items-center gap-2.5 rounded-tm-sm px-2 py-1.5 text-sm transition-colors hover:bg-white/[0.04] motion-reduce:transition-none"
                  >
                    <Icon name={mail ? 'mail' : 'link'} className="h-4 w-4 flex-none text-ink-faint" />
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block truncate font-medium text-ink group-hover:underline group-hover:underline-offset-2">
                        {link.label || linkText(link.url)}
                      </span>
                      {link.label && <span className="block truncate text-xs text-ink-muted">{linkText(link.url)}</span>}
                    </span>
                    {!mail && (
                      <>
                        <Icon name="external-link" className="h-3.5 w-3.5 flex-none text-ink-faint" />
                        <span className="sr-only">(opens in a new tab)</span>
                      </>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </OverviewCard>
  );
}
