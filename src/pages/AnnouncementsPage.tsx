import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, Megaphone, Search, Settings } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Announcement, AnnouncementPriority } from '../types';
import { formatIndonesianDate, priorityLabel } from '../lib/icons';
import { useAuth } from '../context/AuthContext';

export function AnnouncementsPage() {
  const { isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | AnnouncementPriority>('all');
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('id'));

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ announcements: Announcement[] }>('/api/announcements');
        if (!active) return;
        setItems(res.announcements);
        const paramId = searchParams.get('id');
        if (paramId && res.announcements.some((a) => a.id === paramId)) {
          setSelectedId(paramId);
        } else if (res.announcements.length > 0 && !selectedId) {
          setSelectedId(res.announcements[0].id);
        }
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((a) => {
      if (priorityFilter !== 'all' && a.priority !== priorityFilter) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q);
    });
  }, [items, search, priorityFilter]);

  const selected = useMemo(() => {
    if (selectedId) {
      const exact = filtered.find((a) => a.id === selectedId);
      if (exact) return exact;
    }
    return filtered[0] ?? null;
  }, [filtered, selectedId]);

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSearchParams({ id });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <Megaphone className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Pengumuman
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Informasi kepegawaian, keuangan, kegiatan, akreditasi, dan kebijakan internal terbaru.
          </p>
        </div>

        {isAdmin && (
          <Link
            to="/admin/pengumuman"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-xs sm:text-sm font-semibold px-4 py-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="h-4 w-4" />
            Kelola Pengumuman
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pengumuman..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 p-1 overflow-x-auto">
          {([
            ['all', 'Semua'],
            ['tinggi', 'Penting'],
            ['sedang', 'Info'],
            ['rendah', 'Umum'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPriorityFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                priorityFilter === key
                  ? 'bg-white dark:bg-[#0E5CAD] text-[#0B2344] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Split-Pane Master-Detail */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="lg:col-span-7 h-80 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-12 text-center">
          <Megaphone className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Tidak ada pengumuman ditemukan
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* List */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
            {filtered.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full text-left p-5 transition-colors ${
                    active
                      ? 'bg-sky-50/80 dark:bg-sky-900/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span
                      className={`font-semibold ${
                        item.priority === 'tinggi'
                          ? 'text-red-600 dark:text-red-400'
                          : item.priority === 'sedang'
                            ? 'text-[#0E5CAD] dark:text-sky-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {priorityLabel(item.priority)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatIndonesianDate(item.published_at)}</span>
                  </div>
                  <h2 className="mt-1.5 text-sm sm:text-base font-semibold text-[#0B2344] dark:text-white leading-snug">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {item.content}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Reading Detail Pane */}
          {selected && (
            <article className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 sm:p-8 shadow-xs">
              <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span
                  className={`font-semibold ${
                    selected.priority === 'tinggi'
                      ? 'text-red-600 dark:text-red-400'
                      : selected.priority === 'sedang'
                        ? 'text-[#0E5CAD] dark:text-sky-400'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Prioritas {priorityLabel(selected.priority)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Dipublikasikan {formatIndonesianDate(selected.published_at)}
                </span>
              </div>

              <h2 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-[#0B2344] dark:text-white leading-snug [text-wrap:balance]">
                {selected.title}
              </h2>

              <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4 text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {selected.content}
              </div>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
