import React from 'react';

interface State {
  hasError: boolean;
  errorMsg: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      errorMsg: error instanceof Error ? error.message : String(error),
    };
  }

  handleResetApp = () => {
    try {
      // Clear potentially stale filter/cache state while preserving Telegram & Favorites
      localStorage.removeItem('phr_custom_listings_v1');
      localStorage.removeItem('phr_alert_rules_v1');
    } catch {
      // ignore
    }
    window.location.href = window.location.pathname + '?reset=' + Date.now();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-100">
          <div className="max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 shadow-2xl">
            <h2 className="text-base font-extrabold text-white">
              Ripristino Rapido Puglia Radar
            </h2>
            <p className="mt-2 text-xs text-slate-400">
              Si è verificato un errore imprevisto nell’interfaccia ({this.state.errorMsg}).
            </p>
            <button
              onClick={this.handleResetApp}
              className="mt-4 w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-slate-950"
            >
              Ricarica Puglia Radar Pulito
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
