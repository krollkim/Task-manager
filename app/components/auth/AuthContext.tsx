'use client';

import React, { createContext, useCallback, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { loginUser, registerUser, logoutUser, checkAuthStatus } from '@/services/AuthServices';
import { AUTH_UNAUTHORIZED_EVENT } from '@/services/http';
import { useToast } from '@/components/ui/ToastProvider';

// Types
interface User {
  id: string;
  name: string;
  email: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** The session check failed (server down / restarting, offline, 5xx) — logged in or not is unknown */
  authError: string | null;
  /** Runs the session check again now (it also retries by itself while authError is set) */
  retryAuth: () => Promise<void>;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (userData: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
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
      toast.info('Your session expired — please log in again');
      router.replace('/login');
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [router, toast]);

  // Session check. A 401 means "logged out"; a failure (server down / restarting, offline, 5xx) means
  // "unknown" → authError, and the pages show "Can't reach the server" instead of sending a signed-in
  // user to /login. `failures` makes every failed attempt a new state, so the retry timer re-arms.
  const [sessionCheck, setSessionCheck] = useState<{ error: string; failures: number } | null>(null);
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
          const message = error instanceof Error ? error.message : 'Could not check your session.';
          setSessionCheck((prev) => ({ error: message, failures: (prev?.failures ?? 0) + 1 }));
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

  // Login function
  const login = async (credentials: LoginCredentials) => {
    try {
      const response = await loginUser(credentials);

      // Update state (token saved in cookie by server); the server answered, so the check is settled
      setSessionCheck(null);
      setToken('authenticated');
      setUser(response.user);
    } catch (error) {
      throw error;
    }
  };

  // Register function
  const register = async (userData: RegisterData) => {
    try {
      const response = await registerUser(userData);

      // Update state (token saved in cookie by server)
      setSessionCheck(null);
      setToken('authenticated');
      setUser(response.user);
    } catch (error) {
      throw error;
    }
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
    authError: sessionCheck?.error ?? null,
    retryAuth: checkSession,
    login,
    register,
    logout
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
