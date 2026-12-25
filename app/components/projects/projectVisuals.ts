import type { IconName } from '@/components/ui/Icon';
import type { ProjectColor, StageGroup, TaskType } from '@/types/project';

// Stage 4 — how projects, stages and ticket types look (shared by the project page, timeline, board, ticket).
// Colors are the avatar palette's hues (components/ui/Avatar) as solid values: dots, bars, the donut, the
// project swatch. A color never carries meaning alone — every stage / state also shows its name.

/** Solid color per palette entry (dots, bars, swatches) */
export const PROJECT_COLOR_HEX: Record<ProjectColor, string> = {
  violet: '#b36be6',
  blue: '#5b8ff6',
  teal: '#3cc4cc',
  green: '#3fcf86',
  amber: '#f4b744',
  rose: '#e8506f',
  pink: '#d44fb4',
  slate: '#8d98b0',
};

/** The palette names as people read them (color pickers: radio labels) */
export const PROJECT_COLOR_LABEL: Record<ProjectColor, string> = {
  violet: 'Violet',
  blue: 'Blue',
  teal: 'Teal',
  green: 'Green',
  amber: 'Amber',
  rose: 'Rose',
  pink: 'Pink',
  slate: 'Slate',
};

/** A tinted background + border for a pill in that color (text stays text-ink for contrast) */
export const pillStyle = (color: ProjectColor): { backgroundColor: string; borderColor: string } => ({
  backgroundColor: `${PROJECT_COLOR_HEX[color]}26`, // ~15%
  borderColor: `${PROJECT_COLOR_HEX[color]}66`, // ~40%
});

export const TASK_TYPE_ICON: Record<TaskType, IconName> = {
  task: 'tasks',
  feature: 'sparkles',
  bug: 'bug',
  improvement: 'trending-up',
};

export const STAGE_GROUP_ICON: Record<StageGroup, IconName> = {
  todo: 'status-todo',
  'in-progress': 'status-progress',
  done: 'status-done',
};
