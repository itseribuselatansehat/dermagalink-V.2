import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, LayoutGrid, Search } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { DynamicIcon } from '../lib/icons';

export function CategoriesPage() {
  const { categories, loadingPortal } = usePortal();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'order' | 'name' | 'apps'>('order');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = categories.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q),
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'apps') return b.active_application_count - a.active_application_count;
      return a.sort_order - b.sort_order;
    });
  }, [categories, search, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <LayoutGrid className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Semua Kategori
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Pilih kategori layanan digital Puskesmas Kepulauan Seribu Selatan untuk melihat seluruh aplikasi yang terdaftar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kategori..."
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] pl-9 pr-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'order' | 'name' | 'apps')}
            aria-label="Urutkan kategori"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
          >
            <option value="order">Urutan Bawaan</option>
            <option value="name">Nama (A–Z)</option>
            <option value="apps">Aplikasi Terbanyak</option>
          </select>
        </div>
      </div>

      {loadingPortal ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-52 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-12 text-center">
          <LayoutGrid className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Kategori tidak ditemukan
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ubah kata kunci pencarian Anda untuk menampilkan kategori lainnya.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((cat) => (
            <div
              key={cat.id}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-150"
            >
              <div
                className="p-5 text-white flex items-center justify-between gap-4"
                style={{
                  background: `linear-gradient(135deg, ${cat.color} 0%, ${cat.color}DC 65%, rgba(4,28,68,0.85) 100%)`,
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/22 backdrop-blur-xs">
                    <DynamicIcon name={cat.icon} className="h-6 w-6" />
                  </div>
                  <h2 className="text-lg font-bold tracking-tight truncate">
                    {cat.name}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-2xl font-bold tabular-nums leading-none">
                    {cat.active_application_count}
                  </span>
                  <p className="text-[11px] text-white/85">aplikasi</p>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 min-h-[3.75rem]">
                  {cat.description || 'Kumpulan aplikasi dan layanan digital pada kategori ini.'}
                </p>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {cat.subcategory_count ? `${cat.subcategory_count} unit · ` : ''}{cat.access_count} total akses
                  </span>
                  <Link
                    to={`/kategori/${cat.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-xl text-white text-xs font-semibold px-4 py-2 transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                    style={{ backgroundColor: cat.color || '#0D84F6' }}
                  >
                    Lihat Aplikasi
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
