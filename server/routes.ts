import { Router, type Response } from 'express';
import {
  announcementSchema,
  applicationSchema,
  categorySchema,
  createAuthMiddleware,
  createUserSchema,
  hashPassword,
  loginSchema,
  registerSchema,
  safeCompareSecret,
  sanitizeProfile,
  settingsSchema,
  setupAdminSchema,
  signSessionToken,
  subcategorySchema,
  updateUserSchema,
  verifyPassword,
  type AuthedRequest,
} from './security.ts';
import {
  addFavorite,
  claimInitialSuperAdmin,
  createAnnouncement,
  createApplication,
  createCategory,
  createSubcategory,
  createUserProfile,
  deleteAnnouncement,
  deleteApplication,
  deleteCategory,
  deleteSubcategory,
  deleteUserProfile,
  getAdminStats,
  getAuthStatus,
  getCategoryDetail,
  getPortalSummary,
  getProfileById,
  getProfileWithHashByEmail,
  getSettings,
  isSupabaseConfigured,
  listAnnouncements,
  listApplications,
  listCategories,
  listFavorites,
  listSubcategories,
  listUsers,
  logApplicationAccess,
  removeFavorite,
  updateAnnouncement,
  updateApplication,
  updateCategory,
  updateSettings,
  updateSubcategory,
  updateUserProfile,
  upsertEnvSuperAdmin,
  verifySupabasePasswordLogin,
  getDatabaseStatus,
  readSupabaseSqlFile,
  buildPortalBackupJson,
  buildPortalExportSql,
  syncLocalDataToSupabase,
} from './store.ts';

export const apiRouter = Router();

const { optionalAuth, requireAuth, requireRole } = createAuthMiddleware(getProfileById);

function formatZodError(err: { issues?: Array<{ message: string }> }): string {
  return err.issues?.[0]?.message || 'Data yang dikirim tidak valid.';
}

function sendServerError(res: Response, err: unknown, fallback: string) {
  console.error(fallback, err);
  const message = err instanceof Error && err.message ? err.message : fallback;
  res.status(500).json({ error: message });
}

// -----------------------------------------------------------------------------
// Authentication
// -----------------------------------------------------------------------------
apiRouter.get('/auth/status', async (_req, res) => {
  try {
    const status = await getAuthStatus();
    res.json(status);
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat status autentikasi.');
  }
});

apiRouter.post('/auth/setup-admin', async (req, res) => {
  try {
    if (isSupabaseConfigured) {
      res.status(400).json({ error: 'Setup awal dinonaktifkan saat mode Supabase aktif.' });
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
      password_hash: hashPassword(parsed.data.password),
    });
    if (!profile) {
      res.status(409).json({ error: 'Akun Super Admin awal sudah diaktifkan sebelumnya.' });
      return;
    }
    const token = signSessionToken(profile.id, profile.email);
    res.status(201).json({ token, user: profile });
  } catch (err) {
    sendServerError(res, err, 'Gagal mengaktifkan akun Super Admin.');
  }
});

apiRouter.post('/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    // Public registration always assigns 'pegawai' role (never trusts client role)
    const profile = await createUserProfile({
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      unit: parsed.data.unit,
      role: 'pegawai',
      password_hash: hashPassword(parsed.data.password),
      rawPasswordForSupabase: parsed.data.password,
    });
    const token = signSessionToken(profile.id, profile.email);
    res.status(201).json({ token, user: profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan akun.';
    res.status(msg.includes('terdaftar') ? 409 : 400).json({ error: msg });
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;

    // 1. Optional environment-configured admin passcode override (server-side verified)
    const envPasscode = process.env['ADMIN_PASSCODE']?.trim();
    const envAdminEmail = (process.env['ADMIN_EMAIL']?.trim() || 'kepegawaianpkmseribuselatan@gmail.com').toLowerCase();
    if (!isSupabaseConfigured && envPasscode && email === envAdminEmail && safeCompareSecret(password, envPasscode)) {
      const profile = await upsertEnvSuperAdmin(email, 'Administrator Utama');
      const token = signSessionToken(profile.id, profile.email);
      res.json({ token, user: profile });
      return;
    }

    // 2. Supabase Auth mode
    if (isSupabaseConfigured) {
      const profile = await verifySupabasePasswordLogin(email, password);
      if (!profile) {
        res.status(401).json({ error: 'Email atau kata sandi salah.' });
        return;
      }
      const token = signSessionToken(profile.id, profile.email);
      res.json({ token, user: profile });
      return;
    }

    // 3. Local hashed credential store mode
    const record = await getProfileWithHashByEmail(email);
    if (!record || !verifyPassword(password, record.password_hash)) {
      res.status(401).json({ error: 'Email atau kata sandi salah.' });
      return;
    }
    const publicProfile = sanitizeProfile(record);
    const token = signSessionToken(publicProfile.id, publicProfile.email);
    res.json({ token, user: publicProfile });
  } catch (err) {
    sendServerError(res, err, 'Gagal memproses login.');
  }
});

apiRouter.get('/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  res.json({ user: req.authUser });
});

// -----------------------------------------------------------------------------
// Public Portal Endpoints
// -----------------------------------------------------------------------------
apiRouter.get('/portal/settings', async (_req, res) => {
  try {
    const settings = await getSettings();
    res.json({ settings });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat pengaturan portal.');
  }
});

apiRouter.get('/portal/summary', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const summary = await getPortalSummary(req.authUser?.id ?? null);
    res.json(summary);
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat ringkasan beranda.');
  }
});

apiRouter.get('/categories', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'super_admin');
    const includeInactive = Boolean(isAdmin && req.query.includeInactive === 'true');
    const categories = await listCategories(includeInactive);
    res.json({ categories });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat daftar kategori.');
  }
});

apiRouter.get('/categories/:slug', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const isAdmin = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'super_admin');
    const detail = await getCategoryDetail(slug, Boolean(isAdmin && req.query.includeInactive === 'true'));
    if (!detail) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat detail kategori.');
  }
});

apiRouter.get('/subcategories', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'super_admin');
    const includeInactive = Boolean(isAdmin && req.query.includeInactive === 'true');
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : undefined;
    const subcategories = await listSubcategories({ includeInactive, categoryId });
    res.json({ subcategories });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat daftar sub kategori.');
  }
});

apiRouter.get('/applications', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'super_admin');
    const includeInactive = Boolean(isAdmin && req.query.includeInactive === 'true');
    const statusParam = String(req.query.status || 'all');
    const status = statusParam === 'active' || statusParam === 'inactive' ? statusParam : 'all';
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : undefined;
    const subcategoryId = req.query.subcategoryId ? String(req.query.subcategoryId) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;

    const applications = await listApplications({ includeInactive, categoryId, subcategoryId, search, status });
    res.json({ applications });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat daftar aplikasi.');
  }
});

apiRouter.post('/applications/:id/access', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const ok = await logApplicationAccess(id, req.authUser?.id ?? null);
    if (!ok) {
      res.status(404).json({ error: 'Aplikasi tidak ditemukan.' });
      return;
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal mencatat akses aplikasi.');
  }
});

apiRouter.get('/announcements', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const isAdmin = req.authUser && (req.authUser.role === 'admin' || req.authUser.role === 'super_admin');
    const includeUnpublished = Boolean(isAdmin && req.query.includeUnpublished === 'true');
    const announcements = await listAnnouncements(includeUnpublished);
    res.json({ announcements });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat pengumuman.');
  }
});

// -----------------------------------------------------------------------------
// Favorites (Authenticated & Isolated per User)
// -----------------------------------------------------------------------------
apiRouter.get('/favorites', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const favorites = await listFavorites(req.authUser!.id);
    res.json({ favorites });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat link favorit.');
  }
});

apiRouter.post('/favorites/:applicationId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const applicationId = String(req.params.applicationId || '').trim();
    const ok = await addFavorite(req.authUser!.id, applicationId);
    if (!ok) {
      res.status(404).json({ error: 'Aplikasi tidak ditemukan.' });
      return;
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menambahkan favorit.');
  }
});

apiRouter.delete('/favorites/:applicationId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const applicationId = String(req.params.applicationId || '').trim();
    await removeFavorite(req.authUser!.id, applicationId);
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menghapus favorit.');
  }
});

// -----------------------------------------------------------------------------
// Admin Endpoints (Strict Server-Side Role Verification)
// -----------------------------------------------------------------------------
const adminOnly = requireRole('admin', 'super_admin');

apiRouter.get('/admin/stats', adminOnly, async (_req, res) => {
  try {
    const stats = await getAdminStats();
    res.json(stats);
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat statistik.');
  }
});

apiRouter.post('/admin/categories', adminOnly, async (req, res) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const category = await createCategory(parsed.data);
    res.status(201).json({ category });
  } catch (err) {
    sendServerError(res, err, 'Gagal menambah kategori.');
  }
});

apiRouter.put('/admin/categories/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const category = await updateCategory(id, parsed.data);
    if (!category) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json({ category });
  } catch (err) {
    sendServerError(res, err, 'Gagal memperbarui kategori.');
  }
});

apiRouter.delete('/admin/categories/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const force = req.query.force === 'true';
    const result = await deleteCategory(id, force);
    if (result.status === 'not_found') {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    if (result.status === 'conflict') {
      res.status(409).json({
        error: `Kategori ini masih memiliki ${result.applicationCount} aplikasi terdaftar.`,
        requiresConfirmation: true,
        applicationCount: result.applicationCount,
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menghapus kategori.');
  }
});

apiRouter.post('/admin/subcategories', adminOnly, async (req, res) => {
  try {
    const parsed = subcategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const subcategory = await createSubcategory(parsed.data);
    res.status(201).json({ subcategory });
  } catch (err) {
    sendServerError(res, err, 'Gagal menambah sub kategori.');
  }
});

apiRouter.put('/admin/subcategories/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const parsed = subcategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const subcategory = await updateSubcategory(id, parsed.data);
    if (!subcategory) {
      res.status(404).json({ error: 'Sub kategori tidak ditemukan.' });
      return;
    }
    res.json({ subcategory });
  } catch (err) {
    sendServerError(res, err, 'Gagal memperbarui sub kategori.');
  }
});

apiRouter.delete('/admin/subcategories/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const force = req.query.force === 'true';
    const result = await deleteSubcategory(id, force);
    if (result.status === 'not_found') {
      res.status(404).json({ error: 'Sub kategori tidak ditemukan.' });
      return;
    }
    if (result.status === 'conflict') {
      res.status(409).json({
        error: `Sub kategori ini masih menaungi ${result.applicationCount} aplikasi.`,
        requiresConfirmation: true,
        applicationCount: result.applicationCount,
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menghapus sub kategori.');
  }
});

apiRouter.post('/admin/applications', adminOnly, async (req: AuthedRequest, res) => {
  try {
    const parsed = applicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const application = await createApplication({
      ...parsed.data,
      image_url: parsed.data.image_url ? parsed.data.image_url : null,
      created_by: req.authUser!.id,
    });
    res.status(201).json({ application });
  } catch (err) {
    sendServerError(res, err, 'Gagal menambahkan aplikasi.');
  }
});

apiRouter.put('/admin/applications/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const parsed = applicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const application = await updateApplication(id, {
      ...parsed.data,
      image_url: parsed.data.image_url ? parsed.data.image_url : null,
    });
    if (!application) {
      res.status(404).json({ error: 'Aplikasi tidak ditemukan.' });
      return;
    }
    res.json({ application });
  } catch (err) {
    sendServerError(res, err, 'Gagal memperbarui aplikasi.');
  }
});

apiRouter.delete('/admin/applications/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const deleted = await deleteApplication(id);
    if (!deleted) {
      res.status(404).json({ error: 'Aplikasi tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menghapus aplikasi.');
  }
});

apiRouter.post('/admin/announcements', adminOnly, async (req: AuthedRequest, res) => {
  try {
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const announcement = await createAnnouncement({
      ...parsed.data,
      created_by: req.authUser!.id,
    });
    res.status(201).json({ announcement });
  } catch (err) {
    sendServerError(res, err, 'Gagal menambahkan pengumuman.');
  }
});

apiRouter.put('/admin/announcements/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const parsed = announcementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const announcement = await updateAnnouncement(id, parsed.data);
    if (!announcement) {
      res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
      return;
    }
    res.json({ announcement });
  } catch (err) {
    sendServerError(res, err, 'Gagal memperbarui pengumuman.');
  }
});

apiRouter.delete('/admin/announcements/:id', adminOnly, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const deleted = await deleteAnnouncement(id);
    if (!deleted) {
      res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menghapus pengumuman.');
  }
});

apiRouter.put('/admin/settings', adminOnly, async (req, res) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const settings = await updateSettings(parsed.data);
    res.json({ settings });
  } catch (err) {
    sendServerError(res, err, 'Gagal memperbarui pengaturan portal.');
  }
});

// User Management (Super Admin full control; Admin can manage pegawai accounts only)
apiRouter.get('/admin/users', adminOnly, async (_req, res) => {
  try {
    const users = await listUsers();
    res.json({ users });
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat daftar pengguna.');
  }
});

apiRouter.post('/admin/users', adminOnly, async (req: AuthedRequest, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (req.authUser!.role !== 'super_admin' && parsed.data.role !== 'pegawai') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menambahkan akun Admin atau Super Admin.' });
      return;
    }
    const user = await createUserProfile({
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      unit: parsed.data.unit,
      role: parsed.data.role,
      password_hash: hashPassword(parsed.data.password),
      rawPasswordForSupabase: parsed.data.password,
    });
    res.status(201).json({ user });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menambah pengguna.';
    res.status(msg.includes('terdaftar') ? 409 : 400).json({ error: msg });
  }
});

apiRouter.put('/admin/users/:id', adminOnly, async (req: AuthedRequest, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const target = await getProfileById(id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    if (req.authUser!.role !== 'super_admin') {
      if (target.role !== 'pegawai' || (parsed.data.role && parsed.data.role !== 'pegawai')) {
        res.status(403).json({ error: 'Hanya Super Admin yang dapat mengubah peran Admin atau Super Admin.' });
        return;
      }
    }
    const updated = await updateUserProfile(id, {
      full_name: parsed.data.full_name,
      unit: parsed.data.unit,
      role: parsed.data.role,
      password_hash: parsed.data.password ? hashPassword(parsed.data.password) : undefined,
      rawPasswordForSupabase: parsed.data.password,
    });
    res.json({ user: updated });
  } catch (err) {
    sendServerError(res, err, 'Gagal memperbarui pengguna.');
  }
});

apiRouter.delete('/admin/users/:id', adminOnly, async (req: AuthedRequest, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (id === req.authUser!.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      return;
    }
    const target = await getProfileById(id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    if (req.authUser!.role !== 'super_admin' && target.role !== 'pegawai') {
      res.status(403).json({ error: 'Hanya Super Admin yang dapat menghapus akun Admin atau Super Admin.' });
      return;
    }
    await deleteUserProfile(id);
    res.json({ ok: true });
  } catch (err) {
    sendServerError(res, err, 'Gagal menghapus pengguna.');
  }
});

// -----------------------------------------------------------------------------
// Database Settings & Supabase Diagnostics (Admin / Super Admin)
// -----------------------------------------------------------------------------
const superAdminOnly = requireRole('super_admin');

apiRouter.get('/admin/database/status', adminOnly, async (_req, res) => {
  try {
    const status = await getDatabaseStatus();
    res.json(status);
  } catch (err) {
    sendServerError(res, err, 'Gagal memuat status database.');
  }
});

apiRouter.post('/admin/database/test', adminOnly, async (_req, res) => {
  try {
    const status = await getDatabaseStatus();
    res.json(status);
  } catch (err) {
    sendServerError(res, err, 'Gagal menguji koneksi database.');
  }
});

apiRouter.get('/admin/database/sql/:kind', adminOnly, async (req, res) => {
  try {
    const kind = String(req.params.kind || '').trim().toLowerCase();
    if (kind !== 'schema' && kind !== 'seed') {
      res.status(400).json({ error: 'Jenis skrip SQL tidak valid.' });
      return;
    }
    const file = readSupabaseSqlFile(kind);
    res.json(file);
  } catch (err) {
    sendServerError(res, err, 'Gagal membaca berkas SQL Supabase.');
  }
});

apiRouter.get('/admin/database/export', adminOnly, async (_req, res) => {
  try {
    const backup = await buildPortalBackupJson();
    res.json(backup);
  } catch (err) {
    sendServerError(res, err, 'Gagal mengekspor data backup JSON.');
  }
});

apiRouter.get('/admin/database/export-sql', adminOnly, async (_req, res) => {
  try {
    const content = await buildPortalExportSql();
    res.json({
      filename: `dermaga-link-data-${new Date().toISOString().slice(0, 10)}.sql`,
      content,
    });
  } catch (err) {
    sendServerError(res, err, 'Gagal membuat skrip SQL dari data saat ini.');
  }
});

apiRouter.post('/admin/database/sync', superAdminOnly, async (_req, res) => {
  try {
    const result = await syncLocalDataToSupabase();
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Supabase.';
    res.status(400).json({ error: msg });
  }
});

