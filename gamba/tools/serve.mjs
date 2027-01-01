// Tiny static server for local play: node hatchling/lib/serve.mjs [port]
// The browser keeps every file but asks each time whether it has changed (ETag, answered with 304): an edit always shows at once, an unchanged file is never sent twice.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { promisify } from 'node:util'; import { pipeline } from 'node:stream'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = +(process.env.PORT || process.argv[2] || 8137);
const T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', glsl: 'text/plain', txt: 'text/plain', glb: 'model/gltf-binary', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', ogg: 'audio/ogg' };
const TEXT = /^(html|js|mjs|css|json|glsl|txt|svg)$/, br = promisify(zlib.brotliCompress), gz = promisify(zlib.gzip), packed = new Map(); // compressed text, kept until its file changes
const pack = (p, tag, enc) => { const k = p + enc, was = packed.get(k); if (was && was.tag === tag) return was.body; const body = fs.promises.readFile(p).then((b) => (enc === 'br' ? br(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : gz(b))); packed.set(k, { tag, body }); body.catch(() => packed.delete(k)); return body; };
async function serve(q, r) {
  let p; try { p = path.normalize(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))); } catch { r.writeHead(400).end(); return; } if (p !== root && !p.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  let s = await fs.promises.stat(p).catch(() => null); if (s && s.isDirectory()) { p = path.join(p, 'index.html'); s = await fs.promises.stat(p).catch(() => null); } if (!s || !s.isFile()) { r.writeHead(404).end(); return; }
  const ext = path.extname(p).slice(1), a = String(q.headers['accept-encoding'] || ''), enc = !TEXT.test(ext) || s.size < 1000 ? '' : /\bbr\b/.test(a) ? 'br' : /\bgzip\b/.test(a) ? 'gzip' : '', id = `${s.size.toString(36)}-${Math.round(s.mtimeMs * 1000).toString(36)}`, tag = `"${id}${enc && '-' + enc}"`;
  const h = { 'content-type': T[ext] || 'application/octet-stream', 'cache-control': 'no-cache', etag: tag, 'last-modified': s.mtime.toUTCString() }; if (TEXT.test(ext)) h.vary = 'accept-encoding'; else h['accept-ranges'] = 'bytes';
  const have = q.headers['if-none-match'], since = Date.parse(q.headers['if-modified-since'] || ''); if (have ? have.split(/\s*,\s*/).some((t) => t.replace(/^W\//, '') === tag) : since >= Math.floor(s.mtimeMs / 1000) * 1000) { r.writeHead(304, h).end(); return; }
  if (enc) { const b = await pack(p, id, enc); r.writeHead(200, { ...h, 'content-encoding': enc, 'content-length': b.length }); r.end(q.method === 'HEAD' ? undefined : b); return; }
  let from = 0, to = s.size - 1, code = 200; const m = h['accept-ranges'] && /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''), same = !q.headers['if-range'] || q.headers['if-range'] === tag; // part of a file, for sound and film
  if (m && (m[1] || m[2]) && same) { from = m[1] ? +m[1] : Math.max(0, s.size - +m[2]); if (m[1] && m[2]) to = Math.min(to, +m[2]); if (from > to) { r.writeHead(416, { 'content-range': `bytes */${s.size}` }).end(); return; } code = 206; h['content-range'] = `bytes ${from}-${to}/${s.size}`; }
  r.writeHead(code, { ...h, 'content-length': to - from + 1 }); if (q.method === 'HEAD' || !s.size) { r.end(); return; }
  pipeline(fs.createReadStream(p, { start: from, end: to }), r, () => {}); // unlike pipe(), closes the file when the browser cancels or the read fails
}
http.createServer((q, r) => { serve(q, r).catch((e) => { console.error(q.url, e.message); if (!r.headersSent) r.writeHead(500); r.end(); }); }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
