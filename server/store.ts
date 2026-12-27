import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AccessLogRecord,
  AnnouncementPriority,
  AnnouncementRecord,
  AppSettingsRecord,
  ApplicationRecord,
  ApplicationWithMeta,
  CategoryRecord,
  CategoryWithCount,
  ProfileRecord,
  PublicProfile,
  StoreData,
  SubcategoryRecord,
  SubcategoryWithCount,
  UserRole,
} from './types.ts';
import { sanitizeProfile, slugify } from './security.ts';

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim();
}

const STORE_DIR = path.dirname(fileURLToPath(import.meta.url));
// Ensure .env placed beside server.js (Hostinger Passenger/Node) or parent/cwd dirs is loaded even when cwd differs.
const ENV_CANDIDATES = Array.from(
  new Set([
    path.resolve(process.cwd(), '.env'),
    path.resolve(STORE_DIR, '.env'),
    path.resolve(STORE_DIR, '..', '.env'),
    path.resolve(process.cwd(), '..', '.env'),
    path.resolve(STORE_DIR, '..', '..', '.env'),
  ]),
);
for (const envPath of ENV_CANDIDATES) {
  if (!fs.existsSync(envPath)) continue;
  try {
    const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    for (const [rawKey, rawVal] of Object.entries(parsed)) {
      const key = rawKey.replace(/^\uFEFF/, '').trim();
      if (!key) continue;
      if (!cleanEnvValue(process.env[key]) && cleanEnvValue(rawVal)) {
        process.env[key] = cleanEnvValue(rawVal);
      }
    }
  } catch {
    dotenv.config({ path: envPath, override: false });
  }
}

const DATA_DIR = fs.existsSync(path.resolve(process.cwd(), 'data'))
  ? path.resolve(process.cwd(), 'data')
  : path.resolve(STORE_DIR, 'data');
const STORE_FILE = path.join(DATA_DIR, 'dermaga-store.json');

function readFirstEnv(keys: string[]): { value: string; matchedKey: string | null } {
  for (const k of keys) {
    const val = cleanEnvValue(process.env[k]);
    if (val) return { value: val, matchedKey: k };
  }
  // Fallback: match case-insensitively or with accidental whitespace around key name
  const normalizedTargets = new Set(keys.map((k) => k.toUpperCase()));
  for (const [envKey, envVal] of Object.entries(process.env)) {
    const cleanedKey = envKey.replace(/^\uFEFF/, '').trim().toUpperCase();
    if (normalizedTargets.has(cleanedKey)) {
      const val = cleanEnvValue(envVal);
      if (val) return { value: val, matchedKey: envKey.trim() };
    }
  }
  return { value: '', matchedKey: null };
}

const URL_ENV_ALIASES = [
  'SUPABASE_URL',
  'VITE_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'PUBLIC_SUPABASE_URL',
];
const ANON_ENV_ALIASES = [
  'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_PUBLISHABLE_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_KEY',
];
const SERVICE_ENV_ALIASES = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SERVICE_KEY',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE',
  'SERVICE_ROLE_KEY',
];

const urlResolved = readFirstEnv(URL_ENV_ALIASES);
const anonResolved = readFirstEnv(ANON_ENV_ALIASES);
const serviceResolved = readFirstEnv(SERVICE_ENV_ALIASES);

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

const SUPABASE_URL = normalizeSupabaseUrl(urlResolved.value).replace(/\s+/g, '');
const SUPABASE_ANON_KEY = anonResolved.value.replace(/\s+/g, '');
const SUPABASE_SERVICE_ROLE_KEY = serviceResolved.value.replace(/\s+/g, '');

function isValidHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

const SUPABASE_URL_VALID = isValidHttpUrl(SUPABASE_URL);
export const isSupabaseConfigured = Boolean(SUPABASE_URL_VALID && SUPABASE_SERVICE_ROLE_KEY);

class NoopWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 3;
  constructor() {
    // Realtime is not used by the Express REST/Auth backend; prevents crash on Node.js 20.
  }
  send() {}
  close() {}
  addEventListener() {}
  removeEventListener() {}
}

function createSupabaseServerClient(url: string, key: string): SupabaseClient {
  const hasNativeWs = typeof globalThis.WebSocket === 'function';
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(hasNativeWs
      ? {}
      : { realtime: { transport: NoopWebSocket as unknown as typeof WebSocket } }),
  });
}

let supabaseAdmin: SupabaseClient | null = null;
let supabaseInitError: string | null = null;
if (isSupabaseConfigured) {
  try {
    supabaseAdmin = createSupabaseServerClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  } catch (err) {
    supabaseInitError = err instanceof Error ? err.message : String(err);
    console.error('Gagal menginisialisasi klien Supabase:', supabaseInitError);
    supabaseAdmin = null;
  }
}

function getDetectedSupabaseEnvNames(): string[] {
  return Object.keys(process.env)
    .filter((k) => /SUPA|SERVICE_ROLE|ANON_KEY|PUBLISHABLE/i.test(k) && Boolean(cleanEnvValue(process.env[k])))
    .sort();
}

function detectKeyFormat(key: string): 'sb_secret' | 'sb_publishable' | 'jwt' | 'other' | 'missing' {
  if (!key) return 'missing';
  if (key.startsWith('sb_secret_')) return 'sb_secret';
  if (key.startsWith('sb_publishable_')) return 'sb_publishable';
  if (key.startsWith('eyJ')) return 'jwt';
  return 'other';
}

function detectJwtRoleClaim(key: string): string | null {
  if (!key.startsWith('eyJ')) return null;
  try {
    const parts = key.split('.');
    if (parts.length < 2) return null;
    const decoded = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as { role?: unknown };
    return typeof parsed.role === 'string' ? parsed.role : null;
  } catch {
    return null;
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function buildInitialSeed(): StoreData {
  const now = new Date();
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  const catAdmenId = '11111111-1111-4111-8111-111111111101';
  const catUkmId = '11111111-1111-4111-8111-111111111102';
  const catUkpId = '11111111-1111-4111-8111-111111111103';
  const catMutuId = '11111111-1111-4111-8111-111111111104';
  const catDatinId = '11111111-1111-4111-8111-111111111105';
  const catPemerintahId = '11111111-1111-4111-8111-111111111106';

  const categories: CategoryRecord[] = [
    {
      id: catAdmenId,
      name: 'ADMEN',
      slug: 'admen',
      description: 'Administrasi dan Manajemen — Kepegawaian, Keuangan, Pengadaan, Arsip & Persuratan.',
      icon: 'Building2',
      color: '#0D84F6',
      sort_order: 1,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5),
    },
    {
      id: catUkmId,
      name: 'UKM',
      slug: 'ukm',
      description: 'Upaya Kesehatan Masyarakat — Gizi, KIA, Imunisasi, Promkes, dan Kesehatan Lingkungan.',
      icon: 'HeartHandshake',
      color: '#14A463',
      sort_order: 2,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5),
    },
    {
      id: catUkpId,
      name: 'UKP',
      slug: 'ukp',
      description: 'Upaya Kesehatan Perseorangan — Rekam Medis, Layanan Klinis, Farmasi, dan Laboratorium.',
      icon: 'Stethoscope',
      color: '#F97316',
      sort_order: 3,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5),
    },
    {
      id: catMutuId,
      name: 'MUTU',
      slug: 'mutu',
      description: 'Manajemen Mutu — Akreditasi Puskesmas, Indikator Mutu, Keselamatan Pasien, dan Audit.',
      icon: 'ShieldCheck',
      color: '#7C3AED',
      sort_order: 4,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5),
    },
    {
      id: catDatinId,
      name: 'DATIN',
      slug: 'datin',
      description: 'Data dan Informasi — Pelaporan Terpadu, Dashboard Kinerja, Integrasi SatuSehat & Statistik.',
      icon: 'BarChart3',
      color: '#E11D74',
      sort_order: 5,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5),
    },
    {
      id: catPemerintahId,
      name: 'PEMERINTAH',
      slug: 'pemerintah',
      description: 'Layanan & aplikasi resmi Pemerintah Pusat, Kementerian, dan Pemerintah Provinsi DKI Jakarta.',
      icon: 'Landmark',
      color: '#0891B2',
      sort_order: 6,
      is_active: true,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
  ];

  const applications: ApplicationRecord[] = [
    {
      id: '22222222-2222-4222-8222-222222222201',
      category_id: catAdmenId,
      name: 'SiSDMK Kemenkes',
      description: 'Sistem Informasi Sumber Daya Manusia Kesehatan untuk pemutakhiran data pegawai.',
      url: 'https://sisdmk.kemkes.go.id',
      icon: 'Users',
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(90),
      updated_at: daysAgo(2),
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      category_id: catAdmenId,
      name: 'e-Kinerja BKN',
      description: 'Pengelolaan dan penilaian kinerja pegawai ASN secara digital dan terintegrasi.',
      url: 'https://kinerja.bkn.go.id',
      icon: 'ClipboardCheck',
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(88),
      updated_at: daysAgo(3),
    },
    {
      id: '22222222-2222-4222-8222-222222222203',
      category_id: catAdmenId,
      name: 'SIPD Kemendagri',
      description: 'Sistem Informasi Pemerintahan Daerah untuk perencanaan, RBA, dan penatausahaan keuangan.',
      url: 'https://sipd.kemendagri.go.id',
      icon: 'Wallet',
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(85),
      updated_at: daysAgo(6),
    },
    {
      id: '22222222-2222-4222-8222-222222222204',
      category_id: catAdmenId,
      name: 'SiRUP LKPP',
      description: 'Sistem Informasi Rencana Umum Pengadaan barang dan jasa pemerintah.',
      url: 'https://sirup.lkpp.go.id',
      icon: 'ShoppingCart',
      image_url: null,
      is_active: true,
      sort_order: 4,
      created_by: null,
      created_at: daysAgo(82),
      updated_at: daysAgo(8),
    },
    {
      id: '22222222-2222-4222-8222-222222222205',
      category_id: catAdmenId,
      name: 'e-Purchasing',
      description: 'Katalog elektronik pengadaan kebutuhan operasional dan alat kesehatan Puskesmas.',
      url: 'https://e-katalog.lkpp.go.id',
      icon: 'PackageCheck',
      image_url: null,
      is_active: true,
      sort_order: 5,
      created_by: null,
      created_at: daysAgo(70),
      updated_at: daysAgo(10),
    },
    {
      id: '22222222-2222-4222-8222-222222222206',
      category_id: catAdmenId,
      name: 'SiTuntas',
      description: 'Sistem pengelolaan dokumen SPJ, verifikasi keuangan, dan arsip administrasi.',
      url: 'https://situntas.kemkes.go.id',
      icon: 'FileText',
      image_url: null,
      is_active: true,
      sort_order: 6,
      created_by: null,
      created_at: daysAgo(14),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222207',
      category_id: catUkmId,
      name: 'Dermaga Gizi',
      description: 'Pemantauan status gizi balita, ibu hamil, dan intervensi stunting wilayah kepulauan.',
      url: 'https://sigiziterpadu.kemkes.go.id',
      icon: 'Leaf',
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(60),
      updated_at: daysAgo(4),
    },
    {
      id: '22222222-2222-4222-8222-222222222208',
      category_id: catUkmId,
      name: 'ASIK Imunisasi',
      description: 'Aplikasi Sehat Indonesiaku untuk pencatatan imunisasi rutin dan skrining PTM.',
      url: 'https://sehatindonesiaku.kemkes.go.id',
      icon: 'Syringe',
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(55),
      updated_at: daysAgo(7),
    },
    {
      id: '22222222-2222-4222-8222-222222222209',
      category_id: catUkmId,
      name: 'SIMILA',
      description: 'Sistem informasi kesehatan ibu, bayi, dan pemantauan KIA lintas pulau.',
      url: 'https://kesga.kemkes.go.id',
      icon: 'Baby',
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(8),
      updated_at: daysAgo(2),
    },
    {
      id: '22222222-2222-4222-8222-222222222210',
      category_id: catUkmId,
      name: 'SISMAL Malaria',
      description: 'Pelaporan surveilans kasus malaria dan pengendalian vektor wilayah pesisir.',
      url: 'https://sismal.kemkes.go.id',
      icon: 'Activity',
      image_url: null,
      is_active: true,
      sort_order: 4,
      created_by: null,
      created_at: daysAgo(48),
      updated_at: daysAgo(12),
    },
    {
      id: '22222222-2222-4222-8222-222222222211',
      category_id: catUkpId,
      name: 'e-Puskesmas',
      description: 'Rekam medis elektronik (RME) pelayanan rawat jalan, IGD, farmasi, dan laboratorium.',
      url: 'https://epuskesmas.id',
      icon: 'HeartPulse',
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(95),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222212',
      category_id: catUkpId,
      name: 'PCare BPJS',
      description: 'Primary Care BPJS Kesehatan untuk pendaftaran, rujukan, dan klaim peserta JKN.',
      url: 'https://pcarejkn.bpjs-kesehatan.go.id',
      icon: 'CreditCard',
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(92),
      updated_at: daysAgo(2),
    },
    {
      id: '22222222-2222-4222-8222-222222222213',
      category_id: catUkpId,
      name: 'SATUSEHAT Platform',
      description: 'Integrasi data rekam medis elektronik dan resume kesehatan nasional.',
      url: 'https://satusehat.kemkes.go.id',
      icon: 'Globe',
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(5),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222214',
      category_id: catMutuId,
      name: 'INM Kemenkes',
      description: 'Pelaporan Indikator Nasional Mutu dan survei kepuasan masyarakat Puskesmas.',
      url: 'https://mutufasyankes.kemkes.go.id',
      icon: 'Award',
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(62),
      updated_at: daysAgo(4),
    },
    {
      id: '22222222-2222-4222-8222-222222222215',
      category_id: catMutuId,
      name: 'DFO & Akreditasi',
      description: 'Pengelolaan dokumen registrasi fasilitas kesehatan dan tindak lanjut audit akreditasi.',
      url: 'https://dfo.kemkes.go.id',
      icon: 'FolderCheck',
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(44),
      updated_at: daysAgo(6),
    },
    {
      id: '22222222-2222-4222-8222-222222222216',
      category_id: catMutuId,
      name: 'Pelaporan IKP',
      description: 'Pelaporan insiden keselamatan pasien dan manajemen risiko fasilitas kesehatan.',
      url: 'https://mutufasyankes.kemkes.go.id/simar',
      icon: 'ShieldAlert',
      image_url: null,
      is_active: false,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(30),
      updated_at: daysAgo(10),
    },
    {
      id: '22222222-2222-4222-8222-222222222217',
      category_id: catDatinId,
      name: 'Ombak Digital Selautan',
      description: 'Dashboard eksekutif capaian indikator dan statistik layanan Puskesmas Kepulauan Seribu Selatan.',
      url: 'https://data.jakarta.go.id',
      icon: 'Waves',
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(3),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222218',
      category_id: catDatinId,
      name: 'Satu Data Kesehatan',
      description: 'Portal referensi terbuka dan repositori statistik kesehatan DKI Jakarta.',
      url: 'https://satudata.kemkes.go.id',
      icon: 'Database',
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(2),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222219',
      category_id: catPemerintahId,
      name: 'Portal Pemprov DKI',
      description: 'Portal resmi layanan publik, informasi kebijakan, dan berita Pemerintah Provinsi DKI Jakarta.',
      url: 'https://jakarta.go.id',
      icon: 'Landmark',
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222220',
      category_id: catPemerintahId,
      name: 'Kementerian Kesehatan RI',
      description: 'Portal resmi informasi kesehatan nasional, regulasi Permenkes, dan layanan Kemenkes.',
      url: 'https://kemkes.go.id',
      icon: 'Globe',
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222221',
      category_id: catPemerintahId,
      name: 'MyASN BKN',
      description: 'Layanan kepegawaian mandiri Aparatur Sipil Negara dari Badan Kepegawaian Negara.',
      url: 'https://myasn.bkn.go.id',
      icon: 'Users',
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      category_id: catPemerintahId,
      name: 'JDIH DKI Jakarta',
      description: 'Jaringan Dokumentasi dan Informasi Hukum — Pergub, Kepgub, dan regulasi daerah.',
      url: 'https://jdih.jakarta.go.id',
      icon: 'BookOpen',
      image_url: null,
      is_active: true,
      sort_order: 4,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222223',
      category_id: catPemerintahId,
      name: 'SP4N-LAPOR!',
      description: 'Layanan aspirasi dan pengaduan online rakyat terintegrasi secara nasional.',
      url: 'https://lapor.go.id',
      icon: 'ShieldCheck',
      image_url: null,
      is_active: true,
      sort_order: 5,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
  ];

  const announcements: AnnouncementRecord[] = [
    {
      id: '33333333-3333-4333-8333-333333333301',
      title: 'Pemutakhiran Data Pegawai Tahun 2026',
      content:
        'Dalam rangka validasi data kepegawaian dan persiapan akreditasi Puskesmas Kepulauan Seribu Selatan, seluruh pegawai dimohon untuk segera melakukan pemutakhiran data diri, STR/SIP terbaru, dan riwayat diklat pada aplikasi SiSDMK serta e-Kinerja BKN paling lambat tanggal 30 Desember 2026.\n\nBagi pegawai yang mengalami kendala akses akun, silakan menghubungi Subbag Kepegawaian pada jam kerja.',
      priority: 'tinggi',
      is_published: true,
      published_at: daysAgo(9),
      created_by: null,
      created_at: daysAgo(9),
    },
    {
      id: '33333333-3333-4333-8333-333333333302',
      title: 'Progress Evaluasi SOTK Puskesmas',
      content:
        'Telah dilaksanakan rapat koordinasi penyelarasan Struktur Organisasi dan Tata Kerja (SOTK) layanan berbasis klaster bersama penanggung jawab ADMEN, UKM, UKP, Mutu, dan Datin.\n\nSeluruh tim diharapkan meninjau pembagian tugas terbaru dan menyampaikan masukan melalui koordinator masing-masing.',
      priority: 'sedang',
      is_published: true,
      published_at: daysAgo(11),
      created_by: null,
      created_at: daysAgo(11),
    },
    {
      id: '33333333-3333-4333-8333-333333333303',
      title: 'Persiapan Re-Akreditasi Tahun 2027',
      content:
        'Seluruh pokja akreditasi diminta mulai melakukan inventarisasi bukti dukung, SOP terbaru, dan capaian Indikator Nasional Mutu (INM) triwulan IV. Dokumen pendukung dapat diakses dan dikelola melalui tautan resmi pada kategori MUTU.',
      priority: 'tinggi',
      is_published: true,
      published_at: daysAgo(15),
      created_by: null,
      created_at: daysAgo(15),
    },
    {
      id: '33333333-3333-4333-8333-333333333304',
      title: 'Sosialisasi Portal Dermaga Link',
      content:
        'Seluruh aplikasi sistem informasi internal maupun kementerian kini terpusat di portal Dermaga Link. Gunakan fitur Link Favorit setelah masuk ke akun Anda agar aplikasi harian lebih cepat dijangkau.',
      priority: 'rendah',
      is_published: true,
      published_at: daysAgo(20),
      created_by: null,
      created_at: daysAgo(20),
    },
  ];

  // Seed realistic directory access logs across the last 6 months for live charts
  const weights: Array<[string, number]> = [
    ['22222222-2222-4222-8222-222222222201', 28],
    ['22222222-2222-4222-8222-222222222202', 24],
    ['22222222-2222-4222-8222-222222222211', 38],
    ['22222222-2222-4222-8222-222222222212', 31],
    ['22222222-2222-4222-8222-222222222206', 19],
    ['22222222-2222-4222-8222-222222222207', 21],
    ['22222222-2222-4222-8222-222222222208', 17],
    ['22222222-2222-4222-8222-222222222213', 22],
    ['22222222-2222-4222-8222-222222222214', 15],
    ['22222222-2222-4222-8222-222222222217', 26],
    ['22222222-2222-4222-8222-222222222203', 14],
    ['22222222-2222-4222-8222-222222222204', 12],
    ['22222222-2222-4222-8222-222222222209', 16],
    ['22222222-2222-4222-8222-222222222215', 11],
    ['22222222-2222-4222-8222-222222222218', 13],
  ];

  const access_logs: AccessLogRecord[] = [];
  let seq = 0;
  for (const [appId, count] of weights) {
    for (let i = 0; i < count; i++) {
      seq++;
      const monthOffset = i % 6; // distribute across last 6 months, denser in recent months
      const adjustedMonth = monthOffset === 5 ? (i % 3) : monthOffset;
      const d = new Date(now.getFullYear(), now.getMonth() - adjustedMonth, Math.max(1, 26 - (i % 24)), 9 + (i % 7), (seq * 7) % 60);
      if (d > now) {
        d.setTime(now.getTime() - ((i + 1) * 3_600_000));
      }
      access_logs.push({
        id: crypto.randomUUID(),
        user_id: null,
        application_id: appId,
        accessed_at: d.toISOString(),
      });
    }
  }

  const subcategories = buildDefaultSubcategories(daysAgo(90));
  const applicationsWithSubs = applications.map((app) => ({
    ...app,
    subcategory_id: DEFAULT_APP_SUBCATEGORY_MAP[app.id] ?? null,
  }));

  return {
    profiles: [],
    categories,
    subcategories,
    applications: applicationsWithSubs,
    favorites: [],
    announcements,
    access_logs,
    app_settings: {
      id: 1,
      portal_name: 'Dermaga Link',
      tagline: 'Satu Pintu, Banyak Akses.',
      institution_name: 'Puskesmas Kepulauan Seribu Selatan',
      institution_address: 'Jl. Raya Pulau Tidung, Kepulauan Seribu Selatan, DKI Jakarta',
      contact_email: 'kepegawaianpkmseribuselatan@gmail.com',
      contact_phone: '(021) 5012-3456',
      updated_at: nowIso(),
    },
    admin_claimed: false,
    applied_migrations: ['pemerintah_and_vibrant_palette_v1', 'subcategories_v1'],
  };
}

const DEFAULT_APP_SUBCATEGORY_MAP: Record<string, string> = {
  // ADMEN
  '22222222-2222-4222-8222-222222222201': '44444444-4444-4444-8444-444444444101', // SiSDMK -> Kepegawaian
  '22222222-2222-4222-8222-222222222202': '44444444-4444-4444-8444-444444444101', // e-Kinerja -> Kepegawaian
  '22222222-2222-4222-8222-222222222203': '44444444-4444-4444-8444-444444444102', // SIPD -> Keuangan
  '22222222-2222-4222-8222-222222222206': '44444444-4444-4444-8444-444444444102', // SiTuntas -> Keuangan
  '22222222-2222-4222-8222-222222222204': '44444444-4444-4444-8444-444444444103', // SiRUP -> Pengadaan
  '22222222-2222-4222-8222-222222222205': '44444444-4444-4444-8444-444444444103', // e-Purchasing -> Pengadaan
  // UKM
  '22222222-2222-4222-8222-222222222207': '44444444-4444-4444-8444-444444444201', // Dermaga Gizi -> Gizi & KIA
  '22222222-2222-4222-8222-222222222209': '44444444-4444-4444-8444-444444444201', // SIMILA -> Gizi & KIA
  '22222222-2222-4222-8222-222222222208': '44444444-4444-4444-8444-444444444202', // ASIK -> Imunisasi & Surveilans
  '22222222-2222-4222-8222-222222222210': '44444444-4444-4444-8444-444444444202', // SISMAL -> Imunisasi & Surveilans
  // UKP
  '22222222-2222-4222-8222-222222222211': '44444444-4444-4444-8444-444444444301', // e-Puskesmas -> Rekam Medis & Klinis
  '22222222-2222-4222-8222-222222222213': '44444444-4444-4444-8444-444444444301', // SATUSEHAT -> Rekam Medis & Klinis
  '22222222-2222-4222-8222-222222222212': '44444444-4444-4444-8444-444444444302', // PCare BPJS -> Penjaminan & BPJS
  // MUTU
  '22222222-2222-4222-8222-222222222214': '44444444-4444-4444-8444-444444444401', // INM -> Akreditasi & Mutu
  '22222222-2222-4222-8222-222222222215': '44444444-4444-4444-8444-444444444401', // DFO -> Akreditasi & Mutu
  '22222222-2222-4222-8222-222222222216': '44444444-4444-4444-8444-444444444402', // IKP -> Keselamatan Pasien
  // DATIN
  '22222222-2222-4222-8222-222222222217': '44444444-4444-4444-8444-444444444501', // Ombak Digital -> Dashboard & Pelaporan
  '22222222-2222-4222-8222-222222222218': '44444444-4444-4444-8444-444444444502', // Satu Data -> Integrasi Satu Data
  // PEMERINTAH
  '22222222-2222-4222-8222-222222222220': '44444444-4444-4444-8444-444444444601', // Kemenkes RI -> Kementerian Pusat
  '22222222-2222-4222-8222-222222222221': '44444444-4444-4444-8444-444444444601', // MyASN -> Kementerian Pusat
  '22222222-2222-4222-8222-222222222223': '44444444-4444-4444-8444-444444444601', // SP4N-LAPOR! -> Kementerian Pusat
  '22222222-2222-4222-8222-222222222219': '44444444-4444-4444-8444-444444444602', // Portal Pemprov -> Pemprov DKI
  '22222222-2222-4222-8222-222222222222': '44444444-4444-4444-8444-444444444602', // JDIH -> Pemprov DKI
};

function buildDefaultSubcategories(ts: string): SubcategoryRecord[] {
  const catAdmen = '11111111-1111-4111-8111-111111111101';
  const catUkm = '11111111-1111-4111-8111-111111111102';
  const catUkp = '11111111-1111-4111-8111-111111111103';
  const catMutu = '11111111-1111-4111-8111-111111111104';
  const catDatin = '11111111-1111-4111-8111-111111111105';
  const catPem = '11111111-1111-4111-8111-111111111106';

  const defs: Array<[string, string, string, string, string, number]> = [
    ['44444444-4444-4444-8444-444444444101', catAdmen, 'Kepegawaian', 'kepegawaian', 'Pengelolaan SDM, SDMK, penilaian kinerja, dan data pegawai.', 1],
    ['44444444-4444-4444-8444-444444444102', catAdmen, 'Keuangan', 'keuangan', 'Perencanaan anggaran, RBA, SPJ, dan penatausahaan keuangan.', 2],
    ['44444444-4444-4444-8444-444444444103', catAdmen, 'Pengadaan', 'pengadaan', 'Rencana umum pengadaan, e-Katalog, dan belanja operasional.', 3],
    ['44444444-4444-4444-8444-444444444104', catAdmen, 'Arsip & Persuratan', 'arsip-persuratan', 'Tata naskah dinas, surat masuk/keluar, dan arsip digital.', 4],
    ['44444444-4444-4444-8444-444444444201', catUkm, 'Gizi & KIA', 'gizi-kia', 'Pemantauan gizi balita, ibu hamil, dan kesehatan ibu & anak.', 1],
    ['44444444-4444-4444-8444-444444444202', catUkm, 'Imunisasi & Surveilans', 'imunisasi-surveilans', 'Pencatatan imunisasi rutin, PTM, dan pengendalian penyakit menular.', 2],
    ['44444444-4444-4444-8444-444444444301', catUkp, 'Rekam Medis & Klinis', 'rekam-medis-klinis', 'Layanan rawat jalan, IGD, farmasi, laboratorium, dan integrasi RME.', 1],
    ['44444444-4444-4444-8444-444444444302', catUkp, 'Penjaminan & BPJS', 'penjaminan-bpjs', 'Layanan pendaftaran, rujukan, dan klaim peserta JKN/BPJS.', 2],
    ['44444444-4444-4444-8444-444444444401', catMutu, 'Akreditasi & Indikator Mutu', 'akreditasi-mutu', 'Indikator Nasional Mutu (INM), DFO, dan bukti dukung akreditasi.', 1],
    ['44444444-4444-4444-8444-444444444402', catMutu, 'Keselamatan Pasien & Audit', 'keselamatan-pasien-audit', 'Pelaporan insiden keselamatan pasien (IKP) dan manajemen risiko.', 2],
    ['44444444-4444-4444-8444-444444444501', catDatin, 'Dashboard & Pelaporan', 'dashboard-pelaporan', 'Dashboard kinerja eksekutif dan pelaporan terpadu Puskesmas.', 1],
    ['44444444-4444-4444-8444-444444444502', catDatin, 'Integrasi Satu Data', 'integrasi-satu-data', 'Repositori statistik kesehatan dan pertukaran data terbuka.', 2],
    ['44444444-4444-4444-8444-444444444601', catPem, 'Kementerian & Lembaga Pusat', 'kementerian-pusat', 'Portal resmi kementerian dan layanan kepegawaian/pengaduan nasional.', 1],
    ['44444444-4444-4444-8444-444444444602', catPem, 'Pemerintah Provinsi DKI Jakarta', 'pemprov-dki', 'Layanan publik, regulasi daerah, dan informasi Pemprov DKI Jakarta.', 2],
  ];

  return defs.map(([id, category_id, name, slug, description, sort_order]) => ({
    id,
    category_id,
    name,
    slug,
    description,
    sort_order,
    is_active: true,
    created_at: ts,
    updated_at: ts,
  }));
}

let memoryStore: StoreData | null = null;

function applyMigrations(store: StoreData): boolean {
  const done = new Set(store.applied_migrations ?? []);
  let changed = false;

  if (!done.has('pemerintah_and_vibrant_palette_v1')) {
    const colorMap: Record<string, string> = {
      admen: '#0D84F6',
      ukm: '#14A463',
      ukp: '#F97316',
      mutu: '#7C3AED',
      datin: '#E11D74',
      pemerintah: '#0891B2',
    };
    for (const cat of store.categories) {
      const nextColor = colorMap[cat.slug];
      if (nextColor) {
        cat.color = nextColor;
        cat.updated_at = nowIso();
      }
    }

    let pemerintahCat = store.categories.find((c) => c.slug === 'pemerintah');
    if (!pemerintahCat) {
      pemerintahCat = {
        id: '11111111-1111-4111-8111-111111111106',
        name: 'PEMERINTAH',
        slug: 'pemerintah',
        description: 'Layanan & aplikasi resmi Pemerintah Pusat, Kementerian, dan Pemerintah Provinsi DKI Jakarta.',
        icon: 'Landmark',
        color: '#0891B2',
        sort_order: store.categories.length + 1,
        is_active: true,
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      store.categories.push(pemerintahCat);
    }

    const govApps: Array<{ id: string; name: string; description: string; url: string; icon: string; sort_order: number }> = [
      {
        id: '22222222-2222-4222-8222-222222222219',
        name: 'Portal Pemprov DKI',
        description: 'Portal resmi layanan publik, informasi kebijakan, dan berita Pemerintah Provinsi DKI Jakarta.',
        url: 'https://jakarta.go.id',
        icon: 'Landmark',
        sort_order: 1,
      },
      {
        id: '22222222-2222-4222-8222-222222222220',
        name: 'Kementerian Kesehatan RI',
        description: 'Portal resmi informasi kesehatan nasional, regulasi Permenkes, dan layanan Kemenkes.',
        url: 'https://kemkes.go.id',
        icon: 'Globe',
        sort_order: 2,
      },
      {
        id: '22222222-2222-4222-8222-222222222221',
        name: 'MyASN BKN',
        description: 'Layanan kepegawaian mandiri Aparatur Sipil Negara dari Badan Kepegawaian Negara.',
        url: 'https://myasn.bkn.go.id',
        icon: 'Users',
        sort_order: 3,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'JDIH DKI Jakarta',
        description: 'Jaringan Dokumentasi dan Informasi Hukum — Pergub, Kepgub, dan regulasi daerah.',
        url: 'https://jdih.jakarta.go.id',
        icon: 'BookOpen',
        sort_order: 4,
      },
      {
        id: '22222222-2222-4222-8222-222222222223',
        name: 'SP4N-LAPOR!',
        description: 'Layanan aspirasi dan pengaduan online rakyat terintegrasi secara nasional.',
        url: 'https://lapor.go.id',
        icon: 'ShieldCheck',
        sort_order: 5,
      },
    ];

    for (const ga of govApps) {
      if (!store.applications.some((a) => a.category_id === pemerintahCat!.id && a.name === ga.name)) {
        store.applications.push({
          ...ga,
          category_id: pemerintahCat.id,
          image_url: null,
          is_active: true,
          created_by: null,
          created_at: nowIso(),
          updated_at: nowIso(),
        });
      }
    }

    done.add('pemerintah_and_vibrant_palette_v1');
    store.applied_migrations = Array.from(done);
    changed = true;
  }

  if (!done.has('subcategories_v1')) {
    const existingSubs = Array.isArray(store.subcategories) ? store.subcategories : [];
    const catIds = new Set(store.categories.map((c) => c.id));
    const defaults = buildDefaultSubcategories(nowIso());
    for (const sub of defaults) {
      if (catIds.has(sub.category_id) && !existingSubs.some((s) => s.id === sub.id || (s.category_id === sub.category_id && s.slug === sub.slug))) {
        existingSubs.push(sub);
      }
    }
    store.subcategories = existingSubs;

    const validSubIds = new Set(existingSubs.map((s) => s.id));
    for (const app of store.applications) {
      if (!app.subcategory_id) {
        const mapped = DEFAULT_APP_SUBCATEGORY_MAP[app.id];
        if (mapped && validSubIds.has(mapped)) {
          app.subcategory_id = mapped;
        } else {
          app.subcategory_id = null;
        }
      }
    }

    done.add('subcategories_v1');
    store.applied_migrations = Array.from(done);
    changed = true;
  }

  if (!Array.isArray(store.subcategories)) {
    store.subcategories = [];
    changed = true;
  }

  return changed;
}

function ensureLoaded(): StoreData {
  if (memoryStore) {
    return memoryStore;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as StoreData;
      if (applyMigrations(parsed)) {
        persistStore(parsed);
      }
      memoryStore = parsed;
      return memoryStore;
    } catch {
      // Recover cleanly with fresh seed if corrupted
    }
  }
  const seed = buildInitialSeed();
  memoryStore = seed;
  persistStore(seed);
  return seed;
}

function persistStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

// Helper to enrich categories with app, subcategory & access counts
function enrichCategories(
  categories: CategoryRecord[],
  subcategories: SubcategoryRecord[],
  applications: ApplicationRecord[],
  accessLogs: AccessLogRecord[],
  includeInactive: boolean,
): CategoryWithCount[] {
  const accessByApp = new Map<string, number>();
  for (const log of accessLogs) {
    accessByApp.set(log.application_id, (accessByApp.get(log.application_id) ?? 0) + 1);
  }
  return categories
    .filter((c) => includeInactive || c.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((c) => {
      const apps = applications.filter((a) => a.category_id === c.id);
      const activeApps = apps.filter((a) => a.is_active);
      const subs = subcategories.filter((s) => s.category_id === c.id && (includeInactive || s.is_active));
      const accessCount = apps.reduce((sum, a) => sum + (accessByApp.get(a.id) ?? 0), 0);
      return {
        ...c,
        application_count: apps.length,
        active_application_count: activeApps.length,
        subcategory_count: subs.length,
        access_count: accessCount,
      };
    });
}

function enrichSubcategories(
  subcategories: SubcategoryRecord[],
  categories: CategoryRecord[],
  applications: ApplicationRecord[],
  includeInactive: boolean,
): SubcategoryWithCount[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  return subcategories
    .filter((s) => includeInactive || s.is_active)
    .sort((a, b) => {
      const catA = catMap.get(a.category_id)?.sort_order ?? 999;
      const catB = catMap.get(b.category_id)?.sort_order ?? 999;
      return catA - catB || a.sort_order - b.sort_order || a.name.localeCompare(b.name);
    })
    .map((s) => {
      const cat = catMap.get(s.category_id);
      const apps = applications.filter((a) => a.subcategory_id === s.id);
      return {
        ...s,
        category_name: cat?.name ?? 'Umum',
        category_slug: cat?.slug ?? 'umum',
        category_color: cat?.color ?? '#0D84F6',
        application_count: apps.length,
        active_application_count: apps.filter((a) => a.is_active).length,
      };
    });
}

function enrichApplications(
  applications: ApplicationRecord[],
  categories: CategoryRecord[],
  subcategories: SubcategoryRecord[],
  accessLogs: AccessLogRecord[],
): ApplicationWithMeta[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const subMap = new Map(subcategories.map((s) => [s.id, s]));
  const accessByApp = new Map<string, number>();
  for (const log of accessLogs) {
    accessByApp.set(log.application_id, (accessByApp.get(log.application_id) ?? 0) + 1);
  }
  return applications
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((app) => {
      const cat = catMap.get(app.category_id);
      const sub = app.subcategory_id ? subMap.get(app.subcategory_id) : undefined;
      return {
        ...app,
        subcategory_id: sub ? sub.id : null,
        category_name: cat?.name ?? 'Umum',
        category_slug: cat?.slug ?? 'umum',
        category_color: cat?.color ?? '#0E5CAD',
        subcategory_name: sub?.name ?? null,
        subcategory_slug: sub?.slug ?? null,
        access_count: accessByApp.get(app.id) ?? 0,
      };
    });
}

// -----------------------------------------------------------------------------
// Repository API (Supabase-ready with persistent local JSON fallback)
// -----------------------------------------------------------------------------

export async function getAuthStatus(): Promise<{
  needsAdminSetup: boolean;
  supabaseMode: boolean;
  envAdminEmail: string | null;
  supabaseCheck: {
    configured: boolean;
    hasUrl: boolean;
    urlValid: boolean;
    hasAnonKey: boolean;
    hasServiceRoleKey: boolean;
    serviceKeyFormat: 'sb_secret' | 'sb_publishable' | 'jwt' | 'other' | 'missing';
    serviceKeyJwtRole: string | null;
    initError: string | null;
    nodeVersion: string;
    matchedKeys: { url: string | null; anon: string | null; service: string | null };
    detectedSupabaseEnvNames: string[];
  };
}> {
  const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
  const envEmail = process.env['ADMIN_EMAIL']?.trim() || null;
  const supabaseCheck = {
    configured: isSupabaseConfigured,
    hasUrl: Boolean(SUPABASE_URL),
    urlValid: SUPABASE_URL_VALID,
    hasAnonKey: Boolean(SUPABASE_ANON_KEY),
    hasServiceRoleKey: Boolean(SUPABASE_SERVICE_ROLE_KEY),
    serviceKeyFormat: detectKeyFormat(SUPABASE_SERVICE_ROLE_KEY),
    serviceKeyJwtRole: detectJwtRoleClaim(SUPABASE_SERVICE_ROLE_KEY),
    initError: supabaseInitError,
    nodeVersion: process.version,
    matchedKeys: {
      url: urlResolved.matchedKey,
      anon: anonResolved.matchedKey,
      service: serviceResolved.matchedKey,
    },
    detectedSupabaseEnvNames: getDetectedSupabaseEnvNames(),
  };

  if (supabaseAdmin) {
    return {
      needsAdminSetup: false,
      supabaseMode: true,
      envAdminEmail: envEmail,
      supabaseCheck,
    };
  }

  const store = ensureLoaded();
  const hasSuperAdmin = store.profiles.some((p) => p.role === 'super_admin' && Boolean(p.password_hash));
  const needsAdminSetup = !envPasscode && !store.admin_claimed && !hasSuperAdmin;
  return {
    needsAdminSetup,
    supabaseMode: false,
    envAdminEmail: envEmail,
    supabaseCheck,
  };
}

export async function getProfileById(id: string): Promise<PublicProfile | null> {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, role, unit, avatar_url, created_at')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return null;
    return data as PublicProfile;
  }
  const store = ensureLoaded();
  const found = store.profiles.find((p) => p.id === id);
  return found ? sanitizeProfile(found) : null;
}

export async function getProfileWithHashByEmail(email: string): Promise<ProfileRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, role, unit, avatar_url, created_at')
      .ilike('email', normalized)
      .maybeSingle();
    if (error || !data) return null;
    return data as ProfileRecord;
  }
  const store = ensureLoaded();
  return store.profiles.find((p) => p.email.toLowerCase() === normalized) ?? null;
}

export async function upsertEnvSuperAdmin(email: string, fullName: string): Promise<PublicProfile> {
  const normalized = email.trim().toLowerCase();
  const store = ensureLoaded();
  let existing = store.profiles.find((p) => p.email.toLowerCase() === normalized);
  if (existing) {
    existing.role = 'super_admin';
    persistStore(store);
    return sanitizeProfile(existing);
  }
  existing = {
    id: crypto.randomUUID(),
    full_name: fullName,
    email: normalized,
    role: 'super_admin',
    unit: 'Manajemen & Kepegawaian',
    avatar_url: null,
    password_hash: null,
    created_at: nowIso(),
  };
  store.profiles.push(existing);
  store.admin_claimed = true;
  persistStore(store);
  return sanitizeProfile(existing);
}

export async function claimInitialSuperAdmin(input: {
  full_name: string;
  email: string;
  password_hash: string;
}): Promise<PublicProfile | null> {
  const store = ensureLoaded();
  const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
  const hasSuperAdmin = store.profiles.some((p) => p.role === 'super_admin' && Boolean(p.password_hash));
  if (envPasscode || store.admin_claimed || hasSuperAdmin) {
    return null;
  }
  const normalized = input.email.trim().toLowerCase();
  const existing = store.profiles.find((p) => p.email.toLowerCase() === normalized);
  if (existing) {
    existing.full_name = input.full_name;
    existing.role = 'super_admin';
    existing.password_hash = input.password_hash;
    store.admin_claimed = true;
    persistStore(store);
    return sanitizeProfile(existing);
  }
  const record: ProfileRecord = {
    id: crypto.randomUUID(),
    full_name: input.full_name,
    email: normalized,
    role: 'super_admin',
    unit: 'Manajemen & Kepegawaian',
    avatar_url: null,
    password_hash: input.password_hash,
    created_at: nowIso(),
  };
  store.profiles.push(record);
  store.admin_claimed = true;
  persistStore(store);
  return sanitizeProfile(record);
}

function mapSupabaseProfileError(err: { code?: string; message?: string } | null | undefined, fallback: string): string {
  const code = err?.code || '';
  const msg = err?.message || '';
  const detail = [code, msg].filter(Boolean).join(': ');
  if (
    code === 'PGRST205' ||
    code === '42P01' ||
    /relation .*profiles.* does not exist/i.test(msg) ||
    /could not find the table .*profiles/i.test(msg)
  ) {
    return 'Tabel public.profiles belum ada di Supabase. Buka SQL Editor di Supabase lalu jalankan isi file supabase/schema.sql terlebih dahulu.';
  }
  if (code === '42703' || /column .* does not exist/i.test(msg)) {
    return `Struktur kolom tabel public.profiles belum lengkap (${detail}). Jalankan ulang isi supabase/schema.sql di SQL Editor Supabase.`;
  }
  if (
    code === '42501' ||
    /row-level security/i.test(msg) ||
    /permission denied/i.test(msg) ||
    /invalid api key/i.test(msg)
  ) {
    return `Kunci SUPABASE_SERVICE_ROLE_KEY tidak memiliki izin penuh ke tabel public.profiles (${detail}). Pastikan di Hostinger Anda mengisi Secret key (sb_secret_...) atau service_role key, bukan anon/publishable key.`;
  }
  if (code === '23505' || /duplicate key/i.test(msg)) {
    return 'Email ini sudah ada di tabel public.profiles tetapi dengan ID berbeda. Jalankan SQL sinkronisasi Super Admin di SQL Editor Supabase.';
  }
  return detail ? `${fallback} (${detail})` : fallback;
}

export async function verifySupabasePasswordLogin(
  email: string,
  password: string,
): Promise<PublicProfile | null> {
  if (!supabaseAdmin) {
    throw new Error(
      supabaseInitError
        ? `Gagal menginisialisasi koneksi Supabase di server: ${supabaseInitError}`
        : 'Klien Supabase belum aktif di server.',
    );
  }
  const anonKey = SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY;
  const authClient = createSupabaseServerClient(SUPABASE_URL, anonKey);
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error) {
    const msg = error.message || '';
    const code = (error as { code?: string }).code || '';
    if (/email not confirmed/i.test(msg)) {
      throw new Error('Email akun Supabase belum dikonfirmasi. Aktifkan konfirmasi email di menu Authentication → Users di Supabase.');
    }
    if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
      return null;
    }
    if (/invalid api key|legacy api keys|unauthorized|forbidden/i.test(msg) || error.status === 401 || error.status === 403) {
      throw new Error(`Kunci SUPABASE_ANON_KEY atau SUPABASE_URL di server tidak cocok dengan Supabase (${code || error.status || 'auth'}: ${msg}). Periksa kembali Environment Variables lalu Restart server.`);
    }
    if (/fetch failed|enotfound|econnrefused|network/i.test(msg)) {
      throw new Error(`Server tidak dapat terhubung ke SUPABASE_URL (${msg}). Pastikan URL proyek Supabase benar tanpa typo.`);
    }
    throw new Error(`Autentikasi Supabase gagal (${code || error.status || 'auth'}: ${msg}).`);
  }
  if (!data.user) return null;

  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, email, role, unit, avatar_url, created_at')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileErr) {
    throw new Error(
      mapSupabaseProfileError(
        profileErr,
        'Login Supabase berhasil, namun profil belum dapat dimuat dari tabel public.profiles.',
      ),
    );
  }
  if (profile) return profile as PublicProfile;

  const inserted = {
    id: data.user.id,
    full_name: (data.user.user_metadata?.full_name as string) || email.split('@')[0] || 'Pegawai',
    email: data.user.email || email,
    role: 'pegawai' as UserRole,
    unit: 'Umum',
    avatar_url: null,
  };
  const { data: created, error: createErr } = await supabaseAdmin
    .from('profiles')
    .upsert(inserted, { onConflict: 'id' })
    .select('id, full_name, email, role, unit, avatar_url, created_at')
    .maybeSingle();
  if (createErr || !created) {
    throw new Error(
      mapSupabaseProfileError(
        createErr,
        'Login Supabase berhasil, namun profil belum dapat dibuat di tabel public.profiles.',
      ),
    );
  }
  return created as PublicProfile;
}

export async function createUserProfile(input: {
  full_name: string;
  email: string;
  unit: string;
  role: UserRole;
  password_hash: string;
  rawPasswordForSupabase?: string;
}): Promise<PublicProfile> {
  const normalized = input.email.trim().toLowerCase();
  if (supabaseAdmin) {
    if (!input.rawPasswordForSupabase) {
      throw new Error('Kata sandi diperlukan.');
    }
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: normalized,
      password: input.rawPasswordForSupabase,
      email_confirm: true,
      user_metadata: { full_name: input.full_name },
    });
    if (authErr || !authData.user) {
      throw new Error('Email sudah terdaftar atau gagal membuat akun.');
    }
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: authData.user.id,
        full_name: input.full_name,
        email: normalized,
        unit: input.unit,
        role: input.role,
      })
      .select('id, full_name, email, role, unit, avatar_url, created_at')
      .single();
    if (error || !data) throw new Error('Gagal menyimpan profil pengguna.');
    return data as PublicProfile;
  }

  const store = ensureLoaded();
  if (store.profiles.some((p) => p.email.toLowerCase() === normalized)) {
    throw new Error('Email sudah terdaftar.');
  }
  const record: ProfileRecord = {
    id: crypto.randomUUID(),
    full_name: input.full_name,
    email: normalized,
    unit: input.unit,
    role: input.role,
    avatar_url: null,
    password_hash: input.password_hash,
    created_at: nowIso(),
  };
  store.profiles.push(record);
  persistStore(store);
  return sanitizeProfile(record);
}

export async function listUsers(): Promise<PublicProfile[]> {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, role, unit, avatar_url, created_at')
      .order('created_at', { ascending: false });
    if (error) throw new Error('Gagal memuat daftar pengguna.');
    return (data ?? []) as PublicProfile[];
  }
  const store = ensureLoaded();
  return [...store.profiles]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(sanitizeProfile);
}

export async function updateUserProfile(
  id: string,
  updates: { full_name?: string; unit?: string; role?: UserRole; password_hash?: string; rawPasswordForSupabase?: string },
): Promise<PublicProfile | null> {
  if (supabaseAdmin) {
    const payload: Record<string, unknown> = {};
    if (updates.full_name !== undefined) payload.full_name = updates.full_name;
    if (updates.unit !== undefined) payload.unit = updates.unit;
    if (updates.role !== undefined) payload.role = updates.role;
    if (Object.keys(payload).length > 0) {
      const { error } = await supabaseAdmin.from('profiles').update(payload).eq('id', id);
      if (error) throw new Error('Gagal memperbarui profil pengguna.');
    }
    if (updates.rawPasswordForSupabase) {
      await supabaseAdmin.auth.admin.updateUserById(id, { password: updates.rawPasswordForSupabase });
    }
    return getProfileById(id);
  }
  const store = ensureLoaded();
  const found = store.profiles.find((p) => p.id === id);
  if (!found) return null;
  if (updates.full_name !== undefined) found.full_name = updates.full_name;
  if (updates.unit !== undefined) found.unit = updates.unit;
  if (updates.role !== undefined) found.role = updates.role;
  if (updates.password_hash !== undefined) found.password_hash = updates.password_hash;
  persistStore(store);
  return sanitizeProfile(found);
}

export async function deleteUserProfile(id: string): Promise<boolean> {
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
    return !error;
  }
  const store = ensureLoaded();
  const before = store.profiles.length;
  store.profiles = store.profiles.filter((p) => p.id !== id);
  if (store.profiles.length === before) return false;
  store.favorites = store.favorites.filter((f) => f.user_id !== id);
  persistStore(store);
  return true;
}

// Settings
export async function getSettings(): Promise<AppSettingsRecord> {
  if (supabaseAdmin) {
    const { data } = await supabaseAdmin.from('app_settings').select('*').eq('id', 1).maybeSingle();
    if (data) return data as AppSettingsRecord;
  }
  return ensureLoaded().app_settings;
}

export async function updateSettings(
  updates: Omit<AppSettingsRecord, 'id' | 'updated_at'>,
): Promise<AppSettingsRecord> {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('app_settings')
      .upsert({ id: 1, ...updates, updated_at: nowIso() })
      .select('*')
      .single();
    if (error || !data) throw new Error('Gagal menyimpan pengaturan aplikasi.');
    return data as AppSettingsRecord;
  }
  const store = ensureLoaded();
  store.app_settings = {
    id: 1,
    ...updates,
    updated_at: nowIso(),
  };
  persistStore(store);
  return store.app_settings;
}

// Categories & Subcategories
async function readAllDataRaw(): Promise<{
  categories: CategoryRecord[];
  subcategories: SubcategoryRecord[];
  applications: ApplicationRecord[];
  announcements: AnnouncementRecord[];
  access_logs: AccessLogRecord[];
}> {
  if (supabaseAdmin) {
    const [cRes, sRes, aRes, nRes, lRes] = await Promise.all([
      supabaseAdmin.from('categories').select('*'),
      supabaseAdmin.from('subcategories').select('*'),
      supabaseAdmin.from('applications').select('*'),
      supabaseAdmin.from('announcements').select('*'),
      supabaseAdmin.from('access_logs').select('*'),
    ]);
    return {
      categories: (cRes.data ?? []) as CategoryRecord[],
      subcategories: (sRes.data ?? []) as SubcategoryRecord[],
      applications: (aRes.data ?? []) as ApplicationRecord[],
      announcements: (nRes.data ?? []) as AnnouncementRecord[],
      access_logs: (lRes.data ?? []) as AccessLogRecord[],
    };
  }
  const s = ensureLoaded();
  return {
    categories: s.categories,
    subcategories: s.subcategories ?? [],
    applications: s.applications,
    announcements: s.announcements,
    access_logs: s.access_logs,
  };
}

export async function listCategories(includeInactive: boolean): Promise<CategoryWithCount[]> {
  const { categories, subcategories, applications, access_logs } = await readAllDataRaw();
  return enrichCategories(categories, subcategories, applications, access_logs, includeInactive);
}

export async function listSubcategories(opts: {
  includeInactive: boolean;
  categoryId?: string;
}): Promise<SubcategoryWithCount[]> {
  const { categories, subcategories, applications } = await readAllDataRaw();
  const filtered = opts.categoryId
    ? subcategories.filter((s) => s.category_id === opts.categoryId)
    : subcategories;
  return enrichSubcategories(filtered, categories, applications, opts.includeInactive);
}

export async function createSubcategory(input: {
  category_id: string;
  name: string;
  slug?: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}): Promise<SubcategoryWithCount> {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: cat } = await supabaseAdmin.from('categories').select('*').eq('id', input.category_id).maybeSingle();
    if (!cat) throw new Error('Kategori induk tidak ditemukan.');
    const { data: existing } = await supabaseAdmin
      .from('subcategories')
      .select('id')
      .eq('category_id', input.category_id)
      .eq('slug', desiredSlug)
      .maybeSingle();
    const finalSlug = existing ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin
      .from('subcategories')
      .insert({ ...input, slug: finalSlug })
      .select('*')
      .single();
    if (error || !data) throw new Error('Gagal menambahkan sub kategori.');
    return {
      ...(data as SubcategoryRecord),
      category_name: cat.name,
      category_slug: cat.slug,
      category_color: cat.color,
      application_count: 0,
      active_application_count: 0,
    };
  }
  const store = ensureLoaded();
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error('Kategori induk tidak ditemukan.');
  if (!Array.isArray(store.subcategories)) store.subcategories = [];
  let finalSlug = desiredSlug;
  if (store.subcategories.some((s) => s.category_id === input.category_id && s.slug === finalSlug)) {
    finalSlug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
  }
  const now = nowIso();
  const record: SubcategoryRecord = {
    id: crypto.randomUUID(),
    category_id: input.category_id,
    name: input.name,
    slug: finalSlug,
    description: input.description,
    sort_order: input.sort_order,
    is_active: input.is_active,
    created_at: now,
    updated_at: now,
  };
  store.subcategories.push(record);
  persistStore(store);
  return {
    ...record,
    category_name: cat.name,
    category_slug: cat.slug,
    category_color: cat.color,
    application_count: 0,
    active_application_count: 0,
  };
}

export async function updateSubcategory(
  id: string,
  input: {
    category_id: string;
    name: string;
    slug?: string;
    description: string;
    sort_order: number;
    is_active: boolean;
  },
): Promise<SubcategoryWithCount | null> {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: cat } = await supabaseAdmin.from('categories').select('*').eq('id', input.category_id).maybeSingle();
    if (!cat) throw new Error('Kategori induk tidak ditemukan.');
    const { data: conflict } = await supabaseAdmin
      .from('subcategories')
      .select('id')
      .eq('category_id', input.category_id)
      .eq('slug', desiredSlug)
      .neq('id', id)
      .maybeSingle();
    const finalSlug = conflict ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin
      .from('subcategories')
      .update({ ...input, slug: finalSlug, updated_at: nowIso() })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw new Error('Gagal memperbarui sub kategori.');
    if (!data) return null;
    const { count: appCount } = await supabaseAdmin
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('subcategory_id', id);
    const { count: activeCount } = await supabaseAdmin
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('subcategory_id', id)
      .eq('is_active', true);
    return {
      ...(data as SubcategoryRecord),
      category_name: cat.name,
      category_slug: cat.slug,
      category_color: cat.color,
      application_count: appCount ?? 0,
      active_application_count: activeCount ?? 0,
    };
  }
  const store = ensureLoaded();
  if (!Array.isArray(store.subcategories)) store.subcategories = [];
  const found = store.subcategories.find((s) => s.id === id);
  if (!found) return null;
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error('Kategori induk tidak ditemukan.');
  let finalSlug = desiredSlug;
  if (store.subcategories.some((s) => s.category_id === input.category_id && s.slug === finalSlug && s.id !== id)) {
    finalSlug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
  }
  const categoryChanged = found.category_id !== input.category_id;
  found.category_id = input.category_id;
  found.name = input.name;
  found.slug = finalSlug;
  found.description = input.description;
  found.sort_order = input.sort_order;
  found.is_active = input.is_active;
  found.updated_at = nowIso();
  if (categoryChanged) {
    // Keep apps aligned to the new parent category
    for (const app of store.applications) {
      if (app.subcategory_id === id) {
        app.category_id = input.category_id;
      }
    }
  }
  persistStore(store);
  const apps = store.applications.filter((a) => a.subcategory_id === id);
  return {
    ...found,
    category_name: cat.name,
    category_slug: cat.slug,
    category_color: cat.color,
    application_count: apps.length,
    active_application_count: apps.filter((a) => a.is_active).length,
  };
}

export async function deleteSubcategory(
  id: string,
  force: boolean,
): Promise<{ status: 'deleted' | 'not_found' | 'conflict'; applicationCount?: number }> {
  if (supabaseAdmin) {
    const { data: sub } = await supabaseAdmin.from('subcategories').select('id').eq('id', id).maybeSingle();
    if (!sub) return { status: 'not_found' };
    const { count } = await supabaseAdmin
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('subcategory_id', id);
    const appCount = count ?? 0;
    if (appCount > 0 && !force) {
      return { status: 'conflict', applicationCount: appCount };
    }
    // Detach links cleanly instead of destroying them
    await supabaseAdmin.from('applications').update({ subcategory_id: null }).eq('subcategory_id', id);
    const { error } = await supabaseAdmin.from('subcategories').delete().eq('id', id);
    if (error) throw new Error('Gagal menghapus sub kategori.');
    return { status: 'deleted' };
  }
  const store = ensureLoaded();
  if (!Array.isArray(store.subcategories)) store.subcategories = [];
  const sub = store.subcategories.find((s) => s.id === id);
  if (!sub) return { status: 'not_found' };
  const linkedApps = store.applications.filter((a) => a.subcategory_id === id);
  if (linkedApps.length > 0 && !force) {
    return { status: 'conflict', applicationCount: linkedApps.length };
  }
  // Detach links cleanly so no link is silently lost
  for (const app of linkedApps) {
    app.subcategory_id = null;
  }
  store.subcategories = store.subcategories.filter((s) => s.id !== id);
  persistStore(store);
  return { status: 'deleted' };
}

export async function getCategoryDetail(
  slug: string,
  includeInactive: boolean,
): Promise<{ category: CategoryWithCount; subcategories: SubcategoryWithCount[]; applications: ApplicationWithMeta[] } | null> {
  const { categories, subcategories, applications, access_logs } = await readAllDataRaw();
  const cat = categories.find((c) => c.slug === slug && (includeInactive || c.is_active));
  if (!cat) return null;
  const enrichedCat = enrichCategories([cat], subcategories, applications, access_logs, true)[0];
  const catSubs = enrichSubcategories(
    subcategories.filter((s) => s.category_id === cat.id),
    [cat],
    applications,
    includeInactive,
  );
  const filteredApps = applications.filter(
    (a) => a.category_id === cat.id && (includeInactive || a.is_active),
  );
  return {
    category: enrichedCat,
    subcategories: catSubs,
    applications: enrichApplications(filteredApps, categories, subcategories, access_logs),
  };
}

export async function createCategory(input: {
  name: string;
  slug?: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
  is_active: boolean;
}): Promise<CategoryRecord> {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: existing } = await supabaseAdmin
      .from('categories')
      .select('id')
      .eq('slug', desiredSlug)
      .maybeSingle();
    const finalSlug = existing ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin
      .from('categories')
      .insert({ ...input, slug: finalSlug })
      .select('*')
      .single();
    if (error || !data) throw new Error('Gagal menambahkan kategori.');
    return data as CategoryRecord;
  }
  const store = ensureLoaded();
  let finalSlug = desiredSlug;
  if (store.categories.some((c) => c.slug === finalSlug)) {
    finalSlug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
  }
  const now = nowIso();
  const record: CategoryRecord = {
    id: crypto.randomUUID(),
    name: input.name,
    slug: finalSlug,
    description: input.description,
    icon: input.icon,
    color: input.color,
    sort_order: input.sort_order,
    is_active: input.is_active,
    created_at: now,
    updated_at: now,
  };
  store.categories.push(record);
  persistStore(store);
  return record;
}

export async function updateCategory(
  id: string,
  input: {
    name: string;
    slug?: string;
    description: string;
    icon: string;
    color: string;
    sort_order: number;
    is_active: boolean;
  },
): Promise<CategoryRecord | null> {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: conflict } = await supabaseAdmin
      .from('categories')
      .select('id')
      .eq('slug', desiredSlug)
      .neq('id', id)
      .maybeSingle();
    const finalSlug = conflict ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin
      .from('categories')
      .update({ ...input, slug: finalSlug, updated_at: nowIso() })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw new Error('Gagal memperbarui kategori.');
    return (data as CategoryRecord) ?? null;
  }
  const store = ensureLoaded();
  const found = store.categories.find((c) => c.id === id);
  if (!found) return null;
  let finalSlug = desiredSlug;
  if (store.categories.some((c) => c.slug === finalSlug && c.id !== id)) {
    finalSlug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
  }
  found.name = input.name;
  found.slug = finalSlug;
  found.description = input.description;
  found.icon = input.icon;
  found.color = input.color;
  found.sort_order = input.sort_order;
  found.is_active = input.is_active;
  found.updated_at = nowIso();
  persistStore(store);
  return found;
}

export async function deleteCategory(
  id: string,
  force: boolean,
): Promise<{ status: 'deleted' | 'not_found' | 'conflict'; applicationCount?: number }> {
  if (supabaseAdmin) {
    const { data: cat } = await supabaseAdmin.from('categories').select('id').eq('id', id).maybeSingle();
    if (!cat) return { status: 'not_found' };
    const { count } = await supabaseAdmin
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('category_id', id);
    const appCount = count ?? 0;
    if (appCount > 0 && !force) {
      return { status: 'conflict', applicationCount: appCount };
    }
    const { error } = await supabaseAdmin.from('categories').delete().eq('id', id);
    if (error) throw new Error('Gagal menghapus kategori.');
    return { status: 'deleted' };
  }
  const store = ensureLoaded();
  const cat = store.categories.find((c) => c.id === id);
  if (!cat) return { status: 'not_found' };
  const linkedApps = store.applications.filter((a) => a.category_id === id);
  if (linkedApps.length > 0 && !force) {
    return { status: 'conflict', applicationCount: linkedApps.length };
  }
  const linkedIds = new Set(linkedApps.map((a) => a.id));
  store.categories = store.categories.filter((c) => c.id !== id);
  store.subcategories = (store.subcategories ?? []).filter((s) => s.category_id !== id);
  store.applications = store.applications.filter((a) => a.category_id !== id);
  store.favorites = store.favorites.filter((f) => !linkedIds.has(f.application_id));
  store.access_logs = store.access_logs.filter((l) => !linkedIds.has(l.application_id));
  persistStore(store);
  return { status: 'deleted' };
}

// Applications
export async function listApplications(opts: {
  includeInactive: boolean;
  categoryId?: string;
  subcategoryId?: string;
  search?: string;
  status?: 'all' | 'active' | 'inactive';
}): Promise<ApplicationWithMeta[]> {
  const { categories, subcategories, applications, access_logs } = await readAllDataRaw();
  const activeCatIds = new Set(categories.filter((c) => c.is_active).map((c) => c.id));
  let filtered = applications.filter((a) => {
    if (!opts.includeInactive) {
      if (!a.is_active || !activeCatIds.has(a.category_id)) return false;
    }
    if (opts.status === 'active' && !a.is_active) return false;
    if (opts.status === 'inactive' && a.is_active) return false;
    if (opts.categoryId && a.category_id !== opts.categoryId) return false;
    if (opts.subcategoryId && a.subcategory_id !== opts.subcategoryId) return false;
    return true;
  });
  if (opts.search && opts.search.trim()) {
    const q = opts.search.trim().toLowerCase();
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const subMap = new Map(subcategories.map((s) => [s.id, s]));
    filtered = filtered.filter((a) => {
      const cat = catMap.get(a.category_id);
      const sub = a.subcategory_id ? subMap.get(a.subcategory_id) : undefined;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        (cat?.name.toLowerCase().includes(q) ?? false) ||
        (sub?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }
  return enrichApplications(filtered, categories, subcategories, access_logs);
}

export async function createApplication(input: {
  category_id: string;
  subcategory_id?: string | null;
  name: string;
  description: string;
  url: string;
  icon: string;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_by: string;
}): Promise<ApplicationWithMeta> {
  const normalizedSubId = input.subcategory_id && input.subcategory_id.trim() ? input.subcategory_id.trim() : null;
  if (supabaseAdmin) {
    const { data: cat } = await supabaseAdmin.from('categories').select('*').eq('id', input.category_id).maybeSingle();
    if (!cat) throw new Error('Kategori tidak ditemukan.');
    let sub: SubcategoryRecord | null = null;
    if (normalizedSubId) {
      const { data: subRow } = await supabaseAdmin
        .from('subcategories')
        .select('*')
        .eq('id', normalizedSubId)
        .eq('category_id', input.category_id)
        .maybeSingle();
      if (!subRow) throw new Error('Sub kategori tidak sesuai dengan kategori yang dipilih.');
      sub = subRow as SubcategoryRecord;
    }
    const { data, error } = await supabaseAdmin
      .from('applications')
      .insert({ ...input, subcategory_id: normalizedSubId })
      .select('*')
      .single();
    if (error || !data) throw new Error('Gagal menambahkan aplikasi.');
    const app = data as ApplicationRecord;
    return {
      ...app,
      subcategory_id: sub ? sub.id : null,
      category_name: cat.name,
      category_slug: cat.slug,
      category_color: cat.color,
      subcategory_name: sub?.name ?? null,
      subcategory_slug: sub?.slug ?? null,
      access_count: 0,
    };
  }
  const store = ensureLoaded();
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error('Kategori tidak ditemukan.');
  let sub: SubcategoryRecord | undefined;
  if (normalizedSubId) {
    sub = (store.subcategories ?? []).find((s) => s.id === normalizedSubId && s.category_id === input.category_id);
    if (!sub) throw new Error('Sub kategori tidak sesuai dengan kategori yang dipilih.');
  }
  const now = nowIso();
  const record: ApplicationRecord = {
    id: crypto.randomUUID(),
    ...input,
    subcategory_id: sub ? sub.id : null,
    created_at: now,
    updated_at: now,
  };
  store.applications.push(record);
  persistStore(store);
  return {
    ...record,
    subcategory_id: sub ? sub.id : null,
    category_name: cat.name,
    category_slug: cat.slug,
    category_color: cat.color,
    subcategory_name: sub?.name ?? null,
    subcategory_slug: sub?.slug ?? null,
    access_count: 0,
  };
}

export async function updateApplication(
  id: string,
  input: {
    category_id: string;
    subcategory_id?: string | null;
    name: string;
    description: string;
    url: string;
    icon: string;
    image_url: string | null;
    sort_order: number;
    is_active: boolean;
  },
): Promise<ApplicationWithMeta | null> {
  const normalizedSubId = input.subcategory_id && input.subcategory_id.trim() ? input.subcategory_id.trim() : null;
  if (supabaseAdmin) {
    const { data: cat } = await supabaseAdmin.from('categories').select('*').eq('id', input.category_id).maybeSingle();
    if (!cat) throw new Error('Kategori tidak ditemukan.');
    let sub: SubcategoryRecord | null = null;
    if (normalizedSubId) {
      const { data: subRow } = await supabaseAdmin
        .from('subcategories')
        .select('*')
        .eq('id', normalizedSubId)
        .eq('category_id', input.category_id)
        .maybeSingle();
      if (!subRow) throw new Error('Sub kategori tidak sesuai dengan kategori yang dipilih.');
      sub = subRow as SubcategoryRecord;
    }
    const { data, error } = await supabaseAdmin
      .from('applications')
      .update({ ...input, subcategory_id: normalizedSubId, updated_at: nowIso() })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw new Error('Gagal memperbarui aplikasi.');
    if (!data) return null;
    const { count } = await supabaseAdmin
      .from('access_logs')
      .select('id', { count: 'exact', head: true })
      .eq('application_id', id);
    return {
      ...(data as ApplicationRecord),
      subcategory_id: sub ? sub.id : null,
      category_name: cat.name,
      category_slug: cat.slug,
      category_color: cat.color,
      subcategory_name: sub?.name ?? null,
      subcategory_slug: sub?.slug ?? null,
      access_count: count ?? 0,
    };
  }
  const store = ensureLoaded();
  const found = store.applications.find((a) => a.id === id);
  if (!found) return null;
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error('Kategori tidak ditemukan.');
  let sub: SubcategoryRecord | undefined;
  if (normalizedSubId) {
    sub = (store.subcategories ?? []).find((s) => s.id === normalizedSubId && s.category_id === input.category_id);
    if (!sub) throw new Error('Sub kategori tidak sesuai dengan kategori yang dipilih.');
  }
  found.category_id = input.category_id;
  found.subcategory_id = sub ? sub.id : null;
  found.name = input.name;
  found.description = input.description;
  found.url = input.url;
  found.icon = input.icon;
  found.image_url = input.image_url;
  found.sort_order = input.sort_order;
  found.is_active = input.is_active;
  found.updated_at = nowIso();
  persistStore(store);
  const accessCount = store.access_logs.filter((l) => l.application_id === id).length;
  return {
    ...found,
    subcategory_id: sub ? sub.id : null,
    category_name: cat.name,
    category_slug: cat.slug,
    category_color: cat.color,
    subcategory_name: sub?.name ?? null,
    subcategory_slug: sub?.slug ?? null,
    access_count: accessCount,
  };
}

export async function deleteApplication(id: string): Promise<boolean> {
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from('applications').delete().eq('id', id);
    return !error;
  }
  const store = ensureLoaded();
  const before = store.applications.length;
  store.applications = store.applications.filter((a) => a.id !== id);
  if (store.applications.length === before) return false;
  store.favorites = store.favorites.filter((f) => f.application_id !== id);
  store.access_logs = store.access_logs.filter((l) => l.application_id !== id);
  persistStore(store);
  return true;
}

export async function logApplicationAccess(applicationId: string, userId: string | null): Promise<boolean> {
  if (supabaseAdmin) {
    const { data: app } = await supabaseAdmin
      .from('applications')
      .select('id')
      .eq('id', applicationId)
      .maybeSingle();
    if (!app) return false;
    await supabaseAdmin.from('access_logs').insert({
      application_id: applicationId,
      user_id: userId,
    });
    return true;
  }
  const store = ensureLoaded();
  if (!store.applications.some((a) => a.id === applicationId)) return false;
  store.access_logs.push({
    id: crypto.randomUUID(),
    user_id: userId,
    application_id: applicationId,
    accessed_at: nowIso(),
  });
  persistStore(store);
  return true;
}

// Favorites (strictly per user)
export async function listFavorites(userId: string): Promise<ApplicationWithMeta[]> {
  if (supabaseAdmin) {
    const { data: favs } = await supabaseAdmin
      .from('favorites')
      .select('application_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    const appIds = new Set((favs ?? []).map((f) => f.application_id as string));
    const allApps = await listApplications({ includeInactive: false });
    return allApps.filter((a) => appIds.has(a.id));
  }
  const store = ensureLoaded();
  const userFavs = store.favorites
    .filter((f) => f.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const appIdOrder = new Map(userFavs.map((f, idx) => [f.application_id, idx]));
  const enriched = enrichApplications(
    store.applications.filter((a) => appIdOrder.has(a.id) && a.is_active),
    store.categories,
    store.subcategories ?? [],
    store.access_logs,
  );
  return enriched.sort((a, b) => (appIdOrder.get(a.id) ?? 0) - (appIdOrder.get(b.id) ?? 0));
}

export async function addFavorite(userId: string, applicationId: string): Promise<boolean> {
  if (supabaseAdmin) {
    const { data: app } = await supabaseAdmin
      .from('applications')
      .select('id')
      .eq('id', applicationId)
      .maybeSingle();
    if (!app) return false;
    await supabaseAdmin
      .from('favorites')
      .upsert({ user_id: userId, application_id: applicationId }, { onConflict: 'user_id,application_id' });
    return true;
  }
  const store = ensureLoaded();
  if (!store.applications.some((a) => a.id === applicationId)) return false;
  if (!store.favorites.some((f) => f.user_id === userId && f.application_id === applicationId)) {
    store.favorites.push({
      id: crypto.randomUUID(),
      user_id: userId,
      application_id: applicationId,
      created_at: nowIso(),
    });
    persistStore(store);
  }
  return true;
}

export async function removeFavorite(userId: string, applicationId: string): Promise<void> {
  if (supabaseAdmin) {
    await supabaseAdmin
      .from('favorites')
      .delete()
      .eq('user_id', userId)
      .eq('application_id', applicationId);
    return;
  }
  const store = ensureLoaded();
  store.favorites = store.favorites.filter(
    (f) => !(f.user_id === userId && f.application_id === applicationId),
  );
  persistStore(store);
}

// Announcements
export async function listAnnouncements(includeUnpublished: boolean): Promise<AnnouncementRecord[]> {
  const { announcements } = await readAllDataRaw();
  return announcements
    .filter((a) => includeUnpublished || a.is_published)
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
}

export async function createAnnouncement(input: {
  title: string;
  content: string;
  priority: AnnouncementPriority;
  is_published: boolean;
  published_at?: string;
  created_by: string;
}): Promise<AnnouncementRecord> {
  const pubDate = input.published_at && !Number.isNaN(Date.parse(input.published_at))
    ? new Date(input.published_at).toISOString()
    : nowIso();
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('announcements')
      .insert({
        title: input.title,
        content: input.content,
        priority: input.priority,
        is_published: input.is_published,
        published_at: pubDate,
        created_by: input.created_by,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error('Gagal membuat pengumuman.');
    return data as AnnouncementRecord;
  }
  const store = ensureLoaded();
  const record: AnnouncementRecord = {
    id: crypto.randomUUID(),
    title: input.title,
    content: input.content,
    priority: input.priority,
    is_published: input.is_published,
    published_at: pubDate,
    created_by: input.created_by,
    created_at: nowIso(),
  };
  store.announcements.push(record);
  persistStore(store);
  return record;
}

export async function updateAnnouncement(
  id: string,
  input: {
    title: string;
    content: string;
    priority: AnnouncementPriority;
    is_published: boolean;
    published_at?: string;
  },
): Promise<AnnouncementRecord | null> {
  const pubDate = input.published_at && !Number.isNaN(Date.parse(input.published_at))
    ? new Date(input.published_at).toISOString()
    : undefined;
  if (supabaseAdmin) {
    const payload: Record<string, unknown> = {
      title: input.title,
      content: input.content,
      priority: input.priority,
      is_published: input.is_published,
    };
    if (pubDate) payload.published_at = pubDate;
    const { data, error } = await supabaseAdmin
      .from('announcements')
      .update(payload)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw new Error('Gagal memperbarui pengumuman.');
    return (data as AnnouncementRecord) ?? null;
  }
  const store = ensureLoaded();
  const found = store.announcements.find((a) => a.id === id);
  if (!found) return null;
  found.title = input.title;
  found.content = input.content;
  found.priority = input.priority;
  found.is_published = input.is_published;
  if (pubDate) found.published_at = pubDate;
  persistStore(store);
  return found;
}

export async function deleteAnnouncement(id: string): Promise<boolean> {
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from('announcements').delete().eq('id', id);
    return !error;
  }
  const store = ensureLoaded();
  const before = store.announcements.length;
  store.announcements = store.announcements.filter((a) => a.id !== id);
  if (store.announcements.length === before) return false;
  persistStore(store);
  return true;
}

// Portal Summary & Admin Statistics
export async function getPortalSummary(userId: string | null) {
  const { categories, subcategories, applications, announcements, access_logs } = await readAllDataRaw();
  const activeCategories = enrichCategories(categories, subcategories, applications, access_logs, false);
  const activeCatIds = new Set(activeCategories.map((c) => c.id));
  const activeApps = enrichApplications(
    applications.filter((a) => a.is_active && activeCatIds.has(a.category_id)),
    categories,
    subcategories,
    access_logs,
  );
  const newestApps = [...activeApps]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);
  const popularApps = [...activeApps]
    .sort((a, b) => b.access_count - a.access_count)
    .slice(0, 8);
  const latestAnnouncements = announcements
    .filter((a) => a.is_published)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, 4);

  const now = new Date();
  const monthlyAccess = access_logs.filter((l) => {
    const d = new Date(l.accessed_at);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;

  let favoriteCount = 0;
  let favoriteIds: string[] = [];
  if (userId) {
    const favs = await listFavorites(userId);
    favoriteCount = favs.length;
    favoriteIds = favs.map((f) => f.id);
  }

  return {
    stats: {
      totalCategories: activeCategories.length,
      totalApplications: activeApps.length,
      totalAccess: access_logs.length,
      monthlyAccess,
      favoriteCount,
    },
    categories: activeCategories,
    newestApps,
    popularApps,
    latestAnnouncements,
    favoriteIds,
  };
}

export async function getAdminStats() {
  const [{ categories, subcategories, applications, announcements, access_logs }, users] = await Promise.all([
    readAllDataRaw(),
    listUsers(),
  ]);
  const enrichedCategories = enrichCategories(categories, subcategories, applications, access_logs, true);
  const enrichedApps = enrichApplications(applications, categories, subcategories, access_logs);
  const activeLinks = applications.filter((a) => a.is_active).length;
  const inactiveLinks = applications.length - activeLinks;

  const topApps = [...enrichedApps]
    .sort((a, b) => b.access_count - a.access_count)
    .slice(0, 10);

  // Build 6-month trend
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const now = new Date();
  const monthlyTrend: Array<{ month: string; key: string; accesses: number }> = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyTrend.push({
      month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
      key,
      accesses: 0,
    });
  }
  const trendMap = new Map(monthlyTrend.map((m) => [m.key, m]));
  for (const log of access_logs) {
    const d = new Date(log.accessed_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = trendMap.get(key);
    if (bucket) {
      bucket.accesses++;
    }
  }

  const byCategory = enrichedCategories.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    applications: c.application_count,
    accesses: c.access_count,
  }));

  return {
    totals: {
      totalCategories: categories.length,
      activeCategories: categories.filter((c) => c.is_active).length,
      totalApplications: applications.length,
      activeLinks,
      inactiveLinks,
      totalUsers: users.length,
      totalAnnouncements: announcements.length,
      totalAccess: access_logs.length,
    },
    topApps,
    monthlyTrend,
    byCategory,
    recentApps: [...enrichedApps].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5),
  };
}

// -----------------------------------------------------------------------------
// Supabase Database Settings, Diagnostics, Export & Sync
// -----------------------------------------------------------------------------

const SUPABASE_TABLES: Array<{ name: string; label: string }> = [
  { name: 'profiles', label: 'Profil & Peran Pengguna' },
  { name: 'categories', label: 'Kategori Utama' },
  { name: 'subcategories', label: 'Sub Kategori / Unit' },
  { name: 'applications', label: 'Daftar Link Aplikasi' },
  { name: 'favorites', label: 'Link Favorit Pengguna' },
  { name: 'announcements', label: 'Pengumuman Instansi' },
  { name: 'access_logs', label: 'Riwayat Akses' },
  { name: 'app_settings', label: 'Pengaturan Portal' },
];

function getProjectHostSafe(): string | null {
  if (!SUPABASE_URL) return null;
  try {
    return new URL(SUPABASE_URL).host;
  } catch {
    return null;
  }
}

function sqlLiteral(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}

export async function getDatabaseStatus() {
  const checkedAt = nowIso();
  const hasUrl = Boolean(SUPABASE_URL);
  const urlValid = SUPABASE_URL_VALID;
  const hasAnonKey = Boolean(SUPABASE_ANON_KEY);
  const hasServiceRoleKey = Boolean(SUPABASE_SERVICE_ROLE_KEY);
  const matchedEnvKeys = {
    url: urlResolved.matchedKey,
    anonKey: anonResolved.matchedKey,
    serviceRoleKey: serviceResolved.matchedKey,
  };
  const detectedEnvNames = getDetectedSupabaseEnvNames();
  const localStoreExists = fs.existsSync(STORE_FILE);
  const localStoreSizeBytes = localStoreExists ? fs.statSync(STORE_FILE).size : 0;
  const store = ensureLoaded();

  if (supabaseAdmin) {
    const start = Date.now();
    const tables = await Promise.all(
      SUPABASE_TABLES.map(async (t) => {
        try {
          const { count, error } = await supabaseAdmin!
            .from(t.name)
            .select('*', { count: 'exact', head: true });
          if (error) {
            return {
              name: t.name,
              label: t.label,
              count: null,
              exists: false,
              error: error.message,
            };
          }
          return {
            name: t.name,
            label: t.label,
            count: count ?? 0,
            exists: true,
          };
        } catch (err) {
          return {
            name: t.name,
            label: t.label,
            count: null,
            exists: false,
            error: err instanceof Error ? err.message : 'Gagal mengakses tabel.',
          };
        }
      }),
    );
    const latencyMs = Date.now() - start;
    const readyCount = tables.filter((t) => t.exists).length;
    const schemaReady = readyCount === SUPABASE_TABLES.length;
    const connected = readyCount > 0 || tables.every((t) => !/fetch failed|ENOTFOUND|ECONNREFUSED|Invalid API key/i.test(t.error ?? ''));

    return {
      mode: 'supabase' as const,
      supabaseConfigured: true,
      projectHost: getProjectHostSafe(),
      envFlags: { hasUrl, hasAnonKey, hasServiceRoleKey, urlValid },
      matchedEnvKeys,
      detectedEnvNames,
      connected,
      latencyMs,
      checkedAt,
      localStorePath: 'data/dermaga-store.json',
      localStoreExists,
      localStoreSizeBytes,
      appliedMigrations: store.applied_migrations ?? [],
      tables,
      schemaReady,
      message: !connected
        ? 'Koneksi ke Supabase gagal. Periksa kembali SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (atau Secret Key) di Environment Variables.'
        : schemaReady
          ? `Terhubung ke Supabase PostgreSQL (${latencyMs} ms). Seluruh ${SUPABASE_TABLES.length} tabel siap digunakan.`
          : `Terhubung ke Supabase (${latencyMs} ms), namun baru ${readyCount}/${SUPABASE_TABLES.length} tabel tersedia. Jalankan skrip schema.sql di Supabase SQL Editor.`,
    };
  }

  const localCounts: Record<string, number> = {
    profiles: store.profiles.length,
    categories: store.categories.length,
    subcategories: (store.subcategories ?? []).length,
    applications: store.applications.length,
    favorites: store.favorites.length,
    announcements: store.announcements.length,
    access_logs: store.access_logs.length,
    app_settings: 1,
  };

  let statusMessage =
    'Berjalan dalam mode penyimpanan lokal persisten (data/dermaga-store.json). Tambahkan variabel Supabase di Secrets untuk beralih ke PostgreSQL.';
  if (hasUrl && !urlValid) {
    statusMessage =
      'Format SUPABASE_URL tidak valid. Gunakan Project URL berformat https://xxxx.supabase.co (bukan link postgresql://).';
  } else if (hasUrl && !hasServiceRoleKey) {
    statusMessage = hasAnonKey
      ? 'SUPABASE_URL dan Anon/Publishable Key sudah terbaca, namun SUPABASE_SERVICE_ROLE_KEY (Secret Key) belum terbaca oleh server. Pastikan namanya tepat lalu Restart server.'
      : 'SUPABASE_URL sudah terbaca, namun SUPABASE_ANON_KEY dan SUPABASE_SERVICE_ROLE_KEY belum terbaca oleh server. Periksa nama variabel di Environment Variables Hostinger/Secrets lalu Restart server.';
  } else if (!hasUrl && (hasAnonKey || hasServiceRoleKey)) {
    statusMessage =
      'Key Supabase sudah terbaca, namun SUPABASE_URL belum terisi atau belum valid.';
  }

  return {
    mode: 'local' as const,
    supabaseConfigured: false,
    projectHost: getProjectHostSafe(),
    envFlags: { hasUrl, hasAnonKey, hasServiceRoleKey, urlValid },
    matchedEnvKeys,
    detectedEnvNames,
    connected: true,
    latencyMs: 0,
    checkedAt,
    localStorePath: 'data/dermaga-store.json',
    localStoreExists,
    localStoreSizeBytes,
    appliedMigrations: store.applied_migrations ?? [],
    tables: SUPABASE_TABLES.map((t) => ({
      name: t.name,
      label: t.label,
      count: localCounts[t.name] ?? 0,
      exists: true,
    })),
    schemaReady: true,
    message: statusMessage,
  };
}

export function readSupabaseSqlFile(kind: 'schema' | 'seed'): { filename: string; content: string } {
  const safeMap = {
    schema: 'schema.sql',
    seed: 'seed.sql',
  } as const;
  const filename = safeMap[kind];
  const fullPath = path.resolve(process.cwd(), 'supabase', filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Berkas ${filename} tidak ditemukan.`);
  }
  return {
    filename,
    content: fs.readFileSync(fullPath, 'utf8'),
  };
}

export async function buildPortalBackupJson() {
  const [{ categories, subcategories, applications, announcements }, settings] = await Promise.all([
    readAllDataRaw(),
    getSettings(),
  ]);
  return {
    exported_at: nowIso(),
    source_mode: supabaseAdmin ? 'supabase' : 'local',
    portal: settings.portal_name,
    app_settings: settings,
    categories,
    subcategories,
    applications,
    announcements,
  };
}

export async function buildPortalExportSql(): Promise<string> {
  const backup = await buildPortalBackupJson();
  const lines: string[] = [
    '-- =============================================================================',
    '-- DERMAGA LINK — Ekspor Data Portal Saat Ini (Idempotent PostgreSQL SQL)',
    `-- Dibuat pada: ${backup.exported_at}`,
    `-- Sumber data: ${backup.source_mode === 'supabase' ? 'Supabase PostgreSQL' : 'Penyimpanan Lokal JSON'}`,
    '-- Catatan: Jalankan schema.sql terlebih dahulu sebelum menjalankan skrip ini.',
    '-- =============================================================================',
    '',
    'begin;',
    '',
    '-- 1. Pengaturan Portal',
    `insert into public.app_settings (id, portal_name, tagline, institution_name, institution_address, contact_email, contact_phone) values (1, ${sqlLiteral(backup.app_settings.portal_name)}, ${sqlLiteral(backup.app_settings.tagline)}, ${sqlLiteral(backup.app_settings.institution_name)}, ${sqlLiteral(backup.app_settings.institution_address)}, ${sqlLiteral(backup.app_settings.contact_email)}, ${sqlLiteral(backup.app_settings.contact_phone)})`,
    'on conflict (id) do update set portal_name = excluded.portal_name, tagline = excluded.tagline, institution_name = excluded.institution_name, institution_address = excluded.institution_address, contact_email = excluded.contact_email, contact_phone = excluded.contact_phone;',
    '',
    '-- 2. Kategori Utama',
  ];

  for (const c of backup.categories) {
    lines.push(
      `insert into public.categories (id, name, slug, description, icon, color, sort_order, is_active) values (${sqlLiteral(c.id)}, ${sqlLiteral(c.name)}, ${sqlLiteral(c.slug)}, ${sqlLiteral(c.description)}, ${sqlLiteral(c.icon)}, ${sqlLiteral(c.color)}, ${sqlLiteral(c.sort_order)}, ${sqlLiteral(c.is_active)}) on conflict (id) do update set name = excluded.name, slug = excluded.slug, description = excluded.description, icon = excluded.icon, color = excluded.color, sort_order = excluded.sort_order, is_active = excluded.is_active;`,
    );
  }

  lines.push('', '-- 3. Sub Kategori / Unit');
  for (const s of backup.subcategories) {
    lines.push(
      `insert into public.subcategories (id, category_id, name, slug, description, sort_order, is_active) values (${sqlLiteral(s.id)}, ${sqlLiteral(s.category_id)}, ${sqlLiteral(s.name)}, ${sqlLiteral(s.slug)}, ${sqlLiteral(s.description)}, ${sqlLiteral(s.sort_order)}, ${sqlLiteral(s.is_active)}) on conflict (id) do update set category_id = excluded.category_id, name = excluded.name, slug = excluded.slug, description = excluded.description, sort_order = excluded.sort_order, is_active = excluded.is_active;`,
    );
  }

  lines.push('', '-- 4. Daftar Link Aplikasi');
  for (const a of backup.applications) {
    lines.push(
      `insert into public.applications (id, category_id, subcategory_id, name, description, url, icon, image_url, is_active, sort_order) values (${sqlLiteral(a.id)}, ${sqlLiteral(a.category_id)}, ${sqlLiteral(a.subcategory_id ?? null)}, ${sqlLiteral(a.name)}, ${sqlLiteral(a.description)}, ${sqlLiteral(a.url)}, ${sqlLiteral(a.icon)}, ${sqlLiteral(a.image_url)}, ${sqlLiteral(a.is_active)}, ${sqlLiteral(a.sort_order)}) on conflict (id) do update set category_id = excluded.category_id, subcategory_id = excluded.subcategory_id, name = excluded.name, description = excluded.description, url = excluded.url, icon = excluded.icon, image_url = excluded.image_url, is_active = excluded.is_active, sort_order = excluded.sort_order;`,
    );
  }

  lines.push('', '-- 5. Pengumuman');
  for (const n of backup.announcements) {
    lines.push(
      `insert into public.announcements (id, title, content, priority, is_published, published_at) values (${sqlLiteral(n.id)}, ${sqlLiteral(n.title)}, ${sqlLiteral(n.content)}, ${sqlLiteral(n.priority)}, ${sqlLiteral(n.is_published)}, ${sqlLiteral(n.published_at)}) on conflict (id) do update set title = excluded.title, content = excluded.content, priority = excluded.priority, is_published = excluded.is_published, published_at = excluded.published_at;`,
    );
  }

  lines.push('', 'commit;', '');
  return lines.join('\n');
}

export async function syncLocalDataToSupabase() {
  if (!supabaseAdmin) {
    throw new Error('Supabase belum dikonfigurasi pada server. Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY terlebih dahulu.');
  }
  const store = ensureLoaded();

  const settingsPayload = {
    id: 1,
    portal_name: store.app_settings.portal_name,
    tagline: store.app_settings.tagline,
    institution_name: store.app_settings.institution_name,
    institution_address: store.app_settings.institution_address,
    contact_email: store.app_settings.contact_email,
    contact_phone: store.app_settings.contact_phone,
    updated_at: nowIso(),
  };
  const { error: settingsErr } = await supabaseAdmin.from('app_settings').upsert(settingsPayload, { onConflict: 'id' });
  if (settingsErr) throw new Error(`Gagal menyinkronkan app_settings: ${settingsErr.message}`);

  if (store.categories.length > 0) {
    const catRows = store.categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      icon: c.icon,
      color: c.color,
      sort_order: c.sort_order,
      is_active: c.is_active,
    }));
    const { error } = await supabaseAdmin.from('categories').upsert(catRows, { onConflict: 'id' });
    if (error) throw new Error(`Gagal menyinkronkan categories: ${error.message}`);
  }

  const subs = store.subcategories ?? [];
  if (subs.length > 0) {
    const subRows = subs.map((s) => ({
      id: s.id,
      category_id: s.category_id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      sort_order: s.sort_order,
      is_active: s.is_active,
    }));
    const { error } = await supabaseAdmin.from('subcategories').upsert(subRows, { onConflict: 'id' });
    if (error) throw new Error(`Gagal menyinkronkan subcategories: ${error.message}`);
  }

  if (store.applications.length > 0) {
    const appRows = store.applications.map((a) => ({
      id: a.id,
      category_id: a.category_id,
      subcategory_id: a.subcategory_id ?? null,
      name: a.name,
      description: a.description,
      url: a.url,
      icon: a.icon,
      image_url: a.image_url,
      is_active: a.is_active,
      sort_order: a.sort_order,
    }));
    const { error } = await supabaseAdmin.from('applications').upsert(appRows, { onConflict: 'id' });
    if (error) throw new Error(`Gagal menyinkronkan applications: ${error.message}`);
  }

  if (store.announcements.length > 0) {
    const annRows = store.announcements.map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      priority: n.priority,
      is_published: n.is_published,
      published_at: n.published_at,
    }));
    const { error } = await supabaseAdmin.from('announcements').upsert(annRows, { onConflict: 'id' });
    if (error) throw new Error(`Gagal menyinkronkan announcements: ${error.message}`);
  }

  return {
    ok: true,
    synced: {
      settings: true,
      categories: store.categories.length,
      subcategories: subs.length,
      applications: store.applications.length,
      announcements: store.announcements.length,
    },
    message: `Sinkronisasi selesai: ${store.categories.length} kategori, ${subs.length} unit, ${store.applications.length} link aplikasi, dan ${store.announcements.length} pengumuman telah diperbarui di Supabase.`,
  };
}

