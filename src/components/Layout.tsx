import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  Database,
  FolderKanban,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Settings,
  Star,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePortal } from '../context/PortalContext';
import { useTheme } from '../context/ThemeContext';
import { BRAND_ASSETS, DynamicIcon, formatIndonesianDate, priorityLabel, roleLabel } from '../lib/icons';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

function SidebarLink({
  to,
  icon: Icon,
  label,
  onClick,
  end = false,
}: {
  to: string;
  icon: typeof Home;
  label: string;
  onClick?: () => void;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
          isActive
            ? 'bg-gradient-to-r from-[#0D84F6] to-[#0B63D6] text-white shadow-md shadow-sky-900/40'
            : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
        }`
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { user, isAdmin, openAuthModal, logout, needsAdminSetup } = useAuth();
  const { settings, categories, latestAnnouncements } = usePortal();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [catMenuExpanded, setCatMenuExpanded] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const urgentCount = latestAnnouncements.filter((a) => a.priority === 'tinggi').length;

  const sidebarContent = (
    <div className="relative flex h-full flex-col bg-gradient-to-b from-[#041C44] via-[#06275B] to-[#06326E] text-white overflow-hidden">
      {/* Coastal lighthouse illustration faded elegantly at bottom */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 overflow-hidden">
        <img
          src={BRAND_ASSETS.sidebarLighthouse}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-bottom opacity-60"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#062047] via-[#062047]/65 to-transparent" />
      </div>

      {/* Brand Header */}
      <div className="relative z-10 px-5 pt-5 pb-4">
        <Link to="/" className="flex flex-col items-center text-center group">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white p-1 border border-sky-300/40 overflow-hidden shadow-lg group-hover:scale-105 transition-transform">
            <img
              src={BRAND_ASSETS.logoMark}
              alt="Logo Dermaga Link"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <span className="mt-2.5 text-xl font-bold tracking-tight text-white">
            Dermaga <span className="text-sky-300">Link</span>
          </span>
          <span className="mt-0.5 text-[11px] leading-tight text-sky-200/80 max-w-[190px]">
            {settings.institution_name}
          </span>
        </Link>
        <div className="mt-4 h-px bg-gradient-to-r from-transparent via-sky-400/35 to-transparent" />
      </div>

      {/* Scrollable Navigation */}
      <nav className="relative z-10 flex-1 overflow-y-auto px-3.5 pb-6 space-y-1">
        <SidebarLink to="/" icon={Home} label="Beranda" end />

        {/* Dynamic Expandable Semua Kategori */}
        <div>
          <div className="flex items-center">
            <NavLink
              to="/kategori"
              end
              className={({ isActive }) =>
                `flex-1 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0E72D8] text-white shadow-sm'
                    : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <LayoutGrid className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
              <span className="truncate">Semua Kategori</span>
            </NavLink>
            <button
              type="button"
              onClick={() => setCatMenuExpanded((v) => !v)}
              aria-label="Tampilkan daftar kategori"
              className="ml-1 rounded-lg p-2 text-sky-200/80 hover:bg-white/10 hover:text-white transition-colors"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${catMenuExpanded ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
          {catMenuExpanded && (
            <div className="mt-1 ml-4 pl-3 border-l border-sky-400/25 space-y-0.5">
              {categories.map((cat) => (
                <NavLink
                  key={cat.id}
                  to={`/kategori/${cat.slug}`}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-white/15 text-white'
                        : 'text-sky-100/75 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-2 truncate">
                    <DynamicIcon name={cat.icon} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-sky-200/60">
                    {cat.active_application_count}
                  </span>
                </NavLink>
              ))}
            </div>
          )}
        </div>

        <SidebarLink to="/favorit" icon={Star} label="Link Favorit" />
        <SidebarLink to="/pengumuman" icon={Megaphone} label="Pengumuman" />
        <SidebarLink to="/panduan" icon={BookOpen} label="Panduan Penggunaan" />
        <SidebarLink to="/tentang" icon={Info} label="Tentang Dermaga Link" />

        {/* Admin Section — Strictly visible only to Admin / Super Admin */}
        {isAdmin && (
          <div className="pt-4 mt-4 border-t border-white/10 space-y-1">
            <p className="px-3.5 pb-1 text-[11px] font-semibold text-sky-300/80">
              Menu Administrator
            </p>
            <SidebarLink to="/admin" icon={LayoutDashboard} label="Dashboard Admin" end />
            <SidebarLink to="/admin/kategori" icon={FolderKanban} label="Manajemen Kategori" />
            <SidebarLink to="/admin/link" icon={Link2} label="Manajemen Link" />
            <SidebarLink to="/admin/pengumuman" icon={Megaphone} label="Kelola Pengumuman" />
            <SidebarLink to="/admin/pengguna" icon={Users} label="Manajemen Pengguna" />
            <SidebarLink to="/admin/pengaturan" icon={Settings} label="Pengaturan Aplikasi" />
            <SidebarLink to="/admin/database" icon={Database} label="Database Supabase" />
            <SidebarLink to="/admin/statistik" icon={BarChart3} label="Laporan Statistik" />
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#EAF3FC] dark:bg-[#051226] text-[#08244E] dark:text-[#EAF2FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen shadow-xl z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full shadow-2xl z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3 z-20 rounded-lg p-1.5 text-white/80 hover:bg-white/15"
              aria-label="Tutup menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 h-16 px-4 sm:px-6 bg-white/95 dark:bg-[#081933]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-0.5 shadow-xs border border-slate-100 dark:border-slate-700 overflow-hidden">
                <img
                  src={BRAND_ASSETS.puskesmasLogo}
                  alt="Logo Puskesmas"
                  className="h-full w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </span>
              <span className="text-sm sm:text-[15px] font-semibold text-[#0B2344] dark:text-white truncate">
                {settings.institution_name}
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* PWA Install Button */}
            <PWAInstallButton compact />

            {/* Dark/Light Mode Switch */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
              className="rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>

            {/* Notifications Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Lihat pengumuman terbaru"
                className="relative rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="h-[18px] w-[18px]" />
                {urgentCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {urgentCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-40">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      Pengumuman Terbaru
                    </span>
                    <Link
                      to="/pengumuman"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-[#0E5CAD] dark:text-sky-400 hover:underline"
                    >
                      Lihat semua
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                    {latestAnnouncements.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500">Belum ada pengumuman terbaru.</p>
                    ) : (
                      latestAnnouncements.slice(0, 4).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(`/pengumuman?id=${item.id}`);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-1">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {formatIndonesianDate(item.published_at)} · {priorityLabel(item.priority)}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Help link */}
            <Link
              to="/panduan"
              aria-label="Panduan penggunaan"
              title="Panduan Penggunaan"
              className="hidden sm:inline-flex rounded-xl p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <HelpCircle className="h-[18px] w-[18px]" />
            </Link>

            {/* Profile / Sign In */}
            <div className="relative pl-1" ref={profileRef}>
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setProfileOpen((v) => !v)}
                    className="flex items-center gap-2 rounded-xl py-1.5 pl-1.5 pr-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0E5CAD] text-white text-xs font-bold uppercase">
                      {user.full_name.slice(0, 2)}
                    </span>
                    <span className="hidden md:inline text-sm font-medium text-slate-800 dark:text-slate-100 max-w-[140px] truncate">
                      {user.full_name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500 hidden md:inline" />
                  </button>
                  {profileOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#0D213F] border border-slate-200 dark:border-slate-700 shadow-xl py-2 z-40">
                      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {user.full_name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {user.email}
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#0E5CAD] dark:text-sky-400">
                          {roleLabel(user.role)} · {user.unit}
                        </p>
                      </div>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <LayoutDashboard className="h-4 w-4 text-[#0E5CAD] dark:text-sky-400" />
                          Dashboard Admin
                        </Link>
                      )}
                      <Link
                        to="/favorit"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Star className="h-4 w-4 text-amber-500" />
                        Link Favorit Saya
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          logout();
                          navigate('/');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <LogOut className="h-4 w-4" />
                        Keluar
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal(needsAdminSetup ? 'setup' : 'login')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E5CAD] hover:bg-[#0B4B8E] text-white text-xs sm:text-sm font-semibold px-3.5 py-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{needsAdminSetup ? 'Setup / Masuk' : 'Masuk'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8">
          {children}
        </main>

        {/* Clean Institutional Footer */}
        <footer className="hidden lg:block border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#081933] px-6 py-4">
          <div className="max-w-[1320px] mx-auto flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white p-0.5 border border-slate-200 dark:border-slate-700 overflow-hidden">
                <img
                  src={BRAND_ASSETS.puskesmasLogo}
                  alt="Logo Puskesmas"
                  className="h-full w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </span>
              <span>
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {settings.institution_name}
                </strong>
                {' · '}
                {settings.institution_address}
              </span>
            </div>
            <div className="whitespace-nowrap">
              {settings.portal_name} · {settings.tagline}
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi utama seluler"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-[#081933]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 shadow-[0_-4px_20px_rgba(6,32,71,0.08)]"
      >
        {[
          { to: '/', label: 'Beranda', icon: Home, end: true },
          { to: '/kategori', label: 'Kategori', icon: LayoutGrid, end: false },
          { to: '/favorit', label: 'Favorit', icon: Star, end: false },
          { to: '/pengumuman', label: 'Pengumuman', icon: Megaphone, end: false },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-[#0D84F6] dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
