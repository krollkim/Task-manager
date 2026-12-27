'use client';

import React, { Component, ReactNode, ErrorInfo, useContext } from 'react';
import { LocaleContext } from '@/i18n/LocaleContext';
import { loadedMessages } from '@/i18n/messages/loaded';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

/** What shows instead of the crashed tree, in the current language (English if the language itself is unavailable) */
function CrashScreen({ error }: { error?: Error }) {
  const t = useContext(LocaleContext)?.t ?? loadedMessages();
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center p-6">
      <div className="pro-glass pro-rounded-lg p-8 text-center max-w-md">
        <h2 className="text-white text-xl font-bold mb-4">{t.shell.crash.title}</h2>
        <p className="text-white/70 mb-6">{t.shell.crash.message}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-6 py-2 pro-button-gradient text-white rounded-lg hover:scale-105 transition-transform"
        >
          {t.shell.crash.refresh}
        </button>
        {process.env.NODE_ENV === 'development' && (
          <details className="mt-4 text-start">
            <summary className="text-white/50 text-sm cursor-pointer">{t.shell.crash.details}</summary>
            {/* The error itself is English code text: left to right in both languages */}
            <pre dir="ltr" className="text-red-400 text-xs mt-2 overflow-auto text-start">
              {error?.toString()}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return <CrashScreen error={this.state.error} />;
    }

    return this.props.children;
  }
}
