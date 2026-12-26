'use client';

import React, { createContext, useCallback, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  loginUser,
  registerUser,
  logoutUser,
  checkAuthStatus,
  resetPassword as resetPasswordRequest,
  SessionCheckError,
} from '@/services/AuthServices';
import { AUTH_UNAUTHORIZED_EVENT } from '@/services/http';
import { useToast } from '@/components/ui/ToastProvider';
import type { AccountUser } from '@/lib/publicUser';
import { useT } from '@/i18n/LocaleContext';

// Types
/**
 * The signed-in user = the whole account (lib/publicUser.ts AccountUser): /api/auth/me, login and register
 * all answer it, so the photo, color and sign-in methods are there from the first render after signing in.
 */
export type AuthUser = AccountUser;

type User = AuthUser;

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /**
   * The session check failed (server down / restarting, offline, 5xx) — logged in or not is unknown. The
   * reason, in the current language (it follows a language switch).
   */
  authError: string | null;
  /** Runs the session check again now (it also retries by itself while authError is set) */
  retryAuth: () => Promise<void>;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (userData: RegisterData) => Promise<void>;
  /** Sets a new password through an emailed link and signs in as that account */
  resetPassword: (token: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /**
   * Reads the account again from /api/auth/me. Throws when the server can't answer; a "not signed in"
   * answer changes nothing here (the next API call's 401 runs the session-expiry flow).
   */
  refreshUser: () => Promise<void>;
  /**
   * Puts fields the server just confirmed (e.g. the { user } a Settings save answers) into the signed-in
   * user, so the top bar and sidebar change at once. Ignored when it's about another user / nobody.
   */
  updateUser: (fields: Partial<AuthUser>) => void;
}

interface LoginCredentials {
  email: string;
  password: string;
}

interface RegisterData {
  name: string;
  email: string;
  password: string;
}

interface AuthProviderProps {
  children: ReactNode;
}

// Create Context
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// AuthProvider Component
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const toast = useToast();
  const t = useT();

  // Latest user, readable from the window event listener without re-subscribing
  const userRef = useRef<User | null>(null);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  // A 401 from any API call (services/http.ts) while logged in = the session expired.
  // Ignored when nobody is logged in (e.g. the login page's /auth/me check, which is also
  // excluded at the source), and only handled once: the ref is cleared before the redirect.
  useEffect(() => {
    const handleUnauthorized = () => {
      if (!userRef.current) return;
      userRef.current = null;
      setToken(null);
      setUser(null);
      toast.info(t.auth.session.expired);
      router.replace('/login');
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [router, toast, t]);

  // Session check. A 401 means "logged out"; a failure (server down / restarting, offline, 5xx) means
  // "unknown" → authError, and the pages show "Can't reach the server" instead of sending a signed-in
  // user to /login. `failures` makes every failed attempt a new state, so the retry timer re-arms.
  // `status` = the server's error status, null = no answer — worded at render time, in the current language
  const [sessionCheck, setSessionCheck] = useState<{ status: number | null; failures: number } | null>(null);
  const checkingRef = useRef(false);

  // State only changes in the promise callbacks, after the answer — so the mount effect below doesn't
  // set state synchronously. Returns the request, so retryAuth can be awaited.
  const checkSession = useCallback((): Promise<void> => {
    if (checkingRef.current) return Promise.resolve();
    checkingRef.current = true;
    return checkAuthStatus()
      .then(
        (me) => {
          setSessionCheck(null);
          userRef.current = me;
          setUser(me);
          setToken(me ? 'authenticated' : null);
        },
        (error) => {
          const status = error instanceof SessionCheckError ? error.status : null;
          setSessionCheck((prev) => ({ status, failures: (prev?.failures ?? 0) + 1 }));
        }
      )
      .finally(() => {
        checkingRef.current = false;
        setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  // While the check keeps failing: try again after 2s, 4s, 8s, then every 15s — and right away when
  // the browser reports it's back online
  useEffect(() => {
    if (!sessionCheck) return;
    const delay = Math.min(15_000, 2_000 * 2 ** (sessionCheck.failures - 1));
    const timer = window.setTimeout(checkSession, delay);
    window.addEventListener('online', checkSession);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', checkSession);
    };
  }, [sessionCheck, checkSession]);

  // Bumped by every confirmed local change (updateUser): a /me answer from a request that started before
  // it is older than what's on screen and must not bring the old name / photo back
  const localWritesRef = useRef(0);

  const refreshUser = useCallback(async (): Promise<void> => {
    const writesAtStart = localWritesRef.current;
    const me = await checkAuthStatus();
    // Only for whoever is still signed in: a logout (or another sign-in) since the request started wins
    if (!me || userRef.current?.id !== me.id) return;
    if (localWritesRef.current !== writesAtStart) return;
    userRef.current = me;
    setUser(me);
  }, []);

  const updateUser = useCallback((fields: Partial<AuthUser>) => {
    const current = userRef.current;
    if (!current || (fields.id !== undefined && fields.id !== current.id)) return;
    localWritesRef.current += 1;
    const next = { ...current, ...fields };
    userRef.current = next;
    setUser(next);
  }, []);

  // Login / register answer the whole account (the same shape as /api/auth/me) — no second request.
  // userRef is set at once (not only after the render) so a 401 arriving right after still counts as
  // "signed in" and runs the session-expiry flow.
  const signedIn = (account: User) => {
    // The server answered, so the session check is settled (the token itself is in the cookie)
    setSessionCheck(null);
    userRef.current = account;
    setToken('authenticated');
    setUser(account);
  };

  // Login function
  const login = async (credentials: LoginCredentials) => {
    const response = await loginUser(credentials);
    signedIn(response.user);
  };

  // Register function
  const register = async (userData: RegisterData) => {
    const response = await registerUser(userData);
    signedIn(response.user);
  };

  // New password through an emailed link
  const resetPassword = async (resetToken: string, password: string) => {
    const response = await resetPasswordRequest(resetToken, password);
    signedIn(response.user);
  };

  // Google sign-in has no client function: the button navigates to /api/auth/google, the server sets
  // the cookie and redirects to /dashboard, and the session check on that page load picks the user up.

  // Logout function: wait for the server to clear the cookie, then clear state.
  // On failure it throws and the user stays logged in (the cookie would log them back in on refresh).
  const logout = async () => {
    await logoutUser();
    userRef.current = null;
    setToken(null);
    setUser(null);
  };

  const value: AuthContextType = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    authError: sessionCheck
      ? sessionCheck.status
        ? t.auth.session.serverProblem(sessionCheck.status)
        : t.auth.session.noAnswer
      : null,
    retryAuth: checkSession,
    login,
    register,
    resetPassword,
    logout,
    refreshUser,
    updateUser
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use AuthContext
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
