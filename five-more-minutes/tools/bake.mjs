// The baker: paints the drawing code to sprite sheets.
//   node tools/bake.mjs cast                 bakes js/cast.js        -> assets/art/cast/*.webp, assets/art/cast.json
//   node tools/bake.mjs midway               bakes js/biomes/midway.js -> assets/art/midway/*.webp, assets/art/midway.json
//   node tools/bake.mjs all                  the cast and every ride
//   options:  --only a,b   just these sheets (the rest of the json is kept)
//             --look       only the contact sheet, nothing written to assets
//             --force      encode again even what has not changed
//             --q 88       webp quality
// A module exports ART = { name: () => sheet(w, h, ax, ay, ppm, n, draw, opts) }. The returned art may carry `cols`
// (cells in a row; default: as many as fit in 4096 px). Cells run left to right, then down.
// `trim: true` on the art cuts off the margin that no cell uses; w, h, ax, ay in the json are then the trimmed ones.
// json: { name: { file, w, h, ax, ay, n, cols, ppm, cw, ch, W, H } }: w, h, ax, ay in metres for one cell; cw, ch one
// cell in pixels; W, H the picture. `file` is relative to assets/art/.
// Every sheet is painted each time (cheap); only sheets whose pixels changed are encoded again.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = path.resolve(ROOT, '../..');
const require = createRequire(import.meta.url);
const MAX = 4096, BUDGET = (set) => (set === 'cast' ? 14e6 : 10e6);

function firstOf(list, what) {
  for (const p of list) { try { return require(p); } catch { /* next */ } }
  throw new Error(`bake: no ${what} found; looked in ${list.join(', ')}`);
}
export const sharp = () => firstOf(['sharp', `${DEV}/data-labeller/node_modules/sharp`, `${DEV}/salem/video/node_modules/sharp`], 'sharp');

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };

/** Serves the game folder and opens a guarded headless page on it. fn(page, posted) ; `posted` is a Map of what the page has POSTed to /__put/<key>. */
export async function withPage(fn, html = '') {
  const { chromium } = firstOf(['playwright-core', `${DEV}/just-a-moment/node_modules/playwright-core`], 'playwright-core');
  require(path.resolve(ROOT, '../hatchling/tools/guarded-playwright.js'))(chromium);
  const posted = new Map();
  const page0 = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/lib/three.module.js"}}</script><body>${html}</body>`;
  const server = http.createServer((q, s) => {
    const url = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (q.method === 'POST' && url.startsWith('/__put/')) { const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => { posted.set(url.slice(7), Buffer.concat(b)); s.end('ok'); }); return; }
    if (url === '/favicon.ico') { s.statusCode = 204; s.end(); return; }
    if (url === '/__bake') { s.setHeader('content-type', 'text/html'); s.end(page0); return; }
    const f = path.join(ROOT, url);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; s.end(); return; }
    s.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream'); s.setHeader('cache-control', 'no-store'); fs.createReadStream(f).pipe(s);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error('page:', e.stack ?? e.message));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('page:', m.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/__bake`);
    if (!(await page.evaluate(() => !!window.__fakePointerLock))) throw new Error('bake: pointer lock is not faked');
    await page.evaluate(PAGE);
    return await fn(page, posted);
  } finally { await browser?.close(); server.closeAllConnections?.(); server.close(); }
}

/** What runs in the page: paint() from ink.js, but laid out in rows. Same seeds as paint(), so the drawings are the same. */
const PAGE = `(async () => {
  const ink = await import('/js/ink.js');
  window.ink = ink;
  window.paintGrid = (a, max = ${MAX}) => {
    const cw = Math.ceil(a.w * a.ppm), ch = Math.ceil(a.h * a.ppm), cells = [], touch = [];
    let x0 = cw, y0 = ch, x1 = -1, y1 = -1; // what the drawings really cover, all cells together
    for (let i = 0; i < a.n; i++) {
      const tmp = new OffscreenCanvas(cw, ch), ctx = tmp.getContext('2d', { willReadFrequently: true });
      ctx.setTransform(a.ppm, 0, 0, -a.ppm, a.ax * a.ppm, ch - a.ay * a.ppm);
      const r = ink.rng(a.seed * 31 + i * 7 + 3);
      ink.hand.seed = a.seed * 3 + i; ink.hand.boil = a.boil; ink.hand.misX = (0.010 + r() * 0.008) * a.mis; ink.hand.misY = (-0.012 + r() * 0.008) * a.mis;
      ctx.save(); a.draw(ctx, i); ctx.restore();
      cells.push(tmp);
      const d = ctx.getImageData(0, 0, cw, ch).data; let L = 0, R = 0, T = 0, B = 0;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (d[(y * cw + x) * 4 + 3] > 40) { if (!x) L = 1; if (x === cw - 1) R = 1; if (!y) T = 1; if (y === ch - 1) B = 1; }
      }
      const s = (L ? 'L' : '') + (R ? 'R' : '') + (T ? 'T' : '') + (B ? 'B' : ''); if (s) touch.push(i + s); // runs into the side of its cell
    }
    // "trim" on the art: cut away the margin that no cell uses. The anchor moves with it, so the drawing stays where it was.
    let g = { w: a.w, h: a.h, ax: a.ax, ay: a.ay, cw, ch, x: 0, y: 0 };
    if (a.trim && x1 >= 0) {
      const p = 3; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(cw - 1, x1 + p); y1 = Math.min(ch - 1, y1 + p);
      const W = x1 - x0 + 1, H = y1 - y0 + 1; g = { w: W / a.ppm, h: H / a.ppm, ax: a.ax - x0 / a.ppm, ay: a.ay - (ch - 1 - y1) / a.ppm, cw: W, ch: H, x: x0, y: y0 };
    }
    const cols = Math.min(a.n, a.cols ?? Math.max(1, Math.floor(max / g.cw))), rows = Math.ceil(a.n / cols);
    const cv = new OffscreenCanvas(g.cw * cols, g.ch * rows), main = cv.getContext('2d', { willReadFrequently: true });
    cells.forEach((c, i) => main.drawImage(c, g.x, g.y, g.cw, g.ch, g.cw * (i % cols), g.ch * Math.floor(i / cols), g.cw, g.ch));
    return { ...g, cv, cols, rows, touch, n: a.n, ppm: a.ppm };
  };
  window.loadArt = async (url) => (await import(url)).ART;
  window.make = (e) => (typeof e === 'function' ? e() : e);
  window.done = {};
  window.bakeOne = async (name) => {
    const a = make(ART[name]), g = paintGrid(a), d = g.cv.getContext('2d').getImageData(0, 0, g.cv.width, g.cv.height);
    done[name] = { cv: g.cv, h: g.h * a.ppm };
    await fetch('/__put/raw', { method: 'POST', body: d.data });
    const f = (v) => +v.toFixed(5);
    return { w: f(g.w), h: f(g.h), ax: f(g.ax), ay: f(g.ay), n: a.n, cols: g.cols, ppm: a.ppm, cw: g.cw, ch: g.ch, W: g.cv.width, H: g.cv.height, touch: g.touch };
  };
  // the contact sheet: every sheet under its name, on a middling ground
  window.contact = async (title, W = 2000) => {
    const items = Object.entries(done).map(([name, { cv, h }]) => { const k = Math.min(1, 420 / h, (W - 20) / cv.width); return { name, cv, w: Math.round(cv.width * k), h: Math.round(cv.height * k) }; });
    let x = 10, y = 40, row = 0;
    for (const t of items) { const w = Math.max(t.w, t.name.length * 9 + 10); if (x + w > W - 10 && x > 10) { x = 10; y += row + 34; row = 0; } t.x = x; t.y = y; x += w + 16; row = Math.max(row, t.h); }
    const H = Math.min(16000, y + row + 40), c = new OffscreenCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#8fa9a2'; g.fillRect(0, 0, W, H); g.font = '15px sans-serif'; g.fillStyle = '#0a1a1a'; g.fillText(title, 10, 22); g.imageSmoothingQuality = 'high';
    for (const t of items) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(t.x, t.y, t.w, t.h); g.drawImage(t.cv, t.x, t.y, t.w, t.h); g.fillStyle = '#0a1a1a'; g.fillText(t.name, t.x, t.y + t.h + 16); }
    await fetch('/__put/contact', { method: 'POST', body: await c.convertToBlob({ type: 'image/png' }) });
  };
})()`;

/** Runs the colour of the paint out into the empty part around it, so that filtering and mipmaps never pick up black. */
export function dilate(px, W, H, passes = 10) {
  const known = new Uint8Array(W * H); let edge = [];
  for (let i = 0; i < W * H; i++) known[i] = px[i * 4 + 3] >= 40 ? 1 : 0; // fainter than that, the colour is mostly rounding error
  const near = (i) => { const x = i % W; return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]; };
  for (let i = 0; i < W * H; i++) if (!known[i] && near(i).some((j) => j >= 0 && j < W * H && known[j])) edge.push(i);
  for (let p = 0; p < passes && edge.length; p++) {
    for (const i of edge) {
      let r = 0, g = 0, b = 0, k = 0;
      for (const j of near(i)) if (j >= 0 && j < W * H && known[j] === 1) { r += px[j * 4]; g += px[j * 4 + 1]; b += px[j * 4 + 2]; k++; }
      if (k) { px[i * 4] = r / k; px[i * 4 + 1] = g / k; px[i * 4 + 2] = b / k; }
    }
    const next = [];
    for (const i of edge) known[i] = 1;
    for (const i of edge) for (const j of near(i)) if (j >= 0 && j < W * H && !known[j]) { known[j] = 2; next.push(j); }
    for (const j of next) known[j] = 0;
    edge = next;
  }
}

async function bakeSet(set, o) {
  const src = set === 'cast' ? '/js/cast.js' : `/js/biomes/${set}.js`;
  if (!fs.existsSync(path.join(ROOT, src))) throw new Error(`bake: there is no ${src}`);
  const outDir = path.join(ROOT, 'assets/art', set), jsonFile = path.join(ROOT, 'assets/art', `${set}.json`), cacheFile = path.join(ROOT, 'tools/out/.cache', `${set}.json`);
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
  const cache = read(cacheFile), old = read(jsonFile), json = {};
  if (!o.look) fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  let total = 0, bytes = 0, bad = 0;
  await withPage(async (page, posted) => {
    const names = await page.evaluate(async (u) => { window.ART = await loadArt(u); return Object.keys(ART); }, src);
    for (const name of names) {
      if (o.only && !o.only.includes(name)) { if (old[name]) { json[name] = old[name]; total += old[name].W * old[name].H; } continue; }
      const m = await page.evaluate((n) => bakeOne(n), name), { touch, ...meta } = m, file = path.join(outDir, `${name}.webp`);
      json[name] = { file: `${set}/${name}.webp`, ...meta };
      total += m.W * m.H;
      const px = posted.get('raw'), hash = crypto.createHash('md5').update(px).update(`${m.W}x${m.H} q${o.q}`).digest('hex');
      let note = '';
      if (m.W > MAX || m.H > MAX) { note += `  TOO BIG (over ${MAX})`; bad++; }
      if (touch.length) note += `  runs into the edge of its cell: ${touch.join(' ')}`;
      if (o.look) note += '  (not written)';
      else if (!o.force && cache[name] === hash && fs.existsSync(file)) note += '  unchanged';
      else {
        dilate(px, m.W, m.H);
        await sharp()(px, { raw: { width: m.W, height: m.H, channels: 4 } }).webp({ quality: o.q, alphaQuality: 95, smartSubsample: true, effort: 5, exact: true }).toFile(file);
        cache[name] = hash;
      }
      if (fs.existsSync(file)) bytes += fs.statSync(file).size;
      console.log(`${name.padEnd(20)} ${String(m.W).padStart(5)} x ${String(m.H).padEnd(5)} ${String(m.n).padStart(3)} cells ${String(m.cols).padStart(3)} cols  ${(m.W * m.H / 1e6).toFixed(2).padStart(5)} Mpx${note}`);
    }
    await page.evaluate((t) => contact(t), `${set}   ${(total / 1e6).toFixed(2)} Mpx of ${BUDGET(set) / 1e6}`);
    fs.writeFileSync(path.join(ROOT, 'tools/out', `${set}.png`), posted.get('contact'));
  });
  if (!o.look) {
    fs.writeFileSync(jsonFile, `{\n${Object.entries(json).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
    if (!o.only) for (const f of fs.readdirSync(outDir)) if (f.endsWith('.webp') && !json[f.slice(0, -5)]) fs.unlinkSync(path.join(outDir, f)); // sheets that are no longer drawn
  }
  const over = total > BUDGET(set);
  console.log(`${set}: ${(total / 1e6).toFixed(2)} Mpx of ${BUDGET(set) / 1e6}${over ? '  OVER BUDGET' : ''}, ${(bytes / 1024).toFixed(0)} KB${o.look ? ' (old files)' : ''}. Look at tools/out/${set}.png`);
  return over || bad;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const av = process.argv.slice(2), opt = (k) => { const i = av.indexOf(k); return i < 0 ? undefined : av.splice(i, 2)[1]; }, flag = (k) => { const i = av.indexOf(k); if (i < 0) return false; av.splice(i, 1); return true; };
  const o = { only: opt('--only')?.split(','), q: +(opt('--q') ?? 90), look: flag('--look'), force: flag('--force') };
  let sets = av;
  if (sets[0] === 'all') sets = [...(fs.existsSync(path.join(ROOT, 'js/cast.js')) ? ['cast'] : []), ...fs.readdirSync(path.join(ROOT, 'js/biomes')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3))];
  if (!sets.length) { console.log('node tools/bake.mjs <cast | ride | all> [--only a,b] [--look] [--force] [--q 90]'); process.exit(1); }
  let bad = 0;
  for (const s of sets) { try { if (await bakeSet(s, o)) bad = 1; } catch (e) { console.error(`${s}: ${e.message}`); bad = 1; } }
  process.exitCode = bad;
}
