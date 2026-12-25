import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Clock,
  ExternalLink,
  LayoutGrid,
  Link2,
  Megaphone,
  Search,
  Star,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import type { ApplicationItem, PortalSummary } from '../types';
import {
  BRAND_ASSETS,
  DynamicIcon,
  formatIndonesianDate,
  formatNumber,
  priorityLabel,
  safeExternalHref,
} from '../lib/icons';
import { AppCard } from '../components/AppCard';

export function HomePage() {
  const { user, isAdmin, openAuthModal } = useAuth();
  const { settings, favoriteIds, recordAccess } = usePortal();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<PortalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ApplicationItem[] | null>(null);
  const [searching, setSearching] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      setError(null);
      const data = await apiFetch<PortalSummary>('/api/portal/summary');
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data beranda.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, user?.id, favoriteIds.size]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await apiFetch<{ applications: ApplicationItem[] }>(
        `/api/applications?search=${encodeURIComponent(q)}`,
      );
      setSearchResults(res.applications);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setSearchResults(null);
    }
  }, [searchQuery]);

  const firstName = user?.full_name?.split(' ')[0] ?? null;

  return (
    <div className="space-y-8">
      {/* Hero Banner — responsive desktop wide banner & centered mobile PWA hero */}
      <section className="relative overflow-hidden rounded-3xl shadow-lg min-h-[290px] sm:min-h-[340px] lg:min-h-[380px] flex items-center bg-[#062047]">
        <img
          src={BRAND_ASSETS.puskesmasFuturistic}
          alt="Puskesmas Kecamatan Kepulauan Seribu Selatan — Gerbang Digital Dermaga Link"
          className="absolute inset-0 h-full w-full object-cover object-[center_42%]"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#041E46]/82 via-[#063876]/52 to-[#041E46]/72 sm:bg-gradient-to-r sm:from-[#041E46]/86 sm:via-[#063876]/46 sm:to-transparent" />

        <div className="relative z-10 w-full px-5 py-7 sm:px-10 sm:py-10 max-w-2xl text-white text-center sm:text-left">
          {/* Compact mobile brand emblem matching Attachment 1 phone preview */}
          <div className="sm:hidden flex justify-center mb-3">
            <img
              src={BRAND_ASSETS.logoMark}
              alt="Logo Dermaga Link"
              className="h-16 w-16 rounded-2xl bg-white p-1 border border-sky-200/60 shadow-lg object-contain"
              referrerPolicy="no-referrer"
            />
          </div>

          <p className="hidden sm:block text-sm font-medium text-sky-200">
            {firstName ? `Selamat datang kembali, ${firstName}` : settings.institution_name}
          </p>
          <h1 className="mt-1 text-2xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] [text-wrap:balance]">
            <span className="hidden sm:inline">Selamat Datang di </span>
            <span className="sm:hidden">Dermaga </span>
            <span className="text-sky-300 sm:hidden">Link</span>
            <span className="hidden sm:inline text-white">{settings.portal_name}</span>
          </h1>
          <p className="mt-2 text-xs sm:text-base text-sky-100/95 max-w-xl mx-auto sm:mx-0 leading-relaxed">
            {settings.tagline} Pusat akses cepat sistem informasi, aplikasi layanan, dan dokumen digital {settings.institution_name}.
          </p>

          {/* Integrated Search Bar */}
          <form onSubmit={handleSearch} className="mt-5 sm:mt-6 flex items-center gap-2 max-w-xl mx-auto sm:mx-0 rounded-full sm:rounded-2xl bg-white p-1.5 shadow-xl">
            <Search className="ml-3 h-5 w-5 text-slate-400 shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari link, aplikasi, atau layanan..."
              className="flex-1 min-w-0 bg-transparent px-1 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching}
              aria-label="Cari aplikasi"
              className="rounded-full sm:rounded-xl bg-[#0D84F6] hover:bg-[#0757B8] p-2.5 sm:px-5 sm:py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 flex items-center justify-center"
            >
              <Search className="h-4 w-4 sm:hidden" />
              <span className="hidden sm:inline">{searching ? 'Mencari...' : 'Cari'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* Live Search Results Section */}
      {searchResults !== null && (
        <section className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 shadow-xs">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                Hasil Pencarian untuk &ldquo;{searchQuery.trim()}&rdquo;
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Ditemukan {searchResults.length} aplikasi
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchResults(null);
              }}
              className="text-xs font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline whitespace-nowrap"
            >
              Hapus Pencarian
            </button>
          </div>
          {searchResults.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Tidak ditemukan aplikasi yang sesuai dengan kata kunci tersebut.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {searchResults.map((app) => (
                <AppCard key={app.id} app={app} showCategory onAfterAccess={() => void loadSummary()} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 px-5 py-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="font-semibold underline whitespace-nowrap"
          >
            Muat ulang
          </button>
        </div>
      )}

      {/* 4 Primary KPI Stat Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Kategori',
            value: summary?.stats.totalCategories ?? 0,
            hint: 'Kategori aktif',
            icon: LayoutGrid,
            tone: 'bg-sky-50 text-[#0E5CAD] dark:bg-sky-900/40 dark:text-sky-300',
            to: '/kategori',
          },
          {
            label: 'Total Aplikasi',
            value: summary?.stats.totalApplications ?? 0,
            hint: 'Layanan siap pakai',
            icon: Link2,
            tone: 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
            to: '/kategori',
          },
          {
            label: 'Total Akses',
            value: summary?.stats.totalAccess ?? 0,
            hint: `${formatNumber(summary?.stats.monthlyAccess ?? 0)} bulan ini`,
            icon: Activity,
            tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
            to: isAdmin ? '/admin/statistik' : '/panduan',
          },
          {
            label: 'Link Favorit',
            value: user ? favoriteIds.size : 0,
            hint: user ? 'Tersimpan pribadi' : 'Masuk untuk menyimpan',
            icon: Star,
            tone: 'bg-amber-50 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300',
            to: '/favorit',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              to={stat.to}
              className="group rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs hover:shadow-md transition-all flex items-center gap-4"
            >
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${stat.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-bold tracking-tight text-[#0B2344] dark:text-white tabular-nums leading-none">
                  {loading ? '—' : formatNumber(stat.value)}
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                  {stat.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {stat.hint}
                </p>
              </div>
            </Link>
          );
        })}
      </section>

      {/* Kategori Utama (Dynamic from DB/API) */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="h-5 w-5 text-[#0E5CAD] dark:text-sky-400" />
            <h2 className="text-xl font-bold tracking-tight text-[#0B2344] dark:text-white">
              Kategori Utama
            </h2>
          </div>
          <Link
            to="/kategori"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
          >
            Lihat Semua Kategori
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-28 sm:h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
            {(summary?.categories ?? []).map((cat) => (
              <Link
                key={cat.id}
                to={`/kategori/${cat.slug}`}
                className="group relative flex flex-col justify-between items-center sm:items-stretch text-center sm:text-left overflow-hidden rounded-2xl p-3.5 sm:p-5 text-white shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all duration-150 min-h-[112px] sm:min-h-[172px]"
                style={{
                  background: `linear-gradient(155deg, ${cat.color} 0%, ${cat.color}E6 70%, rgba(4,28,68,0.88) 100%)`,
                }}
              >
                <div className="flex items-start justify-center sm:justify-between gap-2 w-full">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/22 backdrop-blur-xs shadow-xs">
                    <DynamicIcon name={cat.icon} className="h-6 w-6" />
                  </span>
                  <span className="hidden sm:inline text-xs font-semibold tabular-nums text-white/95">
                    {cat.active_application_count}
                  </span>
                </div>
                <div className="mt-2.5 sm:mt-4 w-full">
                  <h3 className="text-xs sm:text-base font-bold tracking-tight leading-snug truncate">
                    {cat.name}
                  </h3>
                  <p className="hidden sm:block mt-1 text-xs text-white/90 line-clamp-2 leading-relaxed">
                    {cat.description}
                  </p>
                  <p className="sm:hidden mt-0.5 text-[10px] text-white/85 tabular-nums">
                    {cat.active_application_count} link
                  </p>
                </div>
                <div className="hidden sm:flex mt-3 items-center justify-between text-[11px] font-medium text-white/85">
                  <span className="tabular-nums">{cat.active_application_count} aplikasi</span>
                  <ArrowRight className="h-4 w-4 text-white/90 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Mid Grid: Akses Cepat (Most Used), Pengumuman Terbaru, Link Favorit */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Akses Cepat / Aplikasi Paling Sering Digunakan */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs flex-1">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#0E5CAD] dark:text-sky-400" />
                <h2 className="text-base font-bold text-[#0B2344] dark:text-white">
                  Paling Sering Digunakan
                </h2>
              </div>
              <Link
                to="/kategori"
                className="text-xs font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                Semua
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {(summary?.popularApps ?? []).slice(0, 8).map((app) => {
                const href = safeExternalHref(app.url);
                return (
                  <a
                    key={app.id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void recordAccess(app.id).then(() => loadSummary())}
                    className="group flex flex-col items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-900/40 px-2 py-3 text-center hover:border-[#0E5CAD] dark:hover:border-sky-400 hover:bg-sky-50/60 dark:hover:bg-sky-900/20 transition-colors"
                  >
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs mb-2 group-hover:scale-105 transition-transform"
                      style={{ backgroundColor: app.category_color || '#0E5CAD' }}
                    >
                      <DynamicIcon name={app.icon} className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">
                      {app.name}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {app.access_count} akses
                    </span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center: Pengumuman Terbaru */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#0E5CAD] dark:text-sky-400" />
              <h2 className="text-base font-bold text-[#0B2344] dark:text-white">
                Pengumuman Terbaru
              </h2>
            </div>
            <Link
              to="/pengumuman"
              className="text-xs font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline whitespace-nowrap"
            >
              Lihat Semua
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {(summary?.latestAnnouncements ?? []).length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                Belum ada pengumuman yang dipublikasikan.
              </p>
            ) : (
              (summary?.latestAnnouncements ?? []).slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(`/pengumuman?id=${item.id}`)}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 group"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#0E5CAD] dark:group-hover:text-sky-300 transition-colors line-clamp-1">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{formatIndonesianDate(item.published_at)}</span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        item.priority === 'tinggi'
                          ? 'font-semibold text-red-600 dark:text-red-400'
                          : item.priority === 'sedang'
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {priorityLabel(item.priority)}
                    </span>
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right: Link Favorit Pribadi */}
        <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" fill="currentColor" />
              <h2 className="text-base font-bold text-[#0B2344] dark:text-white">
                Link Favorit
              </h2>
            </div>
            <Link
              to="/favorit"
              className="text-xs font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline whitespace-nowrap"
            >
              Kelola
            </Link>
          </div>
          {!user ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-4">
              <Star className="h-8 w-8 text-amber-400/70 mb-2" />
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Masuk ke akun pegawai untuk menyimpan daftar aplikasi favorit pribadi Anda.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="mt-3 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-xs font-semibold px-4 py-2 transition-colors"
              >
                Masuk Sekarang
              </button>
            </div>
          ) : (
            <FavoriteMiniList favoriteIds={favoriteIds} />
          )}
        </div>
      </section>

      {/* Newly Added Applications */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#0E5CAD] dark:text-sky-400" />
            <h2 className="text-xl font-bold tracking-tight text-[#0B2344] dark:text-white">
              Baru Ditambahkan
            </h2>
          </div>
          <Link
            to="/kategori"
            className="text-sm font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline whitespace-nowrap"
          >
            Jelajahi Semua
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(summary?.newestApps ?? []).slice(0, 6).map((app) => (
            <AppCard key={app.id} app={app} showCategory onAfterAccess={() => void loadSummary()} />
          ))}
        </div>
      </section>

      {/* Inovasi Layanan Kepulauan — Showcase Card */}
      <section className="rounded-3xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 overflow-hidden shadow-md">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative bg-[#062047] aspect-[16/9] lg:aspect-auto lg:min-h-[290px]">
            <img
              src={BRAND_ASSETS.heroPulauTidung}
              alt="Dermaga Pulau Tidung Kepulauan Seribu Selatan"
              className="h-full w-full object-cover object-center"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#0891B2] dark:text-sky-400">
              Inovasi Layanan Digital Kepulauan
            </p>
            <h2 className="mt-2 text-xl sm:text-2xl font-bold tracking-tight text-[#08244E] dark:text-white leading-snug [text-wrap:balance]">
              Gerbang Terpadu {settings.institution_name}
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Menghubungkan seluruh unit layanan kesehatan, administrasi, dan portal aplikasi pemerintah dalam satu ekosistem digital yang cepat, responsif, dan siap dipasang sebagai aplikasi di smartphone Anda.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                to="/kategori/pemerintah"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0891B2] hover:bg-[#0E7490] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 transition-colors whitespace-nowrap"
              >
                Lihat Layanan Pemerintah
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/tentang"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[#08244E] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold px-4 py-2.5 transition-colors whitespace-nowrap"
              >
                Tentang Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Maritime Tagline Banner */}
      <section className="relative overflow-hidden rounded-3xl min-h-[140px] flex items-center shadow-md">
        <img
          src={BRAND_ASSETS.footerBanner}
          alt="Pemandangan dermaga dan mercusuar Kepulauan Seribu"
          className="absolute inset-0 h-full w-full object-cover object-center"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#041C44]/92 via-[#0A3A6E]/78 to-transparent" />
        <div className="relative z-10 px-6 sm:px-10 py-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 w-full">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {settings.tagline}
            </h2>
            <p className="mt-1 text-sm text-sky-100/90">
              Lebih Cepat, Mudah, dan Terintegrasi untuk seluruh layanan {settings.institution_name}.
            </p>
          </div>
          <Link
            to="/panduan"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/25 text-white text-sm font-semibold px-4 py-2.5 transition-colors whitespace-nowrap shrink-0"
          >
            Panduan Penggunaan
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function FavoriteMiniList({ favoriteIds }: { favoriteIds: Set<string> }) {
  const { recordAccess } = usePortal();
  const [items, setItems] = useState<ApplicationItem[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ favorites: ApplicationItem[] }>('/api/favorites');
        if (active) setItems(res.favorites.slice(0, 5));
      } catch {
        if (active) setItems([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [favoriteIds]);

  if (items.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center py-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Belum ada link favorit. Klik ikon bintang pada aplikasi untuk menyimpannya di sini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 flex-1">
      {items.map((app) => (
        <a
          key={app.id}
          href={safeExternalHref(app.url)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void recordAccess(app.id)}
          className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/50 px-3 py-2.5 hover:border-[#0E5CAD] dark:hover:border-sky-400 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: app.category_color || '#0E5CAD' }}
            >
              <DynamicIcon name={app.icon} className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
              {app.name}
            </span>
          </div>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        </a>
      ))}
    </div>
  );
}
