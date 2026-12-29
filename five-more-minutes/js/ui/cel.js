// Pieces of drawn card on the page. Painted once with the ink kit, printed in the two dyes of the ride that is on, and flipped between
// a few redrawings by a CSS animation, so that nothing is painted or laid out while the game runs.
import { hand, rng } from '../ink.js';

/** Drawing units: 1 is 100 CSS pixels in a frame 390 wide. y goes up. */
export const U = 100;
export const env = { k: 1, dpr: 1, inks: { a: [0.05, 0.615, 0.73], b: [0.93, 0.18, 0.07] } };
const tag = (q) => [...q.a, ...q.b].map((x) => x.toFixed(3)).join();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };

const luts = new Map();
/** What the film does to a colour (js/film.js): one dye for the reds, one for the blues, laid over each other. */
function lut(inks) {
  const id = tag(inks); let t = luts.get(id); if (t) return t; const A = new Float32Array(1024 * 3), B = new Float32Array(1024 * 3), warm = [1, .985, .93], lift = [.022, .026, .024];
  for (let i = 0; i < 1024; i++) for (let c = 0; c < 3; c++) { const x = Math.min(1, i / 1000); A[i * 3 + c] = inks.a[c] + (1 - inks.a[c]) * x; B[i * 3 + c] = (inks.b[c] + (1 - inks.b[c]) * x) * warm[c] * 255; }
  t = { A, B, lift: lift.map((x) => x * 255) }; if (luts.size > 12) luts.clear(); luts.set(id, t); return t;
}
const grain = (() => { const r = rng(9), g = new Float32Array(8192); for (let i = 0; i < g.length; i++) g[i] = (r() + r() - 1) * 34; return g; })();
/** Prints a painted canvas onto another. */
export function print(from, to, inks = env.inks, rough = 1) {
  const W = from.width, H = from.height, d = from.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H), p = d.data, { A, B, lift } = lut(inks), n = p.length; let g = 0;
  for (let i = 0; i < n; i += 4) {
    if (!p[i + 3]) { g++; continue; } const q = i + 4 < n && p[i + 7] > 200 ? i + 4 : i, s = grain[(g += 7) & 8191] * rough; // the second dye sits a hair to the side
    let R = p[i] * .86 + p[i + 1] * .14, V = p[q + 1] * .58 + p[q + 2] * .42; R = (R * 3.9216 + s * (.3 + R * .0028)) | 0; V = (V * 3.9216 + s * .8 * (.3 + V * .0028)) | 0;
    R = (R < 0 ? 0 : R > 1000 ? 1000 : R) * 3; V = (V < 0 ? 0 : V > 1000 ? 1000 : V) * 3;
    p[i] = A[R] * B[V] + lift[0]; p[i + 1] = A[R + 1] * B[V + 1] + lift[1]; p[i + 2] = A[R + 2] * B[V + 2] + lift[2];
  }
  to.getContext('2d').putImageData(d, 0, 0);
}

/** One drawing. art: { w, h, n, draw(ctx, i), pop(ctx, i), seed, boil }: draw is printed, pop is laid over it in its real colours. */
export class Cel {
  constructor(art, cls = '') { this.el = document.createElement('div'); this.el.className = 'cel ' + cls; this.el.setAttribute('aria-hidden', 'true'); this.cv = canvas(1, 1); this.el.append(this.cv); this.set(art); }
  set(art) { this.art = art; this.key = ''; return this; }
  /** Paints what is not painted yet (or was painted at another size), and prints it if the dyes have changed. */
  ready(inks = env.inks) {
    const a = this.art, k = env.k * (a.k ?? 1), W = Math.round(a.w * U * k), H = Math.round(a.h * U * k), n = a.n ?? 1, key = [W, H, env.dpr].join();
    if (this.key !== key) { this.key = key; this.inked = ''; this.W = W; this.H = H; this.raw = this.paint(a.draw, a, W, H, n); this.top = a.pop ? this.paint(a.pop, a, W, H, n) : null; Object.assign(this.el.style, { width: W + 'px', height: H + 'px' }); this.cv.width = this.raw.width; this.cv.height = this.raw.height; Object.assign(this.cv.style, { width: W * n + 'px', height: H + 'px' }); this.cv.className = n > 1 ? 'boil' + n : ''; }
    const id = tag(inks); if (this.inked !== id) { this.inked = id; if (a.real) this.cv.getContext('2d').drawImage(this.raw, 0, 0); else print(this.raw, this.cv, inks, a.rough ?? 1); if (this.top) this.cv.getContext('2d').drawImage(this.top, 0, 0); }
    return this;
  }
  paint(draw, a, W, H, n) {
    const s = env.dpr, cw = Math.round(W * s), ch = Math.round(H * s), out = canvas(cw * n, ch), x = out.getContext('2d', { willReadFrequently: true }), p = cw / a.w;
    for (let i = 0; i < n; i++) { hands(a, i); x.save(); x.beginPath(); x.rect(cw * i, 0, cw, ch); x.clip(); x.setTransform(p, 0, 0, -p, cw * i, ch); draw(x, i); x.restore(); }
    return out;
  }
}
export function hands(a, i) { const r = rng((a.seed ?? 1) * 31 + i * 7 + 3); hand.seed = (a.seed ?? 1) * 3 + i; hand.boil = a.boil ?? 0.007; hand.misX = (0.008 + r() * 0.008) * (a.mis ?? 1); hand.misY = (-0.012 + r() * 0.006) * (a.mis ?? 1); }

/** Signs of a strip, side by side in cells: for numbers that change while he runs. */
export class Strip {
  constructor(chars, size, color, o = {}) { Object.assign(this, { chars, size, color, o }); this.key = ''; }
  ready(write, wide, inks = env.inks) {
    const key = [env.k, env.dpr, tag(inks)].join(); if (key === this.key) return this; this.key = key; const p = U * env.k * env.dpr; this.p = p; this.h = Math.ceil(this.size * 1.5 * p); this.at = new Map(); let x = 0; const pad = this.size * .1;
    for (const c of this.chars) { const w = wide(c) * this.size + pad * 2; this.at.set(c, [Math.round(x * p), Math.ceil(w * p), (w - pad * 2 + .1 * this.size) * p]); x += w + .05; }
    const raw = canvas(Math.ceil(x * p), this.h), c = raw.getContext('2d', { willReadFrequently: true }); hands({}, 0); for (const q of this.chars) { const [a] = this.at.get(q); c.setTransform(p, 0, 0, -p, a, this.h); write(c, q, pad, this.size * .25, this.size, this.color, { bounce: 0, ...this.o }); }
    this.cv = canvas(raw.width, raw.height); print(raw, this.cv, inks, .6); this.pad = pad * p; return this;
  }
  width(text) { let w = 0; for (const c of text) w += this.at.get(c)[2]; return w; }
  /** Draws text on a canvas, its middle at x, squeezed if it is wider than `most`. */
  put(ctx, text, x, y, most = 1e9) { const w = this.width(text), s = Math.min(1, most / w); x -= w * s / 2; for (const c of text) { const [a, cw, step] = this.at.get(c); ctx.drawImage(this.cv, a, 0, cw, this.h, x - this.pad * s, y + this.h * (1 - s) / 2, cw * s, this.h * s); x += step * s; } }
}
