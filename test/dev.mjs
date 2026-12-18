// Lokaal proberen zonder Supabase: node test/dev.mjs [poort], code 1234.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { handle } from '../server/index.ts'; import { memory } from './store.mjs';
const root = path.join(import.meta.dirname, '..'), store = memory(), port = +process.argv[2] || 8772;
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
http.createServer(async (q, r) => {
  if (q.method === 'POST') { let t = ''; for await (const x of q) t += x; r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify(await handle(store, JSON.parse(t), 'lokaal', x => x))); }
  const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
  if (!/^[\w-]+\.(html|js|png|webmanifest)$/.test(n) || !fs.existsSync(path.join(root, n))) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', T[n.split('.').pop()]); r.setHeader('cache-control', 'no-store'); r.end(fs.readFileSync(path.join(root, n)));
}).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));
