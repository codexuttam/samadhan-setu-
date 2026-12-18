import React from 'react';
import { AlertTriangle, RefreshCw, Home, Copy, Check, Trash2 } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  language?: 'en' | 'hi';
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  copied: boolean;
}

export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '', copied: false };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('UI ErrorBoundary caught error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', copied: false });
    this.props.onReset?.();
  };

  private handleCopyDiagnostics = async () => {
    const safePath = window.location.pathname.replace(/\/(verify|secure|activate)\/[^/]+/gi, '/$1/[redacted]');
    const report = `Samadhan Setu UI Error\nTime: ${new Date().toISOString()}\nRoute: ${safePath}\nMessage: ${this.state.errorMessage}`;
    try {
      await navigator.clipboard?.writeText(report);
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  private handleResetCacheAndReload = () => {
    try {
      const keys = Object.keys(localStorage).filter(
        (k) => k.startsWith('samadhan_setu') || k.startsWith('ss_'),
      );
      keys.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage access errors
    }
    window.location.href = '/';
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isHi = this.props.language === 'hi';

    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-white border border-red-200 rounded-2xl p-8 shadow-xs space-y-5">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-100">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-extrabold text-[#0F1B2D]">
              {isHi ? 'कुछ गलत हो गया' : 'Something went wrong'}
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              {isHi
                ? 'इस पृष्ठ को लोड करते समय एक अप्रत्याशित त्रुटि आई। आप पुनः प्रयास कर सकते हैं या पृष्ठ रीलोड कर सकते हैं।'
                : 'An unexpected error occurred while loading this view. You can try recovering or reload the page.'}
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-red-600 bg-red-50/70 px-3 py-1.5 rounded-lg break-words">
                {this.state.errorMessage}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 bg-[#0F1B2D] hover:bg-slate-800 text-white px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Home className="w-3.5 h-3.5 text-[#FF6A2A]" />
              <span>{isHi ? 'पुनः प्रयास करें' : 'Try Again'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 border border-slate-200 hover:bg-slate-50 text-slate-700 px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isHi ? 'पृष्ठ रीलोड करें' : 'Reload Page'}</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleCopyDiagnostics()}
              className="inline-flex items-center gap-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 px-3.5 py-2.5 rounded-lg text-xs font-bold transition-colors"
            >
              {this.state.copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{this.state.copied ? (isHi ? 'कॉपी हुआ' : 'Copied') : isHi ? 'त्रुटि कॉपी करें' : 'Copy Error'}</span>
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={this.handleResetCacheAndReload}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-red-600 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              <span>{isHi ? 'स्थानीय कैश रीसेट कर पुनः आरंभ करें' : 'Clear local cache & restart'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
