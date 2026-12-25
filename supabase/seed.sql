-- =============================================================================
-- DERMAGA LINK — Idempotent Seed Data
-- Run safely multiple times without duplicating categories or settings.
-- =============================================================================

insert into public.app_settings (
  id, portal_name, tagline, institution_name, institution_address, contact_email, contact_phone
) values (
  1,
  'Dermaga Link',
  'Satu Pintu, Banyak Akses.',
  'Puskesmas Kepulauan Seribu Selatan',
  'Jl. Raya Pulau Tidung, Kepulauan Seribu Selatan, DKI Jakarta',
  'kepegawaianpkmseribuselatan@gmail.com',
  '(021) 5012-3456'
) on conflict (id) do nothing;

-- 6 Kategori Utama Awal (ADMEN, UKM, UKP, MUTU, DATIN, PEMERINTAH)
insert into public.categories (name, slug, description, icon, color, sort_order, is_active)
values
  ('ADMEN', 'admen', 'Administrasi dan Manajemen — Kepegawaian, Keuangan, Pengadaan, Arsip & Persuratan.', 'Building2', '#0D84F6', 1, true),
  ('UKM', 'ukm', 'Upaya Kesehatan Masyarakat — Gizi, KIA, Imunisasi, Promkes, dan Kesehatan Lingkungan.', 'HeartHandshake', '#14A463', 2, true),
  ('UKP', 'ukp', 'Upaya Kesehatan Perseorangan — Rekam Medis, Layanan Klinis, Farmasi, dan Laboratorium.', 'Stethoscope', '#F97316', 3, true),
  ('MUTU', 'mutu', 'Manajemen Mutu — Akreditasi Puskesmas, Indikator Mutu, Keselamatan Pasien, dan Audit.', 'ShieldCheck', '#7C3AED', 4, true),
  ('DATIN', 'datin', 'Data dan Informasi — Pelaporan Terpadu, Dashboard Kinerja, Integrasi SatuSehat & Statistik.', 'BarChart3', '#E11D74', 5, true),
  ('PEMERINTAH', 'pemerintah', 'Layanan & aplikasi resmi Pemerintah Pusat, Kementerian, dan Pemerintah Provinsi DKI Jakarta.', 'Landmark', '#0891B2', 6, true)
on conflict (slug) do nothing;

-- Sub Kategori / Unit Awal (contoh: ADMEN -> Kepegawaian, Keuangan, Pengadaan)
with cat as (select id, slug from public.categories)
insert into public.subcategories (category_id, name, slug, description, sort_order, is_active)
select c.id, v.name, v.sub_slug, v.description, v.sort_order, true
from (
  values
    ('admen', 'Kepegawaian', 'kepegawaian', 'Pengelolaan SDM, SDMK, penilaian kinerja, dan data pegawai.', 1),
    ('admen', 'Keuangan', 'keuangan', 'Perencanaan anggaran, RBA, SPJ, dan penatausahaan keuangan.', 2),
    ('admen', 'Pengadaan', 'pengadaan', 'Rencana umum pengadaan, e-Katalog, dan belanja operasional.', 3),
    ('admen', 'Arsip & Persuratan', 'arsip-persuratan', 'Tata naskah dinas, surat masuk/keluar, dan arsip digital.', 4),
    ('ukm', 'Gizi & KIA', 'gizi-kia', 'Pemantauan gizi balita, ibu hamil, dan kesehatan ibu & anak.', 1),
    ('ukm', 'Imunisasi & Surveilans', 'imunisasi-surveilans', 'Pencatatan imunisasi rutin, PTM, dan pengendalian penyakit menular.', 2),
    ('ukp', 'Rekam Medis & Klinis', 'rekam-medis-klinis', 'Layanan rawat jalan, IGD, farmasi, laboratorium, dan integrasi RME.', 1),
    ('ukp', 'Penjaminan & BPJS', 'penjaminan-bpjs', 'Layanan pendaftaran, rujukan, dan klaim peserta JKN/BPJS.', 2),
    ('mutu', 'Akreditasi & Indikator Mutu', 'akreditasi-mutu', 'Indikator Nasional Mutu (INM), DFO, dan bukti dukung akreditasi.', 1),
    ('mutu', 'Keselamatan Pasien & Audit', 'keselamatan-pasien-audit', 'Pelaporan insiden keselamatan pasien (IKP) dan manajemen risiko.', 2),
    ('datin', 'Dashboard & Pelaporan', 'dashboard-pelaporan', 'Dashboard kinerja eksekutif dan pelaporan terpadu Puskesmas.', 1),
    ('datin', 'Integrasi Satu Data', 'integrasi-satu-data', 'Repositori statistik kesehatan dan pertukaran data terbuka.', 2),
    ('pemerintah', 'Kementerian & Lembaga Pusat', 'kementerian-pusat', 'Portal resmi kementerian dan layanan kepegawaian/pengaduan nasional.', 1),
    ('pemerintah', 'Pemerintah Provinsi DKI Jakarta', 'pemprov-dki', 'Layanan publik, regulasi daerah, dan informasi Pemprov DKI Jakarta.', 2)
) as v(cat_slug, name, sub_slug, description, sort_order)
join cat c on c.slug = v.cat_slug
on conflict (category_id, slug) do nothing;

-- Sample Applications (idempotent check by name + category_id)
with cat as (select id, slug from public.categories),
sub as (select id, category_id, slug from public.subcategories)
insert into public.applications (category_id, subcategory_id, name, description, url, icon, is_active, sort_order)
select c.id, s.id, v.name, v.description, v.url, v.icon, true, v.sort_order
from (
  values
    ('admen', 'kepegawaian', 'SiSDMK Kemenkes', 'Sistem Informasi Sumber Daya Manusia Kesehatan untuk pemutakhiran data pegawai.', 'https://sisdmk.kemkes.go.id', 'Users', 1),
    ('admen', 'kepegawaian', 'e-Kinerja BKN', 'Pengelolaan dan penilaian kinerja pegawai ASN secara digital dan terintegrasi.', 'https://kinerja.bkn.go.id', 'ClipboardCheck', 2),
    ('admen', 'keuangan', 'SIPD Kemendagri', 'Sistem Informasi Pemerintahan Daerah untuk perencanaan, RBA, dan penatausahaan keuangan.', 'https://sipd.kemendagri.go.id', 'Wallet', 3),
    ('admen', 'pengadaan', 'SiRUP LKPP', 'Sistem Informasi Rencana Umum Pengadaan barang dan jasa pemerintah.', 'https://sirup.lkpp.go.id', 'ShoppingCart', 4),
    ('admen', 'pengadaan', 'e-Purchasing', 'Katalog elektronik pengadaan kebutuhan operasional dan alat kesehatan Puskesmas.', 'https://e-katalog.lkpp.go.id', 'PackageCheck', 5),
    ('admen', 'keuangan', 'SiTuntas', 'Sistem pengelolaan dokumen SPJ, verifikasi keuangan, dan arsip administrasi.', 'https://situntas.kemkes.go.id', 'FileText', 6),
    ('ukm', 'gizi-kia', 'Dermaga Gizi', 'Pemantauan status gizi balita, ibu hamil, dan intervensi stunting wilayah kepulauan.', 'https://sigiziterpadu.kemkes.go.id', 'Leaf', 1),
    ('ukm', 'imunisasi-surveilans', 'ASIK Imunisasi', 'Aplikasi Sehat Indonesiaku untuk pencatatan imunisasi dan skrining PTM.', 'https://sehatindonesiaku.kemkes.go.id', 'Syringe', 2),
    ('ukm', 'gizi-kia', 'SIMILA', 'Sistem informasi kesehatan ibu, bayi, dan pemantauan KIA lintas pulau.', 'https://kesga.kemkes.go.id', 'Baby', 3),
    ('ukm', 'imunisasi-surveilans', 'SISMAL Malaria', 'Pelaporan surveilans kasus malaria dan pengendalian vektor wilayah pesisir.', 'https://sismal.kemkes.go.id', 'Activity', 4),
    ('ukp', 'rekam-medis-klinis', 'e-Puskesmas', 'Rekam medis elektronik (RME) pelayanan rawat jalan, IGD, farmasi, dan laboratorium.', 'https://epuskesmas.id', 'HeartPulse', 1),
    ('ukp', 'penjaminan-bpjs', 'PCare BPJS', 'Primary Care BPJS Kesehatan untuk pendaftaran, rujukan, dan klaim peserta JKN.', 'https://pcarejkn.bpjs-kesehatan.go.id', 'CreditCard', 2),
    ('ukp', 'rekam-medis-klinis', 'SATUSEHAT Platform', 'Integrasi data rekam medis elektronik dan resume kesehatan nasional.', 'https://satusehat.kemkes.go.id', 'Globe', 3),
    ('mutu', 'akreditasi-mutu', 'INM Kemenkes', 'Pelaporan Indikator Nasional Mutu dan survei kepuasan masyarakat Puskesmas.', 'https://mutufasyankes.kemkes.go.id', 'Award', 1),
    ('mutu', 'akreditasi-mutu', 'SIAK Akreditasi', 'Pengelolaan dokumen epik, instrumen akreditasi, dan tindak lanjut audit internal.', 'https://dfo.kemkes.go.id', 'FolderCheck', 2),
    ('mutu', 'keselamatan-pasien-audit', 'Insiden Keselamatan', 'Pelaporan insiden keselamatan pasien (IKP) dan manajemen risiko fasilitas.', 'https://mutufasyankes.kemkes.go.id/simar', 'ShieldAlert', 3),
    ('datin', 'dashboard-pelaporan', 'Ombak Digital Selautan', 'Dashboard eksekutif capaian indikator dan statistik layanan Puskesmas Kepulauan Seribu Selatan.', 'https://data.jakarta.go.id', 'Waves', 1),
    ('datin', 'integrasi-satu-data', 'Satu Data Kesehatan', 'Portal referensi terbuka dan repositori statistik kesehatan DKI Jakarta.', 'https://satudata.kemkes.go.id', 'Database', 2),
    ('pemerintah', 'pemprov-dki', 'Portal Pemprov DKI', 'Portal resmi layanan publik, informasi kebijakan, dan berita Pemerintah Provinsi DKI Jakarta.', 'https://jakarta.go.id', 'Landmark', 1),
    ('pemerintah', 'kementerian-pusat', 'Kementerian Kesehatan RI', 'Portal resmi informasi kesehatan nasional, regulasi Permenkes, dan layanan Kemenkes.', 'https://kemkes.go.id', 'Globe', 2),
    ('pemerintah', 'kementerian-pusat', 'MyASN BKN', 'Layanan kepegawaian mandiri Aparatur Sipil Negara dari Badan Kepegawaian Negara.', 'https://myasn.bkn.go.id', 'Users', 3),
    ('pemerintah', 'pemprov-dki', 'JDIH DKI Jakarta', 'Jaringan Dokumentasi dan Informasi Hukum — Pergub, Kepgub, dan regulasi daerah.', 'https://jdih.jakarta.go.id', 'BookOpen', 4),
    ('pemerintah', 'kementerian-pusat', 'SP4N-LAPOR!', 'Layanan aspirasi dan pengaduan online rakyat terintegrasi secara nasional.', 'https://lapor.go.id', 'ShieldCheck', 5)
) as v(slug, sub_slug, name, description, url, icon, sort_order)
join cat c on c.slug = v.slug
left join sub s on s.category_id = c.id and s.slug = v.sub_slug
where not exists (
  select 1 from public.applications a
  where a.category_id = c.id and a.name = v.name
);

-- Initial Announcements
insert into public.announcements (title, content, priority, is_published, published_at)
select v.title, v.content, v.priority, true, v.published_at::timestamptz
from (
  values
    (
      'Pemutakhiran Data Pegawai Tahun 2026',
      'Dalam rangka validasi data kepegawaian dan persiapan akreditasi Puskesmas Kepulauan Seribu Selatan, seluruh pegawai dimohon segera memperbarui data pada aplikasi SiSDMK dan e-Kinerja paling lambat akhir bulan ini.',
      'tinggi',
      '2026-12-16T08:00:00Z'
    ),
    (
      'Evaluasi Struktur Organisasi dan Tata Kerja (SOTK)',
      'Telah dibuka forum evaluasi dan penyelarasan SOTK layanan klaster Puskesmas bersama tim ADMEN, UKM, UKP, dan Mutu. Silakan pelajari dokumen panduan pada kategori ADMEN sebelum rapat koordinasi.',
      'sedang',
      '2026-12-14T09:00:00Z'
    ),
    (
      'Persiapan Re-Akreditasi Tahun 2027',
      'Seluruh penanggung jawab pokja diharapkan mulai melengkapi bukti dukung dokumen akreditasi dan mengunggah indikator mutu secara rutin melalui menu kategori MUTU setiap triwulan.',
      'tinggi',
      '2026-12-10T07:30:00Z'
    ),
    (
      'Sosialisasi Penggunaan Portal Dermaga Link',
      'Seluruh aplikasi internal dan tautan layanan resmi kini dipusatkan di Dermaga Link. Pegawai dapat login untuk menyimpan Link Favorit pribadi dan memantau pengumuman terbaru dari instansi.',
      'rendah',
      '2026-12-05T10:00:00Z'
    )
) as v(title, content, priority, published_at)
where not exists (
  select 1 from public.announcements an where an.title = v.title
);
