// server.ts
import "dotenv/config";
import express from "express";
import fs2 from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// server/routes.ts
import { Router } from "express";

// server/security.ts
import crypto from "node:crypto";
import { z } from "zod";
var EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  const configured = process.env["SESSION_SECRET"]?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith("scrypt:")) {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 3) {
    return false;
  }
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexKey, "hex");
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}
function safeCompareSecret(input, expected) {
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}
function signSessionToken(userId, email) {
  const payload = {
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1e3) + 60 * 60 * 12
    // 12 hours
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(encodedPayload).digest("base64url");
  return `${encodedPayload}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) {
    return null;
  }
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encodedPayload).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (!payload.sub || !payload.email || typeof payload.exp !== "number") {
      return null;
    }
    if (payload.exp < Math.floor(Date.now() / 1e3)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
function sanitizeProfile(profile) {
  return {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    role: profile.role,
    unit: profile.unit,
    avatar_url: profile.avatar_url,
    created_at: profile.created_at
  };
}
function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "kategori";
}
function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function isSafeImageUrlOrDataUri(raw) {
  if (!raw || raw.trim() === "") {
    return true;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith("data:")) {
    if (trimmed.length > 75e4) {
      return false;
    }
    return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  }
  return isSafeHttpUrl(trimmed);
}
var loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid").max(180),
  password: z.string().min(1, "Kata sandi wajib diisi").max(200)
});
var registerSchema = z.object({
  full_name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(120),
  email: z.string().trim().email("Format email tidak valid").max(180),
  unit: z.string().trim().min(2, "Unit kerja wajib diisi").max(100),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(200)
});
var setupAdminSchema = z.object({
  full_name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(120),
  email: z.string().trim().email("Format email tidak valid").max(180),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(200)
});
var categorySchema = z.object({
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter").max(60),
  slug: z.string().trim().max(60).optional(),
  description: z.string().trim().max(320).default(""),
  icon: z.string().trim().min(1).max(40).default("Folder"),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, "Format warna hex tidak valid (contoh: #0E5CAD)").default("#0E5CAD"),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true)
});
var subcategorySchema = z.object({
  category_id: z.string().trim().min(1, "Kategori induk wajib dipilih"),
  name: z.string().trim().min(2, "Nama sub kategori / unit minimal 2 karakter").max(80),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(320).default(""),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true)
});
var applicationSchema = z.object({
  category_id: z.string().trim().min(1, "Kategori wajib dipilih"),
  subcategory_id: z.string().trim().nullable().optional(),
  name: z.string().trim().min(2, "Nama aplikasi minimal 2 karakter").max(100),
  description: z.string().trim().max(400).default(""),
  url: z.string().trim().min(1, "URL wajib diisi").max(600).refine(isSafeHttpUrl, "URL harus diawali http:// atau https:// yang valid"),
  icon: z.string().trim().min(1).max(40).default("Globe"),
  image_url: z.string().trim().nullable().optional().refine((val) => isSafeImageUrlOrDataUri(val), "Gambar harus berupa URL http/https atau file PNG/JPG/WebP maksimal 500KB"),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true)
});
var announcementSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter").max(180),
  content: z.string().trim().min(5, "Isi pengumuman minimal 5 karakter").max(4e3),
  priority: z.enum(["tinggi", "sedang", "rendah"]).default("sedang"),
  is_published: z.boolean().default(true),
  published_at: z.string().trim().optional()
});
var settingsSchema = z.object({
  portal_name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(2).max(160),
  institution_name: z.string().trim().min(2).max(140),
  institution_address: z.string().trim().min(2).max(260),
  contact_email: z.string().trim().email().max(180),
  contact_phone: z.string().trim().min(3).max(40)
});
var createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  unit: z.string().trim().min(2).max(100),
  role: z.enum(["super_admin", "admin", "pegawai"]),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(200)
});
var updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  unit: z.string().trim().min(2).max(100).optional(),
  role: z.enum(["super_admin", "admin", "pegawai"]).optional(),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(200).optional()
});
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}
function createAuthMiddleware(getProfileById2) {
  const optionalAuth2 = async (req, _res, next) => {
    const token = extractBearerToken(req);
    if (!token) {
      next();
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      next();
      return;
    }
    try {
      const profile = await getProfileById2(payload.sub);
      if (profile) {
        req.authUser = profile;
      }
    } catch {
    }
    next();
  };
  const requireAuth2 = async (req, res, next) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: "Silakan masuk terlebih dahulu." });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." });
      return;
    }
    try {
      const profile = await getProfileById2(payload.sub);
      if (!profile) {
        res.status(401).json({ error: "Akun tidak ditemukan." });
        return;
      }
      req.authUser = profile;
      next();
    } catch {
      res.status(500).json({ error: "Gagal memverifikasi sesi pengguna." });
    }
  };
  const requireRole2 = (...allowed) => {
    return async (req, res, next) => {
      await requireAuth2(req, res, () => {
        if (!req.authUser || !allowed.includes(req.authUser.role)) {
          res.status(403).json({ error: "Anda tidak memiliki izin untuk mengakses sumber daya ini." });
          return;
        }
        next();
      });
    };
  };
  return { optionalAuth: optionalAuth2, requireAuth: requireAuth2, requireRole: requireRole2 };
}

// server/store.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
function cleanEnvValue(raw) {
  if (!raw) return "";
  return raw.replace(/^\uFEFF/, "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim().replace(/^(['"])(.*)\1$/, "$2").trim();
}
var STORE_DIR = path.dirname(fileURLToPath(import.meta.url));
var ENV_CANDIDATES = Array.from(
  /* @__PURE__ */ new Set([
    path.resolve(process.cwd(), ".env"),
    path.resolve(STORE_DIR, ".env"),
    path.resolve(STORE_DIR, "..", ".env"),
    path.resolve(process.cwd(), "..", ".env"),
    path.resolve(STORE_DIR, "..", "..", ".env")
  ])
);
for (const envPath of ENV_CANDIDATES) {
  if (!fs.existsSync(envPath)) continue;
  try {
    const parsed = dotenv.parse(fs.readFileSync(envPath, "utf8"));
    for (const [rawKey, rawVal] of Object.entries(parsed)) {
      const key = rawKey.replace(/^\uFEFF/, "").trim();
      if (!key) continue;
      if (!cleanEnvValue(process.env[key]) && cleanEnvValue(rawVal)) {
        process.env[key] = cleanEnvValue(rawVal);
      }
    }
  } catch {
    dotenv.config({ path: envPath, override: false });
  }
}
var DATA_DIR = fs.existsSync(path.resolve(process.cwd(), "data")) ? path.resolve(process.cwd(), "data") : path.resolve(STORE_DIR, "data");
var STORE_FILE = path.join(DATA_DIR, "dermaga-store.json");
function readFirstEnv(keys) {
  for (const k of keys) {
    const val = cleanEnvValue(process.env[k]);
    if (val) return { value: val, matchedKey: k };
  }
  const normalizedTargets = new Set(keys.map((k) => k.toUpperCase()));
  for (const [envKey, envVal] of Object.entries(process.env)) {
    const cleanedKey = envKey.replace(/^\uFEFF/, "").trim().toUpperCase();
    if (normalizedTargets.has(cleanedKey)) {
      const val = cleanEnvValue(envVal);
      if (val) return { value: val, matchedKey: envKey.trim() };
    }
  }
  return { value: "", matchedKey: null };
}
var URL_ENV_ALIASES = [
  "SUPABASE_URL",
  "VITE_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "PUBLIC_SUPABASE_URL"
];
var ANON_ENV_ALIASES = [
  "SUPABASE_ANON_KEY",
  "VITE_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_KEY"
];
var SERVICE_ENV_ALIASES = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_SERVICE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE",
  "SERVICE_ROLE_KEY"
];
var urlResolved = readFirstEnv(URL_ENV_ALIASES);
var anonResolved = readFirstEnv(ANON_ENV_ALIASES);
var serviceResolved = readFirstEnv(SERVICE_ENV_ALIASES);
function normalizeSupabaseUrl(raw) {
  const trimmed = raw.replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}
var SUPABASE_URL = normalizeSupabaseUrl(urlResolved.value).replace(/\s+/g, "");
var SUPABASE_ANON_KEY = anonResolved.value.replace(/\s+/g, "");
var SUPABASE_SERVICE_ROLE_KEY = serviceResolved.value.replace(/\s+/g, "");
function isValidHttpUrl(raw) {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
var SUPABASE_URL_VALID = isValidHttpUrl(SUPABASE_URL);
var isSupabaseConfigured = Boolean(SUPABASE_URL_VALID && SUPABASE_SERVICE_ROLE_KEY);
var NoopWebSocket = class {
  constructor() {
    this.readyState = 3;
  }
  static {
    this.CONNECTING = 0;
  }
  static {
    this.OPEN = 1;
  }
  static {
    this.CLOSING = 2;
  }
  static {
    this.CLOSED = 3;
  }
  send() {
  }
  close() {
  }
  addEventListener() {
  }
  removeEventListener() {
  }
};
function createSupabaseServerClient(url, key) {
  const hasNativeWs = typeof globalThis.WebSocket === "function";
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...hasNativeWs ? {} : { realtime: { transport: NoopWebSocket } }
  });
}
var supabaseAdmin = null;
var supabaseInitError = null;
if (isSupabaseConfigured) {
  try {
    supabaseAdmin = createSupabaseServerClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  } catch (err) {
    supabaseInitError = err instanceof Error ? err.message : String(err);
    console.error("Gagal menginisialisasi klien Supabase:", supabaseInitError);
    supabaseAdmin = null;
  }
}
function getDetectedSupabaseEnvNames() {
  return Object.keys(process.env).filter((k) => /SUPA|SERVICE_ROLE|ANON_KEY|PUBLISHABLE/i.test(k) && Boolean(cleanEnvValue(process.env[k]))).sort();
}
function detectKeyFormat(key) {
  if (!key) return "missing";
  if (key.startsWith("sb_secret_")) return "sb_secret";
  if (key.startsWith("sb_publishable_")) return "sb_publishable";
  if (key.startsWith("eyJ")) return "jwt";
  return "other";
}
function detectJwtRoleClaim(key) {
  if (!key.startsWith("eyJ")) return null;
  try {
    const parts = key.split(".");
    if (parts.length < 2) return null;
    const decoded = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed = JSON.parse(decoded);
    return typeof parsed.role === "string" ? parsed.role : null;
  } catch {
    return null;
  }
}
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function buildInitialSeed() {
  const now = /* @__PURE__ */ new Date();
  const daysAgo = (days) => new Date(now.getTime() - days * 864e5).toISOString();
  const catAdmenId = "11111111-1111-4111-8111-111111111101";
  const catUkmId = "11111111-1111-4111-8111-111111111102";
  const catUkpId = "11111111-1111-4111-8111-111111111103";
  const catMutuId = "11111111-1111-4111-8111-111111111104";
  const catDatinId = "11111111-1111-4111-8111-111111111105";
  const catPemerintahId = "11111111-1111-4111-8111-111111111106";
  const categories = [
    {
      id: catAdmenId,
      name: "ADMEN",
      slug: "admen",
      description: "Administrasi dan Manajemen \u2014 Kepegawaian, Keuangan, Pengadaan, Arsip & Persuratan.",
      icon: "Building2",
      color: "#0D84F6",
      sort_order: 1,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5)
    },
    {
      id: catUkmId,
      name: "UKM",
      slug: "ukm",
      description: "Upaya Kesehatan Masyarakat \u2014 Gizi, KIA, Imunisasi, Promkes, dan Kesehatan Lingkungan.",
      icon: "HeartHandshake",
      color: "#14A463",
      sort_order: 2,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5)
    },
    {
      id: catUkpId,
      name: "UKP",
      slug: "ukp",
      description: "Upaya Kesehatan Perseorangan \u2014 Rekam Medis, Layanan Klinis, Farmasi, dan Laboratorium.",
      icon: "Stethoscope",
      color: "#F97316",
      sort_order: 3,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5)
    },
    {
      id: catMutuId,
      name: "MUTU",
      slug: "mutu",
      description: "Manajemen Mutu \u2014 Akreditasi Puskesmas, Indikator Mutu, Keselamatan Pasien, dan Audit.",
      icon: "ShieldCheck",
      color: "#7C3AED",
      sort_order: 4,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5)
    },
    {
      id: catDatinId,
      name: "DATIN",
      slug: "datin",
      description: "Data dan Informasi \u2014 Pelaporan Terpadu, Dashboard Kinerja, Integrasi SatuSehat & Statistik.",
      icon: "BarChart3",
      color: "#E11D74",
      sort_order: 5,
      is_active: true,
      created_at: daysAgo(120),
      updated_at: daysAgo(5)
    },
    {
      id: catPemerintahId,
      name: "PEMERINTAH",
      slug: "pemerintah",
      description: "Layanan & aplikasi resmi Pemerintah Pusat, Kementerian, dan Pemerintah Provinsi DKI Jakarta.",
      icon: "Landmark",
      color: "#0891B2",
      sort_order: 6,
      is_active: true,
      created_at: daysAgo(1),
      updated_at: daysAgo(1)
    }
  ];
  const applications = [
    {
      id: "22222222-2222-4222-8222-222222222201",
      category_id: catAdmenId,
      name: "SiSDMK Kemenkes",
      description: "Sistem Informasi Sumber Daya Manusia Kesehatan untuk pemutakhiran data pegawai.",
      url: "https://sisdmk.kemkes.go.id",
      icon: "Users",
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(90),
      updated_at: daysAgo(2)
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      category_id: catAdmenId,
      name: "e-Kinerja BKN",
      description: "Pengelolaan dan penilaian kinerja pegawai ASN secara digital dan terintegrasi.",
      url: "https://kinerja.bkn.go.id",
      icon: "ClipboardCheck",
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(88),
      updated_at: daysAgo(3)
    },
    {
      id: "22222222-2222-4222-8222-222222222203",
      category_id: catAdmenId,
      name: "SIPD Kemendagri",
      description: "Sistem Informasi Pemerintahan Daerah untuk perencanaan, RBA, dan penatausahaan keuangan.",
      url: "https://sipd.kemendagri.go.id",
      icon: "Wallet",
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(85),
      updated_at: daysAgo(6)
    },
    {
      id: "22222222-2222-4222-8222-222222222204",
      category_id: catAdmenId,
      name: "SiRUP LKPP",
      description: "Sistem Informasi Rencana Umum Pengadaan barang dan jasa pemerintah.",
      url: "https://sirup.lkpp.go.id",
      icon: "ShoppingCart",
      image_url: null,
      is_active: true,
      sort_order: 4,
      created_by: null,
      created_at: daysAgo(82),
      updated_at: daysAgo(8)
    },
    {
      id: "22222222-2222-4222-8222-222222222205",
      category_id: catAdmenId,
      name: "e-Purchasing",
      description: "Katalog elektronik pengadaan kebutuhan operasional dan alat kesehatan Puskesmas.",
      url: "https://e-katalog.lkpp.go.id",
      icon: "PackageCheck",
      image_url: null,
      is_active: true,
      sort_order: 5,
      created_by: null,
      created_at: daysAgo(70),
      updated_at: daysAgo(10)
    },
    {
      id: "22222222-2222-4222-8222-222222222206",
      category_id: catAdmenId,
      name: "SiTuntas",
      description: "Sistem pengelolaan dokumen SPJ, verifikasi keuangan, dan arsip administrasi.",
      url: "https://situntas.kemkes.go.id",
      icon: "FileText",
      image_url: null,
      is_active: true,
      sort_order: 6,
      created_by: null,
      created_at: daysAgo(14),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222207",
      category_id: catUkmId,
      name: "Dermaga Gizi",
      description: "Pemantauan status gizi balita, ibu hamil, dan intervensi stunting wilayah kepulauan.",
      url: "https://sigiziterpadu.kemkes.go.id",
      icon: "Leaf",
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(60),
      updated_at: daysAgo(4)
    },
    {
      id: "22222222-2222-4222-8222-222222222208",
      category_id: catUkmId,
      name: "ASIK Imunisasi",
      description: "Aplikasi Sehat Indonesiaku untuk pencatatan imunisasi rutin dan skrining PTM.",
      url: "https://sehatindonesiaku.kemkes.go.id",
      icon: "Syringe",
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(55),
      updated_at: daysAgo(7)
    },
    {
      id: "22222222-2222-4222-8222-222222222209",
      category_id: catUkmId,
      name: "SIMILA",
      description: "Sistem informasi kesehatan ibu, bayi, dan pemantauan KIA lintas pulau.",
      url: "https://kesga.kemkes.go.id",
      icon: "Baby",
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(8),
      updated_at: daysAgo(2)
    },
    {
      id: "22222222-2222-4222-8222-222222222210",
      category_id: catUkmId,
      name: "SISMAL Malaria",
      description: "Pelaporan surveilans kasus malaria dan pengendalian vektor wilayah pesisir.",
      url: "https://sismal.kemkes.go.id",
      icon: "Activity",
      image_url: null,
      is_active: true,
      sort_order: 4,
      created_by: null,
      created_at: daysAgo(48),
      updated_at: daysAgo(12)
    },
    {
      id: "22222222-2222-4222-8222-222222222211",
      category_id: catUkpId,
      name: "e-Puskesmas",
      description: "Rekam medis elektronik (RME) pelayanan rawat jalan, IGD, farmasi, dan laboratorium.",
      url: "https://epuskesmas.id",
      icon: "HeartPulse",
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(95),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222212",
      category_id: catUkpId,
      name: "PCare BPJS",
      description: "Primary Care BPJS Kesehatan untuk pendaftaran, rujukan, dan klaim peserta JKN.",
      url: "https://pcarejkn.bpjs-kesehatan.go.id",
      icon: "CreditCard",
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(92),
      updated_at: daysAgo(2)
    },
    {
      id: "22222222-2222-4222-8222-222222222213",
      category_id: catUkpId,
      name: "SATUSEHAT Platform",
      description: "Integrasi data rekam medis elektronik dan resume kesehatan nasional.",
      url: "https://satusehat.kemkes.go.id",
      icon: "Globe",
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(5),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222214",
      category_id: catMutuId,
      name: "INM Kemenkes",
      description: "Pelaporan Indikator Nasional Mutu dan survei kepuasan masyarakat Puskesmas.",
      url: "https://mutufasyankes.kemkes.go.id",
      icon: "Award",
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(62),
      updated_at: daysAgo(4)
    },
    {
      id: "22222222-2222-4222-8222-222222222215",
      category_id: catMutuId,
      name: "DFO & Akreditasi",
      description: "Pengelolaan dokumen registrasi fasilitas kesehatan dan tindak lanjut audit akreditasi.",
      url: "https://dfo.kemkes.go.id",
      icon: "FolderCheck",
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(44),
      updated_at: daysAgo(6)
    },
    {
      id: "22222222-2222-4222-8222-222222222216",
      category_id: catMutuId,
      name: "Pelaporan IKP",
      description: "Pelaporan insiden keselamatan pasien dan manajemen risiko fasilitas kesehatan.",
      url: "https://mutufasyankes.kemkes.go.id/simar",
      icon: "ShieldAlert",
      image_url: null,
      is_active: false,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(30),
      updated_at: daysAgo(10)
    },
    {
      id: "22222222-2222-4222-8222-222222222217",
      category_id: catDatinId,
      name: "Ombak Digital Selautan",
      description: "Dashboard eksekutif capaian indikator dan statistik layanan Puskesmas Kepulauan Seribu Selatan.",
      url: "https://data.jakarta.go.id",
      icon: "Waves",
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(3),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222218",
      category_id: catDatinId,
      name: "Satu Data Kesehatan",
      description: "Portal referensi terbuka dan repositori statistik kesehatan DKI Jakarta.",
      url: "https://satudata.kemkes.go.id",
      icon: "Database",
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(2),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222219",
      category_id: catPemerintahId,
      name: "Portal Pemprov DKI",
      description: "Portal resmi layanan publik, informasi kebijakan, dan berita Pemerintah Provinsi DKI Jakarta.",
      url: "https://jakarta.go.id",
      icon: "Landmark",
      image_url: null,
      is_active: true,
      sort_order: 1,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222220",
      category_id: catPemerintahId,
      name: "Kementerian Kesehatan RI",
      description: "Portal resmi informasi kesehatan nasional, regulasi Permenkes, dan layanan Kemenkes.",
      url: "https://kemkes.go.id",
      icon: "Globe",
      image_url: null,
      is_active: true,
      sort_order: 2,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222221",
      category_id: catPemerintahId,
      name: "MyASN BKN",
      description: "Layanan kepegawaian mandiri Aparatur Sipil Negara dari Badan Kepegawaian Negara.",
      url: "https://myasn.bkn.go.id",
      icon: "Users",
      image_url: null,
      is_active: true,
      sort_order: 3,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      category_id: catPemerintahId,
      name: "JDIH DKI Jakarta",
      description: "Jaringan Dokumentasi dan Informasi Hukum \u2014 Pergub, Kepgub, dan regulasi daerah.",
      url: "https://jdih.jakarta.go.id",
      icon: "BookOpen",
      image_url: null,
      is_active: true,
      sort_order: 4,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1)
    },
    {
      id: "22222222-2222-4222-8222-222222222223",
      category_id: catPemerintahId,
      name: "SP4N-LAPOR!",
      description: "Layanan aspirasi dan pengaduan online rakyat terintegrasi secara nasional.",
      url: "https://lapor.go.id",
      icon: "ShieldCheck",
      image_url: null,
      is_active: true,
      sort_order: 5,
      created_by: null,
      created_at: daysAgo(1),
      updated_at: daysAgo(1)
    }
  ];
  const announcements = [
    {
      id: "33333333-3333-4333-8333-333333333301",
      title: "Pemutakhiran Data Pegawai Tahun 2026",
      content: "Dalam rangka validasi data kepegawaian dan persiapan akreditasi Puskesmas Kepulauan Seribu Selatan, seluruh pegawai dimohon untuk segera melakukan pemutakhiran data diri, STR/SIP terbaru, dan riwayat diklat pada aplikasi SiSDMK serta e-Kinerja BKN paling lambat tanggal 30 Desember 2026.\n\nBagi pegawai yang mengalami kendala akses akun, silakan menghubungi Subbag Kepegawaian pada jam kerja.",
      priority: "tinggi",
      is_published: true,
      published_at: daysAgo(9),
      created_by: null,
      created_at: daysAgo(9)
    },
    {
      id: "33333333-3333-4333-8333-333333333302",
      title: "Progress Evaluasi SOTK Puskesmas",
      content: "Telah dilaksanakan rapat koordinasi penyelarasan Struktur Organisasi dan Tata Kerja (SOTK) layanan berbasis klaster bersama penanggung jawab ADMEN, UKM, UKP, Mutu, dan Datin.\n\nSeluruh tim diharapkan meninjau pembagian tugas terbaru dan menyampaikan masukan melalui koordinator masing-masing.",
      priority: "sedang",
      is_published: true,
      published_at: daysAgo(11),
      created_by: null,
      created_at: daysAgo(11)
    },
    {
      id: "33333333-3333-4333-8333-333333333303",
      title: "Persiapan Re-Akreditasi Tahun 2027",
      content: "Seluruh pokja akreditasi diminta mulai melakukan inventarisasi bukti dukung, SOP terbaru, dan capaian Indikator Nasional Mutu (INM) triwulan IV. Dokumen pendukung dapat diakses dan dikelola melalui tautan resmi pada kategori MUTU.",
      priority: "tinggi",
      is_published: true,
      published_at: daysAgo(15),
      created_by: null,
      created_at: daysAgo(15)
    },
    {
      id: "33333333-3333-4333-8333-333333333304",
      title: "Sosialisasi Portal Dermaga Link",
      content: "Seluruh aplikasi sistem informasi internal maupun kementerian kini terpusat di portal Dermaga Link. Gunakan fitur Link Favorit setelah masuk ke akun Anda agar aplikasi harian lebih cepat dijangkau.",
      priority: "rendah",
      is_published: true,
      published_at: daysAgo(20),
      created_by: null,
      created_at: daysAgo(20)
    }
  ];
  const weights = [
    ["22222222-2222-4222-8222-222222222201", 28],
    ["22222222-2222-4222-8222-222222222202", 24],
    ["22222222-2222-4222-8222-222222222211", 38],
    ["22222222-2222-4222-8222-222222222212", 31],
    ["22222222-2222-4222-8222-222222222206", 19],
    ["22222222-2222-4222-8222-222222222207", 21],
    ["22222222-2222-4222-8222-222222222208", 17],
    ["22222222-2222-4222-8222-222222222213", 22],
    ["22222222-2222-4222-8222-222222222214", 15],
    ["22222222-2222-4222-8222-222222222217", 26],
    ["22222222-2222-4222-8222-222222222203", 14],
    ["22222222-2222-4222-8222-222222222204", 12],
    ["22222222-2222-4222-8222-222222222209", 16],
    ["22222222-2222-4222-8222-222222222215", 11],
    ["22222222-2222-4222-8222-222222222218", 13]
  ];
  const access_logs = [];
  let seq = 0;
  for (const [appId, count] of weights) {
    for (let i = 0; i < count; i++) {
      seq++;
      const monthOffset = i % 6;
      const adjustedMonth = monthOffset === 5 ? i % 3 : monthOffset;
      const d = new Date(now.getFullYear(), now.getMonth() - adjustedMonth, Math.max(1, 26 - i % 24), 9 + i % 7, seq * 7 % 60);
      if (d > now) {
        d.setTime(now.getTime() - (i + 1) * 36e5);
      }
      access_logs.push({
        id: crypto2.randomUUID(),
        user_id: null,
        application_id: appId,
        accessed_at: d.toISOString()
      });
    }
  }
  const subcategories = buildDefaultSubcategories(daysAgo(90));
  const applicationsWithSubs = applications.map((app) => ({
    ...app,
    subcategory_id: DEFAULT_APP_SUBCATEGORY_MAP[app.id] ?? null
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
      portal_name: "Dermaga Link",
      tagline: "Satu Pintu, Banyak Akses.",
      institution_name: "Puskesmas Kepulauan Seribu Selatan",
      institution_address: "Jl. Raya Pulau Tidung, Kepulauan Seribu Selatan, DKI Jakarta",
      contact_email: "kepegawaianpkmseribuselatan@gmail.com",
      contact_phone: "(021) 5012-3456",
      updated_at: nowIso()
    },
    admin_claimed: false,
    applied_migrations: ["pemerintah_and_vibrant_palette_v1", "subcategories_v1"]
  };
}
var DEFAULT_APP_SUBCATEGORY_MAP = {
  // ADMEN
  "22222222-2222-4222-8222-222222222201": "44444444-4444-4444-8444-444444444101",
  // SiSDMK -> Kepegawaian
  "22222222-2222-4222-8222-222222222202": "44444444-4444-4444-8444-444444444101",
  // e-Kinerja -> Kepegawaian
  "22222222-2222-4222-8222-222222222203": "44444444-4444-4444-8444-444444444102",
  // SIPD -> Keuangan
  "22222222-2222-4222-8222-222222222206": "44444444-4444-4444-8444-444444444102",
  // SiTuntas -> Keuangan
  "22222222-2222-4222-8222-222222222204": "44444444-4444-4444-8444-444444444103",
  // SiRUP -> Pengadaan
  "22222222-2222-4222-8222-222222222205": "44444444-4444-4444-8444-444444444103",
  // e-Purchasing -> Pengadaan
  // UKM
  "22222222-2222-4222-8222-222222222207": "44444444-4444-4444-8444-444444444201",
  // Dermaga Gizi -> Gizi & KIA
  "22222222-2222-4222-8222-222222222209": "44444444-4444-4444-8444-444444444201",
  // SIMILA -> Gizi & KIA
  "22222222-2222-4222-8222-222222222208": "44444444-4444-4444-8444-444444444202",
  // ASIK -> Imunisasi & Surveilans
  "22222222-2222-4222-8222-222222222210": "44444444-4444-4444-8444-444444444202",
  // SISMAL -> Imunisasi & Surveilans
  // UKP
  "22222222-2222-4222-8222-222222222211": "44444444-4444-4444-8444-444444444301",
  // e-Puskesmas -> Rekam Medis & Klinis
  "22222222-2222-4222-8222-222222222213": "44444444-4444-4444-8444-444444444301",
  // SATUSEHAT -> Rekam Medis & Klinis
  "22222222-2222-4222-8222-222222222212": "44444444-4444-4444-8444-444444444302",
  // PCare BPJS -> Penjaminan & BPJS
  // MUTU
  "22222222-2222-4222-8222-222222222214": "44444444-4444-4444-8444-444444444401",
  // INM -> Akreditasi & Mutu
  "22222222-2222-4222-8222-222222222215": "44444444-4444-4444-8444-444444444401",
  // DFO -> Akreditasi & Mutu
  "22222222-2222-4222-8222-222222222216": "44444444-4444-4444-8444-444444444402",
  // IKP -> Keselamatan Pasien
  // DATIN
  "22222222-2222-4222-8222-222222222217": "44444444-4444-4444-8444-444444444501",
  // Ombak Digital -> Dashboard & Pelaporan
  "22222222-2222-4222-8222-222222222218": "44444444-4444-4444-8444-444444444502",
  // Satu Data -> Integrasi Satu Data
  // PEMERINTAH
  "22222222-2222-4222-8222-222222222220": "44444444-4444-4444-8444-444444444601",
  // Kemenkes RI -> Kementerian Pusat
  "22222222-2222-4222-8222-222222222221": "44444444-4444-4444-8444-444444444601",
  // MyASN -> Kementerian Pusat
  "22222222-2222-4222-8222-222222222223": "44444444-4444-4444-8444-444444444601",
  // SP4N-LAPOR! -> Kementerian Pusat
  "22222222-2222-4222-8222-222222222219": "44444444-4444-4444-8444-444444444602",
  // Portal Pemprov -> Pemprov DKI
  "22222222-2222-4222-8222-222222222222": "44444444-4444-4444-8444-444444444602"
  // JDIH -> Pemprov DKI
};
function buildDefaultSubcategories(ts) {
  const catAdmen = "11111111-1111-4111-8111-111111111101";
  const catUkm = "11111111-1111-4111-8111-111111111102";
  const catUkp = "11111111-1111-4111-8111-111111111103";
  const catMutu = "11111111-1111-4111-8111-111111111104";
  const catDatin = "11111111-1111-4111-8111-111111111105";
  const catPem = "11111111-1111-4111-8111-111111111106";
  const defs = [
    ["44444444-4444-4444-8444-444444444101", catAdmen, "Kepegawaian", "kepegawaian", "Pengelolaan SDM, SDMK, penilaian kinerja, dan data pegawai.", 1],
    ["44444444-4444-4444-8444-444444444102", catAdmen, "Keuangan", "keuangan", "Perencanaan anggaran, RBA, SPJ, dan penatausahaan keuangan.", 2],
    ["44444444-4444-4444-8444-444444444103", catAdmen, "Pengadaan", "pengadaan", "Rencana umum pengadaan, e-Katalog, dan belanja operasional.", 3],
    ["44444444-4444-4444-8444-444444444104", catAdmen, "Arsip & Persuratan", "arsip-persuratan", "Tata naskah dinas, surat masuk/keluar, dan arsip digital.", 4],
    ["44444444-4444-4444-8444-444444444201", catUkm, "Gizi & KIA", "gizi-kia", "Pemantauan gizi balita, ibu hamil, dan kesehatan ibu & anak.", 1],
    ["44444444-4444-4444-8444-444444444202", catUkm, "Imunisasi & Surveilans", "imunisasi-surveilans", "Pencatatan imunisasi rutin, PTM, dan pengendalian penyakit menular.", 2],
    ["44444444-4444-4444-8444-444444444301", catUkp, "Rekam Medis & Klinis", "rekam-medis-klinis", "Layanan rawat jalan, IGD, farmasi, laboratorium, dan integrasi RME.", 1],
    ["44444444-4444-4444-8444-444444444302", catUkp, "Penjaminan & BPJS", "penjaminan-bpjs", "Layanan pendaftaran, rujukan, dan klaim peserta JKN/BPJS.", 2],
    ["44444444-4444-4444-8444-444444444401", catMutu, "Akreditasi & Indikator Mutu", "akreditasi-mutu", "Indikator Nasional Mutu (INM), DFO, dan bukti dukung akreditasi.", 1],
    ["44444444-4444-4444-8444-444444444402", catMutu, "Keselamatan Pasien & Audit", "keselamatan-pasien-audit", "Pelaporan insiden keselamatan pasien (IKP) dan manajemen risiko.", 2],
    ["44444444-4444-4444-8444-444444444501", catDatin, "Dashboard & Pelaporan", "dashboard-pelaporan", "Dashboard kinerja eksekutif dan pelaporan terpadu Puskesmas.", 1],
    ["44444444-4444-4444-8444-444444444502", catDatin, "Integrasi Satu Data", "integrasi-satu-data", "Repositori statistik kesehatan dan pertukaran data terbuka.", 2],
    ["44444444-4444-4444-8444-444444444601", catPem, "Kementerian & Lembaga Pusat", "kementerian-pusat", "Portal resmi kementerian dan layanan kepegawaian/pengaduan nasional.", 1],
    ["44444444-4444-4444-8444-444444444602", catPem, "Pemerintah Provinsi DKI Jakarta", "pemprov-dki", "Layanan publik, regulasi daerah, dan informasi Pemprov DKI Jakarta.", 2]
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
    updated_at: ts
  }));
}
var memoryStore = null;
function applyMigrations(store) {
  const done = new Set(store.applied_migrations ?? []);
  let changed = false;
  if (!done.has("pemerintah_and_vibrant_palette_v1")) {
    const colorMap = {
      admen: "#0D84F6",
      ukm: "#14A463",
      ukp: "#F97316",
      mutu: "#7C3AED",
      datin: "#E11D74",
      pemerintah: "#0891B2"
    };
    for (const cat of store.categories) {
      const nextColor = colorMap[cat.slug];
      if (nextColor) {
        cat.color = nextColor;
        cat.updated_at = nowIso();
      }
    }
    let pemerintahCat = store.categories.find((c) => c.slug === "pemerintah");
    if (!pemerintahCat) {
      pemerintahCat = {
        id: "11111111-1111-4111-8111-111111111106",
        name: "PEMERINTAH",
        slug: "pemerintah",
        description: "Layanan & aplikasi resmi Pemerintah Pusat, Kementerian, dan Pemerintah Provinsi DKI Jakarta.",
        icon: "Landmark",
        color: "#0891B2",
        sort_order: store.categories.length + 1,
        is_active: true,
        created_at: nowIso(),
        updated_at: nowIso()
      };
      store.categories.push(pemerintahCat);
    }
    const govApps = [
      {
        id: "22222222-2222-4222-8222-222222222219",
        name: "Portal Pemprov DKI",
        description: "Portal resmi layanan publik, informasi kebijakan, dan berita Pemerintah Provinsi DKI Jakarta.",
        url: "https://jakarta.go.id",
        icon: "Landmark",
        sort_order: 1
      },
      {
        id: "22222222-2222-4222-8222-222222222220",
        name: "Kementerian Kesehatan RI",
        description: "Portal resmi informasi kesehatan nasional, regulasi Permenkes, dan layanan Kemenkes.",
        url: "https://kemkes.go.id",
        icon: "Globe",
        sort_order: 2
      },
      {
        id: "22222222-2222-4222-8222-222222222221",
        name: "MyASN BKN",
        description: "Layanan kepegawaian mandiri Aparatur Sipil Negara dari Badan Kepegawaian Negara.",
        url: "https://myasn.bkn.go.id",
        icon: "Users",
        sort_order: 3
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "JDIH DKI Jakarta",
        description: "Jaringan Dokumentasi dan Informasi Hukum \u2014 Pergub, Kepgub, dan regulasi daerah.",
        url: "https://jdih.jakarta.go.id",
        icon: "BookOpen",
        sort_order: 4
      },
      {
        id: "22222222-2222-4222-8222-222222222223",
        name: "SP4N-LAPOR!",
        description: "Layanan aspirasi dan pengaduan online rakyat terintegrasi secara nasional.",
        url: "https://lapor.go.id",
        icon: "ShieldCheck",
        sort_order: 5
      }
    ];
    for (const ga of govApps) {
      if (!store.applications.some((a) => a.category_id === pemerintahCat.id && a.name === ga.name)) {
        store.applications.push({
          ...ga,
          category_id: pemerintahCat.id,
          image_url: null,
          is_active: true,
          created_by: null,
          created_at: nowIso(),
          updated_at: nowIso()
        });
      }
    }
    done.add("pemerintah_and_vibrant_palette_v1");
    store.applied_migrations = Array.from(done);
    changed = true;
  }
  if (!done.has("subcategories_v1")) {
    const existingSubs = Array.isArray(store.subcategories) ? store.subcategories : [];
    const catIds = new Set(store.categories.map((c) => c.id));
    const defaults = buildDefaultSubcategories(nowIso());
    for (const sub of defaults) {
      if (catIds.has(sub.category_id) && !existingSubs.some((s) => s.id === sub.id || s.category_id === sub.category_id && s.slug === sub.slug)) {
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
    done.add("subcategories_v1");
    store.applied_migrations = Array.from(done);
    changed = true;
  }
  if (!Array.isArray(store.subcategories)) {
    store.subcategories = [];
    changed = true;
  }
  return changed;
}
function ensureLoaded() {
  if (memoryStore) {
    return memoryStore;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (applyMigrations(parsed)) {
        persistStore(parsed);
      }
      memoryStore = parsed;
      return memoryStore;
    } catch {
    }
  }
  const seed = buildInitialSeed();
  memoryStore = seed;
  persistStore(seed);
  return seed;
}
function persistStore(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpFile, STORE_FILE);
}
function enrichCategories(categories, subcategories, applications, accessLogs, includeInactive) {
  const accessByApp = /* @__PURE__ */ new Map();
  for (const log of accessLogs) {
    accessByApp.set(log.application_id, (accessByApp.get(log.application_id) ?? 0) + 1);
  }
  return categories.filter((c) => includeInactive || c.is_active).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((c) => {
    const apps = applications.filter((a) => a.category_id === c.id);
    const activeApps = apps.filter((a) => a.is_active);
    const subs = subcategories.filter((s) => s.category_id === c.id && (includeInactive || s.is_active));
    const accessCount = apps.reduce((sum, a) => sum + (accessByApp.get(a.id) ?? 0), 0);
    return {
      ...c,
      application_count: apps.length,
      active_application_count: activeApps.length,
      subcategory_count: subs.length,
      access_count: accessCount
    };
  });
}
function enrichSubcategories(subcategories, categories, applications, includeInactive) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  return subcategories.filter((s) => includeInactive || s.is_active).sort((a, b) => {
    const catA = catMap.get(a.category_id)?.sort_order ?? 999;
    const catB = catMap.get(b.category_id)?.sort_order ?? 999;
    return catA - catB || a.sort_order - b.sort_order || a.name.localeCompare(b.name);
  }).map((s) => {
    const cat = catMap.get(s.category_id);
    const apps = applications.filter((a) => a.subcategory_id === s.id);
    return {
      ...s,
      category_name: cat?.name ?? "Umum",
      category_slug: cat?.slug ?? "umum",
      category_color: cat?.color ?? "#0D84F6",
      application_count: apps.length,
      active_application_count: apps.filter((a) => a.is_active).length
    };
  });
}
function enrichApplications(applications, categories, subcategories, accessLogs) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const subMap = new Map(subcategories.map((s) => [s.id, s]));
  const accessByApp = /* @__PURE__ */ new Map();
  for (const log of accessLogs) {
    accessByApp.set(log.application_id, (accessByApp.get(log.application_id) ?? 0) + 1);
  }
  return applications.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)).map((app) => {
    const cat = catMap.get(app.category_id);
    const sub = app.subcategory_id ? subMap.get(app.subcategory_id) : void 0;
    return {
      ...app,
      subcategory_id: sub ? sub.id : null,
      category_name: cat?.name ?? "Umum",
      category_slug: cat?.slug ?? "umum",
      category_color: cat?.color ?? "#0E5CAD",
      subcategory_name: sub?.name ?? null,
      subcategory_slug: sub?.slug ?? null,
      access_count: accessByApp.get(app.id) ?? 0
    };
  });
}
async function getAuthStatus() {
  const envPasscode = process.env["ADMIN_PASSCODE"]?.trim();
  const envEmail = process.env["ADMIN_EMAIL"]?.trim() || null;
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
      service: serviceResolved.matchedKey
    },
    detectedSupabaseEnvNames: getDetectedSupabaseEnvNames()
  };
  if (supabaseAdmin) {
    return {
      needsAdminSetup: false,
      supabaseMode: true,
      envAdminEmail: envEmail,
      supabaseCheck
    };
  }
  const store = ensureLoaded();
  const hasSuperAdmin = store.profiles.some((p) => p.role === "super_admin" && Boolean(p.password_hash));
  const needsAdminSetup = !envPasscode && !store.admin_claimed && !hasSuperAdmin;
  return {
    needsAdminSetup,
    supabaseMode: false,
    envAdminEmail: envEmail,
    supabaseCheck
  };
}
async function getProfileById(id) {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id, full_name, email, role, unit, avatar_url, created_at").eq("id", id).maybeSingle();
    if (error || !data) return null;
    return data;
  }
  const store = ensureLoaded();
  const found = store.profiles.find((p) => p.id === id);
  return found ? sanitizeProfile(found) : null;
}
async function getProfileWithHashByEmail(email) {
  const normalized = email.trim().toLowerCase();
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id, full_name, email, role, unit, avatar_url, created_at").ilike("email", normalized).maybeSingle();
    if (error || !data) return null;
    return data;
  }
  const store = ensureLoaded();
  return store.profiles.find((p) => p.email.toLowerCase() === normalized) ?? null;
}
async function upsertEnvSuperAdmin(email, fullName) {
  const normalized = email.trim().toLowerCase();
  const store = ensureLoaded();
  let existing = store.profiles.find((p) => p.email.toLowerCase() === normalized);
  if (existing) {
    existing.role = "super_admin";
    persistStore(store);
    return sanitizeProfile(existing);
  }
  existing = {
    id: crypto2.randomUUID(),
    full_name: fullName,
    email: normalized,
    role: "super_admin",
    unit: "Manajemen & Kepegawaian",
    avatar_url: null,
    password_hash: null,
    created_at: nowIso()
  };
  store.profiles.push(existing);
  store.admin_claimed = true;
  persistStore(store);
  return sanitizeProfile(existing);
}
async function claimInitialSuperAdmin(input) {
  const store = ensureLoaded();
  const envPasscode = process.env["ADMIN_PASSCODE"]?.trim();
  const hasSuperAdmin = store.profiles.some((p) => p.role === "super_admin" && Boolean(p.password_hash));
  if (envPasscode || store.admin_claimed || hasSuperAdmin) {
    return null;
  }
  const normalized = input.email.trim().toLowerCase();
  const existing = store.profiles.find((p) => p.email.toLowerCase() === normalized);
  if (existing) {
    existing.full_name = input.full_name;
    existing.role = "super_admin";
    existing.password_hash = input.password_hash;
    store.admin_claimed = true;
    persistStore(store);
    return sanitizeProfile(existing);
  }
  const record = {
    id: crypto2.randomUUID(),
    full_name: input.full_name,
    email: normalized,
    role: "super_admin",
    unit: "Manajemen & Kepegawaian",
    avatar_url: null,
    password_hash: input.password_hash,
    created_at: nowIso()
  };
  store.profiles.push(record);
  store.admin_claimed = true;
  persistStore(store);
  return sanitizeProfile(record);
}
function mapSupabaseProfileError(err, fallback) {
  const code = err?.code || "";
  const msg = err?.message || "";
  const detail = [code, msg].filter(Boolean).join(": ");
  if (code === "PGRST205" || code === "42P01" || /relation .*profiles.* does not exist/i.test(msg) || /could not find the table .*profiles/i.test(msg)) {
    return "Tabel public.profiles belum ada di Supabase. Buka SQL Editor di Supabase lalu jalankan isi file supabase/schema.sql terlebih dahulu.";
  }
  if (code === "42703" || /column .* does not exist/i.test(msg)) {
    return `Struktur kolom tabel public.profiles belum lengkap (${detail}). Jalankan ulang isi supabase/schema.sql di SQL Editor Supabase.`;
  }
  if (code === "42501" || /row-level security/i.test(msg) || /permission denied/i.test(msg) || /invalid api key/i.test(msg)) {
    return `Kunci SUPABASE_SERVICE_ROLE_KEY tidak memiliki izin penuh ke tabel public.profiles (${detail}). Pastikan di Hostinger Anda mengisi Secret key (sb_secret_...) atau service_role key, bukan anon/publishable key.`;
  }
  if (code === "23505" || /duplicate key/i.test(msg)) {
    return "Email ini sudah ada di tabel public.profiles tetapi dengan ID berbeda. Jalankan SQL sinkronisasi Super Admin di SQL Editor Supabase.";
  }
  return detail ? `${fallback} (${detail})` : fallback;
}
async function verifySupabasePasswordLogin(email, password) {
  if (!supabaseAdmin) {
    throw new Error(
      supabaseInitError ? `Gagal menginisialisasi koneksi Supabase di server: ${supabaseInitError}` : "Klien Supabase belum aktif di server."
    );
  }
  const anonKey = SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY;
  const authClient = createSupabaseServerClient(SUPABASE_URL, anonKey);
  const { data, error } = await authClient.auth.signInWithPassword({ email, password });
  if (error) {
    const msg = error.message || "";
    const code = error.code || "";
    if (/email not confirmed/i.test(msg)) {
      throw new Error("Email akun Supabase belum dikonfirmasi. Aktifkan konfirmasi email di menu Authentication \u2192 Users di Supabase.");
    }
    if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) {
      return null;
    }
    if (/invalid api key|legacy api keys|unauthorized|forbidden/i.test(msg) || error.status === 401 || error.status === 403) {
      throw new Error(`Kunci SUPABASE_ANON_KEY atau SUPABASE_URL di server tidak cocok dengan Supabase (${code || error.status || "auth"}: ${msg}). Periksa kembali Environment Variables lalu Restart server.`);
    }
    if (/fetch failed|enotfound|econnrefused|network/i.test(msg)) {
      throw new Error(`Server tidak dapat terhubung ke SUPABASE_URL (${msg}). Pastikan URL proyek Supabase benar tanpa typo.`);
    }
    throw new Error(`Autentikasi Supabase gagal (${code || error.status || "auth"}: ${msg}).`);
  }
  if (!data.user) return null;
  const { data: profile, error: profileErr } = await supabaseAdmin.from("profiles").select("id, full_name, email, role, unit, avatar_url, created_at").eq("id", data.user.id).maybeSingle();
  if (profileErr) {
    throw new Error(
      mapSupabaseProfileError(
        profileErr,
        "Login Supabase berhasil, namun profil belum dapat dimuat dari tabel public.profiles."
      )
    );
  }
  if (profile) return profile;
  const inserted = {
    id: data.user.id,
    full_name: data.user.user_metadata?.full_name || email.split("@")[0] || "Pegawai",
    email: data.user.email || email,
    role: "pegawai",
    unit: "Umum",
    avatar_url: null
  };
  const { data: created, error: createErr } = await supabaseAdmin.from("profiles").upsert(inserted, { onConflict: "id" }).select("id, full_name, email, role, unit, avatar_url, created_at").maybeSingle();
  if (createErr || !created) {
    throw new Error(
      mapSupabaseProfileError(
        createErr,
        "Login Supabase berhasil, namun profil belum dapat dibuat di tabel public.profiles."
      )
    );
  }
  return created;
}
async function createUserProfile(input) {
  const normalized = input.email.trim().toLowerCase();
  if (supabaseAdmin) {
    if (!input.rawPasswordForSupabase) {
      throw new Error("Kata sandi diperlukan.");
    }
    const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: normalized,
      password: input.rawPasswordForSupabase,
      email_confirm: true,
      user_metadata: { full_name: input.full_name }
    });
    if (authErr || !authData.user) {
      throw new Error("Email sudah terdaftar atau gagal membuat akun.");
    }
    const { data, error } = await supabaseAdmin.from("profiles").insert({
      id: authData.user.id,
      full_name: input.full_name,
      email: normalized,
      unit: input.unit,
      role: input.role
    }).select("id, full_name, email, role, unit, avatar_url, created_at").single();
    if (error || !data) throw new Error("Gagal menyimpan profil pengguna.");
    return data;
  }
  const store = ensureLoaded();
  if (store.profiles.some((p) => p.email.toLowerCase() === normalized)) {
    throw new Error("Email sudah terdaftar.");
  }
  const record = {
    id: crypto2.randomUUID(),
    full_name: input.full_name,
    email: normalized,
    unit: input.unit,
    role: input.role,
    avatar_url: null,
    password_hash: input.password_hash,
    created_at: nowIso()
  };
  store.profiles.push(record);
  persistStore(store);
  return sanitizeProfile(record);
}
async function listUsers() {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.from("profiles").select("id, full_name, email, role, unit, avatar_url, created_at").order("created_at", { ascending: false });
    if (error) throw new Error("Gagal memuat daftar pengguna.");
    return data ?? [];
  }
  const store = ensureLoaded();
  return [...store.profiles].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(sanitizeProfile);
}
async function updateUserProfile(id, updates) {
  if (supabaseAdmin) {
    const payload = {};
    if (updates.full_name !== void 0) payload.full_name = updates.full_name;
    if (updates.unit !== void 0) payload.unit = updates.unit;
    if (updates.role !== void 0) payload.role = updates.role;
    if (Object.keys(payload).length > 0) {
      const { error } = await supabaseAdmin.from("profiles").update(payload).eq("id", id);
      if (error) throw new Error("Gagal memperbarui profil pengguna.");
    }
    if (updates.rawPasswordForSupabase) {
      await supabaseAdmin.auth.admin.updateUserById(id, { password: updates.rawPasswordForSupabase });
    }
    return getProfileById(id);
  }
  const store = ensureLoaded();
  const found = store.profiles.find((p) => p.id === id);
  if (!found) return null;
  if (updates.full_name !== void 0) found.full_name = updates.full_name;
  if (updates.unit !== void 0) found.unit = updates.unit;
  if (updates.role !== void 0) found.role = updates.role;
  if (updates.password_hash !== void 0) found.password_hash = updates.password_hash;
  persistStore(store);
  return sanitizeProfile(found);
}
async function deleteUserProfile(id) {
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
async function getSettings() {
  if (supabaseAdmin) {
    const { data } = await supabaseAdmin.from("app_settings").select("*").eq("id", 1).maybeSingle();
    if (data) return data;
  }
  return ensureLoaded().app_settings;
}
async function updateSettings(updates) {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.from("app_settings").upsert({ id: 1, ...updates, updated_at: nowIso() }).select("*").single();
    if (error || !data) throw new Error("Gagal menyimpan pengaturan aplikasi.");
    return data;
  }
  const store = ensureLoaded();
  store.app_settings = {
    id: 1,
    ...updates,
    updated_at: nowIso()
  };
  persistStore(store);
  return store.app_settings;
}
async function readAllDataRaw() {
  if (supabaseAdmin) {
    const [cRes, sRes, aRes, nRes, lRes] = await Promise.all([
      supabaseAdmin.from("categories").select("*"),
      supabaseAdmin.from("subcategories").select("*"),
      supabaseAdmin.from("applications").select("*"),
      supabaseAdmin.from("announcements").select("*"),
      supabaseAdmin.from("access_logs").select("*")
    ]);
    return {
      categories: cRes.data ?? [],
      subcategories: sRes.data ?? [],
      applications: aRes.data ?? [],
      announcements: nRes.data ?? [],
      access_logs: lRes.data ?? []
    };
  }
  const s = ensureLoaded();
  return {
    categories: s.categories,
    subcategories: s.subcategories ?? [],
    applications: s.applications,
    announcements: s.announcements,
    access_logs: s.access_logs
  };
}
async function listCategories(includeInactive) {
  const { categories, subcategories, applications, access_logs } = await readAllDataRaw();
  return enrichCategories(categories, subcategories, applications, access_logs, includeInactive);
}
async function listSubcategories(opts) {
  const { categories, subcategories, applications } = await readAllDataRaw();
  const filtered = opts.categoryId ? subcategories.filter((s) => s.category_id === opts.categoryId) : subcategories;
  return enrichSubcategories(filtered, categories, applications, opts.includeInactive);
}
async function createSubcategory(input) {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: cat2 } = await supabaseAdmin.from("categories").select("*").eq("id", input.category_id).maybeSingle();
    if (!cat2) throw new Error("Kategori induk tidak ditemukan.");
    const { data: existing } = await supabaseAdmin.from("subcategories").select("id").eq("category_id", input.category_id).eq("slug", desiredSlug).maybeSingle();
    const finalSlug2 = existing ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin.from("subcategories").insert({ ...input, slug: finalSlug2 }).select("*").single();
    if (error || !data) throw new Error("Gagal menambahkan sub kategori.");
    return {
      ...data,
      category_name: cat2.name,
      category_slug: cat2.slug,
      category_color: cat2.color,
      application_count: 0,
      active_application_count: 0
    };
  }
  const store = ensureLoaded();
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error("Kategori induk tidak ditemukan.");
  if (!Array.isArray(store.subcategories)) store.subcategories = [];
  let finalSlug = desiredSlug;
  if (store.subcategories.some((s) => s.category_id === input.category_id && s.slug === finalSlug)) {
    finalSlug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
  }
  const now = nowIso();
  const record = {
    id: crypto2.randomUUID(),
    category_id: input.category_id,
    name: input.name,
    slug: finalSlug,
    description: input.description,
    sort_order: input.sort_order,
    is_active: input.is_active,
    created_at: now,
    updated_at: now
  };
  store.subcategories.push(record);
  persistStore(store);
  return {
    ...record,
    category_name: cat.name,
    category_slug: cat.slug,
    category_color: cat.color,
    application_count: 0,
    active_application_count: 0
  };
}
async function updateSubcategory(id, input) {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: cat2 } = await supabaseAdmin.from("categories").select("*").eq("id", input.category_id).maybeSingle();
    if (!cat2) throw new Error("Kategori induk tidak ditemukan.");
    const { data: conflict } = await supabaseAdmin.from("subcategories").select("id").eq("category_id", input.category_id).eq("slug", desiredSlug).neq("id", id).maybeSingle();
    const finalSlug2 = conflict ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin.from("subcategories").update({ ...input, slug: finalSlug2, updated_at: nowIso() }).eq("id", id).select("*").maybeSingle();
    if (error) throw new Error("Gagal memperbarui sub kategori.");
    if (!data) return null;
    const { count: appCount } = await supabaseAdmin.from("applications").select("id", { count: "exact", head: true }).eq("subcategory_id", id);
    const { count: activeCount } = await supabaseAdmin.from("applications").select("id", { count: "exact", head: true }).eq("subcategory_id", id).eq("is_active", true);
    return {
      ...data,
      category_name: cat2.name,
      category_slug: cat2.slug,
      category_color: cat2.color,
      application_count: appCount ?? 0,
      active_application_count: activeCount ?? 0
    };
  }
  const store = ensureLoaded();
  if (!Array.isArray(store.subcategories)) store.subcategories = [];
  const found = store.subcategories.find((s) => s.id === id);
  if (!found) return null;
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error("Kategori induk tidak ditemukan.");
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
    active_application_count: apps.filter((a) => a.is_active).length
  };
}
async function deleteSubcategory(id, force) {
  if (supabaseAdmin) {
    const { data: sub2 } = await supabaseAdmin.from("subcategories").select("id").eq("id", id).maybeSingle();
    if (!sub2) return { status: "not_found" };
    const { count } = await supabaseAdmin.from("applications").select("id", { count: "exact", head: true }).eq("subcategory_id", id);
    const appCount = count ?? 0;
    if (appCount > 0 && !force) {
      return { status: "conflict", applicationCount: appCount };
    }
    await supabaseAdmin.from("applications").update({ subcategory_id: null }).eq("subcategory_id", id);
    const { error } = await supabaseAdmin.from("subcategories").delete().eq("id", id);
    if (error) throw new Error("Gagal menghapus sub kategori.");
    return { status: "deleted" };
  }
  const store = ensureLoaded();
  if (!Array.isArray(store.subcategories)) store.subcategories = [];
  const sub = store.subcategories.find((s) => s.id === id);
  if (!sub) return { status: "not_found" };
  const linkedApps = store.applications.filter((a) => a.subcategory_id === id);
  if (linkedApps.length > 0 && !force) {
    return { status: "conflict", applicationCount: linkedApps.length };
  }
  for (const app of linkedApps) {
    app.subcategory_id = null;
  }
  store.subcategories = store.subcategories.filter((s) => s.id !== id);
  persistStore(store);
  return { status: "deleted" };
}
async function getCategoryDetail(slug, includeInactive) {
  const { categories, subcategories, applications, access_logs } = await readAllDataRaw();
  const cat = categories.find((c) => c.slug === slug && (includeInactive || c.is_active));
  if (!cat) return null;
  const enrichedCat = enrichCategories([cat], subcategories, applications, access_logs, true)[0];
  const catSubs = enrichSubcategories(
    subcategories.filter((s) => s.category_id === cat.id),
    [cat],
    applications,
    includeInactive
  );
  const filteredApps = applications.filter(
    (a) => a.category_id === cat.id && (includeInactive || a.is_active)
  );
  return {
    category: enrichedCat,
    subcategories: catSubs,
    applications: enrichApplications(filteredApps, categories, subcategories, access_logs)
  };
}
async function createCategory(input) {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: existing } = await supabaseAdmin.from("categories").select("id").eq("slug", desiredSlug).maybeSingle();
    const finalSlug2 = existing ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin.from("categories").insert({ ...input, slug: finalSlug2 }).select("*").single();
    if (error || !data) throw new Error("Gagal menambahkan kategori.");
    return data;
  }
  const store = ensureLoaded();
  let finalSlug = desiredSlug;
  if (store.categories.some((c) => c.slug === finalSlug)) {
    finalSlug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
  }
  const now = nowIso();
  const record = {
    id: crypto2.randomUUID(),
    name: input.name,
    slug: finalSlug,
    description: input.description,
    icon: input.icon,
    color: input.color,
    sort_order: input.sort_order,
    is_active: input.is_active,
    created_at: now,
    updated_at: now
  };
  store.categories.push(record);
  persistStore(store);
  return record;
}
async function updateCategory(id, input) {
  const desiredSlug = slugify(input.slug?.trim() || input.name);
  if (supabaseAdmin) {
    const { data: conflict } = await supabaseAdmin.from("categories").select("id").eq("slug", desiredSlug).neq("id", id).maybeSingle();
    const finalSlug2 = conflict ? `${desiredSlug}-${Date.now().toString(36).slice(-4)}` : desiredSlug;
    const { data, error } = await supabaseAdmin.from("categories").update({ ...input, slug: finalSlug2, updated_at: nowIso() }).eq("id", id).select("*").maybeSingle();
    if (error) throw new Error("Gagal memperbarui kategori.");
    return data ?? null;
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
async function deleteCategory(id, force) {
  if (supabaseAdmin) {
    const { data: cat2 } = await supabaseAdmin.from("categories").select("id").eq("id", id).maybeSingle();
    if (!cat2) return { status: "not_found" };
    const { count } = await supabaseAdmin.from("applications").select("id", { count: "exact", head: true }).eq("category_id", id);
    const appCount = count ?? 0;
    if (appCount > 0 && !force) {
      return { status: "conflict", applicationCount: appCount };
    }
    const { error } = await supabaseAdmin.from("categories").delete().eq("id", id);
    if (error) throw new Error("Gagal menghapus kategori.");
    return { status: "deleted" };
  }
  const store = ensureLoaded();
  const cat = store.categories.find((c) => c.id === id);
  if (!cat) return { status: "not_found" };
  const linkedApps = store.applications.filter((a) => a.category_id === id);
  if (linkedApps.length > 0 && !force) {
    return { status: "conflict", applicationCount: linkedApps.length };
  }
  const linkedIds = new Set(linkedApps.map((a) => a.id));
  store.categories = store.categories.filter((c) => c.id !== id);
  store.subcategories = (store.subcategories ?? []).filter((s) => s.category_id !== id);
  store.applications = store.applications.filter((a) => a.category_id !== id);
  store.favorites = store.favorites.filter((f) => !linkedIds.has(f.application_id));
  store.access_logs = store.access_logs.filter((l) => !linkedIds.has(l.application_id));
  persistStore(store);
  return { status: "deleted" };
}
async function listApplications(opts) {
  const { categories, subcategories, applications, access_logs } = await readAllDataRaw();
  const activeCatIds = new Set(categories.filter((c) => c.is_active).map((c) => c.id));
  let filtered = applications.filter((a) => {
    if (!opts.includeInactive) {
      if (!a.is_active || !activeCatIds.has(a.category_id)) return false;
    }
    if (opts.status === "active" && !a.is_active) return false;
    if (opts.status === "inactive" && a.is_active) return false;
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
      const sub = a.subcategory_id ? subMap.get(a.subcategory_id) : void 0;
      return a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q) || a.url.toLowerCase().includes(q) || (cat?.name.toLowerCase().includes(q) ?? false) || (sub?.name.toLowerCase().includes(q) ?? false);
    });
  }
  return enrichApplications(filtered, categories, subcategories, access_logs);
}
async function createApplication(input) {
  const normalizedSubId = input.subcategory_id && input.subcategory_id.trim() ? input.subcategory_id.trim() : null;
  if (supabaseAdmin) {
    const { data: cat2 } = await supabaseAdmin.from("categories").select("*").eq("id", input.category_id).maybeSingle();
    if (!cat2) throw new Error("Kategori tidak ditemukan.");
    let sub2 = null;
    if (normalizedSubId) {
      const { data: subRow } = await supabaseAdmin.from("subcategories").select("*").eq("id", normalizedSubId).eq("category_id", input.category_id).maybeSingle();
      if (!subRow) throw new Error("Sub kategori tidak sesuai dengan kategori yang dipilih.");
      sub2 = subRow;
    }
    const { data, error } = await supabaseAdmin.from("applications").insert({ ...input, subcategory_id: normalizedSubId }).select("*").single();
    if (error || !data) throw new Error("Gagal menambahkan aplikasi.");
    const app = data;
    return {
      ...app,
      subcategory_id: sub2 ? sub2.id : null,
      category_name: cat2.name,
      category_slug: cat2.slug,
      category_color: cat2.color,
      subcategory_name: sub2?.name ?? null,
      subcategory_slug: sub2?.slug ?? null,
      access_count: 0
    };
  }
  const store = ensureLoaded();
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error("Kategori tidak ditemukan.");
  let sub;
  if (normalizedSubId) {
    sub = (store.subcategories ?? []).find((s) => s.id === normalizedSubId && s.category_id === input.category_id);
    if (!sub) throw new Error("Sub kategori tidak sesuai dengan kategori yang dipilih.");
  }
  const now = nowIso();
  const record = {
    id: crypto2.randomUUID(),
    ...input,
    subcategory_id: sub ? sub.id : null,
    created_at: now,
    updated_at: now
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
    access_count: 0
  };
}
async function updateApplication(id, input) {
  const normalizedSubId = input.subcategory_id && input.subcategory_id.trim() ? input.subcategory_id.trim() : null;
  if (supabaseAdmin) {
    const { data: cat2 } = await supabaseAdmin.from("categories").select("*").eq("id", input.category_id).maybeSingle();
    if (!cat2) throw new Error("Kategori tidak ditemukan.");
    let sub2 = null;
    if (normalizedSubId) {
      const { data: subRow } = await supabaseAdmin.from("subcategories").select("*").eq("id", normalizedSubId).eq("category_id", input.category_id).maybeSingle();
      if (!subRow) throw new Error("Sub kategori tidak sesuai dengan kategori yang dipilih.");
      sub2 = subRow;
    }
    const { data, error } = await supabaseAdmin.from("applications").update({ ...input, subcategory_id: normalizedSubId, updated_at: nowIso() }).eq("id", id).select("*").maybeSingle();
    if (error) throw new Error("Gagal memperbarui aplikasi.");
    if (!data) return null;
    const { count } = await supabaseAdmin.from("access_logs").select("id", { count: "exact", head: true }).eq("application_id", id);
    return {
      ...data,
      subcategory_id: sub2 ? sub2.id : null,
      category_name: cat2.name,
      category_slug: cat2.slug,
      category_color: cat2.color,
      subcategory_name: sub2?.name ?? null,
      subcategory_slug: sub2?.slug ?? null,
      access_count: count ?? 0
    };
  }
  const store = ensureLoaded();
  const found = store.applications.find((a) => a.id === id);
  if (!found) return null;
  const cat = store.categories.find((c) => c.id === input.category_id);
  if (!cat) throw new Error("Kategori tidak ditemukan.");
  let sub;
  if (normalizedSubId) {
    sub = (store.subcategories ?? []).find((s) => s.id === normalizedSubId && s.category_id === input.category_id);
    if (!sub) throw new Error("Sub kategori tidak sesuai dengan kategori yang dipilih.");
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
    access_count: accessCount
  };
}
async function deleteApplication(id) {
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from("applications").delete().eq("id", id);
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
async function logApplicationAccess(applicationId, userId) {
  if (supabaseAdmin) {
    const { data: app } = await supabaseAdmin.from("applications").select("id").eq("id", applicationId).maybeSingle();
    if (!app) return false;
    await supabaseAdmin.from("access_logs").insert({
      application_id: applicationId,
      user_id: userId
    });
    return true;
  }
  const store = ensureLoaded();
  if (!store.applications.some((a) => a.id === applicationId)) return false;
  store.access_logs.push({
    id: crypto2.randomUUID(),
    user_id: userId,
    application_id: applicationId,
    accessed_at: nowIso()
  });
  persistStore(store);
  return true;
}
async function listFavorites(userId) {
  if (supabaseAdmin) {
    const { data: favs } = await supabaseAdmin.from("favorites").select("application_id, created_at").eq("user_id", userId).order("created_at", { ascending: false });
    const appIds = new Set((favs ?? []).map((f) => f.application_id));
    const allApps = await listApplications({ includeInactive: false });
    return allApps.filter((a) => appIds.has(a.id));
  }
  const store = ensureLoaded();
  const userFavs = store.favorites.filter((f) => f.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const appIdOrder = new Map(userFavs.map((f, idx) => [f.application_id, idx]));
  const enriched = enrichApplications(
    store.applications.filter((a) => appIdOrder.has(a.id) && a.is_active),
    store.categories,
    store.subcategories ?? [],
    store.access_logs
  );
  return enriched.sort((a, b) => (appIdOrder.get(a.id) ?? 0) - (appIdOrder.get(b.id) ?? 0));
}
async function addFavorite(userId, applicationId) {
  if (supabaseAdmin) {
    const { data: app } = await supabaseAdmin.from("applications").select("id").eq("id", applicationId).maybeSingle();
    if (!app) return false;
    await supabaseAdmin.from("favorites").upsert({ user_id: userId, application_id: applicationId }, { onConflict: "user_id,application_id" });
    return true;
  }
  const store = ensureLoaded();
  if (!store.applications.some((a) => a.id === applicationId)) return false;
  if (!store.favorites.some((f) => f.user_id === userId && f.application_id === applicationId)) {
    store.favorites.push({
      id: crypto2.randomUUID(),
      user_id: userId,
      application_id: applicationId,
      created_at: nowIso()
    });
    persistStore(store);
  }
  return true;
}
async function removeFavorite(userId, applicationId) {
  if (supabaseAdmin) {
    await supabaseAdmin.from("favorites").delete().eq("user_id", userId).eq("application_id", applicationId);
    return;
  }
  const store = ensureLoaded();
  store.favorites = store.favorites.filter(
    (f) => !(f.user_id === userId && f.application_id === applicationId)
  );
  persistStore(store);
}
async function listAnnouncements(includeUnpublished) {
  const { announcements } = await readAllDataRaw();
  return announcements.filter((a) => includeUnpublished || a.is_published).sort((a, b) => b.published_at.localeCompare(a.published_at));
}
async function createAnnouncement(input) {
  const pubDate = input.published_at && !Number.isNaN(Date.parse(input.published_at)) ? new Date(input.published_at).toISOString() : nowIso();
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.from("announcements").insert({
      title: input.title,
      content: input.content,
      priority: input.priority,
      is_published: input.is_published,
      published_at: pubDate,
      created_by: input.created_by
    }).select("*").single();
    if (error || !data) throw new Error("Gagal membuat pengumuman.");
    return data;
  }
  const store = ensureLoaded();
  const record = {
    id: crypto2.randomUUID(),
    title: input.title,
    content: input.content,
    priority: input.priority,
    is_published: input.is_published,
    published_at: pubDate,
    created_by: input.created_by,
    created_at: nowIso()
  };
  store.announcements.push(record);
  persistStore(store);
  return record;
}
async function updateAnnouncement(id, input) {
  const pubDate = input.published_at && !Number.isNaN(Date.parse(input.published_at)) ? new Date(input.published_at).toISOString() : void 0;
  if (supabaseAdmin) {
    const payload = {
      title: input.title,
      content: input.content,
      priority: input.priority,
      is_published: input.is_published
    };
    if (pubDate) payload.published_at = pubDate;
    const { data, error } = await supabaseAdmin.from("announcements").update(payload).eq("id", id).select("*").maybeSingle();
    if (error) throw new Error("Gagal memperbarui pengumuman.");
    return data ?? null;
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
async function deleteAnnouncement(id) {
  if (supabaseAdmin) {
    const { error } = await supabaseAdmin.from("announcements").delete().eq("id", id);
    return !error;
  }
  const store = ensureLoaded();
  const before = store.announcements.length;
  store.announcements = store.announcements.filter((a) => a.id !== id);
  if (store.announcements.length === before) return false;
  persistStore(store);
  return true;
}
async function getPortalSummary(userId) {
  const { categories, subcategories, applications, announcements, access_logs } = await readAllDataRaw();
  const activeCategories = enrichCategories(categories, subcategories, applications, access_logs, false);
  const activeCatIds = new Set(activeCategories.map((c) => c.id));
  const activeApps = enrichApplications(
    applications.filter((a) => a.is_active && activeCatIds.has(a.category_id)),
    categories,
    subcategories,
    access_logs
  );
  const newestApps = [...activeApps].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6);
  const popularApps = [...activeApps].sort((a, b) => b.access_count - a.access_count).slice(0, 8);
  const latestAnnouncements = announcements.filter((a) => a.is_published).sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, 4);
  const now = /* @__PURE__ */ new Date();
  const monthlyAccess = access_logs.filter((l) => {
    const d = new Date(l.accessed_at);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
  let favoriteCount = 0;
  let favoriteIds = [];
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
      favoriteCount
    },
    categories: activeCategories,
    newestApps,
    popularApps,
    latestAnnouncements,
    favoriteIds
  };
}
async function getAdminStats() {
  const [{ categories, subcategories, applications, announcements, access_logs }, users] = await Promise.all([
    readAllDataRaw(),
    listUsers()
  ]);
  const enrichedCategories = enrichCategories(categories, subcategories, applications, access_logs, true);
  const enrichedApps = enrichApplications(applications, categories, subcategories, access_logs);
  const activeLinks = applications.filter((a) => a.is_active).length;
  const inactiveLinks = applications.length - activeLinks;
  const topApps = [...enrichedApps].sort((a, b) => b.access_count - a.access_count).slice(0, 10);
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const now = /* @__PURE__ */ new Date();
  const monthlyTrend = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlyTrend.push({
      month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
      key,
      accesses: 0
    });
  }
  const trendMap = new Map(monthlyTrend.map((m) => [m.key, m]));
  for (const log of access_logs) {
    const d = new Date(log.accessed_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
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
    accesses: c.access_count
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
      totalAccess: access_logs.length
    },
    topApps,
    monthlyTrend,
    byCategory,
    recentApps: [...enrichedApps].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  };
}
var SUPABASE_TABLES = [
  { name: "profiles", label: "Profil & Peran Pengguna" },
  { name: "categories", label: "Kategori Utama" },
  { name: "subcategories", label: "Sub Kategori / Unit" },
  { name: "applications", label: "Daftar Link Aplikasi" },
  { name: "favorites", label: "Link Favorit Pengguna" },
  { name: "announcements", label: "Pengumuman Instansi" },
  { name: "access_logs", label: "Riwayat Akses" },
  { name: "app_settings", label: "Pengaturan Portal" }
];
function getProjectHostSafe() {
  if (!SUPABASE_URL) return null;
  try {
    return new URL(SUPABASE_URL).host;
  } catch {
    return null;
  }
}
function sqlLiteral(value) {
  if (value === null || value === void 0) return "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "0";
  return `'${String(value).replace(/'/g, "''")}'`;
}
async function getDatabaseStatus() {
  const checkedAt = nowIso();
  const hasUrl = Boolean(SUPABASE_URL);
  const urlValid = SUPABASE_URL_VALID;
  const hasAnonKey = Boolean(SUPABASE_ANON_KEY);
  const hasServiceRoleKey = Boolean(SUPABASE_SERVICE_ROLE_KEY);
  const matchedEnvKeys = {
    url: urlResolved.matchedKey,
    anonKey: anonResolved.matchedKey,
    serviceRoleKey: serviceResolved.matchedKey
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
          const { count, error } = await supabaseAdmin.from(t.name).select("*", { count: "exact", head: true });
          if (error) {
            return {
              name: t.name,
              label: t.label,
              count: null,
              exists: false,
              error: error.message
            };
          }
          return {
            name: t.name,
            label: t.label,
            count: count ?? 0,
            exists: true
          };
        } catch (err) {
          return {
            name: t.name,
            label: t.label,
            count: null,
            exists: false,
            error: err instanceof Error ? err.message : "Gagal mengakses tabel."
          };
        }
      })
    );
    const latencyMs = Date.now() - start;
    const readyCount = tables.filter((t) => t.exists).length;
    const schemaReady = readyCount === SUPABASE_TABLES.length;
    const connected = readyCount > 0 || tables.every((t) => !/fetch failed|ENOTFOUND|ECONNREFUSED|Invalid API key/i.test(t.error ?? ""));
    return {
      mode: "supabase",
      supabaseConfigured: true,
      projectHost: getProjectHostSafe(),
      envFlags: { hasUrl, hasAnonKey, hasServiceRoleKey, urlValid },
      matchedEnvKeys,
      detectedEnvNames,
      connected,
      latencyMs,
      checkedAt,
      localStorePath: "data/dermaga-store.json",
      localStoreExists,
      localStoreSizeBytes,
      appliedMigrations: store.applied_migrations ?? [],
      tables,
      schemaReady,
      message: !connected ? "Koneksi ke Supabase gagal. Periksa kembali SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY (atau Secret Key) di Environment Variables." : schemaReady ? `Terhubung ke Supabase PostgreSQL (${latencyMs} ms). Seluruh ${SUPABASE_TABLES.length} tabel siap digunakan.` : `Terhubung ke Supabase (${latencyMs} ms), namun baru ${readyCount}/${SUPABASE_TABLES.length} tabel tersedia. Jalankan skrip schema.sql di Supabase SQL Editor.`
    };
  }
  const localCounts = {
    profiles: store.profiles.length,
    categories: store.categories.length,
    subcategories: (store.subcategories ?? []).length,
    applications: store.applications.length,
    favorites: store.favorites.length,
    announcements: store.announcements.length,
    access_logs: store.access_logs.length,
    app_settings: 1
  };
  let statusMessage = "Berjalan dalam mode penyimpanan lokal persisten (data/dermaga-store.json). Tambahkan variabel Supabase di Secrets untuk beralih ke PostgreSQL.";
  if (hasUrl && !urlValid) {
    statusMessage = "Format SUPABASE_URL tidak valid. Gunakan Project URL berformat https://xxxx.supabase.co (bukan link postgresql://).";
  } else if (hasUrl && !hasServiceRoleKey) {
    statusMessage = hasAnonKey ? "SUPABASE_URL dan Anon/Publishable Key sudah terbaca, namun SUPABASE_SERVICE_ROLE_KEY (Secret Key) belum terbaca oleh server. Pastikan namanya tepat lalu Restart server." : "SUPABASE_URL sudah terbaca, namun SUPABASE_ANON_KEY dan SUPABASE_SERVICE_ROLE_KEY belum terbaca oleh server. Periksa nama variabel di Environment Variables Hostinger/Secrets lalu Restart server.";
  } else if (!hasUrl && (hasAnonKey || hasServiceRoleKey)) {
    statusMessage = "Key Supabase sudah terbaca, namun SUPABASE_URL belum terisi atau belum valid.";
  }
  return {
    mode: "local",
    supabaseConfigured: false,
    projectHost: getProjectHostSafe(),
    envFlags: { hasUrl, hasAnonKey, hasServiceRoleKey, urlValid },
    matchedEnvKeys,
    detectedEnvNames,
    connected: true,
    latencyMs: 0,
    checkedAt,
    localStorePath: "data/dermaga-store.json",
    localStoreExists,
    localStoreSizeBytes,
    appliedMigrations: store.applied_migrations ?? [],
    tables: SUPABASE_TABLES.map((t) => ({
      name: t.name,
      label: t.label,
      count: localCounts[t.name] ?? 0,
      exists: true
    })),
    schemaReady: true,
    message: statusMessage
  };
}
function readSupabaseSqlFile(kind) {
  const safeMap = {
    schema: "schema.sql",
    seed: "seed.sql"
  };
  const filename = safeMap[kind];
  const fullPath = path.resolve(process.cwd(), "supabase", filename);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Berkas ${filename} tidak ditemukan.`);
  }
  return {
    filename,
    content: fs.readFileSync(fullPath, "utf8")
  };
}
async function buildPortalBackupJson() {
  const [{ categories, subcategories, applications, announcements }, settings] = await Promise.all([
    readAllDataRaw(),
    getSettings()
  ]);
  return {
    exported_at: nowIso(),
    source_mode: supabaseAdmin ? "supabase" : "local",
    portal: settings.portal_name,
    app_settings: settings,
    categories,
    subcategories,
    applications,
    announcements
  };
}
async function buildPortalExportSql() {
  const backup = await buildPortalBackupJson();
  const lines = [
    "-- =============================================================================",
    "-- DERMAGA LINK \u2014 Ekspor Data Portal Saat Ini (Idempotent PostgreSQL SQL)",
    `-- Dibuat pada: ${backup.exported_at}`,
    `-- Sumber data: ${backup.source_mode === "supabase" ? "Supabase PostgreSQL" : "Penyimpanan Lokal JSON"}`,
    "-- Catatan: Jalankan schema.sql terlebih dahulu sebelum menjalankan skrip ini.",
    "-- =============================================================================",
    "",
    "begin;",
    "",
    "-- 1. Pengaturan Portal",
    `insert into public.app_settings (id, portal_name, tagline, institution_name, institution_address, contact_email, contact_phone) values (1, ${sqlLiteral(backup.app_settings.portal_name)}, ${sqlLiteral(backup.app_settings.tagline)}, ${sqlLiteral(backup.app_settings.institution_name)}, ${sqlLiteral(backup.app_settings.institution_address)}, ${sqlLiteral(backup.app_settings.contact_email)}, ${sqlLiteral(backup.app_settings.contact_phone)})`,
    "on conflict (id) do update set portal_name = excluded.portal_name, tagline = excluded.tagline, institution_name = excluded.institution_name, institution_address = excluded.institution_address, contact_email = excluded.contact_email, contact_phone = excluded.contact_phone;",
    "",
    "-- 2. Kategori Utama"
  ];
  for (const c of backup.categories) {
    lines.push(
      `insert into public.categories (id, name, slug, description, icon, color, sort_order, is_active) values (${sqlLiteral(c.id)}, ${sqlLiteral(c.name)}, ${sqlLiteral(c.slug)}, ${sqlLiteral(c.description)}, ${sqlLiteral(c.icon)}, ${sqlLiteral(c.color)}, ${sqlLiteral(c.sort_order)}, ${sqlLiteral(c.is_active)}) on conflict (id) do update set name = excluded.name, slug = excluded.slug, description = excluded.description, icon = excluded.icon, color = excluded.color, sort_order = excluded.sort_order, is_active = excluded.is_active;`
    );
  }
  lines.push("", "-- 3. Sub Kategori / Unit");
  for (const s of backup.subcategories) {
    lines.push(
      `insert into public.subcategories (id, category_id, name, slug, description, sort_order, is_active) values (${sqlLiteral(s.id)}, ${sqlLiteral(s.category_id)}, ${sqlLiteral(s.name)}, ${sqlLiteral(s.slug)}, ${sqlLiteral(s.description)}, ${sqlLiteral(s.sort_order)}, ${sqlLiteral(s.is_active)}) on conflict (id) do update set category_id = excluded.category_id, name = excluded.name, slug = excluded.slug, description = excluded.description, sort_order = excluded.sort_order, is_active = excluded.is_active;`
    );
  }
  lines.push("", "-- 4. Daftar Link Aplikasi");
  for (const a of backup.applications) {
    lines.push(
      `insert into public.applications (id, category_id, subcategory_id, name, description, url, icon, image_url, is_active, sort_order) values (${sqlLiteral(a.id)}, ${sqlLiteral(a.category_id)}, ${sqlLiteral(a.subcategory_id ?? null)}, ${sqlLiteral(a.name)}, ${sqlLiteral(a.description)}, ${sqlLiteral(a.url)}, ${sqlLiteral(a.icon)}, ${sqlLiteral(a.image_url)}, ${sqlLiteral(a.is_active)}, ${sqlLiteral(a.sort_order)}) on conflict (id) do update set category_id = excluded.category_id, subcategory_id = excluded.subcategory_id, name = excluded.name, description = excluded.description, url = excluded.url, icon = excluded.icon, image_url = excluded.image_url, is_active = excluded.is_active, sort_order = excluded.sort_order;`
    );
  }
  lines.push("", "-- 5. Pengumuman");
  for (const n of backup.announcements) {
    lines.push(
      `insert into public.announcements (id, title, content, priority, is_published, published_at) values (${sqlLiteral(n.id)}, ${sqlLiteral(n.title)}, ${sqlLiteral(n.content)}, ${sqlLiteral(n.priority)}, ${sqlLiteral(n.is_published)}, ${sqlLiteral(n.published_at)}) on conflict (id) do update set title = excluded.title, content = excluded.content, priority = excluded.priority, is_published = excluded.is_published, published_at = excluded.published_at;`
    );
  }
  lines.push("", "commit;", "");
  return lines.join("\n");
}
async function syncLocalDataToSupabase() {
  if (!supabaseAdmin) {
    throw new Error("Supabase belum dikonfigurasi pada server. Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY terlebih dahulu.");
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
    updated_at: nowIso()
  };
  const { error: settingsErr } = await supabaseAdmin.from("app_settings").upsert(settingsPayload, { onConflict: "id" });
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
      is_active: c.is_active
    }));
    const { error } = await supabaseAdmin.from("categories").upsert(catRows, { onConflict: "id" });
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
      is_active: s.is_active
    }));
    const { error } = await supabaseAdmin.from("subcategories").upsert(subRows, { onConflict: "id" });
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
      sort_order: a.sort_order
    }));
    const { error } = await supabaseAdmin.from("applications").upsert(appRows, { onConflict: "id" });
    if (error) throw new Error(`Gagal menyinkronkan applications: ${error.message}`);
  }
  if (store.announcements.length > 0) {
    const annRows = store.announcements.map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      priority: n.priority,
      is_published: n.is_published,
      published_at: n.published_at
    }));
    const { error } = await supabaseAdmin.from("announcements").upsert(annRows, { onConflict: "id" });
    if (error) throw new Error(`Gagal menyinkronkan announcements: ${error.message}`);
  }
  return {
    ok: true,
    synced: {
      settings: true,
      categories: store.categories.length,
      subcategories: subs.length,
      applications: store.applications.length,
      announcements: store.announcements.length
    },
    message: `Sinkronisasi selesai: ${store.categories.length} kategori, ${subs.length} unit, ${store.applications.length} link aplikasi, dan ${store.announcements.length} pengumuman telah diperbarui di Supabase.`
  };
}

// server/routes.ts
var apiRouter = Router();
var { optionalAuth, requireAuth, requireRole } = createAuthMiddleware(getProfileById);
function formatZodError(err) {
  return err.issues?.[0]?.message || "Data yang dikirim tidak valid.";
}
function sendServerError(res, err, fallback) {
  console.error(fallback, err);
  const message = err instanceof Error && err.message ? err.message : fallback;
  res.status(500).json({ error: message });
}
apiRouter.get("/auth/status", async (_req, res) => {
  try {
    const status = await getAuthStatus();
    res.json(status);
  } catch (err) {
    sendServerError(res, err, "Gagal memuat status autentikasi.");
  }
});
apiRouter.post("/auth/setup-admin", async (req, res) => {
  try {
    if (isSupabaseConfigured) {
      res.status(400).json({ error: "Setup awal dinonaktifkan saat mode Supabase aktif." });
      return;
    }
    const parsed = setupAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const profile = await claimInitialSuperAdmin({
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      password_hash: hashPassword(parsed.data.password)
    });
    if (!profile) {
      res.status(409).json({ error: "Akun Super Admin awal sudah diaktifkan sebelumnya." });
      return;
    }
    const token = signSessionToken(profile.id, profile.email);
    res.status(201).json({ token, user: profile });
  } catch (err) {
    sendServerError(res, err, "Gagal mengaktifkan akun Super Admin.");
  }
});
apiRouter.post("/auth/register", async (_req, res) => {
  res.status(403).json({
    error: "Pendaftaran akun baru dinonaktifkan. Silakan hubungi Super Admin atau Administrator."
  });
});
apiRouter.post("/auth/login", async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;
    const envPasscode = process.env["ADMIN_PASSCODE"]?.trim();
    const envAdminEmail = (process.env["ADMIN_EMAIL"]?.trim() || "kepegawaianpkmseribuselatan@gmail.com").toLowerCase();
    if (!isSupabaseConfigured && envPasscode && email === envAdminEmail && safeCompareSecret(password, envPasscode)) {
      const profile = await upsertEnvSuperAdmin(email, "Administrator Utama");
      const token2 = signSessionToken(profile.id, profile.email);
      res.json({ token: token2, user: profile });
      return;
    }
    if (isSupabaseConfigured) {
      const profile = await verifySupabasePasswordLogin(email, password);
      if (!profile) {
        res.status(401).json({ error: "Email atau kata sandi salah." });
        return;
      }
      const token2 = signSessionToken(profile.id, profile.email);
      res.json({ token: token2, user: profile });
      return;
    }
    const record = await getProfileWithHashByEmail(email);
    if (!record) {
      const status = await getAuthStatus();
      if (status.needsAdminSetup) {
        res.status(503).json({
          error: "Server ini belum terhubung ke database Supabase (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum terbaca). Periksa Environment Variables di Hostinger lalu Restart server."
        });
        return;
      }
      res.status(401).json({ error: "Email atau kata sandi salah." });
      return;
    }
    if (!verifyPassword(password, record.password_hash)) {
      res.status(401).json({ error: "Email atau kata sandi salah." });
      return;
    }
    const publicProfile = sanitizeProfile(record);
    const token = signSessionToken(publicProfile.id, publicProfile.email);
    res.json({ token, user: publicProfile });
  } catch (err) {
    sendServerError(res, err, "Gagal memproses login.");
  }
});
apiRouter.get("/auth/me", requireAuth, async (req, res) => {
  res.json({ user: req.authUser });
});
apiRouter.get("/portal/settings", async (_req, res) => {
  try {
    const settings = await getSettings();
    res.json({ settings });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat pengaturan portal.");
  }
});
apiRouter.get("/portal/summary", optionalAuth, async (req, res) => {
  try {
    const summary = await getPortalSummary(req.authUser?.id ?? null);
    res.json(summary);
  } catch (err) {
    sendServerError(res, err, "Gagal memuat ringkasan beranda.");
  }
});
apiRouter.get("/categories", optionalAuth, async (req, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === "admin" || req.authUser.role === "super_admin");
    const includeInactive = Boolean(isAdmin && req.query.includeInactive === "true");
    const categories = await listCategories(includeInactive);
    res.json({ categories });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat daftar kategori.");
  }
});
apiRouter.get("/categories/:slug", optionalAuth, async (req, res) => {
  try {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const isAdmin = req.authUser && (req.authUser.role === "admin" || req.authUser.role === "super_admin");
    const detail = await getCategoryDetail(slug, Boolean(isAdmin && req.query.includeInactive === "true"));
    if (!detail) {
      res.status(404).json({ error: "Kategori tidak ditemukan." });
      return;
    }
    res.json(detail);
  } catch (err) {
    sendServerError(res, err, "Gagal memuat detail kategori.");
  }
});
apiRouter.get("/subcategories", optionalAuth, async (req, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === "admin" || req.authUser.role === "super_admin");
    const includeInactive = Boolean(isAdmin && req.query.includeInactive === "true");
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : void 0;
    const subcategories = await listSubcategories({ includeInactive, categoryId });
    res.json({ subcategories });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat daftar sub kategori.");
  }
});
apiRouter.get("/applications", optionalAuth, async (req, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === "admin" || req.authUser.role === "super_admin");
    const includeInactive = Boolean(isAdmin && req.query.includeInactive === "true");
    const statusParam = String(req.query.status || "all");
    const status = statusParam === "active" || statusParam === "inactive" ? statusParam : "all";
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : void 0;
    const subcategoryId = req.query.subcategoryId ? String(req.query.subcategoryId) : void 0;
    const search = req.query.search ? String(req.query.search) : void 0;
    const applications = await listApplications({ includeInactive, categoryId, subcategoryId, search, status });
    res.json({ applications });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat daftar aplikasi.");
  }
});
apiRouter.post("/applications/:id/access", optionalAuth, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const ok = await logApplicationAccess(id, req.authUser?.id ?? null);
    if (!ok) {
      res.status(404).json({ error: "Aplikasi tidak ditemukan." });
      return;
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal mencatat akses aplikasi.");
  }
});
apiRouter.get("/announcements", optionalAuth, async (req, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === "admin" || req.authUser.role === "super_admin");
    const includeUnpublished = Boolean(isAdmin && req.query.includeUnpublished === "true");
    const announcements = await listAnnouncements(includeUnpublished);
    res.json({ announcements });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat pengumuman.");
  }
});
apiRouter.get("/favorites", requireAuth, async (req, res) => {
  try {
    const favorites = await listFavorites(req.authUser.id);
    res.json({ favorites });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat link favorit.");
  }
});
apiRouter.post("/favorites/:applicationId", requireAuth, async (req, res) => {
  try {
    const applicationId = String(req.params.applicationId || "").trim();
    const ok = await addFavorite(req.authUser.id, applicationId);
    if (!ok) {
      res.status(404).json({ error: "Aplikasi tidak ditemukan." });
      return;
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menambahkan favorit.");
  }
});
apiRouter.delete("/favorites/:applicationId", requireAuth, async (req, res) => {
  try {
    const applicationId = String(req.params.applicationId || "").trim();
    await removeFavorite(req.authUser.id, applicationId);
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menghapus favorit.");
  }
});
var adminOnly = requireRole("admin", "super_admin");
apiRouter.get("/admin/stats", adminOnly, async (_req, res) => {
  try {
    const stats = await getAdminStats();
    res.json(stats);
  } catch (err) {
    sendServerError(res, err, "Gagal memuat statistik.");
  }
});
apiRouter.post("/admin/categories", adminOnly, async (req, res) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const category = await createCategory(parsed.data);
    res.status(201).json({ category });
  } catch (err) {
    sendServerError(res, err, "Gagal menambah kategori.");
  }
});
apiRouter.put("/admin/categories/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const category = await updateCategory(id, parsed.data);
    if (!category) {
      res.status(404).json({ error: "Kategori tidak ditemukan." });
      return;
    }
    res.json({ category });
  } catch (err) {
    sendServerError(res, err, "Gagal memperbarui kategori.");
  }
});
apiRouter.delete("/admin/categories/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const force = req.query.force === "true";
    const result = await deleteCategory(id, force);
    if (result.status === "not_found") {
      res.status(404).json({ error: "Kategori tidak ditemukan." });
      return;
    }
    if (result.status === "conflict") {
      res.status(409).json({
        error: `Kategori ini masih memiliki ${result.applicationCount} aplikasi terdaftar.`,
        requiresConfirmation: true,
        applicationCount: result.applicationCount
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menghapus kategori.");
  }
});
apiRouter.post("/admin/subcategories", adminOnly, async (req, res) => {
  try {
    const parsed = subcategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const subcategory = await createSubcategory(parsed.data);
    res.status(201).json({ subcategory });
  } catch (err) {
    sendServerError(res, err, "Gagal menambah sub kategori.");
  }
});
apiRouter.put("/admin/subcategories/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const parsed = subcategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const subcategory = await updateSubcategory(id, parsed.data);
    if (!subcategory) {
      res.status(404).json({ error: "Sub kategori tidak ditemukan." });
      return;
    }
    res.json({ subcategory });
  } catch (err) {
    sendServerError(res, err, "Gagal memperbarui sub kategori.");
  }
});
apiRouter.delete("/admin/subcategories/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const force = req.query.force === "true";
    const result = await deleteSubcategory(id, force);
    if (result.status === "not_found") {
      res.status(404).json({ error: "Sub kategori tidak ditemukan." });
      return;
    }
    if (result.status === "conflict") {
      res.status(409).json({
        error: `Sub kategori ini masih menaungi ${result.applicationCount} aplikasi.`,
        requiresConfirmation: true,
        applicationCount: result.applicationCount
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menghapus sub kategori.");
  }
});
apiRouter.post("/admin/applications", adminOnly, async (req, res) => {
  try {
    const parsed = applicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const application = await createApplication({
      ...parsed.data,
      image_url: parsed.data.image_url ? parsed.data.image_url : null,
      created_by: req.authUser.id
    });
    res.status(201).json({ application });
  } catch (err) {
    sendServerError(res, err, "Gagal menambahkan aplikasi.");
  }
});
apiRouter.put("/admin/applications/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const parsed = applicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const application = await updateApplication(id, {
      ...parsed.data,
      image_url: parsed.data.image_url ? parsed.data.image_url : null
    });
    if (!application) {
      res.status(404).json({ error: "Aplikasi tidak ditemukan." });
      return;
    }
    res.json({ application });
  } catch (err) {
    sendServerError(res, err, "Gagal memperbarui aplikasi.");
  }
});
apiRouter.delete("/admin/applications/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const deleted = await deleteApplication(id);
    if (!deleted) {
      res.status(404).json({ error: "Aplikasi tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menghapus aplikasi.");
  }
});
apiRouter.post("/admin/announcements", adminOnly, async (req, res) => {
  try {
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const announcement = await createAnnouncement({
      ...parsed.data,
      created_by: req.authUser.id
    });
    res.status(201).json({ announcement });
  } catch (err) {
    sendServerError(res, err, "Gagal menambahkan pengumuman.");
  }
});
apiRouter.put("/admin/announcements/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const announcement = await updateAnnouncement(id, parsed.data);
    if (!announcement) {
      res.status(404).json({ error: "Pengumuman tidak ditemukan." });
      return;
    }
    res.json({ announcement });
  } catch (err) {
    sendServerError(res, err, "Gagal memperbarui pengumuman.");
  }
});
apiRouter.delete("/admin/announcements/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const deleted = await deleteAnnouncement(id);
    if (!deleted) {
      res.status(404).json({ error: "Pengumuman tidak ditemukan." });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menghapus pengumuman.");
  }
});
apiRouter.put("/admin/settings", adminOnly, async (req, res) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const settings = await updateSettings(parsed.data);
    res.json({ settings });
  } catch (err) {
    sendServerError(res, err, "Gagal memperbarui pengaturan portal.");
  }
});
apiRouter.get("/admin/users", adminOnly, async (_req, res) => {
  try {
    const users = await listUsers();
    res.json({ users });
  } catch (err) {
    sendServerError(res, err, "Gagal memuat daftar pengguna.");
  }
});
apiRouter.post("/admin/users", adminOnly, async (req, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (req.authUser.role !== "super_admin" && parsed.data.role !== "pegawai") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menambahkan akun Admin atau Super Admin." });
      return;
    }
    const user = await createUserProfile({
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      unit: parsed.data.unit,
      role: parsed.data.role,
      password_hash: hashPassword(parsed.data.password),
      rawPasswordForSupabase: parsed.data.password
    });
    res.status(201).json({ user });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menambah pengguna.";
    res.status(msg.includes("terdaftar") ? 409 : 400).json({ error: msg });
  }
});
apiRouter.put("/admin/users/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    const target = await getProfileById(id);
    if (!target) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (req.authUser.role !== "super_admin") {
      if (target.role !== "pegawai" || parsed.data.role && parsed.data.role !== "pegawai") {
        res.status(403).json({ error: "Hanya Super Admin yang dapat mengubah peran Admin atau Super Admin." });
        return;
      }
    }
    const updated = await updateUserProfile(id, {
      full_name: parsed.data.full_name,
      unit: parsed.data.unit,
      role: parsed.data.role,
      password_hash: parsed.data.password ? hashPassword(parsed.data.password) : void 0,
      rawPasswordForSupabase: parsed.data.password
    });
    res.json({ user: updated });
  } catch (err) {
    sendServerError(res, err, "Gagal memperbarui pengguna.");
  }
});
apiRouter.delete("/admin/users/:id", adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (id === req.authUser.id) {
      res.status(400).json({ error: "Anda tidak dapat menghapus akun Anda sendiri." });
      return;
    }
    const target = await getProfileById(id);
    if (!target) {
      res.status(404).json({ error: "Pengguna tidak ditemukan." });
      return;
    }
    if (req.authUser.role !== "super_admin" && target.role !== "pegawai") {
      res.status(403).json({ error: "Hanya Super Admin yang dapat menghapus akun Admin atau Super Admin." });
      return;
    }
    await deleteUserProfile(id);
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, "Gagal menghapus pengguna.");
  }
});
var superAdminOnly = requireRole("super_admin");
apiRouter.get("/admin/database/status", adminOnly, async (_req, res) => {
  try {
    const status = await getDatabaseStatus();
    res.json(status);
  } catch (err) {
    sendServerError(res, err, "Gagal memuat status database.");
  }
});
apiRouter.post("/admin/database/test", adminOnly, async (_req, res) => {
  try {
    const status = await getDatabaseStatus();
    res.json(status);
  } catch (err) {
    sendServerError(res, err, "Gagal menguji koneksi database.");
  }
});
apiRouter.get("/admin/database/sql/:kind", adminOnly, async (req, res) => {
  try {
    const kind = String(req.params.kind || "").trim().toLowerCase();
    if (kind !== "schema" && kind !== "seed") {
      res.status(400).json({ error: "Jenis skrip SQL tidak valid." });
      return;
    }
    const file = readSupabaseSqlFile(kind);
    res.json(file);
  } catch (err) {
    sendServerError(res, err, "Gagal membaca berkas SQL Supabase.");
  }
});
apiRouter.get("/admin/database/export", adminOnly, async (_req, res) => {
  try {
    const backup = await buildPortalBackupJson();
    res.json(backup);
  } catch (err) {
    sendServerError(res, err, "Gagal mengekspor data backup JSON.");
  }
});
apiRouter.get("/admin/database/export-sql", adminOnly, async (_req, res) => {
  try {
    const content = await buildPortalExportSql();
    res.json({
      filename: `dermaga-link-data-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.sql`,
      content
    });
  } catch (err) {
    sendServerError(res, err, "Gagal membuat skrip SQL dari data saat ini.");
  }
});
apiRouter.post("/admin/database/sync", superAdminOnly, async (_req, res) => {
  try {
    const result = await syncLocalDataToSupabase();
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyinkronkan data ke Supabase.";
    res.status(400).json({ error: msg });
  }
});

// server.ts
var SERVER_DIR = path2.dirname(fileURLToPath2(import.meta.url));
function resolveDistDir() {
  const candidates = [
    path2.resolve(SERVER_DIR, "dist"),
    path2.resolve(process.cwd(), "dist")
  ];
  for (const dir of candidates) {
    if (fs2.existsSync(path2.join(dir, "index.html"))) {
      return dir;
    }
  }
  return candidates[0];
}
async function startServer() {
  const app = express();
  const runningCompiledServer = process.argv.some((arg) => arg.endsWith("server.js"));
  const isDevLifecycle = process.env["npm_lifecycle_event"] === "dev";
  const distDir = resolveDistDir();
  const distIndex = path2.join(distDir, "index.html");
  const useProdStatic = process.env["NODE_ENV"] === "production" || runningCompiledServer || !isDevLifecycle && process.env["NODE_ENV"] !== "development" && fs2.existsSync(distIndex);
  const requestedPort = Number(process.env["PORT"] || 3e3);
  const PORT = !useProdStatic && requestedPort === 8080 ? 3e3 : requestedPort;
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1.5mb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      mode: useProdStatic ? "production" : "development",
      distReady: fs2.existsSync(distIndex)
    });
  });
  app.use("/api", apiRouter);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Endpoint API tidak ditemukan." });
  });
  if (!useProdStatic) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false
      },
      appType: "spa"
    });
    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result) return next();
        const patched = result.code.replace(
          /transport\.connect\(createHMRHandler\(handleMessage\)\);/g,
          "void 0;"
        ).replace(
          /else throw new SendBeforeConnectError\("send was called before connect"\);/g,
          "else return;"
        ).replace(
          /else throw new SendBeforeConnectError\("invoke was called before connect"\);/g,
          "else return;"
        );
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else if (fs2.existsSync(distIndex)) {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith("sw.js") || filePath.endsWith("index.html")) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          } else if (filePath.endsWith(".webmanifest")) {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(distIndex);
    });
  } else {
    app.get("*", (_req, res) => {
      res.status(503).setHeader("Content-Type", "text/html; charset=utf-8").send(
        '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Dermaga Link \u2014 Build Diperlukan</title></head><body style="font-family:sans-serif;padding:40px;max-width:600px;margin:auto;line-height:1.6"><h2>Folder <code>dist/</code> belum tersedia</h2><p>Jalankan perintah <code>npm run build</code> terlebih dahulu di server/Hostinger sebelum menjalankan <code>npm start</code>.</p></body></html>'
      );
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `Dermaga Link server (${useProdStatic ? "production" : "development"}) berjalan di http://localhost:${PORT} (dist: ${distDir})`
    );
  });
}
startServer().catch((err) => {
  console.error("Gagal menjalankan server Dermaga Link:", err);
  process.exit(1);
});
