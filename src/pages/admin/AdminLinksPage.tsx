import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { usePortal } from '../../context/PortalContext';
import type { ApplicationItem, Category, Subcategory } from '../../types';
import { DynamicIcon, formatIndonesianDate, ICON_OPTIONS, safeExternalHref } from '../../lib/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface LinkFormState {
  id: string | null;
  category_id: string;
  subcategory_id: string;
  name: string;
  url: string;
  description: string;
  icon: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
}

const PAGE_SIZE = 8;

export function AdminLinksPage() {
  const { refreshCategories, showToast } = usePortal();
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [subFilter, setSubFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<LinkFormState>({
    id: null,
    category_id: '',
    subcategory_id: '',
    name: '',
    url: '',
    description: '',
    icon: 'Globe',
    image_url: '',
    sort_order: 1,
    is_active: true,
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [appRes, catRes, subRes] = await Promise.all([
        apiFetch<{ applications: ApplicationItem[] }>('/api/applications?includeInactive=true'),
        apiFetch<{ categories: Category[] }>('/api/categories?includeInactive=true'),
        apiFetch<{ subcategories: Subcategory[] }>('/api/subcategories?includeInactive=true'),
      ]);
      setApps(appRes.applications);
      setCategories(catRes.categories);
      setSubcategories(subRes.subcategories);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat daftar aplikasi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filterSubOptions = useMemo(() => {
    if (categoryFilter === 'all') return subcategories;
    return subcategories.filter((s) => s.category_id === categoryFilter);
  }, [subcategories, categoryFilter]);

  const formSubOptions = useMemo(
    () => subcategories.filter((s) => s.category_id === form.category_id),
    [subcategories, form.category_id],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      if (categoryFilter !== 'all' && a.category_id !== categoryFilter) return false;
      if (subFilter !== 'all') {
        if (subFilter === '__none__') {
          if (a.subcategory_id) return false;
        } else if (a.subcategory_id !== subFilter) {
          return false;
        }
      }
      if (statusFilter === 'active' && !a.is_active) return false;
      if (statusFilter === 'inactive' && a.is_active) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        a.category_name.toLowerCase().includes(q) ||
        (a.subcategory_name?.toLowerCase().includes(q) ?? false) ||
        a.description.toLowerCase().includes(q)
      );
    });
  }, [apps, search, categoryFilter, subFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, subFilter, statusFilter]);

  const openCreate = () => {
    const defaultCatId = categories[0]?.id || '';
    const firstSub = subcategories.find((s) => s.category_id === defaultCatId)?.id || '';
    setForm({
      id: null,
      category_id: defaultCatId,
      subcategory_id: firstSub,
      name: '',
      url: 'https://',
      description: '',
      icon: 'Globe',
      image_url: '',
      sort_order: apps.length + 1,
      is_active: true,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (app: ApplicationItem) => {
    setForm({
      id: app.id,
      category_id: app.category_id,
      subcategory_id: app.subcategory_id || '',
      name: app.name,
      url: app.url,
      description: app.description,
      icon: app.icon,
      image_url: app.image_url || '',
      sort_order: app.sort_order,
      is_active: app.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFormError('Format gambar harus PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 480_000) {
      setFormError('Ukuran gambar maksimal 480 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, image_url: reader.result as string }));
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        category_id: form.category_id,
        subcategory_id: form.subcategory_id ? form.subcategory_id : null,
        name: form.name,
        url: form.url,
        description: form.description,
        icon: form.icon,
        image_url: form.image_url.trim() ? form.image_url.trim() : null,
        sort_order: Number(form.sort_order),
        is_active: form.is_active,
      };
      if (form.id) {
        await apiFetch(`/api/admin/applications/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Aplikasi berhasil diperbarui.', 'success');
      } else {
        await apiFetch('/api/admin/applications', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Aplikasi baru berhasil ditambahkan.', 'success');
      }
      setModalOpen(false);
      await Promise.all([loadAll(), refreshCategories()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan aplikasi.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (app: ApplicationItem) => {
    try {
      await apiFetch(`/api/admin/applications/${app.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          category_id: app.category_id,
          subcategory_id: app.subcategory_id,
          name: app.name,
          url: app.url,
          description: app.description,
          icon: app.icon,
          image_url: app.image_url,
          sort_order: app.sort_order,
          is_active: !app.is_active,
        }),
      });
      showToast(`${app.name} ${!app.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
      await Promise.all([loadAll(), refreshCategories()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/applications/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(`${deleteTarget.name} berhasil dihapus.`, 'success');
      setDeleteTarget(null);
      await Promise.all([loadAll(), refreshCategories()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus aplikasi.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const previewCategory = categories.find((c) => c.id === form.category_id);
  const previewSub = subcategories.find((s) => s.id === form.subcategory_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <Link2 className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Manajemen Link
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Kelola seluruh tautan aplikasi, logo, kategori, dan status ketersediaan di Dermaga Link.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Tambah Link
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama aplikasi atau URL..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setSubFilter('all');
          }}
          aria-label="Filter kategori"
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
        <select
          value={subFilter}
          onChange={(e) => setSubFilter(e.target.value)}
          aria-label="Filter sub kategori atau unit"
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
        >
          <option value="all">Semua Sub / Unit</option>
          <option value="__none__">Tanpa Unit</option>
          {filterSubOptions.map((sub) => (
            <option key={sub.id} value={sub.id}>
              {categoryFilter === 'all' && sub.category_name ? `${sub.category_name} › ${sub.name}` : sub.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          aria-label="Filter status"
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/90 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5 w-12">No</th>
                <th className="px-5 py-3.5">Nama Aplikasi</th>
                <th className="px-5 py-3.5">Kategori</th>
                <th className="px-5 py-3.5 hidden lg:table-cell">URL</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 hidden md:table-cell">Diperbarui</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    Memuat data aplikasi...
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                    Tidak ada aplikasi yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                paged.map((app, idx) => (
                  <tr key={app.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                      {(currentPage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white overflow-hidden"
                          style={{ backgroundColor: app.category_color || '#0E5CAD' }}
                        >
                          {app.image_url ? (
                            <img src={app.image_url} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <DynamicIcon name={app.icon} className="h-4 w-4" />
                          )}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {app.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-xs font-semibold" style={{ color: app.category_color }}>
                        {app.category_name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {app.subcategory_name || 'Umum'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 hidden lg:table-cell max-w-xs">
                      <a
                        href={safeExternalHref(app.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono text-[#0E5CAD] dark:text-sky-400 hover:underline truncate block"
                      >
                        {app.url}
                      </a>
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(app)}
                        className={`text-xs font-semibold hover:underline ${
                          app.is_active
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {app.is_active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 hidden md:table-cell text-xs text-slate-500 dark:text-slate-400">
                      {formatIndonesianDate(app.updated_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(app)}
                          aria-label={`Edit ${app.name}`}
                          className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-[#0E5CAD] dark:hover:bg-slate-800 dark:hover:text-sky-400"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(app)}
                          aria-label={`Hapus ${app.name}`}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            Menampilkan {paged.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
            {(currentPage - 1) * PAGE_SIZE + paged.length} dari {filtered.length} link
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg p-1.5 border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg p-1.5 border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal with Side-by-Side Live Preview */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                {form.id ? 'Edit Link Aplikasi' : 'Tambah Link Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                {formError && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      Nama Aplikasi
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Contoh: SiSDMK Kemenkes"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      Kategori
                    </label>
                    <select
                      required
                      value={form.category_id}
                      onChange={(e) => {
                        const nextCatId = e.target.value;
                        const firstSub = subcategories.find((s) => s.category_id === nextCatId)?.id || '';
                        setForm({ ...form, category_id: nextCatId, subcategory_id: firstSub });
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      Sub Kategori / Unit
                    </label>
                    <select
                      value={form.subcategory_id}
                      onChange={(e) => setForm({ ...form, subcategory_id: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                    >
                      <option value="">— Umum / Tanpa Unit —</option>
                      {formSubOptions.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    URL Tujuan (https:// atau http://)
                  </label>
                  <input
                    type="url"
                    required
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    placeholder="https://contoh.kemkes.go.id"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Deskripsi
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Ringkasan fungsi aplikasi bagi pegawai..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Upload Logo Opsional (PNG/JPG/WebP, maks. 480 KB)
                  </label>
                  <div className="flex items-center gap-2.5">
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      <ImagePlus className="h-4 w-4" />
                      Pilih Gambar
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImageFile} />
                    </label>
                    {form.image_url && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, image_url: '' })}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Hapus logo
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                    Ikon Aplikasi
                  </label>
                  <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5 max-h-32 overflow-y-auto p-1">
                    {ICON_OPTIONS.map((iconName) => (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => setForm({ ...form, icon: iconName })}
                        title={iconName}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                          form.icon === iconName
                            ? 'border-[#0E5CAD] bg-[#0E5CAD] text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <DynamicIcon name={iconName} className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-[#0E5CAD]"
                    />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Link aktif (tampilkan di portal)
                    </span>
                  </label>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Urutan</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={form.sort_order}
                      onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                      className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Live Card Preview */}
              <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-5">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                    Pratinjau Tampilan
                  </p>
                  <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-sm">
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-xl text-white overflow-hidden"
                      style={{ backgroundColor: previewCategory?.color || '#0E5CAD' }}
                    >
                      {form.image_url ? (
                        <img src={form.image_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <DynamicIcon name={form.icon} className="h-6 w-6" />
                      )}
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-[#0B2344] dark:text-white line-clamp-1">
                      {form.name || 'Nama Aplikasi'}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium" style={{ color: previewCategory?.color || '#0E5CAD' }}>
                        {previewCategory?.name || 'Kategori'}
                      </span>
                      {previewSub && (
                        <>
                          {' · '}
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {previewSub.name}
                          </span>
                        </>
                      )}
                      {' · '}
                      <span className={form.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}>
                        {form.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </p>
                    <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-2 min-h-[2.75rem]">
                      {form.description || 'Deskripsi singkat aplikasi akan muncul di sini.'}
                    </p>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-400 truncate max-w-[55%]">
                        {form.url || 'https://...'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-xl bg-[#0E5CAD] text-white text-xs font-semibold px-3 py-1.5 whitespace-nowrap">
                        Buka Link
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200/70 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white disabled:opacity-60"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Link'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Aplikasi ${deleteTarget?.name ?? ''}?`}
        description="Aplikasi ini akan dihapus permanen beserta catatan favorit dan riwayat akses terkait."
        confirmLabel="Hapus Link"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
