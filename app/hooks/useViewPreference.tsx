import { useState } from 'react';

export type ViewMode = 'cards' | 'list' | 'board';
export type ListDensity = 'comfortable' | 'compact';

const VIEW_MODES: readonly string[] = ['cards', 'list', 'board'] satisfies ViewMode[];
/** Stored/URL values come from outside the app — anything unknown falls back to the default view */
const isViewMode = (value: unknown): value is ViewMode =>
  typeof value === 'string' && VIEW_MODES.includes(value);

interface ViewPreference {
  viewMode: ViewMode;
  listDensity: ListDensity;
}

const STORAGE_KEY = 'taskViewPreference';
const DEFAULT_VIEW: ViewPreference = {
  viewMode: 'cards',
  listDensity: 'comfortable'
};

/** A valid ?view= wins (storage isn't read then); otherwise the stored preference; otherwise the defaults */
function readInitialPreference(): ViewPreference {
  if (typeof window === 'undefined') return DEFAULT_VIEW;

  const urlView = new URLSearchParams(window.location.search).get('view');
  if (isViewMode(urlView)) return { ...DEFAULT_VIEW, viewMode: urlView };

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: Partial<ViewPreference> | null = JSON.parse(stored);
      return {
        viewMode: isViewMode(parsed?.viewMode) ? parsed.viewMode : DEFAULT_VIEW.viewMode,
        listDensity: parsed?.listDensity || DEFAULT_VIEW.listDensity,
      };
    }
  } catch (error) {
    console.warn('Failed to load view preference:', error);
  }
  return DEFAULT_VIEW;
}

/**
 * Hook for managing task view preferences
 * - Persists to localStorage
 * - Supports URL override (?view=cards|list|board)
 * - Widget-ready: can be generalized for any dashboard widget
 */
export const useViewPreference = () => {
  // Read once, on the first render — no effect + second render. The dashboard only renders on the client
  // (after the session check), so this can't differ from server HTML.
  const [initial] = useState(readInitialPreference);
  const [viewMode, setViewModeState] = useState<ViewMode>(initial.viewMode);
  const [listDensity, setListDensityState] = useState<ListDensity>(initial.listDensity);

  // Persist to localStorage when changed
  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode);
    try {
      const current = localStorage.getItem(STORAGE_KEY);
      const parsed: ViewPreference = current ? JSON.parse(current) : DEFAULT_VIEW;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...parsed,
        viewMode: mode
      }));
    } catch (error) {
      console.warn('Failed to save view mode:', error);
    }
  };

  const setListDensity = (density: ListDensity) => {
    setListDensityState(density);
    try {
      const current = localStorage.getItem(STORAGE_KEY);
      const parsed: ViewPreference = current ? JSON.parse(current) : DEFAULT_VIEW;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...parsed,
        listDensity: density
      }));
    } catch (error) {
      console.warn('Failed to save list density:', error);
    }
  };

  return {
    viewMode,
    listDensity,
    setViewMode,
    setListDensity
  };
};
