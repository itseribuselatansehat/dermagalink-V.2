import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0D84F6] to-[#0891B2] hover:opacity-95 text-white font-semibold shadow-sm transition-opacity whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        }`}
        title="Pasang Dermaga Link di HP atau Desktop"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-xl border border-[#0D84F6]/30 bg-sky-50 dark:bg-sky-900/30 text-[#0757B8] dark:text-sky-200 font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
          }`}
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>Pasang di iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="ios-install-title" className="text-base font-bold text-[#08244E] dark:text-white">
                    Pasang di iPhone / iPad
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Jadikan Dermaga Link seperti aplikasi native di layar utama HP Anda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Tutup panduan"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/50 text-[#0757B8] dark:text-sky-300 text-xs font-bold">
                    1
                  </span>
                  <span>
                    Ketuk ikon <strong className="inline-flex items-center gap-1"><Share className="h-3.5 w-3.5" /> Bagikan</strong> di bilah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/50 text-[#0757B8] dark:text-sky-300 text-xs font-bold">
                    2
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/50 text-[#0757B8] dark:text-sky-300 text-xs font-bold">
                    3
                  </span>
                  <span>
                    Ketuk <strong>Tambah</strong> di pojok kanan atas.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#0D84F6] hover:bg-[#0757B8] py-2.5 text-sm font-semibold text-white transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
