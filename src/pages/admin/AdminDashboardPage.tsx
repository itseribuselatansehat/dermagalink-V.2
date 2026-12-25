import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  FolderKanban,
  LayoutDashboard,
  Link2,
  Megaphone,
  Plus,
  Users,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '../../lib/api';
import type { AdminStats } from '../../types';
import { formatIndonesianDate, formatNumber } from '../../lib/icons';

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<AdminStats>('/api/admin/stats');
        if (active) setStats(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat data dashboard admin.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <LayoutDashboard className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Dashboard Admin
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Ringkasan pengelolaan kategori, aplikasi, pengumuman, dan aktivitas pengguna Dermaga Link.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/kategori"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Kategori Baru
          </Link>
          <Link
            to="/admin/link"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Link
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Kategori',
            value: stats?.totals.totalCategories ?? 0,
            sub: `${stats?.totals.activeCategories ?? 0} aktif`,
            icon: FolderKanban,
            color: 'bg-sky-50 text-[#0E5CAD] dark:bg-sky-900/40 dark:text-sky-300',
          },
          {
            label: 'Total Aplikasi',
            value: stats?.totals.totalApplications ?? 0,
            sub: `${stats?.totals.activeLinks ?? 0} aktif · ${stats?.totals.inactiveLinks ?? 0} nonaktif`,
            icon: Link2,
            color: 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
          },
          {
            label: 'Pengguna Terdaftar',
            value: stats?.totals.totalUsers ?? 0,
            sub: 'Akun aktif',
            icon: Users,
            color: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
          },
          {
            label: 'Total Akses Link',
            value: stats?.totals.totalAccess ?? 0,
            sub: 'Kumulatif 6 bulan',
            icon: Activity,
            color: 'bg-amber-50 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.color}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold text-[#0B2344] dark:text-white tabular-nums">
                {loading ? '—' : formatNumber(card.value)}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {card.label}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {card.sub}
              </p>
            </div>
          );
        })}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0B2344] dark:text-white">
              Tren Akses 6 Bulan Terakhir
            </h2>
            <Link
              to="/admin/statistik"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline"
            >
              Laporan Lengkap
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.monthlyTrend ?? []}>
                <defs>
                  <linearGradient id="oceanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0E5CAD" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0E5CAD" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={34} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="accesses" name="Akses" stroke="#0E5CAD" strokeWidth={2.5} fill="url(#oceanGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0B2344] dark:text-white">
              Aplikasi Baru Ditambahkan
            </h2>
            <Link
              to="/admin/link"
              className="text-xs font-semibold text-[#0E5CAD] dark:text-sky-400 hover:underline"
            >
              Kelola Link
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(stats?.recentApps ?? []).map((app) => (
              <div key={app.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {app.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {app.category_name} · {formatIndonesianDate(app.created_at)}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    app.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {app.is_active ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Admin Navigation Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { to: '/admin/kategori', title: 'Manajemen Kategori', desc: 'Atur ikon, warna, urutan, dan status kategori secara dinamis.', icon: FolderKanban },
          { to: '/admin/pengumuman', title: 'Kelola Pengumuman', desc: 'Publikasikan informasi kepegawaian, kegiatan, dan akreditasi.', icon: Megaphone },
          { to: '/admin/pengguna', title: 'Manajemen Pengguna', desc: 'Atur akun Pegawai, Admin, serta hak akses portal.', icon: Users },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.to}
              to={tile.to}
              className="group rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 hover:border-[#0E5CAD] dark:hover:border-sky-400 transition-colors flex items-start gap-3.5"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-900/40 text-[#0E5CAD] dark:text-sky-300">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#0B2344] dark:text-white group-hover:text-[#0E5CAD] dark:group-hover:text-sky-300">
                  {tile.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tile.desc}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
