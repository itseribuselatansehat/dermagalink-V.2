import { useState } from 'react';
import { ExternalLink, Star } from 'lucide-react';
import type { ApplicationItem } from '../types';
import { DynamicIcon, safeExternalHref } from '../lib/icons';
import { usePortal } from '../context/PortalContext';

interface AppCardProps {
  app: ApplicationItem;
  showCategory?: boolean;
  onAfterAccess?: () => void;
}

export function AppCard({ app, showCategory = false, onAfterAccess }: AppCardProps) {
  const { favoriteIds, toggleFavorite, recordAccess } = usePortal();
  const [imgFailed, setImgFailed] = useState(false);
  const isFav = favoriteIds.has(app.id);
  const href = safeExternalHref(app.url);

  const handleOpen = () => {
    void recordAccess(app.id).then(() => onAfterAccess?.());
  };

  return (
    <div className="group flex flex-col justify-between rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200/80 dark:border-slate-700/60 p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white overflow-hidden shadow-xs"
            style={{ backgroundColor: app.category_color || '#0E5CAD' }}
          >
            {app.image_url && !imgFailed ? (
              <img
                src={app.image_url}
                alt={app.name}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <DynamicIcon name={app.icon} className="h-6 w-6" />
            )}
          </div>

          <button
            type="button"
            onClick={() => void toggleFavorite(app.id)}
            aria-label={isFav ? `Hapus ${app.name} dari favorit` : `Tambahkan ${app.name} ke favorit`}
            title={isFav ? 'Hapus dari favorit' : 'Tambahkan ke favorit'}
            className={`shrink-0 rounded-xl p-2 transition-colors ${
              isFav
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
          </button>
        </div>

        <h3 className="mt-4 text-base font-semibold text-[#0B2344] dark:text-white leading-snug line-clamp-1">
          {app.name}
        </h3>

        <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
          {showCategory && (
            <>
              <span className="font-medium" style={{ color: app.category_color || undefined }}>
                {app.category_name}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          {app.subcategory_name && (
            <>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {app.subcategory_name}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className={app.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
            {app.is_active ? 'Aktif' : 'Nonaktif'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{app.access_count} akses</span>
        </div>

        <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2 min-h-[2.75rem]">
          {app.description || 'Layanan digital Puskesmas Kepulauan Seribu Selatan.'}
        </p>
      </div>

      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <span className="text-xs font-mono text-slate-400 dark:text-slate-500 truncate max-w-[55%]">
          {href !== '#' ? new URL(href).hostname : 'Tautan tidak valid'}
        </span>

        {app.is_active && href !== '#' ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpen}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-xs font-semibold px-3.5 py-2 transition-colors whitespace-nowrap shrink-0"
          >
            Buka Aplikasi
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : (
          <span className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
            Tidak tersedia
          </span>
        )}
      </div>
    </div>
  );
}
