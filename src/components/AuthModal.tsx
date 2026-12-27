import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import { BRAND_ASSETS } from '../lib/icons';

export function AuthModal() {
  const { authModalOpen, closeAuthModal, login } = useAuth();
  const { showToast, refreshFavorites } = usePortal();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      setError(null);
      setPassword('');
    }
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Berhasil login sebagai ${user.full_name}.`, 'success');
      await refreshFavorites();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email atau kata sandi salah.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header banner */}
        <div className="relative bg-gradient-to-br from-[#062047] via-[#0B3C75] to-[#0E7490] px-6 py-5 text-white">
          <button
            type="button"
            onClick={closeAuthModal}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition-colors"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-3">
            <img
              src={BRAND_ASSETS.logoMark}
              alt="Logo Dermaga Link"
              className="h-12 w-12 rounded-xl bg-white p-0.5 object-contain shadow-md border border-white/40"
              referrerPolicy="no-referrer"
            />
            <div>
              <h2 id="auth-modal-title" className="text-lg font-bold tracking-tight">
                Login Dermaga Link
              </h2>
              <p className="text-xs text-sky-100/90">
                Puskesmas Kepulauan Seribu Selatan
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Alamat Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@puskesmas.go.id"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label={showPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white font-semibold text-sm py-2.5 px-4 shadow-sm transition-colors disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {submitting ? 'Memproses...' : 'Login'}
          </button>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
            Hak akses Super Admin, Admin, atau Pegawai otomatis mengikuti akun yang terdaftar di database.
          </p>
        </form>
      </div>
    </div>
  );
}
