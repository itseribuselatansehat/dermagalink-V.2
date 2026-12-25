import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Megaphone, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { usePortal } from '../../context/PortalContext';
import type { Announcement, AnnouncementPriority } from '../../types';
import { formatIndonesianDate, priorityLabel } from '../../lib/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface AnnFormState {
  id: string | null;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  published_at: string;
  is_published: boolean;
}

export function AdminAnnouncementsPage() {
  const { refreshAnnouncements, showToast } = usePortal();
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AnnFormState>({
    id: null,
    title: '',
    content: '',
    priority: 'sedang',
    published_at: new Date().toISOString().slice(0, 10),
    is_published: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ announcements: Announcement[] }>(
        '/api/announcements?includeUnpublished=true',
      );
      setItems(res.announcements);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat pengumuman.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm({
      id: null,
      title: '',
      content: '',
      priority: 'sedang',
      published_at: new Date().toISOString().slice(0, 10),
      is_published: true,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setForm({
      id: item.id,
      title: item.title,
      content: item.content,
      priority: item.priority,
      published_at: item.published_at.slice(0, 10),
      is_published: item.is_published,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: form.title,
        content: form.content,
        priority: form.priority,
        published_at: form.published_at ? new Date(form.published_at).toISOString() : undefined,
        is_published: form.is_published,
      };
      if (form.id) {
        await apiFetch(`/api/admin/announcements/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Pengumuman berhasil diperbarui.', 'success');
      } else {
        await apiFetch('/api/admin/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Pengumuman baru berhasil dibuat.', 'success');
      }
      setModalOpen(false);
      await Promise.all([load(), refreshAnnouncements()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/announcements/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Pengumuman berhasil dihapus.', 'success');
      setDeleteTarget(null);
      await Promise.all([load(), refreshAnnouncements()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus pengumuman.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <Megaphone className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Kelola Pengumuman
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Buat, sunting, jadwalkan tanggal publikasi, dan atur prioritas informasi internal.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Buat Pengumuman
        </button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/90 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5">Judul</th>
                <th className="px-5 py-3.5">Prioritas</th>
                <th className="px-5 py-3.5">Tanggal</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                    Memuat pengumuman...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    Belum ada pengumuman.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 max-w-md">
                      <p className="font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {item.content}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold">
                      <span
                        className={
                          item.priority === 'tinggi'
                            ? 'text-red-600 dark:text-red-400'
                            : item.priority === 'sedang'
                              ? 'text-[#0E5CAD] dark:text-sky-400'
                              : 'text-slate-500'
                        }
                      >
                        {priorityLabel(item.priority)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {formatIndonesianDate(item.published_at)}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold">
                      <span className={item.is_published ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'}>
                        {item.is_published ? 'Terbit' : 'Draf'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-[#0E5CAD] dark:hover:bg-slate-800"
                          aria-label="Edit pengumuman"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          aria-label="Hapus pengumuman"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                {form.id ? 'Edit Pengumuman' : 'Buat Pengumuman Baru'}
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
              {error && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Judul Pengumuman
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Prioritas
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as AnnouncementPriority })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="tinggi">Penting (Tinggi)</option>
                    <option value="sedang">Info (Sedang)</option>
                    <option value="rendah">Umum (Rendah)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Tanggal Publikasi
                  </label>
                  <input
                    type="date"
                    value={form.published_at}
                    onChange={(e) => setForm({ ...form, published_at: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Isi Pengumuman
                </label>
                <textarea
                  rows={5}
                  required
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
                />
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-[#0E5CAD]"
                />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Terbitkan pengumuman sekarang
                </span>
              </label>
              <div className="pt-3 flex justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pengumuman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pengumuman?"
        description={`Pengumuman "${deleteTarget?.title ?? ''}" akan dihapus secara permanen.`}
        confirmLabel="Hapus"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
