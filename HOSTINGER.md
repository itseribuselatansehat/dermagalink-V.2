# Panduan Deploy Dermaga Link ke Hostinger (dari GitHub)

Repositori ini sudah disiapkan agar dapat langsung tampil baik di **Hostinger Node.js Web App** (direkomendasikan agar seluruh fitur login, admin, API, dan Supabase berjalan penuh) maupun di **Hostinger Web Hosting / `public_html`**.

## Opsi 1 — Hostinger Node.js Web App (Direkomendasikan)

1. Sinkronkan proyek ini ke GitHub.
2. Di hPanel Hostinger, pilih **Node.js Web App** → hubungkan repositori GitHub.
3. Gunakan pengaturan berikut:
   - **Node.js version**: `22` (disarankan) atau `20.19+`
   - **Build command**: `npm run build`
   - **Start command**: `npm start`
   - **Entry file** (jika diminta): `server.js`
4. Tambahkan **Environment Variables** (jika memakai database Supabase):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SESSION_SECRET` (acak minimal 32 karakter)
5. Klik **Deploy / Restart**. Cek status server di `https://domain-anda.com/api/health`.

## Opsi 2 — Hostinger Web Hosting / Git ke `public_html`

- Folder **`dist/`** dan file **`.htaccess`** sudah ikut tersinkron di GitHub, sehingga saat GitHub ditarik ke `public_html/`, browser akan langsung menampilkan aplikasi hasil build.
- Catatan: untuk fitur dinamis (login, tambah/edit link, pengumuman, dan koneksi database Supabase), tetap gunakan **Opsi 1 (Node.js Web App)** atau VPS Node.js agar server API `/api/*` aktif.
