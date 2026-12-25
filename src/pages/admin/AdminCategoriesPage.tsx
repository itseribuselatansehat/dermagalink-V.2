import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { FolderKanban, FolderTree, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { usePortal } from '../../context/PortalContext';
import type { Category, Subcategory } from '../../types';
import { COLOR_PRESETS, DynamicIcon, ICON_OPTIONS } from '../../lib/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface CategoryFormState {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
  is_active: boolean;
}

interface SubcategoryFormState {
  id: string | null;
  category_id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

const EMPTY_FORM: CategoryFormState = {
  id: null,
  name: '',
  slug: '',
  description: '',
  icon: 'Building2',
  color: '#0D84F6',
  sort_order: 10,
  is_active: true,
};

const EMPTY_SUB_FORM: SubcategoryFormState = {
  id: null,
  category_id: '',
  name: '',
  slug: '',
  description: '',
  sort_order: 1,
  is_active: true,
};

export function AdminCategoriesPage() {
  const { refreshCategories, showToast } = usePortal();
  const [activeTab, setActiveTab] = useState<'categories' | 'subcategories'>('categories');

  const [items, setItems] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subForm, setSubForm] = useState<SubcategoryFormState>(EMPTY_SUB_FORM);
  const [subSaving, setSubSaving] = useState(false);
  const [subFormError, setSubFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ category: Category; forceCount: number } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [deleteSubTarget, setDeleteSubTarget] = useState<{ sub: Subcategory; forceCount: number } | null>(null);
  const [deletingSub, setDeletingSub] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, subRes] = await Promise.all([
        apiFetch<{ categories: Category[] }>('/api/categories?includeInactive=true'),
        apiFetch<{ subcategories: Subcategory[] }>('/api/subcategories?includeInactive=true'),
      ]);
      setItems(catRes.categories);
      setSubcategories(subRes.subcategories);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat kategori.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredSubs = useMemo(() => {
    if (subCategoryFilter === 'all') return subcategories;
    return subcategories.filter((s) => s.category_id === subCategoryFilter);
  }, [subcategories, subCategoryFilter]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, sort_order: items.length + 1 });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setForm({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      icon: cat.icon,
      color: cat.color,
      sort_order: cat.sort_order,
      is_active: cat.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openCreateSub = () => {
    const defaultCatId =
      subCategoryFilter !== 'all' ? subCategoryFilter : (items[0]?.id ?? '');
    const countInCat = subcategories.filter((s) => s.category_id === defaultCatId).length;
    setSubForm({
      ...EMPTY_SUB_FORM,
      category_id: defaultCatId,
      sort_order: countInCat + 1,
    });
    setSubFormError(null);
    setSubModalOpen(true);
  };

  const openEditSub = (sub: Subcategory) => {
    setSubForm({
      id: sub.id,
      category_id: sub.category_id,
      name: sub.name,
      slug: sub.slug,
      description: sub.description,
      sort_order: sub.sort_order,
      is_active: sub.is_active,
    });
    setSubFormError(null);
    setSubModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: form.name,
        slug: form.slug || undefined,
        description: form.description,
        icon: form.icon,
        color: form.color,
        sort_order: Number(form.sort_order),
        is_active: form.is_active,
      };
      if (form.id) {
        await apiFetch(`/api/admin/categories/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Kategori berhasil diperbarui.', 'success');
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Kategori baru berhasil ditambahkan.', 'success');
      }
      setModalOpen(false);
      await Promise.all([load(), refreshCategories()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan kategori.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSub = async (e: FormEvent) => {
    e.preventDefault();
    setSubSaving(true);
    setSubFormError(null);
    try {
      const payload = {
        category_id: subForm.category_id,
        name: subForm.name,
        slug: subForm.slug || undefined,
        description: subForm.description,
        sort_order: Number(subForm.sort_order),
        is_active: subForm.is_active,
      };
      if (subForm.id) {
        await apiFetch(`/api/admin/subcategories/${subForm.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Sub kategori / unit berhasil diperbarui.', 'success');
      } else {
        await apiFetch('/api/admin/subcategories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Sub kategori / unit baru berhasil ditambahkan.', 'success');
      }
      setSubModalOpen(false);
      await Promise.all([load(), refreshCategories()]);
    } catch (err) {
      setSubFormError(err instanceof Error ? err.message : 'Gagal menyimpan sub kategori.');
    } finally {
      setSubSaving(false);
    }
  };

  const handleToggleActive = async (cat: Category) => {
    try {
      await apiFetch(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          icon: cat.icon,
          color: cat.color,
          sort_order: cat.sort_order,
          is_active: !cat.is_active,
        }),
      });
      showToast(`Kategori ${cat.name} ${!cat.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
      await Promise.all([load(), refreshCategories()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  const handleToggleSubActive = async (sub: Subcategory) => {
    try {
      await apiFetch(`/api/admin/subcategories/${sub.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          category_id: sub.category_id,
          name: sub.name,
          slug: sub.slug,
          description: sub.description,
          sort_order: sub.sort_order,
          is_active: !sub.is_active,
        }),
      });
      showToast(`Unit ${sub.name} ${!sub.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
      await Promise.all([load(), refreshCategories()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status unit.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const qs = deleteTarget.forceCount > 0 ? '?force=true' : '';
      await apiFetch(`/api/admin/categories/${deleteTarget.category.id}${qs}`, {
        method: 'DELETE',
      });
      showToast(`Kategori ${deleteTarget.category.name} berhasil dihapus.`, 'success');
      setDeleteTarget(null);
      await Promise.all([load(), refreshCategories()]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data.requiresConfirmation) {
        setDeleteTarget({
          category: deleteTarget.category,
          forceCount: Number(err.data.applicationCount || 1),
        });
      } else {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus kategori.', 'error');
        setDeleteTarget(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeleteSub = async () => {
    if (!deleteSubTarget) return;
    setDeletingSub(true);
    try {
      const qs = deleteSubTarget.forceCount > 0 ? '?force=true' : '';
      await apiFetch(`/api/admin/subcategories/${deleteSubTarget.sub.id}${qs}`, {
        method: 'DELETE',
      });
      showToast(`Unit ${deleteSubTarget.sub.name} berhasil dihapus.`, 'success');
      setDeleteSubTarget(null);
      await Promise.all([load(), refreshCategories()]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data.requiresConfirmation) {
        setDeleteSubTarget({
          sub: deleteSubTarget.sub,
          forceCount: Number(err.data.applicationCount || 1),
        });
      } else {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus sub kategori.', 'error');
        setDeleteSubTarget(null);
      }
    } finally {
      setDeletingSub(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <FolderKanban className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Manajemen Kategori &amp; Unit
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Kelola struktur bertingkat portal: <strong>Kategori</strong> → <strong>Sub Kategori (Unit)</strong> → <strong>Link Aplikasi</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={activeTab === 'categories' ? openCreate : openCreateSub}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          {activeTab === 'categories' ? 'Tambah Kategori' : 'Tambah Sub Kategori'}
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'categories'
                ? 'bg-[#0D84F6] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FolderKanban className="h-4 w-4" />
            Kategori Utama ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('subcategories')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'subcategories'
                ? 'bg-[#0D84F6] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FolderTree className="h-4 w-4" />
            Sub Kategori / Unit ({subcategories.length})
          </button>
        </div>

        {activeTab === 'subcategories' && (
          <select
            value={subCategoryFilter}
            onChange={(e) => setSubCategoryFilter(e.target.value)}
            aria-label="Filter berdasarkan kategori induk"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D213F] px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
          >
            <option value="all">Semua Kategori Induk</option>
            {items.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Categories Table */}
      {activeTab === 'categories' ? (
        <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/90 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3.5 w-12">No</th>
                  <th className="px-5 py-3.5">Kategori</th>
                  <th className="px-5 py-3.5 hidden md:table-cell">Deskripsi</th>
                  <th className="px-5 py-3.5 text-right">Sub / Unit</th>
                  <th className="px-5 py-3.5 text-right">Aplikasi</th>
                  <th className="px-5 py-3.5 text-right">Urutan</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                      Memuat data kategori...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      Belum ada kategori terdaftar.
                    </td>
                  </tr>
                ) : (
                  items.map((cat, idx) => (
                    <tr key={cat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                            style={{ backgroundColor: cat.color }}
                          >
                            <DynamicIcon name={cat.icon} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white">{cat.name}</p>
                            <p className="text-xs font-mono text-slate-400">/{cat.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                        <span className="line-clamp-2">{cat.description || '-'}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSubCategoryFilter(cat.id);
                            setActiveTab('subcategories');
                          }}
                          className="font-semibold tabular-nums text-[#0D84F6] dark:text-sky-400 hover:underline"
                        >
                          {subcategories.filter((s) => s.category_id === cat.id).length}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                        {cat.application_count}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {cat.sort_order}
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(cat)}
                          className={`text-xs font-semibold hover:underline ${
                            cat.is_active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {cat.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(cat)}
                            aria-label={`Edit ${cat.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-[#0E5CAD] dark:hover:bg-slate-800 dark:hover:text-sky-400 transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ category: cat, forceCount: cat.application_count })}
                            aria-label={`Hapus ${cat.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors"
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
        </div>
      ) : (
        /* Subcategories / Units Table */
        <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/90 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3.5 w-12">No</th>
                  <th className="px-5 py-3.5">Sub Kategori / Unit</th>
                  <th className="px-5 py-3.5">Kategori Induk</th>
                  <th className="px-5 py-3.5 hidden md:table-cell">Deskripsi</th>
                  <th className="px-5 py-3.5 text-right">Aplikasi</th>
                  <th className="px-5 py-3.5 text-right">Urutan</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                      Memuat data sub kategori...
                    </td>
                  </tr>
                ) : filteredSubs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      Belum ada sub kategori / unit untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredSubs.map((sub, idx) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-5 py-3.5">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white">{sub.name}</p>
                          <p className="text-xs font-mono text-slate-400">/{sub.slug}</p>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className="text-xs font-semibold"
                          style={{ color: sub.category_color || '#0D84F6' }}
                        >
                          {sub.category_name || '-'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                        <span className="line-clamp-2">{sub.description || '-'}</span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                        {sub.application_count}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {sub.sort_order}
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleSubActive(sub)}
                          className={`text-xs font-semibold hover:underline ${
                            sub.is_active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {sub.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSub(sub)}
                            aria-label={`Edit ${sub.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-[#0E5CAD] dark:hover:bg-slate-800 dark:hover:text-sky-400 transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSubTarget({ sub, forceCount: sub.application_count })}
                            aria-label={`Hapus ${sub.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors"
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
        </div>
      )}

      {/* Create/Edit Category Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                {form.id ? 'Edit Kategori' : 'Tambah Kategori Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {formError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Nama Kategori
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: ADMEN"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Urutan Tampil
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Penjelasan singkat kategori layanan..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Warna Kategori
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setForm({ ...form, color: preset.hex })}
                      title={preset.label}
                      className={`h-8 w-8 rounded-xl transition-transform ${
                        form.color.toLowerCase() === preset.hex.toLowerCase()
                          ? 'ring-2 ring-offset-2 ring-[#0E5CAD] dark:ring-offset-[#0D213F] scale-105'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    aria-label="Pilih warna kustom"
                    className="h-8 w-10 rounded-lg cursor-pointer border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Pilih Ikon
                </label>
                <div className="grid grid-cols-7 sm:grid-cols-8 gap-2 max-h-40 overflow-y-auto p-1">
                  {ICON_OPTIONS.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setForm({ ...form, icon: iconName })}
                      title={iconName}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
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

              <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-[#0E5CAD] focus:ring-[#0E5CAD]"
                />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Aktifkan kategori (tampilkan di portal)
                </span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Kategori'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create/Edit Subcategory Modal */}
      {subModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                {subForm.id ? 'Edit Sub Kategori / Unit' : 'Tambah Sub Kategori / Unit'}
              </h2>
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSub} className="space-y-4">
              {subFormError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {subFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Kategori Induk
                </label>
                <select
                  required
                  value={subForm.category_id}
                  onChange={(e) => setSubForm({ ...subForm, category_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                >
                  {items.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Nama Sub Kategori / Unit
                  </label>
                  <input
                    type="text"
                    required
                    value={subForm.name}
                    onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
                    placeholder="Contoh: Kepegawaian"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Urutan
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={subForm.sort_order}
                    onChange={(e) => setSubForm({ ...subForm, sort_order: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Deskripsi Unit
                </label>
                <textarea
                  rows={2}
                  value={subForm.description}
                  onChange={(e) => setSubForm({ ...subForm, description: e.target.value })}
                  placeholder="Penjelasan singkat lingkup unit kerja..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={subForm.is_active}
                  onChange={(e) => setSubForm({ ...subForm, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-[#0E5CAD] focus:ring-[#0E5CAD]"
                />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Aktifkan sub kategori (tampilkan di filter &amp; grup halaman kategori)
                </span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSubModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={subSaving}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white disabled:opacity-60"
                >
                  {subSaving ? 'Menyimpan...' : 'Simpan Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Category Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Kategori ${deleteTarget?.category.name ?? ''}?`}
        description={
          deleteTarget && deleteTarget.forceCount > 0
            ? `Perhatian: Kategori ini masih memiliki ${deleteTarget.forceCount} aplikasi terdaftar. Jika Anda melanjutkan, seluruh sub kategori dan aplikasi di dalam kategori ini juga akan dihapus secara permanen.`
            : 'Kategori ini tidak memiliki aplikasi terkait dan akan dihapus secara permanen.'
        }
        confirmLabel={deleteTarget && deleteTarget.forceCount > 0 ? 'Ya, Hapus Kategori & Aplikasi' : 'Hapus Kategori'}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Delete Subcategory Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteSubTarget)}
        title={`Hapus Sub Kategori ${deleteSubTarget?.sub.name ?? ''}?`}
        description={
          deleteSubTarget && deleteSubTarget.forceCount > 0
            ? `Perhatian: Unit ini masih menaungi ${deleteSubTarget.forceCount} aplikasi. Jika dihapus, link aplikasi TIDAK akan hilang — status unitnya akan diubah menjadi Umum / Tanpa Unit.`
            : 'Sub kategori / unit ini akan dihapus secara permanen.'
        }
        confirmLabel={deleteSubTarget && deleteSubTarget.forceCount > 0 ? 'Ya, Hapus Unit' : 'Hapus Unit'}
        loading={deletingSub}
        onConfirm={() => void confirmDeleteSub()}
        onCancel={() => setDeleteSubTarget(null)}
      />
    </div>
  );
}
