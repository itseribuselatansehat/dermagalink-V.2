import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiRouter } from './server/routes.ts';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));

function resolveDistDir(): string {
  const candidates = [
    path.resolve(SERVER_DIR, 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

async function startServer() {
  const app = express();
  const runningCompiledServer = process.argv.some((arg) => arg.endsWith('server.js'));
  const isDevLifecycle = process.env['npm_lifecycle_event'] === 'dev';
  const distDir = resolveDistDir();
  const distIndex = path.join(distDir, 'index.html');

  // Serve built static frontend in production, when running compiled server.js,
  // or whenever NODE_ENV is unset outside of `npm run dev` and dist/index.html exists.
  const useProdStatic =
    process.env['NODE_ENV'] === 'production' ||
    runningCompiledServer ||
    (!isDevLifecycle && process.env['NODE_ENV'] !== 'development' && fs.existsSync(distIndex));

  const requestedPort = Number(process.env['PORT'] || 3000);
  const PORT = !useProdStatic && requestedPort === 8080 ? 3000 : requestedPort;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1.5mb' }));

  // Basic security headers without breaking iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Lightweight health endpoint for hosting platforms (Hostinger / Cloud Run)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: useProdStatic ? 'production' : 'development',
      distReady: fs.existsSync(distIndex),
    });
  });

  // REST API endpoints
  app.use('/api', apiRouter);

  // Unknown API route returns JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  if (!useProdStatic) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 still emits transport.connect() in /@vite/client under middlewareMode even when
    // hmr/ws are false, which throws "WebSocket closed without opened." behind the preview proxy.
    // Keep the authentic client helpers (updateStyle, removeStyle, createHotContext) intact,
    // skip the dead WebSocket connection attempt, and make disconnected send/invoke safe no-ops
    // so plugins (e.g. vite-plugin-pwa) never throw SendBeforeConnectError in dev preview.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code
          .replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);/g,
            'void 0;',
          )
          .replace(
            /else throw new SendBeforeConnectError\("send was called before connect"\);/g,
            'else return;',
          )
          .replace(
            /else throw new SendBeforeConnectError\("invoke was called before connect"\);/g,
            'else return;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else if (fs.existsSync(distIndex)) {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(distIndex);
    });
  } else {
    app.get('*', (_req, res) => {
      res
        .status(503)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          '<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Dermaga Link — Build Diperlukan</title></head><body style="font-family:sans-serif;padding:40px;max-width:600px;margin:auto;line-height:1.6"><h2>Folder <code>dist/</code> belum tersedia</h2><p>Jalankan perintah <code>npm run build</code> terlebih dahulu di server/Hostinger sebelum menjalankan <code>npm start</code>.</p></body></html>',
        );
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Dermaga Link server (${useProdStatic ? 'production' : 'development'}) berjalan di http://localhost:${PORT} (dist: ${distDir})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server Dermaga Link:', err);
  process.exit(1);
});
