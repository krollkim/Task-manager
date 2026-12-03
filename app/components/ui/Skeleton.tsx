import React from 'react';

/** The pulse every loading placeholder shares (still with reduced motion) */
export const PULSE = 'motion-safe:animate-pulse';

/**
 * A loading placeholder shaped like the content it stands in for, so nothing jumps when that arrives
 * (house style: MeetingsSkeleton, TeamSkeleton). One status for assistive tech — role="status" + aria-busy +
 * a visually hidden label; the shapes inside are hidden from it. `as="span"` where only phrasing content fits.
 */
export function Skeleton({
  label,
  className = '',
  as: Tag = 'div',
  children,
}: {
  label: string;
  className?: string;
  as?: 'div' | 'span';
  children: React.ReactNode;
}) {
  return (
    <Tag role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </Tag>
  );
}

/** One placeholder shape: a line of text, an avatar, a card. Size and radius come from `className`. */
export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block bg-white/[0.06] ${PULSE} ${className}`} />;
}

/** A line of text: a bar centred in a line box of the text's height, so the skeleton keeps the text's rhythm */
export function SkeletonLine({ lineClassName = 'h-5', className = '' }: { lineClassName?: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`flex items-center ${lineClassName}`}>
      <SkeletonBlock className={`rounded ${className}`} />
    </span>
  );
}
