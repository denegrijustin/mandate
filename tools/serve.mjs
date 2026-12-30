// Small static server for the built game. No dependencies, no network calls.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const root = [resolve(here, '../dist'), resolve(here, 'dist')].find((d) => existsSync(join(d, 'index.html')));
if (!root) { console.error('No build found. Run "npm run build" first.'); process.exit(1); }
const args = process.argv.slice(2), lan = args.includes('--lan'), port = Number(args.find((a) => /^\d+$/.test(a)) ?? process.env.PORT ?? 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((q, r) => {
  let path; try { path = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  let file = normalize(join(root, path)); if (file !== root && !file.startsWith(root + sep)) { r.writeHead(403).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { r.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': file.includes(`${sep}assets${sep}`) ? 'max-age=31536000, immutable' : 'no-cache' }); createReadStream(file).pipe(r);
});
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: node tools/serve.mjs ${port + 1}` : e.message); process.exit(1); });
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => { console.log(`MANDATE is running at http://localhost:${port}`); if (lan) for (const n of Object.values(networkInterfaces()).flat()) if (n && n.family === 'IPv4' && !n.internal) console.log(`On this network: http://${n.address}:${port} (plays, but offline install needs HTTPS)`); });
