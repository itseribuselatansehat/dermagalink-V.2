import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, Users, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { usePortal } from '../../context/PortalContext';
import type { UserProfile, UserRole } from '../../types';
import { formatIndonesianDate, roleLabel } from '../../lib/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface UserFormState {
  id: string | null;
  full_name: string;
  email: string;
  unit: string;
  role: UserRole;
  password: string;
}

export function AdminUsersPage() {
  const { user: currentUser, isSuperAdmin } = useAuth();
  const { showToast } = usePortal();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<UserFormState>({
    id: null,
    full_name: '',
    email: '',
    unit: 'Umum',
    role: 'pegawai',
    password: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/admin/users');
      setUsers(res.users);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm({ id: null, full_name: '', email: '', unit: 'Umum', role: 'pegawai', password: '' });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (u: UserProfile) => {
    setForm({ id: u.id, full_name: u.full_name, email: u.email, unit: u.unit, role: u.role, password: '' });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (form.id) {
        const body: Record<string, unknown> = {
          full_name: form.full_name,
          unit: form.unit,
          role: form.role,
        };
        if (form.password.trim()) {
          body.password = form.password;
        }
        await apiFetch(`/api/admin/users/${form.id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        showToast('Data pengguna diperbarui.', 'success');
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        showToast('Akun pengguna baru berhasil dibuat.', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Akun pengguna berhasil dihapus.', 'success');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus pengguna.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
            <Users className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
            Manajemen Pengguna
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {isSuperAdmin
              ? 'Anda memiliki akses penuh sebagai Super Admin untuk mengelola Pegawai, Admin, dan Super Admin.'
              : 'Sebagai Admin, Anda dapat mengelola akun dengan peran Pegawai.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Tambah Pengguna
        </button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/90 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5 w-12">No</th>
                <th className="px-5 py-3.5">Nama Pengguna</th>
                <th className="px-5 py-3.5">Unit Kerja</th>
                <th className="px-5 py-3.5">Peran</th>
                <th className="px-5 py-3.5 hidden md:table-cell">Terdaftar</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Memuat pengguna...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    Belum ada pengguna terdaftar.
                  </td>
                </tr>
              ) : (
                users.map((u, idx) => {
                  const canManage = isSuperAdmin || u.role === 'pegawai';
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {u.full_name} {isSelf && <span className="text-xs font-normal text-slate-400">(Anda)</span>}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-700 dark:text-slate-200">{u.unit}</td>
                      <td className="px-5 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            u.role === 'super_admin'
                              ? 'text-indigo-700 dark:text-indigo-400'
                              : u.role === 'admin'
                                ? 'text-[#0E5CAD] dark:text-sky-400'
                                : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {roleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 hidden md:table-cell text-xs text-slate-500">
                        {formatIndonesianDate(u.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canManage ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-[#0E5CAD] dark:hover:bg-slate-800"
                              aria-label={`Edit ${u.full_name}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                                aria-label={`Hapus ${u.full_name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Terlindungi</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                {form.id ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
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
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              {!form.id && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Unit Kerja</label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Peran</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    disabled={!isSuperAdmin}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white disabled:opacity-60"
                  >
                    <option value="pegawai">Pegawai</option>
                    {isSuperAdmin && <option value="admin">Admin</option>}
                    {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  {form.id ? 'Kata Sandi Baru (kosongkan jika tidak diubah)' : 'Kata Sandi (min. 8 karakter)'}
                </label>
                <input
                  type="password"
                  required={!form.id}
                  minLength={form.id && !form.password ? undefined : 8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white disabled:opacity-60">
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Akun ${deleteTarget?.full_name ?? ''}?`}
        description="Akun ini beserta daftar Link Favorit pribadinya akan dihapus dari sistem."
        confirmLabel="Hapus Akun"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
