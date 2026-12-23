import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { RiseLogo } from './RiseLogo';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  details?: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    let message =
      error instanceof Error && error.message
        ? error.message
        : typeof error === 'string' && error
          ? error
          : 'An unexpected error occurred.';
    let details: string | undefined;

    try {
      const parsed = JSON.parse(message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        message = parsed.error;
        details = `${parsed.operationType || 'operation'} on ${parsed.path || 'Firestore'}`;
      }
    } catch {
      // Not JSON-formatted FirestoreErrorInfo
    }

    return { hasError: true, message, details };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Rise UI ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-7 text-center space-y-4 shadow-xl">
            <div className="flex justify-center">
              <RiseLogo size={48} />
            </div>
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">Connection or Permission Issue</h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 break-words">
                {this.state.message}
              </p>
              {this.state.details && (
                <p className="text-xs font-mono text-zinc-400 mt-2">{this.state.details}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Rise</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
