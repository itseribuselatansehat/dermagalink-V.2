import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, FolderTree, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { ApplicationItem, Category, Subcategory } from '../types';
import { DynamicIcon } from '../lib/icons';
import { AppCard } from '../components/AppCard';
import { useAuth } from '../context/AuthContext';

interface GroupedSection {
  key: string;
  name: string;
  description: string;
  apps: ApplicationItem[];
}

export function CategoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { isAdmin } = useAuth();

  const [category, setCategory] = useState<Category | null>(null);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedSubId, setSelectedSubId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const loadDetail = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const qs = isAdmin ? '?includeInactive=true' : '';
      const res = await apiFetch<{
        category: Category;
        subcategories?: Subcategory[];
        applications: ApplicationItem[];
      }>(`/api/categories/${encodeURIComponent(slug)}${qs}`);
      setCategory(res.category);
      setSubcategories(res.subcategories ?? []);
      setApplications(res.applications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kategori tidak ditemukan.');
      setCategory(null);
      setSubcategories([]);
    } finally {
      setLoading(false);
    }
  }, [slug, isAdmin]);

  useEffect(() => {
    setSelectedSubId('all');
    void loadDetail();
  }, [loadDetail]);

  const activeSub = useMemo(
    () => subcategories.find((s) => s.id === selectedSubId) ?? null,
    [subcategories, selectedSubId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (selectedSubId !== 'all') {
        if (selectedSubId === '__none__') {
          if (a.subcategory_id) return false;
        } else if (a.subcategory_id !== selectedSubId) {
          return false;
        }
      }
      if (statusFilter === 'active' && !a.is_active) return false;
      if (statusFilter === 'inactive' && a.is_active) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        (a.subcategory_name?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [applications, search, selectedSubId, statusFilter]);

  const groupedSections = useMemo<GroupedSection[]>(() => {
    if (subcategories.length === 0) {
      return [];
    }
    const groups: GroupedSection[] = [];
    for (const sub of subcategories) {
      const subApps = filtered.filter((a) => a.subcategory_id === sub.id);
      if (selectedSubId === sub.id || subApps.length > 0) {
        groups.push({
          key: sub.id,
          name: sub.name,
          description: sub.description,
          apps: subApps,
        });
      }
    }
    const uncategorized = filtered.filter((a) => !a.subcategory_id || !subcategories.some((s) => s.id === a.subcategory_id));
    if (uncategorized.length > 0) {
      groups.push({
        key: '__none__',
        name: 'Umum / Lainnya',
        description: `Tautan di dalam ${category?.name ?? 'kategori ini'} yang belum dikelompokkan ke unit tertentu.`,
        apps: uncategorized,
      });
    }
    return groups;
  }, [subcategories, filtered, selectedSubId, category?.name]);

  const hasUncategorized = useMemo(
    () => applications.some((a) => !a.subcategory_id || !subcategories.some((s) => s.id === a.subcategory_id)),
    [applications, subcategories],
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !category) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 p-12 text-center">
        <h1 className="text-xl font-bold text-[#0B2344] dark:text-white">
          {error || 'Kategori tidak ditemukan'}
        </h1>
        <Link
          to="/kategori"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0E5CAD] text-white text-sm font-semibold px-4 py-2.5"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Semua Kategori
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb: Beranda > Semua Kategori > Kategori > Sub Kategori */}
      <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-[#0E5CAD] dark:hover:text-sky-400">
          Beranda
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <Link to="/kategori" className="hover:text-[#0E5CAD] dark:hover:text-sky-400">
          Semua Kategori
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        <button
          type="button"
          onClick={() => setSelectedSubId('all')}
          className={`hover:text-[#0E5CAD] dark:hover:text-sky-400 ${
            !activeSub && selectedSubId !== '__none__' ? 'font-semibold text-slate-800 dark:text-slate-100' : ''
          }`}
        >
          {category.name}
        </button>
        {(activeSub || selectedSubId === '__none__') && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {activeSub ? activeSub.name : 'Umum / Lainnya'}
            </span>
          </>
        )}
      </nav>

      {/* Dynamic Category Header */}
      <section
        className="rounded-3xl p-6 sm:p-8 text-white shadow-md"
        style={{
          background: `linear-gradient(135deg, ${category.color} 0%, #062047 100%)`,
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs shadow-sm">
              <DynamicIcon name={category.icon} className="h-8 w-8" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {category.name}
              </h1>
              <p className="mt-1 text-sm text-white/85 max-w-2xl leading-relaxed">
                {category.description}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-3xl font-bold tabular-nums leading-none">
              {applications.filter((a) => a.is_active).length}
            </p>
            <p className="mt-1 text-xs text-white/80">
              {subcategories.length > 0 && <>{subcategories.length} unit · </>}
              aplikasi aktif · <span className="tabular-nums">{category.access_count}</span> akses
            </p>
          </div>
        </div>
      </section>

      {/* Sub-Kategori / Unit Filter Tabs */}
      {subcategories.length > 0 && (
        <section aria-label="Filter sub kategori atau unit" className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedSubId('all')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 border ${
              selectedSubId === 'all'
                ? 'text-white border-transparent shadow-sm'
                : 'bg-white dark:bg-[#0D213F] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            style={selectedSubId === 'all' ? { backgroundColor: category.color } : undefined}
          >
            <FolderTree className="h-4 w-4" />
            <span>Semua Unit</span>
            <span className={`tabular-nums text-[11px] ${selectedSubId === 'all' ? 'text-white/85' : 'text-slate-400'}`}>
              {applications.length}
            </span>
          </button>

          {subcategories.map((sub) => {
            const count = applications.filter((a) => a.subcategory_id === sub.id).length;
            const active = selectedSubId === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubId(sub.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 border ${
                  active
                    ? 'text-white border-transparent shadow-sm'
                    : 'bg-white dark:bg-[#0D213F] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                style={active ? { backgroundColor: category.color } : undefined}
              >
                <span>{sub.name}</span>
                <span className={`tabular-nums text-[11px] ${active ? 'text-white/85' : 'text-slate-400'}`}>
                  {count}
                </span>
              </button>
            );
          })}

          {hasUncategorized && (
            <button
              type="button"
              onClick={() => setSelectedSubId('__none__')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 border ${
                selectedSubId === '__none__'
                  ? 'text-white border-transparent shadow-sm'
                  : 'bg-white dark:bg-[#0D213F] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              style={selectedSubId === '__none__' ? { backgroundColor: category.color } : undefined}
            >
              <span>Umum / Lainnya</span>
            </button>
          )}
        </section>
      )}

      {/* Search & Status Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Cari link atau unit di ${activeSub ? activeSub.name : category.name}...`}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
          />
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 p-1">
            {([
              ['all', 'Semua'],
              ['active', 'Aktif'],
              ['inactive', 'Nonaktif'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white dark:bg-[#0E5CAD] text-[#0B2344] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Grouped Applications by Sub-Kategori / Unit */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-12 text-center">
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Belum ada aplikasi yang sesuai
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Coba pilih unit lain, ubah kata kunci pencarian, atau hubungi administrator untuk menambahkan tautan baru.
          </p>
        </div>
      ) : groupedSections.length > 0 ? (
        <div className="space-y-8">
          {groupedSections.map((group) => (
            <section key={group.key} className="space-y-4">
              <div className="flex items-end justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-3">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-0.5 h-6 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: category.color }}
                  />
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-[#08244E] dark:text-white flex items-center gap-1.5">
                      <span className="text-slate-400 dark:text-slate-500 font-semibold text-sm">{category.name}</span>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                      <span>{group.name}</span>
                    </h2>
                    {group.description && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {group.description}
                      </p>
                    )}
                  </div>
                </div>
                <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {group.apps.length} link
                </span>
              </div>

              {group.apps.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada tautan terdaftar pada unit {group.name}.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {group.apps.map((app) => (
                    <AppCard key={app.id} app={app} onAfterAccess={() => void loadDetail()} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((app) => (
            <AppCard key={app.id} app={app} onAfterAccess={() => void loadDetail()} />
          ))}
        </div>
      )}
    </div>
  );
}
