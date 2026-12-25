import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Search, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import { apiFetch } from '../lib/api';
import type { ApplicationItem } from '../types';
import { AppCard } from '../components/AppCard';

export function FavoritesPage() {
  const { user, openAuthModal } = useAuth();
  const { favoriteIds } = usePortal();

  const [favorites, setFavorites] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const loadFavorites = useCallback(async () => {
    if (!user) {
      setFavorites([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ favorites: ApplicationItem[] }>('/api/favorites');
      setFavorites(res.favorites);
    } catch {
      setFavorites([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadFavorites();
  }, [loadFavorites, favoriteIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category_name.toLowerCase().includes(q),
    );
  }, [favorites, search]);

  if (!user) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-10 sm:p-14 text-center max-w-xl mx-auto mt-8 shadow-xs">
        <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-500">
          <Lock className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-[#0B2344] dark:text-white">
          Link Favorit Pribadi
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Setiap pegawai memiliki daftar Link Favorit tersendiri yang tersimpan aman dan tidak tercampur dengan akun lainnya. Silakan masuk terlebih dahulu.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-6 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-sm font-semibold px-6 py-2.5 transition-colors"
        >
          Masuk ke Akun
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <Star className="h-7 w-7 text-amber-500" fill="currentColor" />
            Link Favorit
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Kumpulan aplikasi yang disimpan oleh <strong className="font-semibold">{user.full_name}</strong> ·{' '}
            <span className="tabular-nums">{favorites.length}</span> link tersimpan.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari link favorit..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-12 text-center">
          <Star className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">
            {favorites.length === 0 ? 'Belum ada Link Favorit' : 'Pencarian tidak ditemukan'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {favorites.length === 0
              ? 'Klik ikon bintang pada aplikasi mana pun untuk menyimpannya di halaman ini.'
              : 'Gunakan kata kunci pencarian lain.'}
          </p>
          {favorites.length === 0 && (
            <Link
              to="/kategori"
              className="mt-4 inline-flex items-center rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-sm font-semibold px-5 py-2.5 transition-colors"
            >
              Jelajahi Kategori
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((app) => (
            <AppCard key={app.id} app={app} showCategory onAfterAccess={() => void loadFavorites()} />
          ))}
        </div>
      )}
    </div>
  );
}
