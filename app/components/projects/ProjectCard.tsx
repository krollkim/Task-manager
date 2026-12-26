'use client';

import React from 'react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { PROJECT_COLOR_HEX } from '@/components/projects/projectVisuals';
import { doneOfLabel, formatDay, formatMilestoneDates, leadOf, projectHref } from '@/components/projects/projectUi';
import { CARD } from '@/components/spaces/spacesUi';
import { percentLabel } from '@/lib/projectRules';
import type { ProjectListItem } from '@/types/project';
import type { TeamMemberView } from '@/types/social';
import { useLocale } from '@/i18n/LocaleContext';

/**
 * One project in the Projects tab: color, name, lead, progress (bar + "71%" + "17 of 24 done" in words),
 * the current milestone with its dates, open tasks and the target date. The whole card opens the project.
 */
export default function ProjectCard({
  project,
  members,
  myId,
}: {
  project: ProjectListItem;
  members: TeamMemberView[];
  myId: string | undefined;
}) {
  const { t, locale } = useLocale();
  const { total, done, open } = project.counts ?? { total: 0, done: 0, open: 0 };
  const ratio = total > 0 ? done / total : null;
  const lead = leadOf(project.leadId, members, myId, t);
  const color = PROJECT_COLOR_HEX[project.color] ?? PROJECT_COLOR_HEX.violet;
  const milestone = project.currentMilestone;
  const archived = !!project.archivedAt;

  return (
    <li>
      <Link
        href={projectHref(project.teamId, project._id)}
        className={`${CARD} focus-ring group relative flex h-full flex-col gap-4 overflow-hidden bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.01))] p-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-line-strong motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
          archived ? 'opacity-80' : ''
        }`}
      >
        {/* Color strip along the top edge (the swatch next to the name repeats it) */}
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color }} />

        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 grid h-10 w-10 flex-none place-items-center rounded-tm-sm text-[#151b28]"
            style={{ backgroundColor: color }}
          >
            <Icon name="folder" className="h-5 w-5" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 dir="auto" className="truncate text-start font-display text-lg font-bold leading-tight text-ink">
              {project.name}
            </h3>
            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-ink-muted">
              {lead.user ? <Avatar user={lead.user} size={20} /> : <Icon name="user" className="h-4 w-4 flex-none text-ink-faint" />}
              <span className="truncate">
                <span className="sr-only">{t.projects.card.leadPrefix}</span>
                {lead.label}
              </span>
            </p>
          </div>
          {archived && (
            <span className="inline-flex h-6 flex-none items-center gap-1 rounded-full border border-line bg-white/[0.04] px-2 text-xs font-semibold text-ink-muted">
              <Icon name="archive" className="h-3.5 w-3.5" />
              {t.projects.archived}
            </span>
          )}
        </div>

        {/* Progress: the bar is decoration — the words next to it say the same */}
        <div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
            {ratio !== null && ratio > 0 && (
              <span className="block h-full rounded-full bg-tone-green" style={{ width: `${Math.max(2, ratio * 100)}%` }} />
            )}
          </div>
          <p className="mt-2 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="text-ink-muted">
              {/* <bdi> isolates the percent: next to the label's first number ("1 of 5") it would merge into "20%1" in Hebrew */}
              {ratio !== null && (
                <b className="me-1.5 font-display text-base font-bold text-ink tabular-nums">
                  <bdi>{percentLabel(ratio)}</bdi>
                </b>
              )}
              {doneOfLabel(done, total, t)}
            </span>
            {total > 0 && (
              <span className="flex-none text-ink-muted">
                <b className="font-semibold text-ink tabular-nums">{open}</b> {t.projects.card.open(open)}
              </span>
            )}
          </p>
        </div>

        <dl className="mt-auto grid gap-2 border-t border-line pt-3 text-[13px]">
          <div className="flex items-start justify-between gap-3">
            <dt className="flex flex-none items-center gap-1.5 text-ink-faint">
              <Icon name="flag" className="h-3.5 w-3.5" />
              {t.projects.milestone}
            </dt>
            <dd className="min-w-0 text-end">
              {milestone ? (
                <>
                  <span dir="auto" className="block truncate font-medium text-ink">
                    {milestone.name}
                  </span>
                  <span className="block text-xs text-ink-muted">{formatMilestoneDates(milestone, t, locale)}</span>
                </>
              ) : (
                <span className="text-ink-muted">{t.projects.card.noneRunning}</span>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="flex flex-none items-center gap-1.5 text-ink-faint">
              <Icon name="calendar" className="h-3.5 w-3.5" />
              {t.projects.target}
            </dt>
            <dd className="text-end text-ink">
              {project.targetDate ? formatDay(project.targetDate, locale) : <span className="text-ink-muted">{t.projects.notSet}</span>}
            </dd>
          </div>
        </dl>
      </Link>
    </li>
  );
}
