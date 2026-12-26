'use client';

import React, { useId } from 'react';
import SideDrawer from '@/components/ui/SideDrawer';
import { useT } from '@/i18n/LocaleContext';
import MilestoneForm from './MilestoneForm';
import type { MilestoneView } from './timelineModel';

// Stage 4 — the milestone sheet (PT): a side drawer (phone: full screen) to create, view, edit, reorder or
// delete a milestone. The touch / keyboard alternative to dragging bars on the timeline.

/** Which sheet is showing; `open: false` while it slides away (the content stays until it's gone) */
export interface SheetTarget {
  open: boolean;
  mode: 'create' | 'edit';
  id: string | null;
  /** A new number for every opening → the form starts fresh */
  nonce: number;
}

interface MilestoneSheetProps {
  target: SheetTarget;
  view: MilestoneView | null;
  orderIds: readonly string[];
  onRequestClose: () => void;
  onAfterClose: () => void;
}

export default function MilestoneSheet({ target, view, orderIds, onRequestClose, onAfterClose }: MilestoneSheetProps) {
  const t = useT();
  const nameInputId = `${useId()}-milestone-name`;
  const label =
    target.mode === 'create' ? t.projects.newMilestone : view ? `${view.number}. ${view.milestone.name}` : t.projects.milestone;

  return (
    <SideDrawer
      isOpen={target.open}
      onRequestClose={onRequestClose}
      onAfterClose={onAfterClose}
      onAfterOpen={() => {
        if (target.mode === 'create') document.getElementById(nameInputId)?.focus();
      }}
      label={label}
    >
      <MilestoneForm
        key={target.nonce}
        mode={target.mode}
        view={view}
        orderIds={orderIds}
        nameInputId={nameInputId}
        onDone={onRequestClose}
      />
    </SideDrawer>
  );
}
