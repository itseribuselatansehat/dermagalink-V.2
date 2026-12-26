import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  AlertTriangle,
  XCircle,
  KeyRound,
  TerminalSquare,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import { ConfirmDialog } from './ConfirmDialog';
import type { DatabaseStatus, DatabaseSyncResult } from '../types';

type SqlTab = 'schema' | 'seed' | 'live';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DatabaseSettingsPanel() {
  const { isSuperAdmin } = useAuth();
  const { showToast } = usePortal();

  const [status, setStatus] = useState<DatabaseStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [exportingSql, setExportingSql] = useState(false);

  const [sqlTab, setSqlTab] = useState<SqlTab>('schema');
  const [sqlCache, setSqlCache] = useState<Partial<Record<SqlTab, { filename: string; content: string }>>>({});
  const [loadingSql, setLoadingSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const loadStatus = useCallback(async (isTest = false) => {
    if (isTest) setTesting(true);
    else setLoadingStatus(true);
    try {
      const data = await apiFetch<DatabaseStatus>(
        isTest ? '/api/admin/database/test' : '/api/admin/database/status',
        isTest ? { method: 'POST' } : undefined,
      );
      setStatus(data);
      if (isTest) {
        showToast(
          data.mode === 'supabase' && !data.connected
            ? data.message
            : data.mode === 'supabase' && !data.schemaReady
              ? data.message
              : 'Pemeriksaan koneksi database selesai.',
          data.connected && data.schemaReady ? 'success' : 'error',
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat status database.', 'error');
    } finally {
      setLoadingStatus(false);
      setTesting(false);
    }
  }, [showToast]);

  const loadSqlScript = useCallback(
    async (tab: SqlTab, force = false) => {
      if (!force && sqlCache[tab]) return;
      setLoadingSql(true);
      try {
        const endpoint =
          tab === 'live' ? '/api/admin/database/export-sql' : `/api/admin/database/sql/${tab}`;
        const res = await apiFetch<{ filename: string; content: string }>(endpoint);
        setSqlCache((prev) => ({ ...prev, [tab]: res }));
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memuat skrip SQL.', 'error');
      } finally {
        setLoadingSql(false);
      }
    },
    [sqlCache, showToast],
  );

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  useEffect(() => {
    void loadSqlScript(sqlTab);
  }, [sqlTab, loadSqlScript]);

  const handleCopySql = async () => {
    const active = sqlCache[sqlTab];
    if (!active) return;
    try {
      await navigator.clipboard.writeText(active.content);
      setCopiedSql(true);
      showToast(`Skrip ${active.filename} berhasil disalin ke clipboard.`, 'success');
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      showToast('Tidak dapat menyalin otomatis. Gunakan tombol Unduh SQL.', 'error');
    }
  };

  const handleDownloadSql = async (tab: SqlTab = sqlTab) => {
    setExportingSql(true);
    try {
      let file = sqlCache[tab];
      if (!file || tab === 'live') {
        const endpoint =
          tab === 'live' ? '/api/admin/database/export-sql' : `/api/admin/database/sql/${tab}`;
        file = await apiFetch<{ filename: string; content: string }>(endpoint);
        setSqlCache((prev) => ({ ...prev, [tab]: file }));
      }
      downloadTextFile(file.filename, file.content, 'application/sql;charset=utf-8');
      showToast(`Berkas ${file.filename} berhasil diunduh.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh berkas SQL.', 'error');
    } finally {
      setExportingSql(false);
    }
  };

  const handleExportJson = async () => {
    setExportingJson(true);
    try {
      const backup = await apiFetch<Record<string, unknown>>('/api/admin/database/export');
      const filename = `dermaga-link-backup-${new Date().toISOString().slice(0, 10)}.json`;
      downloadTextFile(filename, JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
      showToast('Backup JSON portal berhasil diunduh.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengekspor backup JSON.', 'error');
    } finally {
      setExportingJson(false);
    }
  };

  const handleSyncToSupabase = async () => {
    setSyncing(true);
    try {
      const res = await apiFetch<DatabaseSyncResult>('/api/admin/database/sync', {
        method: 'POST',
      });
      showToast(res.message, 'success');
      setConfirmSyncOpen(false);
      await loadStatus(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Supabase.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const activeSql = sqlCache[sqlTab];
  const isSupabase = status?.mode === 'supabase';
  const envItems = [
    {
      key: 'SUPABASE_URL',
      label: 'Project URL Supabase (https://xxxx.supabase.co)',
      ok: Boolean(status?.envFlags.hasUrl && status?.envFlags.urlValid !== false),
      matched: status?.matchedEnvKeys?.url ?? null,
      invalid: Boolean(status?.envFlags.hasUrl && status?.envFlags.urlValid === false),
    },
    {
      key: 'SUPABASE_ANON_KEY',
      label: 'Anon / Publishable Key (Auth Login)',
      ok: status?.envFlags.hasAnonKey ?? false,
      matched: status?.matchedEnvKeys?.anonKey ?? null,
      invalid: false,
    },
    {
      key: 'SUPABASE_SERVICE_ROLE_KEY',
      label: 'Service Role / Secret Key (Server API)',
      ok: status?.envFlags.hasServiceRoleKey ?? false,
      matched: status?.matchedEnvKeys?.serviceRoleKey ?? null,
      invalid: false,
    },
  ];
  const extraDetectedNames = (status?.detectedEnvNames ?? []).filter(
    (name) =>
      name !== status?.matchedEnvKeys?.url &&
      name !== status?.matchedEnvKeys?.anonKey &&
      name !== status?.matchedEnvKeys?.serviceRoleKey,
  );

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div
        className={`rounded-2xl border p-5 sm:p-6 shadow-xs ${
          isSupabase && status?.connected && status?.schemaReady
            ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70'
            : isSupabase
              ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/70'
              : 'bg-sky-50/90 dark:bg-[#0D213F] border-sky-200/80 dark:border-slate-700/70'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                isSupabase && status?.connected && status?.schemaReady
                  ? 'bg-emerald-600 text-white'
                  : isSupabase
                    ? 'bg-amber-500 text-white'
                    : 'bg-[#0D84F6] text-white'
              }`}
            >
              {isSupabase ? <Database className="h-6 w-6" /> : <HardDrive className="h-6 w-6" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[#0B2344] dark:text-white">
                  {loadingStatus
                    ? 'Memeriksa status database...'
                    : isSupabase
                      ? 'Supabase PostgreSQL Aktif'
                      : 'Penyimpanan Lokal Aktif (Siap Migrasi Supabase)'}
                </h2>
                {!loadingStatus && status && (
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      isSupabase && status.connected && status.schemaReady
                        ? 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300'
                        : isSupabase
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          : 'bg-sky-600/15 text-sky-800 dark:text-sky-300'
                    }`}
                  >
                    {isSupabase
                      ? status.schemaReady && status.connected
                        ? `Terhubung · ${status.latencyMs} ms`
                        : status.connected
                          ? 'Skema Belum Lengkap'
                          : 'Koneksi Gagal'
                      : `Lokal · ${formatBytes(status.localStoreSizeBytes)}`}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {status?.message || 'Menyiapkan informasi koneksi dan tabel portal.'}
              </p>
              {status?.projectHost && (
                <p className="mt-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                  Host: {status.projectHost}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadStatus(true)}
              disabled={testing || loadingStatus}
              className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#0B2344] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Menguji...' : 'Uji Koneksi'}
            </button>
            <button
              type="button"
              onClick={() => void handleExportJson()}
              disabled={exportingJson}
              className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#0B2344] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {exportingJson ? 'Mengekspor...' : 'Backup JSON'}
            </button>
            {isSupabase && isSuperAdmin && (
              <button
                type="button"
                onClick={() => setConfirmSyncOpen(true)}
                disabled={syncing || !status?.connected || !status?.schemaReady}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0D84F6] hover:bg-[#0B63D6] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50"
              >
                <UploadCloud className="h-4 w-4" />
                Sinkronkan ke Supabase
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Env Checklist + Table Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Environment Variables Checklist (no secret input in browser UI) */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0B2344] dark:text-white flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#0E5CAD] dark:text-sky-400" />
              Variabel Koneksi Server
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Demi keamanan, kunci rahasia Supabase disimpan melalui panel <strong>Secrets / Environment Variables</strong> server, bukan dimasukkan ke halaman browser.
            </p>

            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
              {envItems.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 px-3.5 py-3 bg-slate-50/60 dark:bg-slate-900/40"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-[#0B2344] dark:text-slate-100 truncate">
                      {item.key}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.matched && item.matched !== item.key
                        ? `Terbaca via alias: ${item.matched}`
                        : item.label}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                      item.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.invalid
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.ok ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Terpasang
                      </>
                    ) : item.invalid ? (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        URL Tidak Valid
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                        Belum Diisi
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>

            {extraDetectedNames.length > 0 && (
              <div className="mt-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                <p className="font-semibold">Nama variabel lain terdeteksi di server:</p>
                <p className="mt-1 font-mono break-words">{extraDetectedNames.join(', ')}</p>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-sky-50/80 dark:bg-slate-900/60 border border-sky-100 dark:border-slate-700/70 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
            <p className="font-semibold text-[#0B2344] dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#0E5CAD] dark:text-sky-400" />
              Langkah Aktivasi Supabase
            </p>
            <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed">
              <li>Buat proyek baru di dasbor Supabase.</li>
              <li>Salin dan jalankan <strong>schema.sql</strong> di <em>SQL Editor</em>.</li>
              <li>Jalankan <strong>Data Saat Ini (SQL)</strong> atau <strong>seed.sql</strong> untuk mengisi data awal.</li>
              <li>Isi 3 variabel di atas pada Secrets server lalu mulai ulang aplikasi.</li>
            </ol>
          </div>
        </div>

        {/* Table Status Grid */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#0B2344] dark:text-white flex items-center gap-2">
                <Database className="h-5 w-5 text-[#14A463] dark:text-emerald-400" />
                Struktur & Jumlah Data Tabel
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isSupabase
                  ? 'Membaca langsung jumlah baris dan ketersediaan tabel PostgreSQL Supabase.'
                  : 'Menampilkan isi penyimpanan lokal aktif yang siap diekspor ke Supabase.'}
              </p>
            </div>
            {status?.checkedAt && (
              <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                Dicek {new Date(status.checkedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>

          {loadingStatus ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(status?.tables ?? []).map((table) => (
                <div
                  key={table.name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-900/40 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {table.exists ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                      )}
                      <p className="text-xs font-mono font-bold text-[#0B2344] dark:text-white truncate">
                        {table.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {table.label}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold tabular-nums text-[#0B2344] dark:text-white leading-none">
                      {table.count !== null ? table.count : '—'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {table.exists ? 'baris' : 'belum ada'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SQL Schema, Seed & Live Data Export Panel */}
      <div className="rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 shadow-xs overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0B2344] dark:text-white flex items-center gap-2">
              <TerminalSquare className="h-5 w-5 text-[#0E5CAD] dark:text-sky-400" />
              Skrip SQL Siap Pakai (Supabase SQL Editor)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih skrip untuk membuat tabel beserta kebijakan RLS, mengisi data awal, atau mengekspor seluruh perubahan saat ini ke PostgreSQL.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySql()}
              disabled={!activeSql || loadingSql}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0B2344] dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
            >
              {copiedSql ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSql ? 'Tersalin' : 'Salin SQL'}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadSql(sqlTab)}
              disabled={exportingSql || loadingSql}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] px-3.5 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Unduh .sql
            </button>
          </div>
        </div>

        {/* Script Tabs */}
        <div className="px-5 sm:px-6 pt-3 flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
          {([
            { id: 'schema', label: '1. schema.sql (Tabel & RLS)' },
            { id: 'seed', label: '2. seed.sql (Data Awal)' },
            { id: 'live', label: '3. Data Saat Ini (Ekspor SQL)' },
          ] as Array<{ id: SqlTab; label: string }>).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSqlTab(tab.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                sqlTab === tab.id
                  ? 'border-[#0E5CAD] text-[#0E5CAD] dark:border-sky-400 dark:text-sky-300'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Code Preview */}
        <div className="relative bg-[#071830] text-sky-100">
          {loadingSql ? (
            <div className="p-6 text-xs text-sky-200/70">Memuat skrip SQL...</div>
          ) : activeSql ? (
            <>
              <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 text-[11px] font-mono text-sky-200/80">
                <span>{activeSql.filename}</span>
                <span>{activeSql.content.split('\n').length} baris</span>
              </div>
              <pre className="p-4 text-xs font-mono leading-relaxed overflow-auto max-h-96 whitespace-pre">
                {activeSql.content}
              </pre>
            </>
          ) : (
            <div className="p-6 text-xs text-rose-300">Skrip SQL belum tersedia.</div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmSyncOpen}
        title="Sinkronkan Data Lokal ke Supabase?"
        description="Tindakan ini akan menyalin pengaturan portal, seluruh kategori, sub kategori/unit, daftar link aplikasi, dan pengumuman dari penyimpanan lokal ke proyek Supabase PostgreSQL Anda menggunakan mode upsert (aman untuk dijalankan ulang tanpa duplikasi)."
        confirmLabel="Ya, Sinkronkan Sekarang"
        destructive={false}
        loading={syncing}
        onCancel={() => setConfirmSyncOpen(false)}
        onConfirm={() => void handleSyncToSupabase()}
      />
    </div>
  );
}
