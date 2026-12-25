-- =============================================================================
-- DERMAGA LINK — Puskesmas Kepulauan Seribu Selatan
-- Supabase PostgreSQL Schema & Row Level Security (RLS) Policies
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Utility trigger for updated_at timestamps
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles (linked to auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'pegawai' check (role in ('super_admin', 'admin', 'pegawai')),
  unit text not null default 'Umum',
  avatar_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_email on public.profiles(email);

-- Helper function to inspect caller role without RLS recursion
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- -----------------------------------------------------------------------------
-- 2. categories
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  icon text not null default 'Folder',
  color text not null default '#0E5CAD',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_categories_slug on public.categories(slug);
create index if not exists idx_categories_active_sort on public.categories(is_active, sort_order);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 2b. subcategories (units inside a category, e.g. ADMEN -> Kepegawaian)
-- -----------------------------------------------------------------------------
create table if not exists public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  slug text not null,
  description text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, slug)
);

create index if not exists idx_subcategories_category on public.subcategories(category_id);
create index if not exists idx_subcategories_active_sort on public.subcategories(is_active, sort_order);

drop trigger if exists trg_subcategories_updated_at on public.subcategories;
create trigger trg_subcategories_updated_at
  before update on public.subcategories
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. applications
-- -----------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  subcategory_id uuid references public.subcategories(id) on delete set null,
  name text not null,
  description text not null default '',
  url text not null check (url ~* '^https?://'),
  icon text not null default 'Globe',
  image_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_applications_category on public.applications(category_id);
create index if not exists idx_applications_subcategory on public.applications(subcategory_id);
create index if not exists idx_applications_active_sort on public.applications(is_active, sort_order);

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at
  before update on public.applications
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 4. favorites (per-user personal bookmarks)
-- -----------------------------------------------------------------------------
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid not null references public.applications(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, application_id)
);

create index if not exists idx_favorites_user on public.favorites(user_id);
create index if not exists idx_favorites_application on public.favorites(application_id);

-- -----------------------------------------------------------------------------
-- 5. announcements
-- -----------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  priority text not null default 'sedang' check (priority in ('tinggi', 'sedang', 'rendah')),
  is_published boolean not null default true,
  published_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_announcements_published on public.announcements(is_published, published_at desc);

-- -----------------------------------------------------------------------------
-- 6. access_logs
-- -----------------------------------------------------------------------------
create table if not exists public.access_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  application_id uuid not null references public.applications(id) on delete cascade,
  accessed_at timestamptz not null default now()
);

create index if not exists idx_access_logs_app on public.access_logs(application_id);
create index if not exists idx_access_logs_date on public.access_logs(accessed_at desc);

-- -----------------------------------------------------------------------------
-- 7. app_settings (dynamic portal branding/contact config)
-- -----------------------------------------------------------------------------
create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  portal_name text not null default 'Dermaga Link',
  tagline text not null default 'Satu Pintu, Banyak Akses.',
  institution_name text not null default 'Puskesmas Kepulauan Seribu Selatan',
  institution_address text not null default 'Jl. Raya Pulau Tidung, Kepulauan Seribu Selatan, DKI Jakarta',
  contact_email text not null default 'kepegawaianpkmseribuselatan@gmail.com',
  contact_phone text not null default '(021) 5012-3456',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_app_settings_updated_at on public.app_settings;
create trigger trg_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.applications enable row level security;
alter table public.favorites enable row level security;
alter table public.announcements enable row level security;
alter table public.access_logs enable row level security;
alter table public.app_settings enable row level security;

-- profiles
create policy "Users can view own profile or admins view all"
  on public.profiles for select
  using (auth.uid() = id or public.current_user_role() in ('super_admin', 'admin'));

create policy "Users can update own basic profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

create policy "Super admin can manage all profiles"
  on public.profiles for all
  using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

-- categories
create policy "Anyone can read active categories"
  on public.categories for select
  using (is_active = true or public.current_user_role() in ('super_admin', 'admin'));

create policy "Admins manage categories"
  on public.categories for all
  using (public.current_user_role() in ('super_admin', 'admin'))
  with check (public.current_user_role() in ('super_admin', 'admin'));

-- subcategories
create policy "Anyone can read active subcategories"
  on public.subcategories for select
  using (is_active = true or public.current_user_role() in ('super_admin', 'admin'));

create policy "Admins manage subcategories"
  on public.subcategories for all
  using (public.current_user_role() in ('super_admin', 'admin'))
  with check (public.current_user_role() in ('super_admin', 'admin'));

-- applications
create policy "Anyone can read active applications"
  on public.applications for select
  using (is_active = true or public.current_user_role() in ('super_admin', 'admin'));

create policy "Admins manage applications"
  on public.applications for all
  using (public.current_user_role() in ('super_admin', 'admin'))
  with check (public.current_user_role() in ('super_admin', 'admin'));

-- favorites (strictly isolated per user)
create policy "Users manage own favorites"
  on public.favorites for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- announcements
create policy "Anyone reads published announcements"
  on public.announcements for select
  using (is_published = true or public.current_user_role() in ('super_admin', 'admin'));

create policy "Admins manage announcements"
  on public.announcements for all
  using (public.current_user_role() in ('super_admin', 'admin'))
  with check (public.current_user_role() in ('super_admin', 'admin'));

-- access_logs
create policy "Authenticated users or admins insert access logs"
  on public.access_logs for insert
  with check (user_id is null or user_id = auth.uid());

create policy "Admins view access logs"
  on public.access_logs for select
  using (public.current_user_role() in ('super_admin', 'admin'));

-- app_settings
create policy "Anyone reads portal settings"
  on public.app_settings for select
  using (true);

create policy "Admins insert portal settings"
  on public.app_settings for insert
  with check (public.current_user_role() in ('super_admin', 'admin'));

create policy "Admins update portal settings"
  on public.app_settings for update
  using (public.current_user_role() in ('super_admin', 'admin'))
  with check (public.current_user_role() in ('super_admin', 'admin'));
