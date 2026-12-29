// Tiny static server for Five More Minutes, rooted at five-more-minutes/:  node five-more-minutes/tools/serve.mjs [port] [--lan]
// Files are never cached blindly: the browser revalidates each one (ETag, answered with 304), so an edit shows at once.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lan = process.argv.includes('--lan'), port = +(process.env.PORT || process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 8150);
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', wgsl: 'text/plain', glsl: 'text/plain',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', ktx2: 'image/ktx2', hdr: 'application/octet-stream', exr: 'application/octet-stream',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
  woff2: 'font/woff2', ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', wasm: 'application/wasm',
};
const TEXT = /^(html|js|mjs|css|json|txt|md|wgsl|glsl|svg|gltf)$/;
const brotli = promisify(zlib.brotliCompress), gzip = promisify(zlib.gzip);
const packed = new Map(); // compressed text, kept until its file changes

function pack(file, tag, enc) {
  const key = file + enc, was = packed.get(key);
  if (was && was.tag === tag) return was.body;
  const body = fs.promises.readFile(file).then((b) => (enc === 'br' ? brotli(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : gzip(b)));
  packed.set(key, { tag, body });
  body.catch(() => packed.delete(key));
  return body;
}

async function serve(req, res) {
  let file;
  try { file = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch { res.writeHead(400).end(); return; }
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  let stat = await fs.promises.stat(file).catch(() => null);
  if (stat && stat.isDirectory()) { file = path.join(file, 'index.html'); stat = await fs.promises.stat(file).catch(() => null); }
  if (!stat || !stat.isFile()) { console.log('404', req.url); res.writeHead(404).end(); return; }

  const ext = path.extname(file).slice(1).toLowerCase();
  const accepts = String(req.headers['accept-encoding'] || '');
  const enc = !TEXT.test(ext) || stat.size < 1000 ? '' : /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : '';
  const id = `${stat.size.toString(36)}-${Math.round(stat.mtimeMs * 1000).toString(36)}`;
  const tag = `"${id}${enc && '-' + enc}"`;
  const head = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-cache', etag: tag, 'last-modified': stat.mtime.toUTCString() };
  if (TEXT.test(ext)) head.vary = 'accept-encoding'; else head['accept-ranges'] = 'bytes';

  const have = req.headers['if-none-match'], since = Date.parse(req.headers['if-modified-since'] || '');
  if (have ? have.split(/\s*,\s*/).some((t) => t.replace(/^W\//, '') === tag) : since >= Math.floor(stat.mtimeMs / 1000) * 1000) { res.writeHead(304, head).end(); return; }

  if (enc) {
    const body = await pack(file, id, enc);
    res.writeHead(200, { ...head, 'content-encoding': enc, 'content-length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  let from = 0, to = stat.size - 1, code = 200; // byte ranges, for sound and video
  const m = head['accept-ranges'] && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  const same = !req.headers['if-range'] || req.headers['if-range'] === tag;
  if (m && (m[1] || m[2]) && same) {
    from = m[1] ? +m[1] : Math.max(0, stat.size - +m[2]);
    if (m[1] && m[2]) to = Math.min(to, +m[2]);
    if (from > to) { res.writeHead(416, { 'content-range': `bytes */${stat.size}` }).end(); return; }
    code = 206; head['content-range'] = `bytes ${from}-${to}/${stat.size}`;
  }
  res.writeHead(code, { ...head, 'content-length': to - from + 1 });
  if (req.method === 'HEAD' || !stat.size) { res.end(); return; }
  pipeline(fs.createReadStream(file, { start: from, end: to }), res, () => {}); // closes the file if the browser cancels
}

http.createServer((req, res) => {
  serve(req, res).catch((e) => { console.error(req.url, e.message); if (!res.headersSent) res.writeHead(500); res.end(); });
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => { console.log(`Five More Minutes: http://localhost:${port}`); if (lan) for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`  on the phone:    http://${a.address}:${port}`); });
