import type { Metadata } from 'next';
import { AuthProvider } from '@/components/auth/AuthContext';
import { SocketProvider } from '@/contexts/SocketContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { ConfirmProvider } from '@/components/ui/ConfirmProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Task Manager',
  description: 'Collaborative task management and calendar app',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <ErrorBoundary>
          {/* Toast/Confirm wrap AuthProvider so auth can notify (e.g. session expired) */}
          <ToastProvider>
            <ConfirmProvider>
              <AuthProvider>
                <SocketProvider>
                  {children}
                </SocketProvider>
              </AuthProvider>
            </ConfirmProvider>
          </ToastProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
