'use client';

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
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
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (userData: RegisterData) => Promise<void>;
  loginWithGoogle: (googleToken: string) => Promise<void>;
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

  // Initialize auth state by checking server
  useEffect(() => {
    const initAuth = async () => {
      try {
        const user = await checkAuthStatus();
        console.log('🔐 Auth check result:', user);
        if (user) {
          console.log('✅ User authenticated:', user);
          setUser(user);
          setToken('authenticated');
        } else {
          console.log('❌ User not authenticated');
        }
      } catch (error) {
        console.error('🚨 Auth initialization error:', error);
      } finally {
        console.log('🔄 Auth loading finished');
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  // Login function
  const login = async (credentials: LoginCredentials) => {
    try {
      const response = await loginUser(credentials);

      // Update state (token saved in cookie by server)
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
      setToken('authenticated');
      setUser(response.user);
    } catch (error) {
      throw error;
    }
  };

  // Google Login function
  const loginWithGoogle = async (googleToken: string) => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api';
      const response = await fetch(`${apiUrl}/auth/google`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ token: googleToken }),
      });

      if (!response.ok) {
        throw new Error('Google login failed');
      }

      const data = await response.json();

      // Update state (token saved in cookie by server)
      setToken('authenticated');
      setUser(data.user);
    } catch (error) {
      throw error;
    }
  };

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
    login,
    register,
    loginWithGoogle,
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
