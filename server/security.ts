import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { PublicProfile, UserRole } from './types.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env['SESSION_SECRET']?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3) {
    return false;
  }
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexKey, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

export function safeCompareSecret(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export interface SessionPayload {
  sub: string;
  email: string;
  exp: number;
}

export function signSessionToken(userId: string, email: string): string {
  const payload: SessionPayload = {
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12, // 12 hours
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.sub || !payload.email || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeProfile(profile: {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  unit: string;
  avatar_url: string | null;
  created_at: string;
}): PublicProfile {
  return {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    role: profile.role,
    unit: profile.unit,
    avatar_url: profile.avatar_url,
    created_at: profile.created_at,
  };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'kategori';
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeImageUrlOrDataUri(raw: string | null | undefined): boolean {
  if (!raw || raw.trim() === '') {
    return true;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('data:')) {
    if (trimmed.length > 750_000) {
      return false;
    }
    return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  }
  return isSafeHttpUrl(trimmed);
}

// Zod validation schemas
export const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid').max(180),
  password: z.string().min(1, 'Kata sandi wajib diisi').max(200),
});

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid').max(180),
  unit: z.string().trim().min(2, 'Unit kerja wajib diisi').max(100),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(200),
});

export const setupAdminSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid').max(180),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(200),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nama kategori minimal 2 karakter').max(60),
  slug: z.string().trim().max(60).optional(),
  description: z.string().trim().max(320).default(''),
  icon: z.string().trim().min(1).max(40).default('Folder'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna hex tidak valid (contoh: #0E5CAD)')
    .default('#0E5CAD'),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const subcategorySchema = z.object({
  category_id: z.string().trim().min(1, 'Kategori induk wajib dipilih'),
  name: z.string().trim().min(2, 'Nama sub kategori / unit minimal 2 karakter').max(80),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(320).default(''),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const applicationSchema = z.object({
  category_id: z.string().trim().min(1, 'Kategori wajib dipilih'),
  subcategory_id: z.string().trim().nullable().optional(),
  name: z.string().trim().min(2, 'Nama aplikasi minimal 2 karakter').max(100),
  description: z.string().trim().max(400).default(''),
  url: z
    .string()
    .trim()
    .min(1, 'URL wajib diisi')
    .max(600)
    .refine(isSafeHttpUrl, 'URL harus diawali http:// atau https:// yang valid'),
  icon: z.string().trim().min(1).max(40).default('Globe'),
  image_url: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((val) => isSafeImageUrlOrDataUri(val), 'Gambar harus berupa URL http/https atau file PNG/JPG/WebP maksimal 500KB'),
  sort_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(180),
  content: z.string().trim().min(5, 'Isi pengumuman minimal 5 karakter').max(4000),
  priority: z.enum(['tinggi', 'sedang', 'rendah']).default('sedang'),
  is_published: z.boolean().default(true),
  published_at: z.string().trim().optional(),
});

export const settingsSchema = z.object({
  portal_name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().min(2).max(160),
  institution_name: z.string().trim().min(2).max(140),
  institution_address: z.string().trim().min(2).max(260),
  contact_email: z.string().trim().email().max(180),
  contact_phone: z.string().trim().min(3).max(40),
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  unit: z.string().trim().min(2).max(100),
  role: z.enum(['super_admin', 'admin', 'pegawai']),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(200),
});

export const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  unit: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['super_admin', 'admin', 'pegawai']).optional(),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(200).optional(),
});

export interface AuthedRequest extends Request {
  authUser?: PublicProfile;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function createAuthMiddleware(getProfileById: (id: string) => Promise<PublicProfile | null>) {
  const optionalAuth = async (req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> => {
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
      const profile = await getProfileById(payload.sub);
      if (profile) {
        req.authUser = profile;
      }
    } catch {
      // Ignore optional auth lookup error
    }
    next();
  };

  const requireAuth = async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
      return;
    }
    try {
      const profile = await getProfileById(payload.sub);
      if (!profile) {
        res.status(401).json({ error: 'Akun tidak ditemukan.' });
        return;
      }
      req.authUser = profile;
      next();
    } catch {
      res.status(500).json({ error: 'Gagal memverifikasi sesi pengguna.' });
    }
  };

  const requireRole = (...allowed: UserRole[]) => {
    return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
      await requireAuth(req, res, () => {
        if (!req.authUser || !allowed.includes(req.authUser.role)) {
          res.status(403).json({ error: 'Anda tidak memiliki izin untuk mengakses sumber daya ini.' });
          return;
        }
        next();
      });
    };
  };

  return { optionalAuth, requireAuth, requireRole };
}
