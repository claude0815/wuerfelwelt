// Hilfsfunktionen für die lokalen Werkzeuge: kleiner statischer HTTP-Server für das
// Projektverzeichnis und ein Headless-Chromium über Playwright.
//
// Einmalige Einrichtung auf deinem Rechner:
//   npm install
//   npx playwright install chromium

import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.usdz': 'model/vnd.usdz+zip',
  '.wasm': 'application/wasm',
  '.mind': 'application/octet-stream',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

/**
 * Liefert Dateien aus `root` aus. Gibt eine Request-Handler-Funktion zurück.
 * `sperren`: Pfadanfänge (z. B. '/private/'), die nie ausgeliefert werden.
 */
export function staticHandler(root = ROOT, { onRequest, sperren = [] } = {}) {
  return (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let p = decodeURIComponent(url.pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = normalize(join(root, p));
      if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
      const rel = '/' + file.slice(root.length + 1).replaceAll('\\', '/');
      if (sperren.some((s) => rel.startsWith(s)) || rel.split('/').some((t) => t.startsWith('.') && t !== '.nojekyll')) {
        res.writeHead(403).end('Gesperrt');
        onRequest?.(req, 403);
        return;
      }
      const st = statSync(file, { throwIfNoEntry: false });
      if (!st || !st.isFile()) { res.writeHead(404).end('Nicht gefunden'); onRequest?.(req, 404); return; }
      res.writeHead(200, {
        'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size,
        'Cache-Control': 'no-cache',
      });
      createReadStream(file).pipe(res);
      onRequest?.(req, 200);
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  };
}

export function startServer(root = ROOT, opts = {}) {
  return new Promise((ok) => {
    const server = createServer(staticHandler(root, opts));
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      ok({ server, url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try {
    return require('playwright');
  } catch {
    console.error('Playwright fehlt. Bitte einmalig ausführen:\n  npm install\n  npx playwright install chromium');
    process.exit(1);
  }
}

/** Startet Server + Chromium und öffnet `pfad`. */
export async function openPage(pfad, { launchArgs = [], viewport = { width: 1200, height: 900 } } = {}) {
  const { chromium } = loadPlaywright();
  const srv = await startServer();
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...launchArgs] });
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (e) => console.error('[Seite] Fehler:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('[Seite]', m.text()); });
  await page.goto(srv.url + '/' + pfad.replace(/^\//, ''));
  return {
    page,
    browser,
    url: srv.url,
    async close() { await browser.close(); await srv.close(); },
  };
}
