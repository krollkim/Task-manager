'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/AuthContext';
import { AuthPending } from '@/components/auth/AuthShell';
import Register from '@/components/auth/Register';

export default function RegisterPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, isLoading, router]);

  // Session check running, or already signed in and redirecting: never flash the form
  if (isLoading || isAuthenticated) {
    return <AuthPending />;
  }

  return <Register />;
}
