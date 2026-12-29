// Looks at a clip of the cast: node tools/strip.mjs boy_run [boy_roll ...] [--s 200] [--cells 0-5] [--sil]
// Rows: raw paint, the two-dye print on a dark teal ground, the print at phone size, and the silhouette. A `<name>_pop` sheet is laid on top, untouched.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, sharp, withPage } from './bake.mjs';
const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf(k); return i < 0 ? d : av.splice(i, 2)[1]; };
const S = +opt('--s', 200), cells = opt('--cells', ''), rows = opt('--rows', 'raw,print,phone,sil').split(','), out = opt('--o', ''), wrap = +opt('--wrap', 99), join = opt('--join', '');
const ppm = +opt('--ppm', 0); // paint finer than the game does, to judge the drawing itself
const made = []; // --join x: also stacks all the strips in one picture, strip-x.png
await withPage(async (page, posted) => {
  for (const name of av) {
    await page.evaluate(async ({ name, S, cells, rows, wrap, ppm }) => {
      const ART = await loadArt('/js/cast.js'), a = make(ART[name]), P = ART[name + '_pop'] ? make(ART[name + '_pop']) : null;
      const full = name.endsWith('_pop');
      if (ppm) { a.ppm = ppm; if (P) P.ppm = ppm; } a.trim = true; const G = paintGrid(a), Q = P && paintGrid({ ...P, trim: true });
      let idx = Array.from({ length: a.n }, (_, i) => i); if (cells) { const [p, q] = cells.split('-').map(Number); idx = idx.slice(p, (q ?? p) + 1); }
      // one common box in metres round the anchor
      const L = Math.max(G.ax, Q?.ax ?? 0), R = Math.max(G.w - G.ax, Q ? Q.w - Q.ax : 0), B = Math.max(G.ay, Q?.ay ?? 0), T = Math.max(G.h - G.ay, Q ? Q.h - Q.ay : 0);
      const one = (g, i, k, W, H, c) => c.drawImage(g.cv, g.cw * (i % g.cols), g.ch * Math.floor(i / g.cols), g.cw, g.ch, (L - g.ax) * k, H - (B + g.h - g.ay) * k, g.w * k, g.h * k);
      const dA = [0.95, 0.385, 0.27], dB = [0.07, 0.82, 0.93];
      const bands = [];
      for (const kind of rows) {
        const k = kind === 'phone' ? 144 : S, W = Math.ceil((L + R) * k), H = Math.ceil((B + T) * k), per = Math.min(wrap, idx.length), lines = Math.ceil(idx.length / per), cv = new OffscreenCanvas(W * per, H * lines), c = cv.getContext('2d', { willReadFrequently: true });
        c.fillStyle = kind === 'raw' ? '#8fb3a8' : kind === 'sil' ? '#e9e4d8' : '#24504f'; c.fillRect(0, 0, cv.width, cv.height);
        idx.forEach((i, j) => {
          const t = new OffscreenCanvas(W, H), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; const X = (j % per) * W, Y = Math.floor(j / per) * H;
          if (kind === 'print' || kind === 'phone') { x.fillStyle = '#2c5d5a'; x.fillRect(0, 0, W, H); x.fillStyle = '#8b5a48'; x.fillRect(0, H - B * k - 0.12 * k, W, 0.3 * k); }
          one(G, i, k, W, H, x);
          if ((kind === 'print' || kind === 'phone') && !full) { const d = x.getImageData(0, 0, W, H), p = d.data; for (let q = 0; q < p.length; q += 4) { const r = 0.97 * (0.86 * p[q] + 0.14 * p[q + 1]) / 255, b = (0.58 * p[q + 1] + 0.42 * p[q + 2]) / 255; for (let m = 0; m < 3; m++) p[q + m] = 255 * ((1 - (1 - r) * dA[m]) * (1 - (1 - b) * dB[m]) * [1, 0.985, 0.93][m] + 0.024); } x.putImageData(d, 0, 0); }
          if (Q) one(Q, i, k, W, H, x);
          if (kind === 'sil') { x.globalCompositeOperation = 'source-in'; x.fillStyle = '#111'; x.fillRect(0, 0, W, H); }
          c.drawImage(t, X, Y); c.fillStyle = kind === 'sil' ? '#000' : '#fff'; c.font = '13px sans-serif'; c.fillText(i, X + 4, Y + 14); c.fillRect(X, Y, 1, H);
        });
        bands.push(cv);
      }
      const W = Math.max(...bands.map((b) => b.width)), H = bands.reduce((s, b) => s + b.height + 4, 0), o = new OffscreenCanvas(W, H), g = o.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, W, H); let y = 0; for (const b of bands) { g.drawImage(b, 0, y); y += b.height + 4; }
      await fetch('/__put/strip', { method: 'POST', body: await o.convertToBlob({ type: 'image/png' }) });
    }, { name, S, cells, rows, wrap, ppm });
    const f = path.join(ROOT, 'tools/out', `strip-${out || name}.png`); fs.writeFileSync(f, posted.get('strip')); made.push(f);
  }
});
if (join) {
  const im = await Promise.all(made.map(async (f) => ({ input: f, ...(await sharp()(f).metadata()) }))); let y = 0; const layers = im.map((m) => { const l = { input: m.input, left: 0, top: y }; y += m.height + 6; return l; });
  const f = path.join(ROOT, 'tools/out', `strip-${join}.png`); await sharp()({ create: { width: Math.max(...im.map((m) => m.width)), height: y, channels: 3, background: '#222' } }).composite(layers).png().toFile(f); for (const m of made) if (m !== f) fs.unlinkSync(m); console.log(f, y);
} else console.log(made.join('\n'));
