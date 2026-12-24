import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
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
    let message = 'Something went wrong while rendering Chronicle.';
    if (error instanceof Error && error.message) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        message = parsed.error || error.message;
      } catch {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('Chronicle ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--canvas)] text-[var(--ink)] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--danger)]">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            Chronicle encountered an error
          </div>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed break-words">
            {this.state.message}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Your local stories are safely saved in this browser. Reload to recover cleanly.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reload Chronicle
          </button>
        </div>
      </div>
    );
  }
}
