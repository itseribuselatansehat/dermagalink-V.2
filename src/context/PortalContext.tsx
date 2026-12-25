import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from '../lib/api';
import type { Announcement, AppSettings, Category } from '../types';
import { useAuth } from './AuthContext';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface PortalContextValue {
  settings: AppSettings;
  categories: Category[];
  latestAnnouncements: Announcement[];
  favoriteIds: Set<string>;
  loadingPortal: boolean;
  refreshCategories: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshAnnouncements: () => Promise<void>;
  refreshFavorites: () => Promise<void>;
  toggleFavorite: (applicationId: string) => Promise<void>;
  recordAccess: (applicationId: string) => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  id: 1,
  portal_name: 'Dermaga Link',
  tagline: 'Satu Pintu, Banyak Akses.',
  institution_name: 'Puskesmas Kepulauan Seribu Selatan',
  institution_address: 'Jl. Raya Pulau Tidung, Kepulauan Seribu Selatan, DKI Jakarta',
  contact_email: 'kepegawaianpkmseribuselatan@gmail.com',
  contact_phone: '(021) 5012-3456',
  updated_at: '',
};

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({ children }: { children: ReactNode }) {
  const { user, openAuthModal } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [latestAnnouncements, setLatestAnnouncements] = useState<Announcement[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loadingPortal, setLoadingPortal] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await apiFetch<{ settings?: AppSettings }>('/api/portal/settings');
      if (res?.settings && typeof res.settings.portal_name === 'string') {
        setSettings(res.settings);
      }
    } catch {
      // keep defaults
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    try {
      const res = await apiFetch<{ categories?: Category[] }>('/api/categories');
      if (Array.isArray(res?.categories)) {
        setCategories(res.categories);
      }
    } catch {
      // keep existing
    }
  }, []);

  const refreshAnnouncements = useCallback(async () => {
    try {
      const res = await apiFetch<{ announcements?: Announcement[] }>('/api/announcements');
      if (Array.isArray(res?.announcements)) {
        setLatestAnnouncements(res.announcements.slice(0, 5));
      }
    } catch {
      // keep existing
    }
  }, []);

  const refreshFavorites = useCallback(async () => {
    if (!user) {
      setFavoriteIds(new Set());
      return;
    }
    try {
      const res = await apiFetch<{ favorites?: Array<{ id: string }> }>('/api/favorites');
      if (Array.isArray(res?.favorites)) {
        setFavoriteIds(new Set(res.favorites.map((f) => f.id)));
      }
    } catch {
      setFavoriteIds(new Set());
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([refreshSettings(), refreshCategories(), refreshAnnouncements()]);
      if (active) setLoadingPortal(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshSettings, refreshCategories, refreshAnnouncements]);

  useEffect(() => {
    void refreshFavorites();
  }, [refreshFavorites]);

  const toggleFavorite = useCallback(
    async (applicationId: string) => {
      if (!user) {
        showToast('Silakan masuk untuk menyimpan Link Favorit pribadi Anda.', 'info');
        openAuthModal('login');
        return;
      }
      const exists = favoriteIds.has(applicationId);
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (exists) next.delete(applicationId);
        else next.add(applicationId);
        return next;
      });
      try {
        if (exists) {
          await apiFetch(`/api/favorites/${applicationId}`, { method: 'DELETE' });
          showToast('Aplikasi dihapus dari Link Favorit.', 'info');
        } else {
          await apiFetch(`/api/favorites/${applicationId}`, { method: 'POST' });
          showToast('Aplikasi ditambahkan ke Link Favorit.', 'success');
        }
      } catch (err) {
        // revert on error
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          if (exists) next.add(applicationId);
          else next.delete(applicationId);
          return next;
        });
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui favorit.', 'error');
      }
    },
    [user, favoriteIds, openAuthModal, showToast],
  );

  const recordAccess = useCallback(async (applicationId: string) => {
    try {
      await apiFetch(`/api/applications/${applicationId}/access`, { method: 'POST' });
    } catch {
      // non-blocking analytics log
    }
  }, []);

  return (
    <PortalContext.Provider
      value={{
        settings,
        categories,
        latestAnnouncements,
        favoriteIds,
        loadingPortal,
        refreshCategories,
        refreshSettings,
        refreshAnnouncements,
        refreshFavorites,
        toggleFavorite,
        recordAccess,
        showToast,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="fixed bottom-20 md:bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg border transition-all ${
              toast.tone === 'success'
                ? 'bg-emerald-700 text-white border-emerald-600'
                : toast.tone === 'error'
                  ? 'bg-red-700 text-white border-red-600'
                  : 'bg-[#08244E] text-white border-[#14437A]'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used within PortalProvider');
  return ctx;
}
