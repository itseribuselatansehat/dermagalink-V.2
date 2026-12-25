/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PortalProvider } from './context/PortalContext';
import { Layout } from './components/Layout';
import { AuthModal } from './components/AuthModal';
import { HomePage } from './pages/HomePage';
import { CategoriesPage } from './pages/CategoriesPage';
import { CategoryDetailPage } from './pages/CategoryDetailPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { GuideAboutPage } from './pages/GuideAboutPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminLinksPage } from './pages/admin/AdminLinksPage';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminStatsPage } from './pages/admin/AdminStatsPage';

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isAdmin, openAuthModal, needsAdminSetup } = useAuth();

  if (!user || !isAdmin) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-10 sm:p-14 text-center max-w-xl mx-auto mt-8 shadow-xs">
        <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-900/40 text-[#0E5CAD] dark:text-sky-300">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-[#0B2344] dark:text-white">
          Akses Terbatas Administrator
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {user
            ? 'Akun Anda terdaftar sebagai Pegawai. Halaman ini hanya dapat diakses oleh Administrator atau Super Admin.'
            : 'Silakan masuk menggunakan akun Administrator untuk mengelola kategori, aplikasi, pengguna, dan pengumuman.'}
        </p>
        {!user && (
          <button
            type="button"
            onClick={() => openAuthModal(needsAdminSetup ? 'setup' : 'login')}
            className="mt-6 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-sm font-semibold px-6 py-2.5 transition-colors"
          >
            {needsAdminSetup ? 'Aktifkan Akun Super Admin' : 'Masuk Administrator'}
          </button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PortalProvider>
          <BrowserRouter>
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/kategori" element={<CategoriesPage />} />
                <Route path="/kategori/:slug" element={<CategoryDetailPage />} />
                <Route path="/favorit" element={<FavoritesPage />} />
                <Route path="/pengumuman" element={<AnnouncementsPage />} />
                <Route path="/panduan" element={<GuideAboutPage key="panduan" initialTab="panduan" />} />
                <Route path="/tentang" element={<GuideAboutPage key="tentang" initialTab="tentang" />} />

                {/* Admin Routes */}
                <Route
                  path="/admin"
                  element={
                    <RequireAdmin>
                      <AdminDashboardPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/kategori"
                  element={
                    <RequireAdmin>
                      <AdminCategoriesPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/link"
                  element={
                    <RequireAdmin>
                      <AdminLinksPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/pengumuman"
                  element={
                    <RequireAdmin>
                      <AdminAnnouncementsPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/pengguna"
                  element={
                    <RequireAdmin>
                      <AdminUsersPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/pengaturan"
                  element={
                    <RequireAdmin>
                      <AdminSettingsPage key="settings-identitas" defaultTab="identitas" />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/database"
                  element={
                    <RequireAdmin>
                      <AdminSettingsPage key="settings-database" defaultTab="database" />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/admin/statistik"
                  element={
                    <RequireAdmin>
                      <AdminStatsPage />
                    </RequireAdmin>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
            <AuthModal />
          </BrowserRouter>
        </PortalProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
