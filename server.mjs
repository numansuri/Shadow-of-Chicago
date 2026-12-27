import './server-env.mjs';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { minds } from './server-minds.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let port = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav'
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (await minds(req, res, urlPath)) return;
    let relPath = urlPath === '/' ? '/index.html' : urlPath;
    const fullPath = path.resolve(__dirname, '.' + relPath);
    if (!fullPath.startsWith(__dirname + path.sep) || path.relative(__dirname, fullPath).split(path.sep).some((p) => p.startsWith('.'))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const stat = await fs.stat(fullPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const data = await fs.readFile(fullPath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

// if another copy already runs there, take the next address
server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE' || process.env.PORT || port >= 3010) throw err;
  console.log(`Port ${port} is taken (is another copy of the game running?), trying ${port + 1}`);
  server.listen(++port, '127.0.0.1');
});
server.on('listening', () => {
  console.log(`Shadow of Chicago running at http://127.0.0.1:${port}`);
  if (open) show(port);
});

// --open (used by play.cmd): show the game in the browser. If this version already runs, show that one instead of a second copy
const open = process.argv.includes('--open');
const show = (p) => spawn('cmd', ['/c', 'start', '', `http://127.0.0.1:${p}/`], { detached: true, stdio: 'ignore' }).unref();
async function running() {
  const found = await Promise.all(Array.from({ length: 11 }, async (_, i) => {
    try {
      const r = await (await fetch(`http://127.0.0.1:${3000 + i}/ai/status.json`, { signal: AbortSignal.timeout(2500) })).json();
      return r.model ? 3000 + i : 0;
    } catch { return 0; }
  }));
  return found.find(Boolean);
}
const already = open && !process.env.PORT ? await running() : 0;
if (already) {
  console.log(`The game is already running at http://127.0.0.1:${already}, opening that.`);
  show(already);
} else server.listen(port, '127.0.0.1');
