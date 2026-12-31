// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// SPDX-FileCopyrightText: 2026 Chethan Dandebala Venkatarama
//
// A tiny static file server for the packed app (dist/): plain files with a content type and a cache
// header, nothing else. Like GitHub Pages it sends no cross-origin isolation headers. Port 8892 (or
// PORT=...). It sends "Cache-Control: no-cache" by default, so a rebuild shows at once; the browser
// tests send "max-age=600", as GitHub Pages does, so the browser's own cache keeps each file ten minutes.
// Usage: npm run build, then node scripts/serve.mjs, then open http://127.0.0.1:8892/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.flac': 'audio/flac',
};

/**
 * Serves `root` on `port`; resolves with the server. `server.root` may be changed while it runs (a
 * test serves a newer version of the app from another folder).
 * @param {number} [port]
 * @param {string} [root]
 * @param {string} [cache] The Cache-Control header of every file.
 */
export function serve(port = 8892, root = ROOT, cache = 'no-cache') {
  const server = Object.assign(createServer(async (req, res) => {
    const base = resolve(server.root);
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://local').pathname);
    const file = normalize(join(base, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(base)) return void res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': server.cache });
      res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found');
    }
  }), { root, cache });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok(server));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await serve(Number(process.env.PORT) || 8892);
  console.log(`Patchdeck at http://127.0.0.1:${server.address().port}/ (Ctrl+C stops it)`);
}
