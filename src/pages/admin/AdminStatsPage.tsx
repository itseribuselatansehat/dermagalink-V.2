import { useEffect, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../../lib/api';
import type { AdminStats } from '../../types';
import { formatNumber } from '../../lib/icons';

export function AdminStatsPage() {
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
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat statistik.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const exportCsv = () => {
    if (!stats) return;
    const rows = [
      ['Peringkat', 'Nama Aplikasi', 'Kategori', 'Status', 'Total Akses'],
      ...stats.topApps.map((app, i) => [
        String(i + 1),
        `"${app.name.replace(/"/g, '""')}"`,
        `"${app.category_name.replace(/"/g, '""')}"`,
        app.is_active ? 'Aktif' : 'Nonaktif',
        String(app.access_count),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laporan-statistik-dermaga-link.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <BarChart3 className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Laporan Statistik
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Analisis penggunaan aplikasi, tren akses bulanan, dan distribusi per kategori.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={!stats}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Unduh CSV
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          { label: 'Total Kategori', val: stats?.totals.totalCategories ?? 0 },
          { label: 'Total Aplikasi', val: stats?.totals.totalApplications ?? 0 },
          { label: 'Link Aktif', val: stats?.totals.activeLinks ?? 0 },
          { label: 'Link Nonaktif', val: stats?.totals.inactiveLinks ?? 0 },
          { label: 'Total Pengguna', val: stats?.totals.totalUsers ?? 0 },
          { label: 'Total Akses', val: stats?.totals.totalAccess ?? 0 },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-4 shadow-xs"
          >
            <p className="text-2xl font-bold text-[#0B2344] dark:text-white tabular-nums">
              {loading ? '—' : formatNumber(item.val)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 shadow-xs">
          <h2 className="text-base font-bold text-[#0B2344] dark:text-white mb-4">
            Statistik Akses Berdasarkan Bulan
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.monthlyTrend ?? []}>
                <defs>
                  <linearGradient id="statsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
                <Area type="monotone" dataKey="accesses" name="Jumlah Akses" stroke="#0284C7" strokeWidth={2.5} fill="url(#statsAreaGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 shadow-xs">
          <h2 className="text-base font-bold text-[#0B2344] dark:text-white mb-4">
            Statistik Akses Berdasarkan Kategori
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.byCategory ?? []}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={36} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #CBD5E1', fontSize: '12px' }} />
                <Bar dataKey="accesses" name="Total Akses" radius={[8, 8, 0, 0]}>
                  {(stats?.byCategory ?? []).map((entry) => (
                    <Cell key={entry.id} fill={entry.color || '#0E5CAD'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Top Accessed Applications Table */}
      <section className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold text-[#0B2344] dark:text-white">
            Aplikasi Paling Banyak Diakses
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/90 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3 w-16">Rank</th>
                <th className="px-6 py-3">Aplikasi</th>
                <th className="px-6 py-3">Kategori</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Total Akses</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(stats?.topApps ?? []).map((app, i) => (
                <tr key={app.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-6 py-3.5 font-mono text-xs text-slate-500 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </td>
                  <td className="px-6 py-3.5 font-semibold text-slate-900 dark:text-white">
                    {app.name}
                  </td>
                  <td className="px-6 py-3.5 text-xs font-semibold" style={{ color: app.category_color }}>
                    {app.category_name}
                  </td>
                  <td className="px-6 py-3.5 text-xs font-semibold">
                    <span className={app.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}>
                      {app.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-right font-bold tabular-nums text-[#0B2344] dark:text-white">
                    {formatNumber(app.access_count)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
