'use client';

import React from 'react';
import { useAuth } from './AuthContext';
import { useToast } from '@/components/ui/ToastProvider';

interface GoogleLoginProps {
  onSuccess?: () => void;
  onError?: (error: any) => void;
}

// Inlined at build time (NEXT_PUBLIC_), so server and client render the same button
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const isGoogleConfigured = !!GOOGLE_CLIENT_ID && GOOGLE_CLIENT_ID !== 'YOUR_GOOGLE_CLIENT_ID';

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="h-[18px] w-[18px] shrink-0">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

const GoogleLogin: React.FC<GoogleLoginProps> = ({ onSuccess, onError }) => {
  // Use the context's Google login so the auth state updates on success
  const { loginWithGoogle } = useAuth();
  const toast = useToast();

  const handleGoogleLogin = () => {
    try {
      const currentOrigin = window.location.origin;
      const redirectUri = encodeURIComponent(`${currentOrigin}/auth-callback.html`);
      const scope = encodeURIComponent('openid email profile');
      const responseType = 'token id_token';
      const state = Math.random().toString(36).substring(7);
      const nonce = Math.random().toString(36).substring(7);

      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${GOOGLE_CLIENT_ID}&` +
        `redirect_uri=${redirectUri}&` +
        `scope=${scope}&` +
        `response_type=${responseType}&` +
        `state=${state}&` +
        `nonce=${nonce}`;

      const popup = window.open(
        authUrl,
        'google-login',
        'width=500,height=600,scrollbars=yes,resizable=yes'
      );

      if (!popup) {
        throw new Error('Popup blocked by browser. Please allow popups for this site.');
      }

      // Stops listening / polling once the flow has ended (success, error or popup closed)
      let checkClosed: ReturnType<typeof setInterval> | undefined;
      const cleanup = () => {
        if (checkClosed) clearInterval(checkClosed);
        window.removeEventListener('message', messageListener);
      };

      const closePopup = () => {
        try {
          popup.close();
        } catch (e) {
          // Ignore cross-origin errors when closing
        }
      };

      const messageListener = (event: MessageEvent) => {
        if (event.origin !== window.location.origin || !event.data) {
          return;
        }

        if (event.data.type === 'GOOGLE_AUTH_SUCCESS') {
          cleanup();
          closePopup();

          loginWithGoogle(event.data.token).then(() => {
            onSuccess?.();
          }).catch((error) => {
            onError?.(error);
          });
        } else if (event.data.type === 'GOOGLE_AUTH_ERROR') {
          console.error('Google auth error:', event.data.error);
          cleanup();
          closePopup();
          onError?.(new Error(event.data.error));
        }
      };

      window.addEventListener('message', messageListener);

      checkClosed = setInterval(() => {
        try {
          if (popup.closed) {
            cleanup();
            onError?.(new Error('Authentication was cancelled'));
          }
        } catch (error) {
          // Cross-origin error - popup might be on Google's domain
        }
      }, 2000);
    } catch (error) {
      console.error('Google login error:', error);
      onError?.(error);
    }
  };

  const handleClick = () => {
    if (!isGoogleConfigured) {
      toast.info("Google sign-in isn't set up yet");
      return;
    }
    handleGoogleLogin();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="focus-ring flex h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-line-strong bg-white/[0.04] text-[15px] font-medium text-ink transition-colors hover:bg-white/[0.08] motion-reduce:transition-none"
    >
      <GoogleLogo />
      Continue with Google
    </button>
  );
};

export default GoogleLogin;
