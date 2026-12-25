# Dermaga Link

**Portal Digital Terintegrasi — Puskesmas Kepulauan Seribu Selatan**  
Tagline: *"Satu Pintu, Banyak Akses."*

## Fitur Utama

- **Beranda Interaktif**: Hero bahari Kepulauan Seribu, pencarian cepat lintas aplikasi, ringkasan statistik, kartu kategori utama dinamis, akses cepat, pengumuman terbaru, dan link favorit.
- **Kategori & Aplikasi Dinamis**: 5 kategori awal (`ADMEN`, `UKM`, `UKP`, `MUTU`, `DATIN`) sepenuhnya dikelola dari database/backend. Admin dapat menambah, mengubah warna/ikon/urutan, mengaktifkan/menonaktifkan, dan menghapus kategori dengan konfirmasi relasi data.
- **Link Favorit Pribadi**: Tersimpan terpisah untuk setiap akun pengguna yang login.
- **Pengumuman Split-Pane**: Pencarian, filter prioritas (`Tinggi`, `Sedang`, `Rendah`), dan tampilan baca detail.
- **Panduan & Tentang**: Panduan penggunaan 3 langkah, FAQ akordeon, kontak admin, dan profil instansi.
- **Dashboard Admin & RBAC**:
  - Peran `super_admin`, `admin`, dan `pegawai` diverifikasi di backend (role dari frontend tidak pernah dipercaya).
  - CRUD Kategori, Aplikasi/Link (dengan **Live Pratinjau Tampilan**), Pengumuman, Pengaturan Portal, dan Manajemen Pengguna.
  - Laporan Statistik interaktif (tren akses bulanan, distribusi per kategori, aplikasi terpopuler, ekspor CSV).
- **Mode Gelap & Terang (Light / Dark Mode)** serta desain responsif desktop, tablet, dan smartphone.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Server berjalan di `http://localhost:3000` (Express REST API + Vite).

## Menghubungkan ke Supabase PostgreSQL (Opsional / Produksi)

Secara bawaan saat variabel lingkungan Supabase belum diisi, server menggunakan penyimpanan lokal terenkripsi password (`scrypt`) di `data/dermaga-store.json` agar aplikasi langsung dapat diuji.

Untuk menghubungkan ke Supabase:

1. Buat project baru di [Supabase](https://supabase.com).
2. Jalankan SQL berikut secara berurutan di **SQL Editor**:
   - `supabase/schema.sql` (membuat tabel `profiles`, `categories`, `applications`, `favorites`, `announcements`, `access_logs`, `app_settings`, trigger `updated_at`, dan kebijakan **Row Level Security / RLS**).
   - `supabase/seed.sql` (seed idempotent 5 kategori awal, aplikasi contoh, dan pengumuman).
3. Salin `.env.example` menjadi `.env` dan isi:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (khusus backend — jangan pernah ditempatkan di frontend!)
   - `ADMIN_EMAIL` & `ADMIN_PASSCODE` (opsional; bila dikosongkan, sistem menyediakan form klaim Super Admin satu kali saat login pertama).

## Struktur Folder

- `server.ts` — Entry point server Express + Vite middleware
- `server/` — REST API routes, middleware autentikasi/RBAC, validasi Zod, penyimpanan dual-mode (Supabase / JSON)
- `src/` — Aplikasi frontend React + Vite + Tailwind CSS + React Router + Recharts
- `supabase/` — Skema PostgreSQL, kebijakan RLS, dan seed data idempotent
