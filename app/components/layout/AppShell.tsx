'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from '@/components/common/Sidebar';
import MobileBottomNav from '@/components/dashboard/MobileBottomNav';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/ToastProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useMediaQuery } from '@/hooks/useBrowser';
import { formatDisplayName } from '@/utils/name';
import { errorMessage } from '@/utils/error';
import { useT } from '@/i18n/LocaleContext';

export interface AppShellValue {
  /** Opens the phone slide-in menu (the top bar's menu button) */
  openMenu: () => void;
  /**
   * Sidebar "New task". A page that registered an opener (the dashboard, a team board) opens its task sheet
   * at once; from any other page it goes to /dashboard, which opens the sheet when it arrives
   * (takePendingNewTask).
   */
  requestNewTask: () => void;
  /** The dashboard hands over its task-sheet opener while it's mounted; returns the cleanup */
  registerNewTask: (open: () => void) => () => void;
  /** true once when a "New task" request from another page is waiting (the dashboard asks on mount) */
  takePendingNewTask: () => boolean;
  /** Open (not done) tasks for the sidebar badge — the dashboard publishes it; undefined hides the badge */
  setOpenTaskCount: (count: number | undefined) => void;
  /** Waits for the server to clear the cookie; on failure the user stays signed in (error toast) */
  logout: () => Promise<void>;
}

const noop = () => {};

/** Focus target after the phone menu was left through a link: the new page's main region */
const focusPageMain = () => {
  const main = document.querySelector<HTMLElement>('main');
  if (main && !main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  return main;
};

const AppShellContext = createContext<AppShellValue>({
  openMenu: noop,
  requestNewTask: noop,
  registerNewTask: () => noop,
  takePendingNewTask: () => false,
  setOpenTaskCount: noop,
  logout: async () => {},
});

export const useAppShell = () => useContext(AppShellContext);

/**
 * The frame every signed-in page shares (app/(app)/layout.tsx): the sidebar (76px icon rail on tablets,
 * 248px from 1280px), the phone slide-in menu and bottom navigation, and the actions that belong to the
 * whole app rather than one page (new task, the open-task badge, log out). A layout stays mounted across
 * navigations, so the menu state and the badge survive moving between pages.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const t = useT();
  const { user, logout: authLogout } = useAuth();
  // Phone layout = below Tailwind's md (768px), the same breakpoint the CSS uses
  const isMobile = useMediaQuery('(max-width: 767.98px)');

  const [menuOpen, setMenuOpen] = useState(false);
  const [openTaskCount, setOpenTaskCount] = useState<number | undefined>(undefined);

  // The slide-in menu closes when the page changes and when the phone layout ends (from 768px the
  // sidebar is part of the grid) — adjusted during render, not in an effect
  const [menuContext, setMenuContext] = useState({ pathname, isMobile });
  if (menuContext.pathname !== pathname || menuContext.isMobile !== isMobile) {
    setMenuContext({ pathname, isMobile });
    if (menuOpen) setMenuOpen(false);
  }

  // Phone menu is modal: focus stays inside while open, back on the menu button when it closes — or, when
  // the menu was left through a link, on the new page (each page renders its own top bar and menu button)
  const drawerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(drawerRef, isMobile && menuOpen, focusPageMain);

  // Escape closes the phone menu
  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const newTaskRef = useRef<(() => void) | null>(null);
  const pendingNewTaskRef = useRef(false);

  const registerNewTask = useCallback((open: () => void) => {
    newTaskRef.current = open;
    return () => {
      if (newTaskRef.current === open) newTaskRef.current = null;
    };
  }, []);

  const requestNewTask = useCallback(() => {
    if (newTaskRef.current) {
      newTaskRef.current();
      return;
    }
    pendingNewTaskRef.current = true;
    router.push('/dashboard');
  }, [router]);

  const takePendingNewTask = useCallback(() => {
    const pending = pendingNewTaskRef.current;
    pendingNewTaskRef.current = false;
    return pending;
  }, []);

  // A "New task" request that ended somewhere other than the dashboard (the user went elsewhere first)
  // expires — it must not pop the sheet open on some later, unrelated visit
  useEffect(() => {
    if (pathname !== '/dashboard') pendingNewTaskRef.current = false;
  }, [pathname]);

  const logout = useCallback(async () => {
    try {
      await authLogout();
    } catch (error) {
      toast.error(t.shell.logOutFailed(errorMessage(error, t.common.somethingWentWrong)));
      return;
    }
    toast.success(t.shell.loggedOut);
    router.replace('/login');
  }, [authLogout, toast, router, t]);

  const openMenu = useCallback(() => setMenuOpen(true), []);

  const value = useMemo<AppShellValue>(
    () => ({ openMenu, requestNewTask, registerNewTask, takePendingNewTask, setOpenTaskCount, logout }),
    [openMenu, requestNewTask, registerNewTask, takePendingNewTask, logout]
  );

  // Shown name: "kim" → "Kim" (display only; the stored name is unchanged)
  const sidebarUser = user ? { ...user, name: formatDisplayName(user.name) } : undefined;

  return (
    <AppShellContext.Provider value={value}>
      <div className="text-ink font-body">
        {/* Phone: one column + bottom nav (bottom padding = nav 76 + FAB 56 + gap, so the end of the page
            scrolls clear of both). Tablet: 76px icon rail | page. Desktop (≥1280): 248px sidebar | page. */}
        <div className="min-h-screen pb-[calc(var(--bottom-nav-h)+80px+env(safe-area-inset-bottom,0px))] md:pb-0 md:grid md:grid-cols-[76px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)]">
          <Sidebar
            variant="rail"
            onNewTask={requestNewTask}
            openTaskCount={openTaskCount}
            currentUser={sidebarUser}
            onLogout={logout}
          />
          <div className="min-w-0">{children}</div>
        </div>

        {/* Phone slide-in menu (full sidebar) */}
        {isMobile && menuOpen && (
          <div ref={drawerRef} className="md:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t.shell.menu}>
            <div className="absolute inset-0 bg-black/50" aria-hidden="true" onClick={() => setMenuOpen(false)} />
            {/* On the start edge, like the rail it replaces (left in English, right in Hebrew) */}
            <div className="absolute inset-y-0 start-0 w-[248px] max-w-[85vw] shadow-card">
              <Sidebar
                variant="drawer"
                onClose={() => setMenuOpen(false)}
                onNewTask={requestNewTask}
                openTaskCount={openTaskCount}
                currentUser={sidebarUser}
                onLogout={logout}
              />
            </div>
          </div>
        )}

        <MobileBottomNav />
      </div>
    </AppShellContext.Provider>
  );
}
