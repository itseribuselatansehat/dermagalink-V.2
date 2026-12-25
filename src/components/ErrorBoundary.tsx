import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kendala saat menampilkan halaman.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Dermaga Link runtime error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EAF3FC] p-6 text-[#08244E]">
          <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 shadow-lg p-7 text-center space-y-4">
            <h1 className="text-xl font-bold text-[#0B2344]">Tampilan Gagal Dimuat</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Aplikasi mengalami kendala sementara saat memuat halaman. Silakan muat ulang browser Anda atau hubungi Administrator portal.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono bg-slate-100 text-slate-700 rounded-xl p-3 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-xl bg-[#0D84F6] hover:bg-[#0B63D6] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
