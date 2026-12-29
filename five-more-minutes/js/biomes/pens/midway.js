// Pens for the midway and the fun house: a signwriter's alphabet (capitals and figures), stripes, awnings, bulbs, prize toys and the peas who run the place.
import { C, box, hose, inside, line, noise1, oval, poly, resample, rng, shape, spline, trace, wash } from '../../ink.js';

export const TAU = Math.PI * 2;
export const cel = (ctx, p, fill, w = 0.05, seed = 2) => shape(ctx, p, fill, { w, seed });
/** Painted card for what stands further back: colour washed on inside the line. */
export const card = (ctx, p, color, seed = 1, w = 0.06, ink = '#17302f') => { trace(ctx, p); ctx.fillStyle = C.bone; ctx.fill(); ctx.save(); trace(ctx, p); ctx.clip(); wash(ctx, p, color, { seed, bleed: 0.16, layers: 6 }); ctx.restore(); shape(ctx, p, null, { w, color: ink }); };
export const stripes = (ctx, p, cols, x0, w, n, slant = 0) => inside(ctx, p, () => { for (let i = 0; i < n; i++) { const c = cols[i % cols.length]; if (!c) continue; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x0 + i * w, -40); ctx.lineTo(x0 + (i + 1) * w, -40); ctx.lineTo(x0 + (i + 1) * w + slant, 40); ctx.lineTo(x0 + i * w + slant, 40); ctx.fill(); } }, 0);
export const bands = (ctx, p, cols, y0, h, n) => inside(ctx, p, () => { for (let i = 0; i < n; i++) { const c = cols[i % cols.length]; if (!c) continue; ctx.fillStyle = c; ctx.fillRect(-40, y0 + i * h, 80, h); } }, 0);
export const dot = (ctx, x, y, r, c = C.ink) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
export const at = (ctx, x, y, a, k, f) => { ctx.save(); ctx.translate(x, y); if (a) ctx.rotate(a); if (k !== 1) ctx.scale(k, k); f(); ctx.restore(); };
export const seg = (ctx, a, b, w = 0.03, color = C.ink, seed = 1, taper = [1, 1]) => line(ctx, resample([a, b], 0.08), { w, color, seed, taper });
export const star5 = (x, y, R, a = Math.PI / 2, r = 0.46, n = 5) => poly(Array.from({ length: n * 2 }, (_, k) => { const q = a + k / (n * 2) * TAU, d = k % 2 ? R * r : R; return [x + Math.cos(q) * d, y + Math.sin(q) * d]; }), 0.04);

// ---------------------------------------------------------------- lettering
const arc = (cx, cy, rx, ry, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const G = {
  H: { w: .66, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.58, 0], [.58, 1]] }, { p: [[.08, .47], [.58, .53]] }] },
  E: { w: .54, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.5, 1.0]] }, { p: [[.08, .54], [.42, .54]] }, { p: [[.08, 0], [.52, 0]] }] },
  "'": { w: .16, k: [{ p: [[.10, 1.06], [.05, .78]] }] },
  S: { w: .58, k: [{ p: [[.50, .83], [.40, .98], [.22, 1.0], [.08, .87], [.10, .66], [.28, .53], [.44, .42], [.52, .24], [.42, .04], [.22, -.01], [.05, .15]], s: true }] },
  G: { w: .70, k: [{ p: arc(.36, .5, .29, .51, 48, 330) }, { p: [[.62, .02], [.62, .42]] }, { p: [[.40, .42], [.66, .42]] }] },
  R: { w: .62, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.30, 1.0], [.50, .90], [.50, .64], [.30, .52], [.08, .52]], s: true }, { p: [[.28, .52], [.42, .30], [.58, 0]], s: true }] },
  A: { w: .66, k: [{ p: [[.33, 1.02], [.04, 0]] }, { p: [[.33, 1.02], [.62, 0]] }, { p: [[.15, .32], [.52, .32]] }] },
  T: { w: .62, k: [{ p: [[.31, 0], [.31, 1]] }, { p: [[.02, 1], [.60, 1]] }] },
  ',': { w: .20, k: [{ p: [[.10, .06], [.10, -.04], [.03, -.20]], s: true }] },
  F: { w: .50, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.50, 1]] }, { p: [[.08, .52], [.42, .52]] }] },
  O: { w: .70, k: [{ p: arc(.35, .5, .29, .51, 90, 450, 26) }] },
  L: { w: .50, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 0], [.48, 0]] }] },
  K: { w: .62, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.54, 1], [.12, .44]] }, { p: [[.24, .58], [.58, 0]] }] },
  '!': { w: .22, k: [{ p: [[.12, 1.04], [.10, .34]] }, { p: [[.09, .04], [.10, .02]] }] },
  N: { w: .68, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.60, 0]] }, { p: [[.60, 0], [.60, 1]] }] },
  Y: { w: .62, k: [{ p: [[.04, 1], [.31, .46]] }, { p: [[.58, 1], [.31, .46]] }, { p: [[.31, .48], [.31, 0]] }] },
  D: { w: .68, k: [{ p: [[.10, 0], [.10, 1]] }, { p: [[.02, .98], [.30, 1.0], [.56, .80], [.60, .46], [.48, .12], [.24, 0], [.02, .02]], s: true }] },
  I: { w: .24, k: [{ p: [[.12, 0], [.12, 1]] }] },
  J: { w: .50, k: [{ p: [[.38, 1], [.38, .22], [.26, .0], [.10, .03], [.04, .18]], s: true }] },
  W: { w: .92, k: [{ p: [[.04, 1], [.24, 0]] }, { p: [[.24, 0], [.46, .86]] }, { p: [[.46, .86], [.68, 0]] }, { p: [[.68, 0], [.88, 1]] }] },
  '.': { w: .18, k: [{ p: [[.08, .035], [.095, .03]] }] },
  '?': { w: .52, k: [{ p: [[.06, .80], [.14, .97], [.32, 1.0], [.45, .84], [.40, .64], [.26, .50], [.24, .30]], s: true }, { p: [[.23, .04], [.24, .03]] }] },
  B: { w: .60, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.32, 1.0], [.48, .88], [.46, .64], [.28, .54], [.08, .54]], s: true }, { p: [[.08, .54], [.32, .54], [.53, .42], [.53, .14], [.34, 0], [.08, 0]], s: true }] },
  C: { w: .62, k: [{ p: arc(.36, .5, .29, .51, 48, 312, 22) }] },
  M: { w: .84, k: [{ p: [[.08, 0], [.10, 1]] }, { p: [[.10, 1], [.41, .22]] }, { p: [[.41, .22], [.72, 1]] }, { p: [[.72, 1], [.76, 0]] }] },
  P: { w: .58, k: [{ p: [[.08, 0], [.08, 1]] }, { p: [[.08, 1], [.32, 1.0], [.51, .86], [.50, .60], [.30, .46], [.08, .48]], s: true }] },
  Q: { w: .72, k: [{ p: arc(.35, .5, .29, .51, 90, 450, 26) }, { p: [[.40, .22], [.66, -.06]] }] },
  U: { w: .66, k: [{ p: [[.08, 1], [.08, .32], [.18, .04], [.34, -.01], [.50, .06], [.58, .32], [.58, 1]], s: true }] },
  V: { w: .64, k: [{ p: [[.04, 1], [.32, 0]] }, { p: [[.32, 0], [.60, 1]] }] },
  X: { w: .62, k: [{ p: [[.05, 1], [.57, 0]] }, { p: [[.55, 1], [.06, 0]] }] },
  Z: { w: .58, k: [{ p: [[.06, 1], [.52, 1]] }, { p: [[.52, 1], [.06, 0]] }, { p: [[.06, 0], [.54, 0]] }] },
  0: { w: .62, k: [{ p: arc(.31, .5, .25, .51, 90, 450, 24) }] },
  1: { w: .34, k: [{ p: [[.20, 0], [.20, 1]] }, { p: [[.20, 1], [.05, .80]] }] },
  2: { w: .56, k: [{ p: [[.06, .78], [.16, .97], [.34, 1.0], [.48, .84], [.42, .58], [.20, .28], [.05, .02]], s: true }, { p: [[.05, 0], [.52, 0]] }] },
  3: { w: .54, k: [{ p: [[.06, .86], [.22, 1.0], [.42, .92], [.44, .68], [.24, .54], [.46, .42], [.48, .14], [.26, 0], [.05, .12]], s: true }] },
  5: { w: .56, k: [{ p: [[.48, 1], [.12, 1]] }, { p: [[.12, 1], [.09, .56]] }, { p: [[.09, .56], [.30, .64], [.50, .48], [.48, .14], [.26, 0], [.05, .10]], s: true }] },
  '-': { w: .40, k: [{ p: [[.06, .46], [.34, .48]] }] },
  '&': { w: .70, k: [{ p: [[.62, .02], [.22, .62], [.18, .88], [.34, 1.0], [.46, .84], [.36, .64], [.10, .36], [.10, .10], [.28, -.01], [.48, .12], [.60, .42]], s: true }] },
};
export const wide = (text, size = 1, track = .1) => { let w = 0; for (const ch of text) w += (ch === ' ' ? .34 : G[ch].w + track) * size; return w - track * size; };
/** A painted word, centred on cx, its feet on y. `max`: no wider than this. `back`: a second colour thrown behind it. `arch`: bends up in the middle by so much. */
export function sign(ctx, text, cx, y, size, color, o = {}) {
  const track = o.track ?? .1; let k = size; const w1 = wide(text, 1, track); if (o.max && w1 * k > o.max) k = o.max / w1; const y0 = y + (size - k) * 0.5, W = w1 * k;
  if (o.back) sign(ctx, text, cx + (o.dx ?? 0.05) * size, y - (o.dy ?? 0.07) * size, size, o.back, { ...o, back: null });
  const r = rng(o.seed ?? 4), b = o.bounce ?? .035, fat = o.fat ?? 1; let x = cx - W / 2;
  for (const ch of text) {
    if (ch === ' ') { x += .34 * k; continue; }
    const g = G[ch], mid = (x + g.w * k / 2 - cx) / (W / 2 || 1), dy = (r() - .5) * b * k * 2 + (o.arch ?? 0) * (1 - mid * mid), rot = (r() - .5) * b * 1.6 - (o.arch ?? 0) * 2 * mid / (W / 2);
    ctx.save(); ctx.translate(x + g.w * k / 2, y0 + dy); ctx.rotate(rot); ctx.translate(-g.w * k / 2, 0); ctx.scale(k, k); ctx.fillStyle = color;
    g.k.forEach((q, ki) => {
      const pts = q.s ? spline(q.p, false, .012) : resample(q.p, .012), nx = .098 * fat, ny = .046 * fat, dt = ('!?'.includes(ch) && ki === 1) || ch === '.'; ctx.beginPath();
      pts.forEach((p, i) => { const t = i / (pts.length - 1), j = 1 + noise1(t * 3 + ki * 7, x) * .06, ex = ch === '!' && ki === 0 ? 1.25 - t * .75 : 1; ctx.moveTo(p[0] + nx * j * ex, p[1]); ctx.ellipse(p[0], p[1], nx * j * ex, dt ? .075 : ny * j, 0, 0, 7); }); ctx.fill();
    });
    ctx.restore(); x += (g.w + track) * k;
  }
}
/** A signboard: ink, field, a thin inner line, words on one or more rows. */
export function board(ctx, x, y, w, h, rows, o = {}) {
  const p = poly([[x - w / 2, y], [x + w / 2, y + (o.skew ?? 0)], [x + w / 2 - (o.in ?? 0), y + h + (o.skew ?? 0)], [x - w / 2 + (o.in ?? 0), y + h]]); cel(ctx, p, o.field ?? C.verm, o.w ?? 0.06, o.seed ?? 3);
  const m = o.m ?? 0.12; if (o.trim !== null) shape(ctx, box(x - w / 2 + m, y + m, w - m * 2, h - m * 2), null, { w: 0.03, color: o.trim ?? C.cream });
  const list = [].concat(rows), rh = (h - m * 2.6) / list.length; list.forEach((t, i) => sign(ctx, t, x, y + m * 1.3 + rh * (list.length - 1 - i) + rh * 0.16, rh * 0.70, o.color ?? C.cream, { max: w - m * 3.4, back: o.back, seed: i + 3, fat: o.fat }));
}

// ---------------------------------------------------------------- the furniture of a fair
/** A striped awning with a scalloped edge: from (x0..x1) at y0 up to a narrower top at y1. */
export function awning(ctx, x0, x1, y0, y1, n, cols = [C.verm, C.cream], o = {}) {
  const inn = o.in ?? 0.35, w = (x1 - x0) / n, t = (x) => lerp2(x, x0, x1, x0 + inn, x1 - inn), dip = o.dip ?? w * 0.55; const body = poly([[x0, y0], [x1, y0], [x1 - inn, y1], [x0 + inn, y1]]);
  trace(ctx, body); ctx.fillStyle = cols[1]; ctx.fill(); for (let i = 0; i < n; i++) { ctx.fillStyle = cols[i % 2]; ctx.beginPath(); ctx.moveTo(x0 + i * w, y0); ctx.lineTo(x0 + (i + 1) * w, y0); ctx.lineTo(t(x0 + (i + 1) * w), y1); ctx.lineTo(t(x0 + i * w), y1); ctx.fill(); }
  shape(ctx, body, null, { w: 0.05 });
  for (let i = 0; i < n; i++) { const a = x0 + i * w, s = [[a, y0 + 0.04]]; for (let k = 0; k <= 10; k++) { const u = k / 10; s.push([a + u * w, y0 - dip * Math.sin(u * Math.PI) ** 0.7]); } s.push([a + w, y0 + 0.04]); cel(ctx, poly(s), cols[i % 2], 0.04, i); if (o.trim) { ctx.fillStyle = o.trim; } }
  seg(ctx, [x0, y0 + 0.03], [x1, y0 + 0.03], 0.04);
}
const lerp2 = (x, a, b, c, d) => c + (x - a) / (b - a) * (d - c);
export const bulb = (ctx, x, y, r = 0.07, on = true) => { dot(ctx, x, y, r * 1.35); dot(ctx, x, y, r, on ? '#fff8e4' : C.peach); if (!on) dot(ctx, x, y, r * 0.6, C.coral); };
/** Bulbs strung along a line of points, lit two and dark one, moving on with `phase`. */
export function bulbs(ctx, pts, gap = 0.4, r = 0.07, phase = 0, run = 3) { let d = 0, n = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); while (n * gap <= d + l) { const t = (n * gap - d) / l; bulb(ctx, pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, r, (n + phase) % run !== 0); n++; } d += l; } }
export const sag = (x0, y0, x1, y1, dip, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - dip * 4 * t * (1 - t)]; });
export const post = (ctx, x, y, h, w, cols = [C.coral, C.cream]) => { const p = box(x - w / 2, y, w, h); cel(ctx, p, cols[1], 0.045); inside(ctx, p, () => { for (let k = -1; k < h / (w * 1.1) + 1; k++) { ctx.fillStyle = cols[0]; ctx.beginPath(); const q = y + k * w * 1.1; ctx.moveTo(x - w, q); ctx.lineTo(x + w, q + w * 0.8); ctx.lineTo(x + w, q + w * 1.35); ctx.lineTo(x - w, q + w * 0.55); ctx.fill(); } }, 0); shape(ctx, p, null, { w: 0.045 }); };
export const wheel = (ctx, x, y, R, c = C.verm, n = 8, a = 0) => { cel(ctx, oval(x, y, R, R, 0, 44), c, 0.06); dot(ctx, x, y, R * 0.76, C.night); for (let i = 0; i < n; i++) { const q = a + i / n * TAU; seg(ctx, [x, y], [x + Math.cos(q) * R * 0.8, y + Math.sin(q) * R * 0.8], R * 0.13, C.bone); } cel(ctx, oval(x, y, R * 0.24, R * 0.24, 0, 18), C.coral, 0.035); };

/** Prizes, stuffed: bear, rabbit, star, fish, octopus, elephant. About 1 m high at k = 1, hung by the head at (x, y). */
export function toy(ctx, x, y, k, kind, a = 0) {
  at(ctx, x, y, a, k, () => {
    const col = [C.coral, C.mint, C.cream, C.peach, C.sea, C.bone][kind % 6], w = 0.05, eyes = (ey, d = 0.10) => { for (const s of [-1, 1]) dot(ctx, s * d, ey, 0.035); };
    if (kind === 0 || kind === 1) {
      if (kind === 0) for (const s of [-1, 1]) cel(ctx, oval(s * 0.22, -0.08, 0.12, 0.12, 0, 18), col, w); else for (const s of [-1, 1]) cel(ctx, oval(s * 0.12, 0.10, 0.08, 0.26, -s * 0.15, 22), col, w);
      for (const s of [-1, 1]) { cel(ctx, oval(s * 0.36, -0.58, 0.10, 0.19, s * 0.7, 18), col, w); cel(ctx, oval(s * 0.20, -0.98, 0.14, 0.13, 0, 18), col, w); }
      cel(ctx, oval(0, -0.72, 0.30, 0.32, 0, 30), col, w); cel(ctx, oval(0, -0.76, 0.17, 0.19, 0, 24), C.cream, 0.03); cel(ctx, oval(0, -0.25, 0.29, 0.26, 0, 30), col, w); cel(ctx, oval(0, -0.33, 0.13, 0.09, 0, 20), C.cream, 0.025); dot(ctx, 0, -0.29, 0.04); eyes(-0.2);
      cel(ctx, poly([[-0.2, -0.42], [0, -0.48], [-0.2, -0.58]], 0.03), C.verm, 0.03); cel(ctx, poly([[0.2, -0.42], [0, -0.48], [0.2, -0.58]], 0.03), C.verm, 0.03);
    } else if (kind === 2) { cel(ctx, star5(0, -0.5, 0.55), col, w); eyes(-0.45, 0.12); line(ctx, spline([[-0.12, -0.58], [0, -0.66], [0.12, -0.58]], false, 0.02), { w: 0.035 });
    } else if (kind === 3) { cel(ctx, spline([[0, -0.72], [-0.34, -1.05], [0, -0.92], [0.34, -1.05]], true, 0.03), C.verm, w); const b = spline([[0, 0.0], [0.3, -0.25], [0.24, -0.6], [0, -0.82], [-0.24, -0.6], [-0.3, -0.25]], true, 0.03); cel(ctx, b, col, w); bands(ctx, b, [null, C.verm], -0.8, 0.1, 6); shape(ctx, b, null, { w }); eyes(-0.17, 0.12);
    } else if (kind === 4) { for (let i = 0; i < 4; i++) { const s = -0.33 + i * 0.22; hose(ctx, [[s * 0.7, -0.5], [s * 1.2, -0.75], [s, -1.0], [s * 1.3, -1.08]], 0.11, col, 0.035); } cel(ctx, oval(0, -0.32, 0.36, 0.34, 0, 34), col, w); eyes(-0.3, 0.13); for (const s of [-1, 1]) dot(ctx, s * 0.22, -0.42, 0.05, C.coral); line(ctx, spline([[-0.08, -0.42], [0, -0.47], [0.08, -0.42]], false, 0.02), { w: 0.03 });
    } else { for (const s of [-1, 1]) cel(ctx, oval(s * 0.33, -0.28, 0.20, 0.25, 0, 24), col, w); cel(ctx, oval(0, -0.75, 0.32, 0.30, 0, 28), col, w); cel(ctx, oval(0, -0.28, 0.27, 0.27, 0, 28), col, w); hose(ctx, [[0, -0.3], [0.02, -0.52], [0.13, -0.66], [0.22, -0.58]], 0.11, col, 0.035); eyes(-0.2, 0.12); }
  });
}

/** A pea on the staff. (x, y) is its middle, R its size. hat: sprout, cap, bowl, topper, none; face: 0 happy, 1 wide-eyed, 2 moustache, 3 alarmed, 4 asleep. lx, ly: where it looks. */
export function pea(ctx, x, y, R, o = {}) {
  at(ctx, x, y, o.a ?? 0, R, () => {
    const w = (o.w ?? 0.05) / R * 0.9, sq = o.sq ?? 0, body = oval(0, 0, 1 + sq * 0.5, 1 - sq * 0.5, 0, 52); shape(ctx, body, C.sea, { w: w * 1.15, seed: o.seed ?? 3 });
    inside(ctx, body, () => { ctx.fillStyle = C.mint; ctx.beginPath(); ctx.ellipse(-0.42, 0.55, 0.32, 0.17, 0.5, 0, 7); ctx.fill(); ctx.fillStyle = o.coat ?? C.deep; ctx.beginPath(); ctx.moveTo(-2, -0.28); ctx.quadraticCurveTo(0, -0.72, 2, -0.28); ctx.lineTo(2, -2); ctx.lineTo(-2, -2); ctx.fill(); line(ctx, spline([[-1.3, -0.2], [0, -0.52], [1.3, -0.2]], false, 0.06), { w: w * 0.7 }); });
    const lx = o.lx ?? 0, ly = o.ly ?? 0, fx = lx * 0.28, ey = 0.22 + ly * 0.2, f = o.face ?? 0;
    if (f === 0 || f === 4) { for (const s of [-1, 1]) { line(ctx, spline(f === 0 ? [[fx + s * 0.16, ey - 0.02], [fx + s * 0.29, ey + 0.10], [fx + s * 0.42, ey - 0.02]] : [[fx + s * 0.16, ey + 0.02], [fx + s * 0.29, ey - 0.07], [fx + s * 0.42, ey + 0.02]], false, 0.03), { w: w * 0.8, taper: [0.7, 0.7] }); ctx.fillStyle = C.coral; ctx.beginPath(); ctx.ellipse(fx + s * 0.50, ey - 0.24, 0.15, 0.11, 0, 0, 7); ctx.fill(); } }
    if (f === 0) { const m = spline([[fx - 0.18, ey - 0.20], [fx + 0.18, ey - 0.20], [fx + 0.10, ey - 0.42], [fx - 0.10, ey - 0.42]], true, 0.03); cel(ctx, m, C.brick, w * 0.6); }
    if (f === 1 || f === 3) { for (const s of [-1, 1]) { cel(ctx, oval(fx + s * 0.23, ey + 0.06, 0.18, 0.24, 0, 24), C.cream, w * 0.55); dot(ctx, fx + s * 0.23 + lx * 0.07, ey + 0.06 + ly * 0.11, 0.07); } if (f === 3) cel(ctx, oval(fx, ey - 0.38, 0.14, 0.17, 0, 20), C.brick, w * 0.55); else line(ctx, spline([[fx - 0.16, ey - 0.34], [fx, ey - 0.40], [fx + 0.16, ey - 0.34]], false, 0.03), { w: w * 0.65 }); }
    if (f === 2) { for (const s of [-1, 1]) { dot(ctx, fx + s * 0.24, ey + 0.02, 0.065); seg(ctx, [fx + s * 0.12, ey + 0.17], [fx + s * 0.38, ey + 0.14], w * 0.7); cel(ctx, spline([[fx, ey - 0.18], [fx + s * 0.22, ey - 0.16], [fx + s * 0.50, ey - 0.32], [fx + s * 0.20, ey - 0.34]], true, 0.03), C.umber, w * 0.4); } }
    if (o.bow) for (const s of [-1, 1]) cel(ctx, poly([[fx * 0.5, -0.42], [fx * 0.5 + s * 0.32, -0.28], [fx * 0.5 + s * 0.32, -0.58]], 0.05), C.verm, w * 0.6);
    const h = o.hat ?? 'cap', T = 0.96 - sq * 0.5;
    if (h === 'sprout') hose(ctx, spline([[0, T], [0.05, T + 0.22], [0.24, T + 0.24], [0.26, T + 0.1]], false, 0.04), 0.06, C.sea, w * 0.5);
    if (h === 'cap') { cel(ctx, spline([[-0.62, T - 0.28], [-0.52, T + 0.08], [0, T + 0.22], [0.50, T + 0.06], [0.58, T - 0.26], [0, T - 0.12]], true, 0.04), C.brick, w * 0.8); const s = lx < 0 ? -1 : 1; cel(ctx, spline([[s * 0.3, T - 0.24], [s * 0.95, T - 0.34], [s * 0.9, T - 0.20], [s * 0.4, T - 0.08]], true, 0.04), C.umber, w * 0.6); }
    if (h === 'bowl') { cel(ctx, spline([[-0.8, T - 0.16], [0, T - 0.02], [0.8, T - 0.16], [0, T - 0.26]], true, 0.05), C.umber, w * 0.7); cel(ctx, spline([[-0.46, T - 0.12], [-0.42, T + 0.28], [0, T + 0.46], [0.42, T + 0.28], [0.46, T - 0.12]], true, 0.04), C.umber, w * 0.8); ctx.fillStyle = C.coral; ctx.fillRect(-0.45, T - 0.06, 0.9, 0.12); }
    if (h === 'topper') { cel(ctx, spline([[-0.72, T - 0.14], [0, T], [0.72, T - 0.14], [0, T - 0.24]], true, 0.05), C.night, w * 0.7); cel(ctx, poly([[-0.42, T - 0.12], [0.42, T - 0.12], [0.48, T + 0.62], [-0.48, T + 0.62]], 0.06), C.night, w * 0.8); ctx.fillStyle = C.coral; ctx.fillRect(-0.42, T - 0.02, 0.84, 0.14); }
    if (h === 'paper') { cel(ctx, poly([[-0.62, T - 0.24], [0.62, T - 0.24], [0.52, T + 0.16], [0, T + 0.34], [-0.52, T + 0.16]], 0.05), C.cream, w * 0.8); ctx.fillStyle = C.verm; ctx.fillRect(-0.56, T - 0.14, 1.12, 0.09); }
  });
}
/** A pea's boots. */
export const boot = (ctx, x, y, s, k = 1) => cel(ctx, spline([[x - 0.13 * k, y], [x - 0.13 * k, y + 0.10 * k], [x + 0.02 * k, y + 0.16 * k], [x + (s * 0.16 + 0.06) * k, y + 0.10 * k], [x + (s * 0.17 + 0.10) * k, y]], true, 0.03), C.umber, 0.035);
export const mitt = (ctx, x, y, r = 0.1) => cel(ctx, oval(x, y, r, r * 0.9, 0, 16), C.mint, 0.03);
export const bottle = (ctx, x, y, h, c = C.cream) => { cel(ctx, spline([[x - h * 0.19, y], [x + h * 0.19, y], [x + h * 0.20, y + h * 0.5], [x + h * 0.08, y + h * 0.74], [x + h * 0.09, y + h * 0.96], [x - h * 0.09, y + h * 0.96], [x - h * 0.08, y + h * 0.74], [x - h * 0.20, y + h * 0.5]], true, 0.03), c, h * 0.055 + 0.015); ctx.fillStyle = C.verm; ctx.fillRect(x - h * 0.17, y + h * 0.2, h * 0.34, h * 0.14); dot(ctx, x, y + h * 0.96, h * 0.09, C.verm); };
export const ducky = (ctx, x, y, k, s = 1, c = C.cream) => at(ctx, x, y, 0, k, () => { ctx.scale(s, 1); cel(ctx, spline([[-0.55, 0.30], [-0.42, 0.02], [0.30, 0], [0.48, 0.24], [0.28, 0.42], [-0.18, 0.36]], true, 0.03), c, 0.05); cel(ctx, oval(0.26, 0.60, 0.23, 0.22, 0, 24), c, 0.05); cel(ctx, spline([[0.44, 0.66], [0.72, 0.60], [0.46, 0.50]], true, 0.02), C.coral, 0.035); dot(ctx, 0.32, 0.66, 0.04); line(ctx, spline([[-0.25, 0.2], [-0.05, 0.12], [0.15, 0.22]], false, 0.02), { w: 0.035 }); });
