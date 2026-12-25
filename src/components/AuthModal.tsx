import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import { BRAND_ASSETS } from '../lib/icons';

export function AuthModal() {
  const {
    authModalOpen,
    authModalTab,
    closeAuthModal,
    needsAdminSetup,
    envAdminEmail,
    login,
    register,
    setupAdmin,
  } = useAuth();
  const { showToast, refreshFavorites } = usePortal();

  const [tab, setTab] = useState<'login' | 'register' | 'setup'>(authModalTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [unit, setUnit] = useState('Umum');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      const nextTab = authModalTab === 'setup' && !needsAdminSetup ? 'login' : authModalTab;
      setTab(nextTab);
      setError(null);
      setPassword('');
      if (nextTab === 'setup') {
        setEmail(envAdminEmail || 'kepegawaianpkmseribuselatan@gmail.com');
        setFullName('Administrator Dermaga Link');
      }
    }
  }, [authModalOpen, authModalTab, needsAdminSetup, envAdminEmail]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === 'setup') {
        const user = await setupAdmin({ full_name: fullName, email, password });
        showToast(`Akun Super Admin aktif. Selamat datang, ${user.full_name}.`, 'success');
      } else if (tab === 'register') {
        const user = await register({ full_name: fullName, email, unit, password });
        showToast(`Pendaftaran berhasil. Selamat datang, ${user.full_name}.`, 'success');
      } else {
        const user = await login(email, password);
        showToast(`Berhasil masuk sebagai ${user.full_name}.`, 'success');
      }
      await refreshFavorites();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses permintaan.');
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
                {tab === 'setup'
                  ? 'Aktivasi Super Admin'
                  : tab === 'register'
                    ? 'Daftar Akun Pegawai'
                    : 'Masuk ke Dermaga Link'}
              </h2>
              <p className="text-xs text-sky-100/90">
                Puskesmas Kepulauan Seribu Selatan
              </p>
            </div>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="px-6 pt-5">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 p-1">
            {needsAdminSetup && (
              <button
                type="button"
                onClick={() => {
                  setTab('setup');
                  setError(null);
                }}
                className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'setup'
                    ? 'bg-white dark:bg-[#0E5CAD] text-[#08244E] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Setup Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-white dark:bg-[#0E5CAD] text-[#08244E] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-white dark:bg-[#0E5CAD] text-[#08244E] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Daftar Pegawai
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {tab === 'setup' && (
            <div className="flex items-start gap-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800/60 p-3 text-xs text-sky-900 dark:text-sky-100 leading-relaxed">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-sky-700 dark:text-sky-300" />
              <span>
                Buat kata sandi pertama untuk akun Super Admin. Setelah diaktifkan, formulir ini terkunci otomatis demi keamanan.
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {(tab === 'register' || tab === 'setup') && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: dr. Siti Aminah"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Alamat Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@puskesmas.go.id"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
            />
          </div>

          {tab === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Unit Kerja / Klaster
              </label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="Contoh: Kepegawaian, KIA, Farmasi"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              {tab === 'login' ? 'Kata Sandi' : 'Buat Kata Sandi (min. 8 karakter)'}
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                minLength={tab === 'login' ? 1 : 8}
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
            {submitting
              ? 'Memproses...'
              : tab === 'setup'
                ? 'Aktifkan Akun Super Admin'
                : tab === 'register'
                  ? 'Buat Akun Pegawai'
                  : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}
