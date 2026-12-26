export type UserRole = 'super_admin' | 'admin' | 'pegawai';

export type AnnouncementPriority = 'tinggi' | 'sedang' | 'rendah';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  unit: string;
  avatar_url: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  application_count: number;
  active_application_count: number;
  subcategory_count?: number;
  access_count: number;
}

export interface Subcategory {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category_name?: string;
  category_slug?: string;
  category_color?: string;
  application_count: number;
  active_application_count: number;
}

export interface ApplicationItem {
  id: string;
  category_id: string;
  subcategory_id: string | null;
  name: string;
  description: string;
  url: string;
  icon: string;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  category_name: string;
  category_slug: string;
  category_color: string;
  subcategory_name: string | null;
  subcategory_slug: string | null;
  access_count: number;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  is_published: boolean;
  published_at: string;
  created_by: string | null;
  created_at: string;
}

export interface AppSettings {
  id: number;
  portal_name: string;
  tagline: string;
  institution_name: string;
  institution_address: string;
  contact_email: string;
  contact_phone: string;
  updated_at: string;
}

export interface PortalSummary {
  stats: {
    totalCategories: number;
    totalApplications: number;
    totalAccess: number;
    monthlyAccess: number;
    favoriteCount: number;
  };
  categories: Category[];
  newestApps: ApplicationItem[];
  popularApps: ApplicationItem[];
  latestAnnouncements: Announcement[];
  favoriteIds: string[];
}

export interface AdminStats {
  totals: {
    totalCategories: number;
    activeCategories: number;
    totalApplications: number;
    activeLinks: number;
    inactiveLinks: number;
    totalUsers: number;
    totalAnnouncements: number;
    totalAccess: number;
  };
  topApps: ApplicationItem[];
  monthlyTrend: Array<{ month: string; key: string; accesses: number }>;
  byCategory: Array<{ id: string; name: string; color: string; applications: number; accesses: number }>;
  recentApps: ApplicationItem[];
}

export interface DatabaseTableStatus {
  name: string;
  label: string;
  count: number | null;
  exists: boolean;
  error?: string;
}

export interface DatabaseStatus {
  mode: 'supabase' | 'local';
  supabaseConfigured: boolean;
  projectHost: string | null;
  envFlags: {
    hasUrl: boolean;
    hasAnonKey: boolean;
    hasServiceRoleKey: boolean;
    urlValid?: boolean;
  };
  matchedEnvKeys?: {
    url: string | null;
    anonKey: string | null;
    serviceRoleKey: string | null;
  };
  detectedEnvNames?: string[];
  connected: boolean;
  latencyMs: number | null;
  checkedAt: string;
  localStorePath: string;
  localStoreExists: boolean;
  localStoreSizeBytes: number;
  appliedMigrations: string[];
  tables: DatabaseTableStatus[];
  schemaReady: boolean;
  message: string;
}

export interface DatabaseSyncResult {
  ok: boolean;
  synced: {
    settings: boolean;
    categories: number;
    subcategories: number;
    applications: number;
    announcements: number;
  };
  message: string;
}

