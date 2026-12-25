import {
  Activity,
  Award,
  Baby,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  CreditCard,
  Database,
  FileText,
  Folder,
  FolderCheck,
  Globe,
  HeartHandshake,
  HeartPulse,
  Landmark,
  Layers,
  Leaf,
  Lock,
  Mail,
  MapPin,
  PackageCheck,
  Pill,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Stethoscope,
  Syringe,
  Users,
  Wallet,
  Waves,
  type LucideIcon,
} from 'lucide-react';

export const ICON_REGISTRY: Record<string, LucideIcon> = {
  Building2,
  HeartHandshake,
  Stethoscope,
  ShieldCheck,
  BarChart3,
  Users,
  ClipboardCheck,
  Wallet,
  ShoppingCart,
  PackageCheck,
  FileText,
  Leaf,
  Syringe,
  Baby,
  Activity,
  HeartPulse,
  CreditCard,
  Globe,
  Award,
  FolderCheck,
  ShieldAlert,
  Waves,
  Database,
  Folder,
  BookOpen,
  Landmark,
  Layers,
  Lock,
  Mail,
  MapPin,
  Pill,
};

export const ICON_OPTIONS = Object.keys(ICON_REGISTRY);

export function DynamicIcon({
  name,
  className = 'h-5 w-5',
  strokeWidth = 1.9,
}: {
  name: string;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = ICON_REGISTRY[name] ?? Folder;
  return <Icon className={className} strokeWidth={strokeWidth} />;
}

export const COLOR_PRESETS = [
  { label: 'Azure Biru', hex: '#0D84F6' },
  { label: 'Zamrud Sehat', hex: '#14A463' },
  { label: 'Oranye Coral', hex: '#F97316' },
  { label: 'Ungu Royal', hex: '#7C3AED' },
  { label: 'Magenta Rose', hex: '#E11D74' },
  { label: 'Teal Bahari', hex: '#0891B2' },
  { label: 'Navy Dalam', hex: '#1E40AF' },
  { label: 'Hijau Daun', hex: '#16A34A' },
  { label: 'Merah Karang', hex: '#DC2626' },
  { label: 'Indigo Malam', hex: '#4F46E5' },
];

export function formatIndonesianDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export function safeExternalHref(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function roleLabel(role: string): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'admin') return 'Admin';
  return 'Pegawai';
}

export function priorityLabel(priority: string): string {
  if (priority === 'tinggi') return 'Penting';
  if (priority === 'sedang') return 'Info';
  return 'Umum';
}

// Derived safe image paths (generated Phase 1 assets + user attachments)
export const BRAND_ASSETS = {
  heroPulauTidung: '/src/assets/images/hero_pulau_tidung_1798209797720.jpg',
  sidebarLighthouse: '/src/assets/images/sidebar_lighthouse_1798209798223.jpg',
  footerBanner: '/src/assets/images/banner_dermaga_footer_1798209798862.jpg',
  logoMark: '/assets/aistudio/Dermaga_Link_Island_Health_Logo_d8cf77f4.png',
  puskesmasLogo: '/assets/aistudio/logo_kesehatan_21921a03.png',
  puskesmasFuturistic: '/assets/aistudio/Gemini_Generated_Image_y5hlyy5hlyy5hlyy_6f336b7b.png',
};
