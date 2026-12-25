export type UserRole = 'super_admin' | 'admin' | 'pegawai';

export type AnnouncementPriority = 'tinggi' | 'sedang' | 'rendah';

export interface ProfileRecord {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  unit: string;
  avatar_url: string | null;
  password_hash?: string | null;
  created_at: string;
}

export type PublicProfile = Omit<ProfileRecord, 'password_hash'>;

export interface CategoryRecord {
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
}

export interface CategoryWithCount extends CategoryRecord {
  application_count: number;
  active_application_count: number;
  subcategory_count?: number;
  access_count: number;
}

export interface SubcategoryRecord {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SubcategoryWithCount extends SubcategoryRecord {
  category_name: string;
  category_slug: string;
  category_color: string;
  application_count: number;
  active_application_count: number;
}

export interface ApplicationRecord {
  id: string;
  category_id: string;
  subcategory_id?: string | null;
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
}

export interface ApplicationWithMeta extends ApplicationRecord {
  subcategory_id: string | null;
  category_name: string;
  category_slug: string;
  category_color: string;
  subcategory_name: string | null;
  subcategory_slug: string | null;
  access_count: number;
}

export interface FavoriteRecord {
  id: string;
  user_id: string;
  application_id: string;
  created_at: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  is_published: boolean;
  published_at: string;
  created_by: string | null;
  created_at: string;
}

export interface AccessLogRecord {
  id: string;
  user_id: string | null;
  application_id: string;
  accessed_at: string;
}

export interface AppSettingsRecord {
  id: number;
  portal_name: string;
  tagline: string;
  institution_name: string;
  institution_address: string;
  contact_email: string;
  contact_phone: string;
  updated_at: string;
}

export interface StoreData {
  profiles: ProfileRecord[];
  categories: CategoryRecord[];
  subcategories?: SubcategoryRecord[];
  applications: ApplicationRecord[];
  favorites: FavoriteRecord[];
  announcements: AnnouncementRecord[];
  access_logs: AccessLogRecord[];
  app_settings: AppSettingsRecord;
  admin_claimed: boolean;
  applied_migrations?: string[];
}
