import { Database, Save, Settings } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { usePortal } from '../../context/PortalContext';
import { DatabaseSettingsPanel } from '../../components/DatabaseSettingsPanel';

type SettingsTab = 'identitas' | 'database';

export function AdminSettingsPage({ defaultTab = 'identitas' }: { defaultTab?: SettingsTab }) {
  const { settings, refreshSettings, showToast } = usePortal();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: SettingsTab =
    tabParam === 'database' ? 'database' : tabParam === 'identitas' ? 'identitas' : defaultTab;

  const [form, setForm] = useState({
    portal_name: settings.portal_name,
    tagline: settings.tagline,
    institution_name: settings.institution_name,
    institution_address: settings.institution_address,
    contact_email: settings.contact_email,
    contact_phone: settings.contact_phone,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      portal_name: settings.portal_name,
      tagline: settings.tagline,
      institution_name: settings.institution_name,
      institution_address: settings.institution_address,
      contact_email: settings.contact_email,
      contact_phone: settings.contact_phone,
    });
  }, [settings]);

  const handleTabChange = (next: SettingsTab) => {
    setSearchParams(next === defaultTab ? {} : { tab: next }, { replace: true });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      await refreshSettings();
      showToast('Pengaturan aplikasi berhasil disimpan.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2344] dark:text-white flex items-center gap-2.5">
          {activeTab === 'database' ? (
            <Database className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
          ) : (
            <Settings className="h-7 w-7 text-[#0E5CAD] dark:text-sky-400" />
          )}
          {activeTab === 'database' ? 'Pengaturan Database Supabase' : 'Pengaturan Aplikasi'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {activeTab === 'database'
            ? 'Kelola koneksi PostgreSQL Supabase, pantau struktur tabel, unduh skrip SQL, dan lakukan backup atau sinkronisasi data.'
            : 'Perbarui identitas portal, tagline, dan informasi kontak instansi secara dinamis.'}
        </p>
      </div>

      {/* Tab Switcher */}
      <div className="inline-flex rounded-xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-1 shadow-xs">
        <button
          type="button"
          onClick={() => handleTabChange('identitas')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'identitas'
              ? 'bg-[#0E5CAD] text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="h-4 w-4" />
          Identitas Portal
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('database')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'database'
              ? 'bg-[#0E5CAD] text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Database className="h-4 w-4" />
          Database Supabase
        </button>
      </div>

      {activeTab === 'database' ? (
        <DatabaseSettingsPanel />
      ) : (
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Nama Portal
              </label>
              <input
                type="text"
                required
                value={form.portal_name}
                onChange={(e) => setForm({ ...form, portal_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Tagline
              </label>
              <input
                type="text"
                required
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Nama Instansi
            </label>
            <input
              type="text"
              required
              value={form.institution_name}
              onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Alamat Instansi
            </label>
            <textarea
              rows={2}
              required
              value={form.institution_address}
              onChange={(e) => setForm({ ...form, institution_address: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Email Kontak Resmi
              </label>
              <input
                type="email"
                required
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Telepon Bantuan
              </label>
              <input
                type="text"
                required
                value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0E5CAD]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
