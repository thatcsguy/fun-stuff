// The roller coaster, THE LONG WAY HOME: the whole park seen from the top, sunset turning to night, and he is running on the track.
// Lift hill, first drop, figure of eight through the trestle, the loops, fireworks. Peas hold up what the carpenters forgot.
import { C, sheet, shape, line, inside, hose, spline, resample, poly, oval, box as rect, trace, wash, rng, lerp, clamp, hand } from '../ink.js';
import { card, width } from '../letters.js';
import { lay, side, front, ramp, shade, PATH, SEG, LANE, TOP } from '../kit.js';

const TAU = Math.PI * 2;
// ================================================================ the paint shop (the ghost ride borrows it)
/** A pot of paint by what it prints: how much light it leaves in the warm plate and in the cool one. dye(1, .3) is pure inkB, dye(.1, .9) pure inkA. */
export const dye = (R, B) => { let g = B, b = B, r = (R - 0.14 * g) / 0.86; if (r < 0) { r = 0; g = R / 0.14; b = Math.min(1, (B - 0.58 * g) / 0.42); } return '#' + [r, g, b].map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join(''); };
export const cel = (ctx, p, fill, w = 0.05, seed = 2) => shape(ctx, p, fill, { w, seed });
export const ln = (ctx, p, w = 0.03, color = C.ink, taper = [1, 1], seed = 1) => line(ctx, p.length === 2 ? resample(p, 0.08) : p, { w, color, taper, seed });
export const bow = (p, step = 0.04) => spline(p, false, step);
export const blob = (p, step = 0.04) => spline(p, true, step);
export const plank = (ctx, x, y, w, h, fill, grain, lw = 0.04, seed = 1, skew = 0) => { const p = rect(x, y, w, h, skew), r = rng(seed * 17 + 3); cel(ctx, p, fill, lw, seed); inside(ctx, p, () => { const long = w > h, n = Math.max(1, Math.round((long ? h : w) / 0.16)); for (let i = 0; i < n; i++) { const q = (i + 0.3 + r() * 0.5) / n, a = r() * 0.4, b = 0.6 + r() * 0.4; ln(ctx, long ? [[x + w * a, y + h * q + skew * a], [x + w * b, y + h * q + skew * b]] : [[x + w * q, y + h * a], [x + w * q, y + h * b]], lw * 0.4, grain, [0.2, 0.2], i); } }); };
/** Capitals the sign painter had not needed before. */
const MORE = {
  P: { w: 0.58, k: [{ p: [[0.08, 0], [0.08, 1]] }, { p: [[0.08, 1], [0.32, 1], [0.52, 0.88], [0.52, 0.60], [0.32, 0.46], [0.08, 0.46]], s: 1 }] },
  M: { w: 0.86, k: [{ p: [[0.08, 0], [0.10, 1]] }, { p: [[0.10, 1], [0.43, 0.22]] }, { p: [[0.43, 0.22], [0.76, 1]] }, { p: [[0.76, 1], [0.78, 0]] }] },
  B: { w: 0.62, k: [{ p: [[0.08, 0], [0.08, 1]] }, { p: [[0.08, 1], [0.32, 1], [0.48, 0.88], [0.46, 0.64], [0.30, 0.54], [0.08, 0.54]], s: 1 }, { p: [[0.08, 0.54], [0.34, 0.54], [0.55, 0.40], [0.53, 0.12], [0.32, 0], [0.08, 0]], s: 1 }] },
  U: { w: 0.64, k: [{ p: [[0.08, 1], [0.08, 0.30], [0.18, 0.03], [0.36, 0], [0.52, 0.12], [0.56, 0.34], [0.56, 1]], s: 1 }] },
  V: { w: 0.62, k: [{ p: [[0.04, 1], [0.31, 0]] }, { p: [[0.31, 0], [0.58, 1]] }] },
  C: { w: 0.64, k: [{ p: [[0.58, 0.82], [0.44, 0.99], [0.24, 0.98], [0.08, 0.74], [0.07, 0.30], [0.22, 0.02], [0.44, 0], [0.60, 0.18]], s: 1 }] },
  X: { w: 0.62, k: [{ p: [[0.06, 1], [0.56, 0]] }, { p: [[0.56, 1], [0.06, 0]] }] },
  Z: { w: 0.60, k: [{ p: [[0.06, 1], [0.54, 1]] }, { p: [[0.54, 1], [0.06, 0]] }, { p: [[0.06, 0], [0.56, 0]] }] },
  1: { w: 0.40, k: [{ p: [[0.08, 0.80], [0.26, 1]] }, { p: [[0.26, 1], [0.26, 0]] }] },
  5: { w: 0.56, k: [{ p: [[0.48, 1], [0.14, 1]] }, { p: [[0.14, 1], [0.10, 0.56], [0.30, 0.62], [0.50, 0.46], [0.48, 0.14], [0.28, -0.01], [0.06, 0.10]], s: 1 }] },
  '-': { w: 0.40, k: [{ p: [[0.06, 0.46], [0.36, 0.46]] }] },
};
export const tw = (t, size) => { let w = 0; for (const ch of t) w += (ch === ' ' ? 0.24 : MORE[ch]?.w ?? width(ch, 1)) + 0.1; return (w - 0.1) * size; };
/** A line of signwriting, centred on x. */
export function say(ctx, text, x, y, size, color, o = {}) {
  const r = rng(o.seed ?? 4), nib = 0.098 * (o.fat ?? 1.1), ny = 0.052 * (o.fat ?? 1.1); let at = x - tw(text, size) / 2;
  for (const ch of text) {
    if (ch === ' ') { at += 0.34 * size; continue; } const m = MORE[ch];
    if (!m) { card(ctx, ch, at, y, size, color, { seed: Math.floor(r() * 99) + 1, fat: o.fat ?? 1.1, bounce: o.bounce ?? 0.05 }); at += (width(ch, 1) + 0.1) * size; continue; }
    ctx.save(); ctx.translate(at, y + (r() - 0.5) * 0.08 * size); ctx.rotate((r() - 0.5) * 0.07); ctx.scale(size, size); ctx.fillStyle = color;
    for (const k of m.k) { ctx.beginPath(); for (const p of k.s ? spline(k.p, false, 0.012) : resample(k.p, 0.012)) { ctx.moveTo(p[0] + nib, p[1]); ctx.ellipse(p[0], p[1], nib, ny, 0, 0, 7); } ctx.fill(); }
    ctx.restore(); at += (m.w + 0.1) * size;
  }
}
/** A park hand: a round green pea with a job. (x, y) is its middle, r its radius. arms and legs: lists of points in pea measure, where its radius is 0.5. */
export function pea(ctx, x, y, r, o = {}) {
  const k = r / 0.5, sq = o.sq ?? 0, rx = 0.5 * (1 + sq), ry = 0.5 * (1 - sq), c = { body: C.sea, light: C.mint, dark: C.deep, limb: C.sea, leg: C.teal, shoe: C.umber, ...o.c }, L = o.look ?? 0.03;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(o.tilt ?? 0);
  for (const p of o.legs ?? []) { hose(ctx, p, 0.105, c.leg, 0.028, 5); const f = p[p.length - 1], s = f[0] < p[0][0] ? -1 : 1; cel(ctx, blob([[f[0] - 0.13, f[1] - 0.09], [f[0] - 0.13, f[1] + 0.03], [f[0] + 0.02, f[1] + 0.08], [f[0] + s * 0.16 + 0.06, f[1] + 0.03], [f[0] + s * 0.17 + 0.10, f[1] - 0.09]], 0.03), c.shoe, 0.03); }
  const arm = (p) => { hose(ctx, p, 0.10, c.limb, 0.028, 8); const h = p[p.length - 1]; cel(ctx, oval(h[0], h[1], 0.105, 0.095, 0, 18), c.light, 0.028); };
  for (const p of o.behind ?? []) arm(p);
  const body = oval(0, 0, rx, ry, 0, 52); cel(ctx, body, c.body, 0.048, 3);
  inside(ctx, body, () => {
    ctx.fillStyle = c.light; ctx.beginPath(); ctx.ellipse(-0.20, 0.27, 0.17, 0.09, 0.5, 0, 7); ctx.fill();
    if (o.bib !== false) { ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(-1, -0.16); ctx.quadraticCurveTo(0, -0.40, 1, -0.16); ctx.lineTo(1, -1); ctx.lineTo(-1, -1); ctx.fill(); ln(ctx, bow([[-0.65, -0.08], [0, -0.285], [0.65, -0.08]], 0.03), 0.03); }
  });
  const ey = 0.12, f = o.face ?? 'happy', ink = (p, w = 0.03) => ln(ctx, p.length > 2 ? bow(p, 0.02) : p, w);
  const round = (dx, dy) => { for (const s of [-1, 1]) { cel(ctx, oval(L + s * 0.105, ey + 0.02, 0.085, 0.105, 0, 20), C.cream, 0.024); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(L + s * 0.105 + dx, ey + 0.02 + dy, 0.034, 0, 7); ctx.fill(); } };
  if (f === 'shut') { for (const s of [-1, 1]) { ink([[L + s * 0.06, ey], [L + s * 0.13, ey + 0.055], [L + s * 0.20, ey - 0.015]]); ctx.fillStyle = C.coral; ctx.beginPath(); ctx.ellipse(L + s * 0.24, ey - 0.12, 0.08, 0.06, 0, 0, 7); ctx.fill(); } ink([[L - 0.05, ey - 0.15], [L, ey - 0.125], [L + 0.05, ey - 0.15]]); }
  else if (f === 'up') { round(0.012, 0.05); cel(ctx, rect(L - 0.11, ey - 0.21, 0.22, 0.08), C.cream, 0.022); for (let i = 1; i < 4; i++) ln(ctx, [[L - 0.11 + i * 0.055, ey - 0.205], [L - 0.11 + i * 0.055, ey - 0.135]], 0.012); }
  else if (f === 'stache') { for (const s of [-1, 1]) { ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(L + s * 0.11, ey, 0.028, 0.04, 0, 0, 7); ctx.fill(); ln(ctx, [[L + s * 0.05, ey + 0.065], [L + s * 0.18, ey + 0.055]], 0.032); cel(ctx, blob([[L, ey - 0.07], [L + s * 0.12, ey - 0.07], [L + s * 0.24, ey - 0.11], [L + s * 0.10, ey - 0.17]], 0.015), C.umber, 0.02); } }
  else if (f === 'oh') { round(0, o.dy ?? 0); cel(ctx, oval(L, ey - 0.21, 0.07, 0.085, 0, 18), C.brick, 0.024); }
  else { for (const s of [-1, 1]) ink([[L + s * 0.06, ey - 0.01], [L + s * 0.125, ey + 0.06], [L + s * 0.19, ey - 0.01]], 0.034); const m = blob([[L - 0.15, ey - 0.10], [L, ey - 0.13], [L + 0.15, ey - 0.10], [L + 0.09, ey - 0.23], [L - 0.09, ey - 0.23]], 0.02); cel(ctx, m, C.brick, 0.026); inside(ctx, m, () => { ctx.fillStyle = C.coral; ctx.beginPath(); ctx.ellipse(L, ey - 0.235, 0.09, 0.05, 0, 0, 7); ctx.fill(); }); }
  const t = ry, h = o.hat;
  if (h === 'sprout' || h == null) hose(ctx, [[0, t - 0.02], [0.03, t + 0.12], [0.13, t + 0.13], [0.14, t + 0.05]], 0.035, c.body, 0.02);
  if (h === 'hanky') { cel(ctx, blob([[-0.30, t - 0.12], [-0.2, t + 0.02], [0, t + 0.06], [0.24, t], [0.32, t - 0.13], [0, t - 0.06]], 0.02), C.bone, 0.026); for (const s of [-1, 1]) cel(ctx, blob([[s * 0.28, t - 0.10], [s * 0.40, t - 0.04], [s * 0.38, t - 0.16]], 0.02), C.bone, 0.022); }
  if (h === 'flat') { cel(ctx, blob([[-0.36, t - 0.17], [-0.30, t + 0.02], [0, t + 0.09], [0.28, t], [0.30, t - 0.14], [-0.1, t - 0.09]], 0.02), C.brick, 0.03); cel(ctx, blob([[-0.30, t - 0.13], [-0.53, t - 0.20], [-0.48, t - 0.24], [-0.24, t - 0.19]], 0.02), C.umber, 0.022); }
  if (h === 'cap') { cel(ctx, blob([[-0.34, t - 0.14], [-0.30, t + 0.10], [0, t + 0.19], [0.30, t + 0.10], [0.34, t - 0.14], [0, t - 0.08]], 0.02), C.verm, 0.03); cel(ctx, blob([[-0.36, t - 0.15], [0, t - 0.09], [0.36, t - 0.15], [0.24, t - 0.20], [0, t - 0.17], [-0.24, t - 0.20]], 0.02), C.umber, 0.024); cel(ctx, oval(0, t + 0.05, 0.05, 0.05, 0, 12), C.cream, 0.02); }
  if (h === 'helmet') { cel(ctx, blob([[-0.44, t - 0.20], [-0.36, t + 0.04], [0, t + 0.18], [0.36, t + 0.04], [0.44, t - 0.20], [0, t - 0.12]], 0.02), C.coral, 0.032); ln(ctx, bow([[-0.05, t - 0.10], [-0.05, t + 0.04], [0, t + 0.15]], 0.02), 0.05, C.cream); }
  if (h === 'topper') { cel(ctx, blob([[-0.40, t - 0.05], [0, t + 0.02], [0.40, t - 0.05], [0, t - 0.13]], 0.02), C.night, 0.026); cel(ctx, rect(-0.22, t - 0.04, 0.44, 0.36), C.night, 0.03); ctx.fillStyle = C.coral; ctx.fillRect(-0.21, t + 0.01, 0.42, 0.07); }
  if (o.bow) for (const s of [-1, 1]) cel(ctx, poly([[0, -0.28], [s * 0.16, -0.20], [s * 0.16, -0.36]], 0.03), C.verm, 0.024);
  for (const p of o.arms ?? []) arm(p);
  if (o.sweat) for (const s of [-1, 1]) cel(ctx, blob([[s * 0.62, 0.42], [s * 0.655, 0.33], [s * 0.62, 0.295], [s * 0.585, 0.33]], 0.01), C.cream, 0.016);
  ctx.restore();
}
/** Two bulbs and a wire need no art of their own: the soft light round a lamp. */
export const glowArt = (px = 96) => () => sheet(2, 2, 1, 1, px / 2, 1, (ctx) => { const g = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1); g.addColorStop(0, 'rgba(255,226,170,.85)'); g.addColorStop(0.22, 'rgba(255,190,120,.42)'); g.addColorStop(1, 'rgba(255,150,80,0)'); ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); });
/** Piecewise smooth curve through [at, value] keys. */
export const keys = (K) => (t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const [a, u] = K[i - 1], [b, v] = K[i], q = (t - a) / (b - a); return u + (v - u) * q * q * (3 - 2 * q); } return K[K.length - 1][1]; };

// ================================================================ pots for this ride
const W = { pale: dye(0.99, 0.84), lit: dye(0.96, 0.66), mid: dye(0.86, 0.44), dark: dye(0.50, 0.26), deep: dye(0.26, 0.18) };         // wood in the last sun
const O = { hot: dye(1, 0.26), org: dye(0.98, 0.40), peach: dye(1, 0.62), rust: dye(0.66, 0.16) };
const B = { sky: dye(0.55, 0.92), blue: dye(0.24, 0.74), deep: dye(0.12, 0.55), navy: dye(0.06, 0.36), night: dye(0.05, 0.22) };
const art = (o, a) => Object.assign(a, o), S = (w, h, ax, ay, ppm, n, draw, o) => () => sheet(w, h, ax, ay, ppm, n, draw, o), T = (...a) => { const f = S(...a); return () => art({ trim: true }, f()); };
const bulb = (ctx, x, y, r = 0.12, on = true) => { cel(ctx, rect(x - r * 0.5, y + r * 0.6, r, r * 0.7), C.umber, 0.03); cel(ctx, oval(x, y, r, r * 1.15, 0, 18), on ? '#fff6df' : O.org, 0.032); };
const beam = (ctx, a, b, w, fill, lw = 0.05, seed = 1) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2; cel(ctx, poly([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], 0.1), fill, lw, seed); };
const bolt = (ctx, x, y, r = 0.06) => { cel(ctx, oval(x, y, r, r, 0, 12), C.bone, 0.022); };

/** Somebody having the time of their life. (x, y): the middle of the head, which is about 0.27 across. */
function rider(ctx, x, y, k, who, i) {
  const u = i / 4 * TAU + who, up = 0.05 * Math.sin(u), skin = [C.peach, C.bone, C.peach, C.coral, C.bone, C.peach][who % 6], coat = [B.blue, O.hot, C.cream, B.deep, O.org, B.sky][who % 6], hair = [C.cream, C.umber, O.rust, C.ink, O.org, C.umber][who % 6];
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  for (const s of [-1, 1]) { const sw = 0.09 * Math.sin(u + s); hose(ctx, [[s * 0.24, -0.34], [s * 0.46, 0.02], [s * 0.40 + sw, 0.62 + up]], 0.13, coat, 0.034, s + 4); cel(ctx, oval(s * 0.40 + sw, 0.70 + up, 0.095, 0.115, 0, 18), skin, 0.032); }
  cel(ctx, blob([[-0.34, -0.80], [-0.34, -0.42], [-0.16, -0.24], [0.16, -0.24], [0.34, -0.42], [0.34, -0.80]]), coat, 0.04);
  if (who === 3) { ctx.restore(); ctx.save(); ctx.translate(x, y); ctx.scale(k, k); pea(ctx, 0, 0, 0.32, { face: 'happy', hat: 'cap', bib: false }); ctx.restore(); return; }
  if (who === 2) for (const s of [-1, 1]) cel(ctx, blob([[s * 0.20, 0.14], [s * 0.42, 0.34 + up], [s * 0.60, 0.30 + up * 2], [s * 0.42, 0.12], [s * 0.26, 0]]), hair, 0.036);
  cel(ctx, oval(0, 0, 0.27, 0.29, 0, 30), skin, 0.042);
  const cap = blob([[-0.29, 0.02], [-0.28, 0.22], [-0.10, 0.36], [0.14, 0.34], [0.29, 0.18], [0.29, 0.02], [0.16, 0.14], [-0.12, 0.16]]); if (who !== 1) cel(ctx, cap, hair, 0.034);
  if (who === 0) { cel(ctx, oval(0, 0.42, 0.14, 0.12, 0, 18), hair, 0.034); }
  if (who === 1) { ctx.save(); ctx.translate(0.05, 0.38 + 0.08 * Math.abs(Math.sin(u))); ctx.rotate(0.25); cel(ctx, blob([[-0.34, 0], [0, 0.07], [0.34, 0], [0, -0.07]]), B.night, 0.03); cel(ctx, blob([[-0.20, 0.02], [-0.17, 0.24], [0.17, 0.24], [0.20, 0.02]]), B.night, 0.03); ctx.restore(); for (const s of [-1, 1]) ln(ctx, bow([[s * 0.02, -0.02], [s * 0.11, 0], [s * 0.17, 0.04]], 0.02), 0.05, C.umber, [1, 0.2]); }
  if (who === 4) { for (const s of [-1, 1]) cel(ctx, oval(s * 0.27, 0.02, 0.07, 0.10, 0, 14), hair, 0.028); }
  for (const s of [-1, 1]) { if (who % 2) ln(ctx, bow([[s * 0.06, 0.07], [s * 0.12, 0.13], [s * 0.18, 0.07]], 0.02), 0.034); else { cel(ctx, oval(s * 0.11, 0.09, 0.07, 0.085, 0, 16), C.cream, 0.022); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(s * 0.10, 0.08, 0.032, 0, 7); ctx.fill(); } }
  const m = blob([[-0.17, -0.05], [0, -0.075], [0.17, -0.05], [0.12, -0.21 - up * 0.6], [-0.12, -0.21 - up * 0.6]], 0.02); cel(ctx, m, C.brick, 0.03); inside(ctx, m, () => { ctx.fillStyle = C.cream; ctx.fillRect(-0.12, -0.10, 0.24, 0.045); ctx.fillStyle = C.coral; ctx.beginPath(); ctx.ellipse(0, -0.22, 0.10, 0.05, 0, 0, 7); ctx.fill(); });
  ctx.restore();
}

const SIGNS = ['NO TURNING BACK', 'TOO LATE NOW', 'DON\'T LOOK DOWN', 'SMILE!', 'HANDS UP!', 'ONE MORE? ONE MORE.', 'LAST RIDE', 'THIS WAY HOME'];
export const ART = {
  // ---------------------------------------------------------------- what he runs on
  rc_deck: S(6.6, 6.4, 0, 0, 104, 1, (ctx) => { // three tracks, eight sleepers
    hand.boil = 0.004; ctx.fillStyle = B.navy; ctx.fillRect(-1, -1, 9, 9); const r = rng(8), tone = [W.pale, C.cream, W.lit, C.cream, W.pale];
    for (let l = 0; l < 3; l++) { const c = 1.1 + l * 2.2; ctx.fillStyle = dye(0.62, 0.40); ctx.fillRect(c - 1.0, -1, 2.0, 9);
      for (let i = 0; i < 8; i++) { const y = i * 0.8 + 0.03, x = c - 1.02 + (r() - 0.5) * 0.05, w = 2.02 + (r() - 0.5) * 0.06, n = r(); if (n < 0.3) { plank(ctx, x, y, w, 0.35, tone[Math.floor(r() * 5)], O.peach, 0.026, i + l * 9); plank(ctx, x + 0.03, y + 0.38, w - 0.05, 0.36, tone[Math.floor(r() * 5)], O.peach, 0.026, i + l * 9 + 40); } else plank(ctx, x, y, w, 0.74, tone[Math.floor(r() * 5)], O.peach, 0.028, i + l * 9);
        for (const q of [-0.93, 0.93]) bolt(ctx, c + q, y + 0.35, 0.035); }
      for (const q of [-0.70, 0.70]) { ctx.fillStyle = 'rgba(16,32,31,.35)'; ctx.fillRect(c + q + 0.03, -1, 0.12, 9); ctx.fillStyle = C.ink; ctx.fillRect(c + q - 0.085, -1, 0.17, 9); ctx.fillStyle = O.hot; ctx.fillRect(c + q - 0.058, -1, 0.116, 9); ctx.fillStyle = O.peach; ctx.fillRect(c + q - 0.045, -1, 0.032, 9); } }
    // repairs
    ctx.save(); ctx.translate(3.3, 2.75); ctx.rotate(0.09); plank(ctx, -0.42, -0.13, 0.84, 0.26, C.mint, C.sea, 0.03, 71); bolt(ctx, -0.34, 0, 0.035); bolt(ctx, 0.34, 0, 0.035); ctx.restore();
    ctx.save(); ctx.translate(5.55, 5.15); ctx.rotate(-0.35); plank(ctx, -0.36, -0.10, 0.72, 0.20, W.mid, W.dark, 0.03, 72); ctx.restore();
    ln(ctx, [[0.85, 4.35], [1.35, 4.62]], 0.05, O.org); ln(ctx, [[0.86, 4.63], [1.33, 4.36]], 0.05, O.org);
  }, { boil: 0.004 }),
  rc_edge: S(0.42, 3.2, 0, 0, 100, 1, (ctx) => { ctx.fillStyle = C.ink; ctx.fillRect(-1, -1, 3, 6); ctx.fillStyle = O.org; ctx.fillRect(0.05, -1, 0.32, 6); ctx.fillStyle = C.cream; for (let i = -1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(0.05, i * 0.8); ctx.lineTo(0.37, i * 0.8 + 0.3); ctx.lineTo(0.37, i * 0.8 + 0.7); ctx.lineTo(0.05, i * 0.8 + 0.4); ctx.fill(); } }, { boil: 0 }),
  rc_chain: S(0.3, 0.9, 0.15, 0, 90, 1, (ctx) => { ctx.fillStyle = B.navy; ctx.fillRect(-1, -1, 2, 3); for (let i = -1; i < 4; i++) { cel(ctx, oval(0, i * 0.45 + 0.1, 0.085, 0.17, 0, 20), C.cream, 0.035); cel(ctx, oval(0, i * 0.45 + 0.1, 0.03, 0.10, 0, 14), B.navy, 0.02); cel(ctx, rect(-0.035, i * 0.45 + 0.22, 0.07, 0.21), O.org, 0.024); } }, { boil: 0 }),
  rc_rail: S(12, 1.35, 6, 0.1, 44, 1, (ctx) => { for (const y of [0.55, 1.05]) beam(ctx, [-6.2, y], [6.2, y + 0.02], 0.13, y > 1 ? O.org : W.mid, 0.05); for (let i = 0; i < 6; i++) beam(ctx, [-5 + i * 2, -0.1], [-5 + i * 2 + (i % 3 ? 0 : 0.06), 1.16], 0.15, W.lit, 0.05, i); }, { boil: 0.004 }),
  rc_truss: S(12, 5.4, 6, 5.3, 30, 1, (ctx) => { beam(ctx, [-6.2, -0.25], [6.2, -0.25], 0.42, W.mid, 0.08); beam(ctx, [-6.2, -2.6], [6.2, -2.6], 0.3, W.dark, 0.08); for (let i = 0; i < 4; i++) { const x = -6 + i * 3; beam(ctx, [x, -0.4], [x + 3, -2.6], 0.2, W.dark, 0.07); beam(ctx, [x + 3, -0.4], [x, -2.6], 0.2, W.mid, 0.07); beam(ctx, [x, -2.6], [x + 3, -5.4], 0.2, W.dark, 0.07); beam(ctx, [x + 3, -2.6], [x, -5.4], 0.2, W.dark, 0.07); beam(ctx, [x + 1.5, -0.3], [x + 1.5, -5.5], 0.3, W.mid, 0.08); } }),
  rc_lamp: S(1.0, 2.9, 0.5, 0.1, 74, 2, (ctx, i) => { beam(ctx, [0, -0.1], [0.02, 2.1], 0.12, W.mid, 0.045); hose(ctx, [[0, 1.95], [0.14, 2.25], [0, 2.38]], 0.05, C.umber, 0.03); cel(ctx, blob([[-0.30, 2.34], [0, 2.62], [0.30, 2.34], [0, 2.28]]), O.hot, 0.045); cel(ctx, oval(0, 2.22, 0.15, 0.16, 0, 20), i ? '#fff6df' : O.peach, 0.04); cel(ctx, rect(-0.13, 0.9, 0.26, 0.10), C.cream, 0.03); }, {}),
  // ---------------------------------------------------------------- timber
  rc_tower: S(5.4, 15, 2.7, 0, 36, 1, (ctx) => { // a leg of the works, seen from the front; 15 m
    for (const s of [-1, 1]) beam(ctx, [s * 2.35, 0], [s * 1.55, 14.9], 0.42, s < 0 ? W.mid : W.dark, 0.09, s + 3);
    for (let i = 0; i < 4; i++) { const y = 0.6 + i * 3.6, a = 2.3 - y * 0.053, b = 2.3 - (y + 3.6) * 0.053; beam(ctx, [-a, y], [b, y + 3.5], 0.24, W.dark, 0.07, i); beam(ctx, [a, y], [-b, y + 3.5], 0.24, i % 2 ? W.mid : W.lit, 0.07, i + 4); beam(ctx, [-a - 0.3, y], [a + 0.3, y + 0.06], 0.32, W.mid, 0.08, i + 8); for (const s of [-1, 1]) bolt(ctx, s * a, y, 0.1); }
    beam(ctx, [-2.1, 14.75], [2.1, 14.75], 0.4, W.lit, 0.08); ctx.save(); ctx.translate(-0.2, 9.4); ctx.rotate(0.12); plank(ctx, -1.0, -0.2, 2.0, 0.4, C.mint, C.sea, 0.05, 5); ctx.restore(); // a splint
  }),
  rc_portal: S(12.4, 16, 12.2, 0.2, 40, 1, (ctx) => { // the left half of a trestle standing over the path. Open to x 4 and y 8.7
    beam(ctx, [-12.2, 9.2], [0.3, 9.2], 0.62, W.mid, 0.09, 1); beam(ctx, [-12.2, 12.6], [0.3, 12.6], 0.5, W.mid, 0.09, 2);
    for (let i = 0; i < 4; i++) { const x = -11.6 + i * 3.1; beam(ctx, [x, 9.4], [x + 3.1, 12.5], 0.28, W.dark, 0.07, i); beam(ctx, [x + 3.1, 9.4], [x, 12.5], 0.28, W.lit, 0.07, i + 5); beam(ctx, [x, 9.1], [x, 12.8], 0.34, W.mid, 0.08, i + 9); }
    for (const [x0, x1] of [[-5.1, -4.4], [-8.6, -7.6], [-11.8, -11.2]]) beam(ctx, [x0, -0.2], [x1, 9.2], 0.48, x0 > -6 ? W.lit : W.mid, 0.09, -x0);
    for (const y of [2.4, 5.8]) beam(ctx, [-12, y], [-4.5, y + 0.1], 0.32, W.mid, 0.08, y);
    for (const [a, b] of [[[-5, 0], [-8.3, 2.4]], [[-8.4, 0], [-4.9, 2.4]], [[-4.9, 2.5], [-8.0, 5.8]], [[-8.2, 2.5], [-4.7, 5.8]], [[-4.7, 6], [-7.7, 9]], [[-7.9, 6], [-4.5, 9]], [[-8.5, 0], [-11.6, 5.8]], [[-11.7, 0], [-8, 5.8]], [[-8, 6], [-11.2, 9]]]) beam(ctx, a, b, 0.22, W.dark, 0.06, a[1] + 1);
    beam(ctx, [-4.6, 7.0], [-2.4, 9.0], 0.32, W.lit, 0.08, 31); // knee brace
    // the deck on top, and its sleepers' ends
    cel(ctx, rect(-12.3, 13.0, 12.7, 0.34), O.org, 0.07); for (let i = 0; i < 16; i++) cel(ctx, rect(-12.1 + i * 0.78, 12.78, 0.42, 0.26), C.cream, 0.05, i);
    for (const [x, y] of [[-4.7, 5.85], [-7.95, 5.85], [-4.95, 2.45], [-8.35, 2.45], [-4.4, 9.2], [-7.6, 9.2]]) bolt(ctx, x, y, 0.13);
    ctx.save(); ctx.translate(-6.4, 4.2); ctx.rotate(-0.1); plank(ctx, -1.1, -0.24, 2.2, 0.48, C.mint, C.sea, 0.05, 6); ctx.restore();
  }),
  rc_ring: S(13.6, 13.6, 13.4, 0.2, 34, 1, (ctx) => { // the upper left quarter of the loop; its middle at 0, 0
    const at = (a, r) => [-Math.cos(a) * r, Math.sin(a) * r], arc = (r0, a0 = -0.03, a1 = Math.PI / 2 + 0.03) => Array.from({ length: 40 }, (_, i) => at(lerp(a0, a1, i / 39), r0));
    const band = (r0, r1, f, w) => cel(ctx, [...arc(r0), ...arc(r1).reverse()], f, w);
    band(12.2, 12.7, W.dark, 0.09); for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI / 2, b = (i + 1.5) / 9 * Math.PI / 2; beam(ctx, at(a, 11.3), at(b, 12.4), 0.2, W.mid, 0.06, i); }
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI / 2, p = at(a, 10.35), q = at(a, 11.5); beam(ctx, p, q, 0.52, i % 5 === 3 ? W.lit : C.cream, 0.06, i); }
    band(10.62, 10.86, O.hot, 0.07); band(11.05, 11.28, O.org, 0.07);
    for (let i = 0; i < 8; i++) { const p = at((i + 0.5) / 8 * Math.PI / 2, 10.95); cel(ctx, oval(p[0], p[1], 0.19, 0.19, 0, 16), '#fff6df', 0.05); }
  }),
  rc_track: S(12, 3.6, 6, 2.6, 34, 1, (ctx) => { // a track seen from the side, repeats every 12
    for (let i = 0; i < 4; i++) { const x = -6 + i * 3; beam(ctx, [x, -0.2], [x + 3, -2.3], 0.2, W.dark, 0.06, i); beam(ctx, [x + 3, -0.2], [x, -2.3], 0.2, W.mid, 0.06, i + 4); beam(ctx, [x + 1.5, 0], [x + 1.5, -2.5], 0.26, W.mid, 0.07, i + 8); }
    beam(ctx, [-6.3, -2.35], [6.3, -2.35], 0.3, W.mid, 0.07, 2); cel(ctx, rect(-6.3, -0.22, 12.6, 0.3), W.dark, 0.06); for (let i = 0; i < 15; i++) cel(ctx, rect(-5.95 + i * 0.8, -0.02, 0.45, 0.24), C.cream, 0.05, i); cel(ctx, rect(-6.3, 0.24, 12.6, 0.18), O.hot, 0.05);
  }, { boil: 0.004 }),
  // ---------------------------------------------------------------- hands
  rc_pea: T(3.0, 3.6, 1.5, 3.4, 66, 9, (ctx, i) => { // three of them, three drawings each. Origin: the palms, over the head
    const v = Math.floor(i / 3), d = [0, 0.09, 0.03][i % 3], cy = -1.35 - d;
    pea(ctx, 0, cy, 0.62, { sq: d, face: ['shut', 'up', 'stache'][v], hat: ['sprout', 'hanky', 'flat'][v], sweat: i % 3 === 1, legs: [-1, 1].map((s) => [[s * 0.2, -0.38], [s * (0.44 + d), -0.85 + d], [s * 0.32, -1.32 + d]]), arms: [-1, 1].map((s) => [[s * 0.44, 0.1], [s * (0.72 + d), 0.48], [s * 0.5, -cy / 1.24 - 0.06]]) });
  }),
  rc_winch: T(4.4, 4.4, 2.2, 0.5, 58, 4, (ctx, i) => { // winding the hill up by hand, with a ratchet
    const a = i / 4 * TAU * 0.5, wheel = (r, f) => cel(ctx, poly(Array.from({ length: 24 }, (_, k) => { const q = k / 24 * TAU + a * 0.25, R = r * (k % 2 ? 1 : 0.86); return [0.75 + Math.cos(q) * R, 1.35 + Math.sin(q) * R]; }), 0.05), f, 0.055);
    for (const s of [-1, 1]) beam(ctx, [0.75 + s * 0.9, 0.1], [0.75, 1.4], 0.2, W.mid, 0.055); wheel(1.12, O.org); cel(ctx, oval(0.75, 1.35, 0.72, 0.72, 0, 36), W.lit, 0.05); for (let k = 0; k < 5; k++) { const q = k / 5 * TAU + a; ln(ctx, [[0.75, 1.35], [0.75 + Math.cos(q) * 0.7, 1.35 + Math.sin(q) * 0.7]], 0.08, W.dark); } cel(ctx, oval(0.75, 1.35, 0.17, 0.17, 0, 16), O.hot, 0.04);
    const h = [0.05 + Math.cos(-a * 2) * 0.45, 1.45 + Math.sin(-a * 2) * 0.45]; ln(ctx, [[0.75, 1.35], h], 0.10, C.ink);
    const px = -0.95, py = 1.25, L = (p) => [(p[0] - px) / 1.24, (p[1] - py) / 1.24]; pea(ctx, px, py, 0.62, { face: i % 2 ? 'shut' : 'stache', hat: 'cap', sweat: i % 2, sq: 0.04 * Math.sin(a * 2), look: 0.08, legs: [[[-0.2, -0.38], [-0.4, -0.65], [-0.3, -0.88]], [[0.2, -0.38], [0.42, -0.62], [0.3, -0.88]]], arms: [[[-0.3, -0.05], [0.2, -0.3], L(h)], [[0.42, 0.1], [0.62, 0.35], L([h[0], h[1] + 0.12])]] });
    plank(ctx, -2.1, -0.35, 4.2, 0.4, W.lit, W.mid, 0.06, 3);
  }),
  rc_photo: T(3.4, 4.0, 1.7, 0.5, 58, 2, (ctx, i) => { // the souvenir photograph
    for (const s of [-0.7, 0, 0.7]) ln(ctx, [[0.35, 1.7], [0.35 + s, 0.05]], 0.09, W.dark); pea(ctx, -0.55, 1.15, 0.6, { face: 'happy', hat: 'topper', bow: true, legs: [[[-0.2, -0.38], [-0.3, -0.6], [-0.25, -0.85]], [[0.2, -0.38], [0.3, -0.6], [0.25, -0.85]]], arms: [[[0.4, 0], [0.7, 0.1], [0.72, 0.45]], [[-0.42, 0.1], [-0.7, 0.5], [-0.35, 1.0 + i * 0.1]]] });
    cel(ctx, rect(-0.1, 1.6, 1.0, 0.75), W.dark, 0.05); cel(ctx, oval(0.4, 1.97, 0.27, 0.27, 0, 24), C.cream, 0.05); cel(ctx, oval(0.4, 1.97, 0.13, 0.13, 0, 18), B.navy, 0.03); beam(ctx, [-0.98, 2.4], [-0.98, 2.75], 0.08, W.dark, 0.04); cel(ctx, rect(-1.35, 2.7, 0.75, 0.12), O.org, 0.04);
    if (i) { cel(ctx, poly(Array.from({ length: 18 }, (_, k) => { const a = k / 18 * TAU, R = k % 2 ? 0.34 : 0.78; return [-0.97 + Math.cos(a) * R, 3.0 + Math.sin(a) * R * 0.8]; }), 0.06), '#fff8e6', 0.04); }
    plank(ctx, -1.6, -0.35, 3.2, 0.4, W.lit, W.mid, 0.06, 4);
  }),
  rc_flag: T(3.0, 5.4, 0.3, 0.1, 44, 4, (ctx, i) => { beam(ctx, [0, -0.1], [0, 5.0], 0.13, W.lit, 0.05); cel(ctx, oval(0, 5.08, 0.13, 0.13, 0, 14), O.org, 0.04); const w = (x) => 0.18 * Math.sin(x * 2.4 - i / 4 * TAU) * Math.min(1, x), top = [], bot = []; for (let k = 0; k <= 16; k++) { const x = k / 16 * 2.3; top.push([x + 0.05, 4.85 - x * 0.12 + w(x)]); bot.push([x + 0.05, 3.75 + x * 0.30 + w(x)]); } const f = [...top, ...bot.reverse()]; cel(ctx, f, O.hot, 0.055); inside(ctx, f, () => { ctx.fillStyle = C.cream; ctx.beginPath(); ctx.moveTo(0.7, 5.4); ctx.lineTo(1.25, 5.4); ctx.lineTo(1.25, 3); ctx.lineTo(0.7, 3); ctx.fill(); }); }),
  // ---------------------------------------------------------------- the park, far down
  rc_trees: S(16, 8.4, 8, 6.4, 30, 2, (ctx, v) => {
    const r = rng(v * 7 + 3); // two sheets of paper trees one in front of the other, lamps hung in them
    for (let j = 0; j < 3; j++) { const top = [], n = 9 + j; for (let k = 0; k <= n * 10; k++) { const x = -8 + k / (n * 10) * 16, q = k / 10; top.push([x, 1.0 - j * 1.35 + 0.55 * Math.sin(q * 0.9 + j * 2 + v * 3) + 0.62 * Math.abs(Math.sin(q * Math.PI)) ** 0.7]); }
      const c = [[B.blue, B.deep, B.navy], [B.deep, B.navy, B.night]][0][j], p = [[-8, -7], ...top, [8, -7]]; trace(ctx, p); ctx.fillStyle = c; ctx.fill(); inside(ctx, p, () => wash(ctx, resample([...p, p[0]], 0.5), [B.deep, B.navy, B.night][j], { seed: j + v * 5, layers: 3, bleed: 0.4, alpha: 0.35 }), 0);
      ln(ctx, top, 0.10, C.ink, [1, 1], j); ln(ctx, top.map(([x, y]) => [x + 0.06, y - 0.16]), 0.07, [O.peach, O.org, B.blue][j], [1, 1], j + 4);
      for (let k = 0; k < 7; k++) { const x = -7 + r() * 14, y = 0.2 - j * 1.35 - r() * 0.8; ctx.fillStyle = r() < 0.6 ? '#fff0cc' : O.org; ctx.beginPath(); ctx.arc(x, y, 0.09 + r() * 0.06, 0, 7); ctx.fill(); } }
  }, { boil: 0.004 }),
  rc_ground: S(16, 12, 8, 0, 12, 1, (ctx) => { ctx.fillStyle = B.navy; ctx.fillRect(-9, -1, 18, 14); const r = rng(4); for (let i = 0; i < 50; i++) { ctx.fillStyle = r() < 0.5 ? B.deep : B.night; ctx.beginPath(); ctx.arc(-7 + r() * 14, 1 + r() * 10, 0.4 + r() * 0.8, 0, 7); ctx.fill(); } for (let i = 0; i < 26; i++) { ctx.fillStyle = '#ffe9bd'; ctx.fillRect(-7.5 + r() * 15, r() * 12, 0.16, 0.16); } }, { boil: 0 }),
  rc_tents: S(7, 8.4, 3.5, 2.0, 34, 4, (ctx, v) => { // roofs that look out of the trees
    const roof = (p, a, b, n, x0, x1, ty) => { cel(ctx, p, a, 0.08); inside(ctx, p, () => { for (let i = 0; i < n; i += 2) { ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(lerp(x0, x1, i / n), -3); ctx.lineTo(lerp(x0, x1, (i + 1) / n), -3); ctx.lineTo((x0 + x1) / 2 + 0.02, ty); ctx.fill(); } }); shape(ctx, p, null, { w: 0.08 }); }, pen = (x, y, s = 1) => { ln(ctx, [[x, y - 0.1], [x, y + 0.9]], 0.08); cel(ctx, poly([[x, y + 0.9], [x + s * 0.9, y + 0.62], [x, y + 0.35]], 0.08), O.hot, 0.05); };
    if (v === 0) { cel(ctx, rect(-2.7, -2, 5.4, 3.0), O.peach, 0.08); for (let i = 0; i < 5; i++) { ctx.fillStyle = O.org; ctx.fillRect(-2.6 + i * 1.1, -2, 0.5, 3); } roof(spline([[-3.2, 0.9], [-1.6, 2.2], [0, 4.6], [1.6, 2.2], [3.2, 0.9], [0, 0.6]], true, 0.08), C.cream, O.hot, 11, -3.4, 3.4, 5.2); pen(0, 4.5); }
    if (v === 1) { for (const [x, h] of [[-1.7, 1.6], [1.8, 2.2]]) { cel(ctx, rect(x - 1.1, -2, 2.2, h + 2), B.sky, 0.07); cel(ctx, rect(x - 0.4, h - 1.0, 0.8, 0.9), '#ffeec4', 0.05); roof(poly([[x - 1.5, h], [x, h + 2.2], [x + 1.5, h]], 0.1), O.org, C.cream, 7, x - 1.6, x + 1.6, h + 2.3); pen(x, h + 2.1, x < 0 ? -1 : 1); } }
    if (v === 2) { cel(ctx, blob([[-0.95, -2], [-0.7, 2.4], [0.7, 2.4], [0.95, -2]], 0.1), C.cream, 0.08); for (const y of [-1.4, -0.2, 1.0]) { const p = poly([[-0.86, y], [0.84, y + 0.5], [0.82, y + 1.0], [-0.8, y + 0.5]], 0.1); cel(ctx, p, O.hot, 0.04); } cel(ctx, rect(-1.0, 2.3, 2.0, 0.3), W.dark, 0.06); cel(ctx, rect(-0.6, 2.6, 1.2, 0.9), '#fff0c8', 0.06); roof(poly([[-1.1, 3.5], [0, 4.8], [1.1, 3.5]], 0.1), O.hot, O.org, 5, -1.1, 1.1, 5); for (let i = 0; i < 4; i++) { ctx.fillStyle = '#fff0c8'; ctx.beginPath(); ctx.arc(-1.8 - (i % 2) * 0.8, 0.2 + i * 0.9, 0.1, 0, 7); ctx.fill(); } } // helter-skelter
    if (v === 3) { cel(ctx, rect(-0.22, -2, 0.44, 5.0), W.mid, 0.07); const a = 0.35; for (let i = 0; i < 4; i++) { const q = a + i * Math.PI / 2, c = Math.cos(q), s = Math.sin(q); beam(ctx, [0, 3], [c * 2.6, 3 + s * 2.6], 0.14, W.lit, 0.05); cel(ctx, poly([[c * 0.8 - s * 0.1, 3 + s * 0.8 + c * 0.1], [c * 2.6 - s * 0.1, 3 + s * 2.6 + c * 0.1], [c * 2.6 - s * 0.9, 3 + s * 2.6 + c * 0.9], [c * 0.8 - s * 0.7, 3 + s * 0.8 + c * 0.7]], 0.1), i % 2 ? C.cream : O.org, 0.06); } cel(ctx, oval(0, 3, 0.28, 0.28, 0, 16), O.hot, 0.05); }
  }, { boil: 0.005 }),
  rc_cloud: T(12, 5.2, 6, 1.4, 26, 2, (ctx, v) => { const n = [[-3.6, 0, 1.3], [-1.8, 0.9, 1.6], [0.4, 1.5, 1.9], [2.4, 0.7, 1.5], [3.9, 0, 1.1]], q = v ? n.map(([x, y, r]) => [-x * 0.8, y * 0.7, r * 0.8]) : n; const hull = []; const lo = v ? -0.7 : -0.9; for (let i = 0; i <= 80; i++) { const x = -5.4 + i / 80 * 10.8; let y = lo; for (const [cx, cy, r] of q) { const d = r * r - (x - cx) ** 2; if (d > 0) y = Math.max(y, cy + Math.sqrt(d)); } hull.push([x, y]); } const first = hull.findIndex((p) => p[1] > lo), last = hull.length - 1 - [...hull].reverse().findIndex((p) => p[1] > lo), p = resample([...hull.slice(first, last + 1), [4.6 * (v ? 0.8 : 1), lo], [0, lo - 0.25], [-4.6 * (v ? 0.8 : 1), lo]], 0.12); cel(ctx, p, C.cream, 0.09); inside(ctx, p, () => { ctx.fillStyle = O.peach; ctx.beginPath(); for (const [cx, cy, r] of q) { ctx.moveTo(cx + r, cy - r * 0.55); ctx.ellipse(cx, cy - r * 0.75, r * 1.05, r * 0.7, 0, 0, 7); } ctx.fill(); ctx.fillStyle = O.org; ctx.fillRect(-6, lo - 0.5, 12, 0.55); }); for (const [cx, cy, r] of q.slice(1, 4)) ln(ctx, bow([[cx - r * 0.5, cy + r * 0.35], [cx, cy + r * 0.62], [cx + r * 0.45, cy + r * 0.4]], 0.08), 0.06, O.org, [0.2, 0.2]); }),
  rc_bird: T(1.9, 1.3, 0.95, 0.6, 58, 4, (ctx, i) => { const a = [0.45, 0.1, -0.35, 0.1][i]; cel(ctx, blob([[-0.42, 0], [-0.1, 0.16], [0.35, 0.10], [0.62, 0.16], [0.4, -0.06], [0, -0.16]]), C.cream, 0.04); cel(ctx, poly([[-0.42, 0.04], [-0.66, 0], [-0.42, -0.05]], 0.03), O.org, 0.03); for (const s of [1, 0.6]) cel(ctx, blob([[-0.1, 0.06], [0.05, 0.1 + a * s * 1.2], [0.42, 0.12 + a * s * 1.5], [0.22, 0.04]]), B.sky, 0.036); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(-0.27, 0.06, 0.03, 0, 7); ctx.fill(); }),
  // ---------------------------------------------------------------- the sky and what is in it
  rc_sky: S(56, 170, 28, 0, 8, 1, (ctx) => { // torn paper, one sheet over the other: the horizon at the bottom, the night at the top. Repeats sideways
    const stop = [[0, dye(1, 0.40)], [9, dye(1, 0.50)], [18, dye(1, 0.62)], [28, dye(0.98, 0.76)], [39, dye(0.84, 0.90)], [50, dye(0.62, 0.95)], [61, dye(0.43, 0.92)], [72, dye(0.29, 0.86)], [84, dye(0.19, 0.76)], [97, dye(0.12, 0.66)], [111, dye(0.08, 0.57)], [126, dye(0.05, 0.49)], [142, dye(0.03, 0.42)]];
    stop.forEach(([y, c], i) => { const f = (x) => { const u = x / 56 * TAU; return y + 1.9 * Math.sin(u * 2 + i * 1.7) + 1.2 * Math.sin(u * 5 + i * 2.9) + 0.4 * Math.sin(u * 13 + i); }, go = (d) => { ctx.beginPath(); ctx.moveTo(-28, 171); for (let x = -28; x <= 28.01; x += 0.4) ctx.lineTo(x, f(x) + d); ctx.lineTo(28, 171); ctx.fill(); }; if (!i) { ctx.fillStyle = c; ctx.fillRect(-28, -1, 56, 172); return; } ctx.fillStyle = 'rgba(16,40,70,.10)'; go(-0.9); ctx.fillStyle = 'rgba(255,240,215,.55)'; go(-0.25); ctx.fillStyle = c; go(0); });
    const r = rng(12); for (let i = 0; i < 190; i++) { const y = 84 + r() * 84, x = -27.5 + r() * 55, q = 0.10 + r() * r() * 0.30; ctx.fillStyle = `rgba(255,246,224,${clamp((y - 80) / 36, 0.2, 1)})`; if (q > 0.27) { ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, R = k % 2 ? 0.18 : 0.85; ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); } ctx.fill(); } else { ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fill(); } }
  }, { boil: 0 }),
  rc_sun: S(34, 34, 17, 17, 11, 1, (ctx) => { cel(ctx, poly(Array.from({ length: 40 }, (_, k) => { const a = k / 40 * TAU, R = k % 2 ? 11.4 : 15.6; return [Math.cos(a) * R, Math.sin(a) * R]; }), 0.4), O.org, 0.22); cel(ctx, oval(0, 0, 10.4, 10.4, 0, 90), O.peach, 0.2); cel(ctx, oval(0, 0, 8.8, 8.8, 0, 90), '#fff2cf', 0.16); for (const s of [-1, 1]) { ln(ctx, bow([[s * 1.8, 1.4], [s * 3.1, 2.6], [s * 4.6, 1.5]], 0.2), 0.42); ctx.fillStyle = O.org; ctx.beginPath(); ctx.ellipse(s * 5.4, -0.9, 1.5, 1.0, 0, 0, 7); ctx.fill(); } ln(ctx, bow([[-2.6, -1.8], [0, -3.3], [2.6, -1.8]], 0.2), 0.42); }), // sleepy: it is past everybody's bedtime
  rc_moon: S(26, 26, 13, 13, 12, 1, (ctx) => { cel(ctx, oval(0, 0, 11, 11, 0, 90), '#fff6df', 0.2); ctx.strokeStyle = O.peach; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(0, 0, 9.6, 0, 7); ctx.stroke(); for (const [x, y, q] of [[-5.2, 4.6, 1.5], [5.4, 4.8, 1.0], [-4.4, -5.6, 1.1], [5.8, -4.2, 1.6]]) { ctx.fillStyle = dye(0.9, 0.80); ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fill(); } for (const s of [-1, 1]) { ln(ctx, bow([[s * 1.4, 1.2], [s * 2.7, 0.2], [s * 4.0, 1.2]], 0.15), 0.38); } cel(ctx, oval(0.2, -3.0, 0.9, 1.1, 0, 20), C.brick, 0.25); }), // yawning
  rc_far: S(64, 24, 32, 12, 13, 1, (ctx) => { // the rest of the park along the horizon. Repeats
    const r = rng(6), hill = (f, c, e) => { ctx.beginPath(); ctx.moveTo(-32, -13); for (let x = -32; x <= 32.01; x += 0.3) ctx.lineTo(x, f(x / 64 * TAU)); ctx.lineTo(32, -13); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = e; ctx.lineWidth = 0.22; ctx.stroke(); };
    hill((u) => 2.6 + 1.2 * Math.sin(u * 3 + 1) + 0.7 * Math.sin(u * 7), dye(0.62, 0.70), O.peach);
    for (const [x, h] of [[-27, 7], [-14, 5.5], [3, 8.4], [15, 6], [26, 7.4]]) { const c = dye(0.44, 0.56); trace(ctx, [[x - 1.6, 0], [x - 1.3, h], [x, h + 3], [x + 1.3, h], [x + 1.6, 0]]); ctx.fillStyle = c; ctx.fill(); trace(ctx, [[x - 5, 0], [x - 5, 2.5], [x - 3, 4.6], [x - 1, 2.5], [x - 1, 0]]); ctx.fill(); ctx.fillStyle = O.org; trace(ctx, [[x, h + 3], [x, h + 4.6], [x + 1.8, h + 4.0], [x, h + 3.5]]); ctx.fill(); }
    ctx.strokeStyle = dye(0.40, 0.50); ctx.lineWidth = 0.36; ctx.beginPath(); for (let x = -32; x <= 32; x += 0.4) { const y = 3.6 + 2.6 * Math.sin(x / 64 * TAU * 2) + 1.4 * Math.sin(x / 64 * TAU * 5 + 1); x === -32 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); ctx.lineWidth = 0.14; for (let x = -32; x < 32; x += 1.1) { const y = 3.6 + 2.6 * Math.sin(x / 64 * TAU * 2) + 1.4 * Math.sin(x / 64 * TAU * 5 + 1); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, -1); ctx.stroke(); }
    hill((u) => 0.6 + 0.6 * Math.abs(Math.sin(u * 16)) + 0.7 * Math.sin(u * 4), dye(0.26, 0.52), O.org); hill((u) => -1.6 + 0.8 * Math.abs(Math.sin(u * 13 + 1)) + 0.6 * Math.sin(u * 3 + 2), dye(0.14, 0.40), B.blue);
    for (let i = 0; i < 150; i++) { const x = -31.8 + r() * 63.6, y = 1.2 - r() * r() * 11; ctx.fillStyle = r() < 0.7 ? '#fff0c8' : O.org; ctx.beginPath(); ctx.arc(x, y, 0.12 + r() * 0.13, 0, 7); ctx.fill(); }
  }, { boil: 0 }),
  rc_wheel: S(42, 42, 21, 21, 11, 1, (ctx) => { // the big wheel's rim and spokes
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; beam(ctx, [0, 0], [Math.cos(a) * 19, Math.sin(a) * 19], 0.42, O.peach, 0.14, i); } for (const [R, w] of [[19.2, 1.0], [15.4, 0.6]]) { ctx.lineWidth = w + 0.36; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke(); ctx.lineWidth = w; ctx.strokeStyle = R > 18 ? O.hot : O.org; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke(); }
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; ctx.fillStyle = '#fff6df'; ctx.beginPath(); ctx.arc(Math.cos(a) * 19.2, Math.sin(a) * 19.2, 0.42, 0, 7); ctx.fill(); } for (let i = 0; i < 12; i++) for (const R of [6, 10.5]) { const a = i / 12 * TAU; ctx.fillStyle = '#fff6df'; ctx.beginPath(); ctx.arc(Math.cos(a) * R, Math.sin(a) * R, 0.36, 0, 7); ctx.fill(); } cel(ctx, oval(0, 0, 2.4, 2.4, 0, 30), O.hot, 0.25); cel(ctx, oval(0, 0, 1.3, 1.3, 0, 24), C.cream, 0.2);
  }, { boil: 0 }),
  rc_cabin: S(5, 6, 2.5, 5.2, 14, 2, (ctx, v) => { ln(ctx, [[0, 0], [0, -1.6]], 0.3); cel(ctx, blob([[-2.0, -2.2], [0, -0.9], [2.0, -2.2], [0, -2.6]], 0.15), v ? O.hot : B.sky, 0.2); for (const s of [-1.5, 1.5]) ln(ctx, [[s, -2.2], [s, -3.6]], 0.22); cel(ctx, blob([[-1.9, -3.4], [1.9, -3.4], [1.4, -4.9], [-1.4, -4.9]], 0.15), v ? O.org : C.cream, 0.2); cel(ctx, oval(-0.5, -2.95, 0.5, 0.55, 0, 14), C.umber, 0.1); cel(ctx, oval(0.6, -3.0, 0.45, 0.5, 0, 14), C.sea, 0.1); }, { boil: 0 }),
  rc_stand: S(30, 24, 15, 1, 9, 1, (ctx) => { for (const s of [-1, 1]) { beam(ctx, [0, 21.5], [s * 11, -1], 1.3, W.lit, 0.24, s + 2); beam(ctx, [s * 5.6, 10], [s * 1.0, 3], 0.6, W.mid, 0.2, s + 5); } beam(ctx, [-7.6, 6], [7.6, 6], 0.9, W.mid, 0.2); beam(ctx, [-4.2, 13], [4.2, 13], 0.7, W.mid, 0.2); }, { boil: 0 }),
  rc_burst: S(8, 8, 4, 4, 34, 6, (ctx, i) => { // a firework: up, open, hang, fall. Light, so no ink
    const q = (i + 0.7) / 6, n = 22, R = 3.7 * (1 - (1 - q) ** 2.4), r0 = Math.max(0, (q - 0.32) * 1.35) * R, fall = -0.7 * q * q; ctx.lineCap = 'round';
    for (const [m, c, w] of [[1, 'rgba(255,196,120,', 0.17], [0.62, 'rgba(255,240,205,', 0.15]]) for (let k = 0; k < n; k++) { const a = (k + (m < 1 ? 0.5 : 0)) / n * TAU, l = [1, 0.82, 0.94, 0.72][k % 4], al = clamp(1.5 - q * 1.35, 0, 1), P = (z) => [Math.cos(a) * z * m * l, Math.sin(a) * z * m * l + fall * (z / 3.7) ** 2]; ctx.strokeStyle = c + al + ')'; ctx.lineWidth = w * (0.95 - q * 0.5); ctx.beginPath(); ctx.moveTo(...P(r0)); ctx.lineTo(...P((r0 + R) / 2)); ctx.lineTo(...P(R)); ctx.stroke(); ctx.fillStyle = c + al + ')'; const e = P(R); ctx.beginPath(); ctx.arc(e[0], e[1], (0.05 + 0.10 * q) * (k % 2 ? 0.8 : 1.1), 0, 7); ctx.fill(); }
    if (i < 1) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.4); g.addColorStop(0, 'rgba(255,240,205,.8)'); g.addColorStop(1, 'rgba(255,200,120,0)'); ctx.fillStyle = g; ctx.fillRect(-2, -2, 4, 4); }
  }, { boil: 0 }),
  rc_glow: glowArt(96),
  // ---------------------------------------------------------------- signs and lights over the path
  rc_sign: S(9.4, 2.5, 4.7, 0.15, 50, 8, (ctx, i) => {
    const t = SIGNS[i], w = Math.min(9.0, tw(t, 1.05) + 1.5), size = Math.min(1.05, (w - 1.0) / tw(t, 1)), dark = i % 2 === 0; cel(ctx, rect(-w / 2, 0, w, 2.2, 0.04), dark ? B.navy : C.cream, 0.09); const q = rect(-w / 2 + 0.17, 0.17, w - 0.34, 1.86, 0.04); shape(ctx, q, null, { w: 0.07, color: dark ? O.org : O.hot });
    say(ctx, t, 0, i === 7 ? 0.80 : 0.62, i === 7 ? 0.82 : size, dark ? '#fff0cf' : C.ink, { seed: i + 3 }); if (i === 7) { ln(ctx, [[-2.4, 0.46], [2.3, 0.46]], 0.12, O.hot); cel(ctx, poly([[-3.0, 0.46], [-2.2, 0.74], [-2.2, 0.18]], 0.05), O.hot, 0.04); }
    for (const s of [-1, 1]) for (const y of [0.17, 2.03]) bolt(ctx, s * (w / 2 - 0.17), y, 0.08);
  }, { cols: 4 }),
  rc_yoke: S(13.4, 12.6, 6.7, 0, 34, 1, (ctx) => { // what a sign hangs on: two posts and a beam. Open to 8.6
    for (const s of [-1, 1]) { beam(ctx, [s * 5.9, -0.1], [s * 5.6, 12.0], 0.44, s < 0 ? W.lit : W.mid, 0.09, s + 2); beam(ctx, [s * 5.7, 9.4], [s * 3.6, 11.5], 0.26, W.mid, 0.07, s + 6); for (const y of [2.6, 6.4]) { cel(ctx, rect(s * 5.82 - 0.36, y, 0.72, 0.34), s < 0 ? O.org : C.cream, 0.06); } }
    beam(ctx, [-6.5, 11.7], [6.5, 11.78], 0.5, W.lit, 0.09, 4); for (const s of [-1, 1]) { ln(ctx, [[s * 3.1, 11.5], [s * 3.1, 10.6]], 0.09); cel(ctx, oval(s * 5.6, 12.25, 0.28, 0.3, 0, 18), O.hot, 0.07); }
  }),
  rc_bulbs: S(14, 3.4, 7, 3.0, 36, 2, (ctx, i) => { const f = (x) => -2.1 * (1 - (x / 7) ** 2); ln(ctx, bow(Array.from({ length: 15 }, (_, k) => [-7 + k, f(-7 + k)]), 0.1), 0.05); for (let k = 0; k < 14; k++) { const x = -6.5 + k, on = (k + i) % 2; if (k % 3 === 2) { cel(ctx, poly([[x - 0.32, f(x)], [x + 0.32, f(x)], [x, f(x) - 0.75]], 0.06), k % 2 ? O.hot : C.cream, 0.045); } else bulb(ctx, x, f(x) - 0.26, 0.17, on); } }),
  // ---------------------------------------------------------------- the way in
  rc_gate: S(9, 17, 8.8, 0.2, 40, 1, (ctx) => { // the left tower of the station. Open to the right of x -4
    const w = rect(-8.6, 0, 4.4, 9.6); cel(ctx, w, O.org, 0.1); inside(ctx, w, () => { ctx.fillStyle = C.cream; for (let i = 0; i < 4; i++) ctx.fillRect(-8.35 + i * 1.12, -1, 0.52, 11); }); shape(ctx, w, null, { w: 0.1 }); cel(ctx, rect(-8.8, 0, 4.8, 1.3), B.deep, 0.09); for (let i = 0; i < 4; i++) cel(ctx, rect(-8.5 + i * 1.12, 0.25, 0.8, 0.8), B.blue, 0.05, i);
    const win = blob([[-7.4, 5.0], [-7.4, 7.0], [-6.4, 8.1], [-5.4, 7.0], [-5.4, 5.0]], 0.08); cel(ctx, win, '#ffeec4', 0.08); ctx.save(); trace(ctx, win); ctx.clip(); pea(ctx, -6.4, 5.5, 0.72, { face: 'happy', hat: 'cap', bow: true }); ctx.restore(); cel(ctx, rect(-7.7, 4.7, 2.6, 0.4), W.lit, 0.07); hose(ctx, [[-5.8, 5.4], [-5.2, 5.6], [-4.95, 6.3]], 0.13, C.sea, 0.05); cel(ctx, oval(-4.93, 6.42, 0.17, 0.17, 0, 14), C.mint, 0.045);
    cel(ctx, oval(-6.4, 2.95, 1.28, 1.28, 0, 50), B.navy, 0.09); cel(ctx, oval(-6.4, 2.95, 1.02, 1.02, 0, 46), C.cream, 0.06); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ln(ctx, [[-6.4 + Math.cos(a) * 0.78, 2.95 + Math.sin(a) * 0.78], [-6.4 + Math.cos(a) * 0.92, 2.95 + Math.sin(a) * 0.92]], i % 3 ? 0.05 : 0.1); } ln(ctx, [[-6.4, 2.95], [-6.4, 3.62]], 0.13, C.ink); ln(ctx, [[-6.4, 2.95], [-6.4, 2.45]], 0.16, O.hot); cel(ctx, oval(-6.4, 2.95, 0.1, 0.1, 0, 12), O.hot, 0.04);
    cel(ctx, rect(-9.0, 9.4, 5.2, 0.6), W.lit, 0.09); const roof = blob([[-8.8, 10.0], [-7.6, 11.2], [-6.9, 13.4], [-6.4, 15.0], [-5.9, 13.4], [-5.2, 11.2], [-4.0, 10.0]], 0.1); cel(ctx, roof, O.hot, 0.1); inside(ctx, roof, () => { for (let i = 0; i < 5; i++) { ctx.fillStyle = C.cream; ctx.beginPath(); ctx.moveTo(-8.9 + i * 1.05, 9.8); ctx.lineTo(-8.4 + i * 1.05, 9.8); ctx.lineTo(-6.4, 15.4); ctx.fill(); } }); shape(ctx, roof, null, { w: 0.1 }); ln(ctx, [[-6.4, 14.8], [-6.4, 16.4]], 0.12); cel(ctx, poly([[-6.4, 16.4], [-4.9, 15.95], [-6.4, 15.5]], 0.1), O.org, 0.06);
    for (let i = 0; i < 8; i++) bulb(ctx, -4.02, 0.9 + i * 1.12, 0.17);
  }),
  rc_title: S(13.4, 5.8, 6.7, 0.3, 50, 2, (ctx, i) => { // stands on the two towers, bottom edge at 8.9
    const p = blob([[-6.3, 0.2], [-6.4, 2.6], [-4.6, 3.6], [-2.6, 4.2], [0, 5.2], [2.6, 4.2], [4.6, 3.6], [6.4, 2.6], [6.3, 0.2], [0, 0.05]], 0.08); cel(ctx, p, B.navy, 0.12); const q = p.map(([x, y]) => [x * 0.945, 2.35 + (y - 2.35) * 0.88]); shape(ctx, q, null, { w: 0.09, color: O.org });
    say(ctx, 'THE LONG WAY', 0, 2.18, 1.0, '#fff0cf', { fat: 1.25 }); say(ctx, 'HOME', 0, 0.62, 1.32, dye(1, 0.66), { fat: 1.35, seed: 8 }); for (const s of [-1, 1]) for (const [a, b] of [[2.8, 1.25], [4.0, 1.25]]) cel(ctx, poly(Array.from({ length: 10 }, (_, k) => { const z = k / 10 * TAU + Math.PI / 2, R = k % 2 ? 0.20 : 0.46; return [s * a + Math.cos(z) * R, b + Math.sin(z) * R]; }), 0.05), C.cream, 0.05);
    p.filter((_, k) => k % Math.floor(p.length / 30) === 0).forEach(([x, y], k) => bulb(ctx, x * 0.985, 2.3 + (y - 2.3) * 0.965, 0.15, (k + i) % 2));
  }, { cols: 1 }),
  // ---------------------------------------------------------------- obstacles
  rc_hop: S(2.3, 1.2, 1.15, 0.08, 118, 3, (ctx, i) => {
    if (i === 0) { // toolbox
      cel(ctx, rect(-0.98, 0, 1.96, 0.62), B.blue, 0.06); inside(ctx, rect(-0.98, 0, 1.96, 0.62), () => { ctx.fillStyle = B.deep; ctx.fillRect(-1, 0, 2, 0.14); }); cel(ctx, rect(-1.02, 0.52, 2.04, 0.2), C.cream, 0.05); for (let k = 0; k < 6; k++) { ctx.fillStyle = O.org; ctx.beginPath(); ctx.moveTo(-0.95 + k * 0.34, 0.54); ctx.lineTo(-0.78 + k * 0.34, 0.54); ctx.lineTo(-0.70 + k * 0.34, 0.70); ctx.lineTo(-0.87 + k * 0.34, 0.70); ctx.fill(); }
      hose(ctx, [[-0.4, 0.7], [-0.32, 0.88], [0.32, 0.88], [0.4, 0.7]], 0.08, W.dark, 0.035); ctx.save(); ctx.translate(0.72, 0.62); ctx.rotate(-0.5); cel(ctx, rect(-0.05, 0, 0.10, 0.36), O.hot, 0.035); ctx.restore(); cel(ctx, rect(-0.2, 0.26, 0.4, 0.2), B.navy, 0.04); say(ctx, 'TOOLS', -0.0, 0.05, 0.16, C.cream, { fat: 1.3 });
    } else if (i === 1) { // a sleeper that has come up
      ctx.fillStyle = B.night; ctx.fillRect(-0.9, 0, 1.8, 0.42); plank(ctx, -0.95, 0, 0.42, 0.42, B.blue, B.deep, 0.05, 2); plank(ctx, 0.52, 0, 0.42, 0.42, B.blue, B.deep, 0.05, 3); ctx.save(); ctx.translate(0, 0.42); ctx.rotate(0.03); const p = rect(-1.05, 0, 2.1, 0.36); cel(ctx, p, C.cream, 0.06); inside(ctx, p, () => { ctx.fillStyle = O.hot; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(-1.1 + k * 0.42, -0.1); ctx.lineTo(-0.89 + k * 0.42, -0.1); ctx.lineTo(-0.72 + k * 0.42, 0.5); ctx.lineTo(-0.93 + k * 0.42, 0.5); ctx.fill(); } }); shape(ctx, p, null, { w: 0.06 }); ctx.restore(); for (const x of [-0.8, 0.82]) { ln(ctx, [[x, 0.78], [x + 0.03, 0.98]], 0.07); cel(ctx, oval(x + 0.03, 1.0, 0.09, 0.05, 0, 12), C.bone, 0.03); }
    } else { // rope
      for (let k = 0; k < 4; k++) { const y = 0.12 + k * 0.17, w = 0.98 - (k % 2) * 0.05 - k * 0.03; hose(ctx, bow([[-w, y], [-w * 0.6, y - 0.05], [0, y - 0.07], [w * 0.6, y - 0.05], [w, y]], 0.05), 0.17, k % 2 ? B.sky : B.blue, 0.045, k); for (let q = 0; q < 9; q++) ln(ctx, [[-w * 0.9 + q * w * 0.22, y - 0.10], [-w * 0.9 + q * w * 0.22 + 0.08, y + 0.04]], 0.03, C.cream); } cel(ctx, oval(0, 0.72, 0.92, 0.13, 0, 40), B.sky, 0.05); cel(ctx, oval(0, 0.73, 0.5, 0.065, 0, 30), B.navy, 0.04); hose(ctx, [[0.8, 0.7], [1.0, 0.5], [0.94, 0.2], [1.04, 0.05]], 0.12, B.sky, 0.04);
    }
  }),
  rc_duck: S(2.5, 4.9, 1.25, -0.85, 100, 2, (ctx, i) => { // solid 1.0 to 3.4, ropes above
    for (const x of [-0.8, 0.8]) { hose(ctx, [[x, 3.3], [x + 0.02, 4.4], [x, 5.8]], 0.07, C.bone, 0.03); }
    if (i === 0) { // low beam with a lamp
      for (const s of [-1, 1]) beam(ctx, [s * 0.92, 1.5], [s * 0.92, 3.35], 0.20, B.blue, 0.05, s + 3); beam(ctx, [-0.9, 1.75], [0.9, 3.15], 0.22, B.sky, 0.05, 5); beam(ctx, [0.9, 1.75], [-0.9, 3.15], 0.22, B.blue, 0.05, 6); beam(ctx, [-1.08, 3.24], [1.08, 3.24], 0.32, B.blue, 0.06, 7);
      const p = rect(-1.1, 1.26, 2.2, 0.46); cel(ctx, p, C.cream, 0.065); inside(ctx, p, () => { ctx.fillStyle = O.hot; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(-1.3 + k * 0.42, 1.2); ctx.lineTo(-1.09 + k * 0.42, 1.2); ctx.lineTo(-0.85 + k * 0.42, 1.8); ctx.lineTo(-1.06 + k * 0.42, 1.8); ctx.fill(); } }); shape(ctx, p, null, { w: 0.065 }); cel(ctx, blob([[-0.34, 1.26], [0.34, 1.26], [0.22, 1.06], [-0.22, 1.06]], 0.03), W.dark, 0.05); cel(ctx, oval(0, 1.06, 0.17, 0.12, 0, 18), '#fff6df', 0.045);
    } else { const p = rect(-1.05, 1.04, 2.1, 2.3); cel(ctx, p, C.cream, 0.07); shape(ctx, rect(-0.92, 1.17, 1.84, 2.04), null, { w: 0.05, color: O.hot }); say(ctx, 'KEEP', 0, 2.58, 0.50, C.ink, { fat: 1.35 }); say(ctx, 'ARMS', 0, 1.96, 0.50, O.hot, { fat: 1.35, seed: 6 }); say(ctx, 'IN', 0, 1.33, 0.50, C.ink, { fat: 1.35, seed: 9 }); for (const s of [-1, 1]) { hose(ctx, [[s * 0.42, 1.58], [s * 0.78, 1.70], [s * 0.70, 1.36]], 0.07, C.sea, 0.028); bolt(ctx, s * 0.92, 3.2, 0.055); } }
  }),
  rc_bar: S(2.5, 1.7, 1.25, 0.08, 104, 1, (ctx) => { for (const s of [-1, 1]) { beam(ctx, [s * 1.02 - 0.18, 0], [s * 1.02, 0.95], 0.11, W.mid, 0.045); beam(ctx, [s * 1.02 + 0.18, 0], [s * 1.02, 0.95], 0.11, W.mid, 0.045); beam(ctx, [s * 1.02, 0.7], [s * 1.02, 1.42], 0.13, W.lit, 0.045); cel(ctx, oval(s * 1.02, 1.5, 0.10, 0.10, 0, 14), O.hot, 0.035); } const p = rect(-1.12, 0.82, 2.24, 0.34); cel(ctx, p, C.cream, 0.06); inside(ctx, p, () => { ctx.fillStyle = O.hot; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(-1.2 + k * 0.38, 0.7); ctx.lineTo(-1.01 + k * 0.38, 0.7); ctx.lineTo(-0.86 + k * 0.38, 1.3); ctx.lineTo(-1.05 + k * 0.38, 1.3); ctx.fill(); } }); shape(ctx, p, null, { w: 0.06 }); }),
  rc_wall: S(2.5, 4.1, 1.25, 0.08, 96, 6, (ctx, k) => {
    const i = Math.floor(k / 2), q = k % 2;
    if (i === 0) { // signal tower
      for (const s of [-1, 1]) beam(ctx, [s * 0.92, 0], [s * 0.66, 2.0], 0.2, W.lit, 0.06, s + 2); beam(ctx, [-0.85, 0.2], [0.7, 1.9], 0.15, W.mid, 0.05); beam(ctx, [0.85, 0.2], [-0.7, 1.9], 0.15, W.dark, 0.05); beam(ctx, [-0.98, 0.95], [0.98, 0.95], 0.17, W.mid, 0.05);
      cel(ctx, rect(-0.92, 1.9, 1.84, 1.56), B.deep, 0.07); cel(ctx, rect(-1.04, 1.82, 2.08, 0.2), W.lit, 0.05); for (const [x, on] of [[-0.42, q], [0.42, !q]]) { cel(ctx, oval(x, 2.72, 0.34, 0.34, 0, 26), on ? '#fff3d2' : O.rust, 0.055); cel(ctx, blob([[x - 0.40, 2.8], [x, 3.22], [x + 0.40, 2.8], [x, 3.08]], 0.04), O.hot, 0.04); } say(ctx, 'STOP', 0, 2.10, 0.23, C.cream, { fat: 1.4 }); cel(ctx, blob([[-1.08, 3.44], [0, 3.88], [1.08, 3.44], [0, 3.36]], 0.04), O.hot, 0.055);
    } else if (i === 1) { // planks, badly stacked
      const r = rng(5); let y = 0; while (y < 3.3) { const h = 0.26 + r() * 0.12, w = 1.86 + r() * 0.2, x = -w / 2 + (r() - 0.5) * 0.16; if (Math.floor(y * 3.3) % 4 === 1) { cel(ctx, rect(x, y, w, h), B.blue, 0.05); } else plank(ctx, x, y, w, h, [W.lit, W.pale, O.org, W.mid][Math.floor(r() * 4)], W.mid, 0.05, Math.floor(y * 9)); y += h; } hose(ctx, [[-0.5, 0.02], [-0.58, 1.7], [-0.5, 3.42]], 0.12, B.navy, 0.035); hose(ctx, [[0.52, 0.02], [0.60, 1.7], [0.5, 3.42]], 0.12, B.navy, 0.035); cel(ctx, blob([[-0.6, 3.42], [-0.9, 3.72], [-0.5, 3.6], [-0.2, 3.76], [-0.42, 3.42]], 0.03), O.hot, 0.04);
    } else { // MIND YOUR HEAD, says the pea, a bit late
      const d = q * 0.05; pea(ctx, 0, 0.86 - d, 0.62, { sq: d, face: 'oh', dy: 0.03, hat: 'helmet', legs: [[[-0.2, -0.38], [-0.36, -0.5], [-0.32, -0.62]], [[0.2, -0.38], [0.36, -0.5], [0.32, -0.62]]], arms: [[[-0.44, 0.08], [-0.78, 0.4], [-0.6, 0.86]], [[0.44, 0.08], [0.78, 0.4], [0.6, 0.86]]] });
      const p = rect(-1.05, 1.86, 2.1, 1.64, 0.03); cel(ctx, p, C.cream, 0.07); shape(ctx, rect(-0.93, 1.98, 1.86, 1.40, 0.03), null, { w: 0.055, color: O.hot }); say(ctx, 'MIND', 0, 2.98, 0.36, C.ink, { fat: 1.35 }); say(ctx, 'YOUR', 0, 2.54, 0.36, C.ink, { fat: 1.35, seed: 5 }); say(ctx, 'HEAD', 0, 2.10, 0.36, O.hot, { fat: 1.45, seed: 7 });
    }
  }),
  rc_nose: S(2.6, 3.1, 1.3, 0.08, 104, 2, (ctx, i) => { // a car that is parked: 0 with a ramp up it, 1 "FULL"
    const p = blob([[-0.98, 0.2], [-1.02, 1.0], [-0.96, 1.9], [-0.7, 2.28], [0, 2.4], [0.7, 2.28], [0.96, 1.9], [1.02, 1.0], [0.98, 0.2], [0, 0.12]], 0.05); for (const s of [-1, 1]) { cel(ctx, oval(s * 0.72, 0.2, 0.2, 0.2, 0, 18), B.navy, 0.05); cel(ctx, oval(s * 0.72, 0.2, 0.08, 0.08, 0, 12), C.cream, 0.03); } cel(ctx, p, i ? O.hot : B.blue, 0.075); inside(ctx, p, () => { ctx.fillStyle = C.cream; ctx.fillRect(-2, 1.42, 4, 0.16); ctx.fillStyle = i ? O.rust : B.deep; ctx.fillRect(-2, 0, 4, 0.42); });
    cel(ctx, rect(-1.06, 2.2, 2.12, 0.2), C.cream, 0.05); if (i) { cel(ctx, rect(-0.72, 0.58, 1.44, 0.7), C.cream, 0.06); say(ctx, 'FULL', 0, 0.70, 0.46, O.hot, { fat: 1.4 }); for (const s of [-1, 1]) cel(ctx, oval(s * 0.5, 1.86, 0.22, 0.22, 0, 20), O.peach, 0.05); } else { cel(ctx, oval(0, 0.95, 0.36, 0.36, 0, 26), C.cream, 0.06); for (const s of [-1, 1]) ln(ctx, bow([[s * 0.08, 1.02], [s * 0.16, 0.96], [s * 0.24, 1.02]], 0.02), 0.04); ln(ctx, bow([[-0.1, 0.82], [0, 0.78], [0.1, 0.82]], 0.02), 0.04); } // asleep
  }),
  rc_cover: S(2, 3.6, 1, 0, 92, 1, (ctx) => { // a car from above with its canvas on: flat, taut, good to run on
    ctx.fillStyle = B.navy; ctx.fillRect(-2, -1, 4, 6); const p = poly([[-0.98, 0.1], [0.98, 0.1], [0.98, 3.5], [-0.98, 3.5]]); cel(ctx, p, C.cream, 0.05); inside(ctx, p, () => { ctx.fillStyle = B.sky; for (const x of [-0.98, -0.28, 0.42]) ctx.fillRect(x + 0.0, 0, 0.35, 4); }); shape(ctx, p, null, { w: 0.05 }); for (const y of [0.3, 3.3]) { hose(ctx, [[-0.96, y], [0, y + 0.03], [0.96, y]], 0.05, C.bone, 0.025); } for (const y of [1.2, 2.3]) ln(ctx, bow([[-0.9, y], [0, y - 0.07], [0.9, y]], 0.05), 0.025, B.deep, [0.2, 0.2]);
  }, { boil: 0.003 }),
  rc_flank: S(3.6, 2.4, 0, 0, 70, 1, (ctx) => { ctx.fillStyle = B.night; ctx.fillRect(-1, -1, 6, 4); for (const x of [0.75, 2.85]) { cel(ctx, oval(x, 0.24, 0.24, 0.24, 0, 20), C.bone, 0.05); cel(ctx, oval(x, 0.24, 0.09, 0.09, 0, 12), O.hot, 0.03); } const p = blob([[0.12, 0.45], [0.1, 1.5], [0.25, 2.3], [3.35, 2.3], [3.5, 1.5], [3.48, 0.45]], 0.06); cel(ctx, p, B.blue, 0.07); inside(ctx, p, () => { ctx.fillStyle = C.cream; ctx.fillRect(0, 1.0, 4, 0.18); ctx.fillStyle = B.deep; ctx.fillRect(0, 0.3, 4, 0.3); }); cel(ctx, rect(0.05, 2.18, 3.5, 0.2), C.cream, 0.05); for (const x of [0.9, 1.8, 2.7]) cel(ctx, oval(x, 1.66, 0.22, 0.22, 0, 18), O.org, 0.045); }, { boil: 0.004 }),
  rc_ramp: S(2, 4.66, 1, 0, 80, 1, (ctx) => { ctx.fillStyle = W.dark; ctx.fillRect(-2, -1, 4, 7); for (let i = 0; i < 4; i++) plank(ctx, -0.98 + i * 0.495, 0.02, 0.47, 4.62, i % 2 ? C.cream : W.pale, O.peach, 0.04, i); for (let k = 0; k < 6; k++) { ln(ctx, [[-0.62, 0.35 + k * 0.74], [0, 0.80 + k * 0.74]], 0.13, O.hot); ln(ctx, [[0.62, 0.35 + k * 0.74], [0, 0.80 + k * 0.74]], 0.13, O.hot); } }, { boil: 0.004 }),
  rc_run: S(2.8, 3.1, 1.4, 0.08, 104, 4, (ctx, i) => { // the front car, coming down at him, everybody screaming with joy
    const b = [0, 0.05, 0, -0.03][i]; rider(ctx, -0.5, 1.78 + b, 0.92, 0, i); rider(ctx, 0.5, 1.78 - b, 0.92, 1, i + 1);
    const p = blob([[-1.0, 0.25], [-1.06, 0.9], [-1.0, 1.32], [-0.6, 1.5], [0, 1.46], [0.6, 1.5], [1.0, 1.32], [1.06, 0.9], [1.0, 0.25], [0.5, 0.1], [-0.5, 0.1]], 0.05); for (const s of [-1, 1]) { cel(ctx, oval(s * 0.78, 0.18, 0.2, 0.2, 0, 18), B.navy, 0.05); } cel(ctx, p, B.blue, 0.08); inside(ctx, p, () => { ctx.fillStyle = B.sky; ctx.beginPath(); ctx.ellipse(-0.45, 1.25, 0.5, 0.14, 0.1, 0, 7); ctx.fill(); ctx.fillStyle = B.deep; ctx.fillRect(-2, 0, 4, 0.34); }); for (const s of [-1, 1]) { const w = blob([[s * 0.42, 0.62], [s * 0.72, 0.92], [s * 1.06, 1.0], [s * 0.92, 0.72], [s * 0.98, 0.52], [s * 0.7, 0.5]], 0.03); cel(ctx, w, C.cream, 0.04); }
    cel(ctx, oval(0, 0.82, 0.42, 0.42, 0, 30), O.hot, 0.07); cel(ctx, oval(0, 0.82, 0.31, 0.31, 0, 26), '#fffaf0', 0.05); cel(ctx, rect(-1.0, 1.38, 2.0, 0.17), C.cream, 0.05);
  }),
  rc_row: S(2.8, 1.9, 1.4, 0.1, 80, 4, (ctx, i) => { const b = [0.04, 0, -0.04, 0][i]; rider(ctx, -0.5, 0.78 + b, 0.90, 2, i); rider(ctx, 0.5, 0.78 - b, 0.90, 3, i + 2); const p = rect(-1.0, -0.1, 2.0, 0.46); cel(ctx, p, B.blue, 0.06); cel(ctx, rect(-1.0, 0.28, 2.0, 0.14), C.cream, 0.045); }),
  rc_car: S(4.6, 3.0, 2.3, 0.1, 44, 6, (ctx, k) => { // a car from the side; wheels at 0. Going left. 0,1,2 empty of sense, full of people; 3..5 the front one
    const i = k % 3, lead = k > 2, b = [0, 0.06, -0.04][i]; for (const [x, w] of [[-0.9, 0], [0.25, 4], [1.25, 2]]) rider(ctx, x, 1.62 + (x > 0 ? b : -b), 0.86, (w + (lead ? 1 : 0)) % 6, i + w); for (const x of [-1.2, 1.2]) { cel(ctx, oval(x, 0.24, 0.24, 0.24, 0, 18), C.bone, 0.06); cel(ctx, oval(x, 0.24, 0.08, 0.08, 0, 10), O.hot, 0.04); }
    const p = lead ? blob([[-2.1, 0.6], [-1.75, 1.1], [-1.1, 1.36], [1.8, 1.4], [1.95, 0.9], [1.85, 0.4], [-1.6, 0.36]], 0.06) : blob([[-1.85, 0.4], [-1.95, 0.9], [-1.8, 1.4], [1.8, 1.4], [1.95, 0.9], [1.85, 0.4]], 0.06); cel(ctx, p, O.hot, 0.09); inside(ctx, p, () => { ctx.fillStyle = C.cream; ctx.fillRect(-3, 0.82, 6, 0.16); ctx.fillStyle = O.rust; ctx.fillRect(-3, 0.2, 6, 0.32); }); if (lead) cel(ctx, oval(-1.92, 0.74, 0.17, 0.2, 0, 16), '#fffaf0', 0.05);
  }, { cols: 6 }),
  rc_pigeon: S(1.6, 1.25, 0.8, 0.08, 116, 4, (ctx, i) => { // walks across as if he owned the line
    const st = Math.sin(i / 4 * TAU), nod = [0.08, 0, -0.03, 0.03][i]; for (const s of [-1, 1]) { const x = 0.02 + s * 0.16 * st; hose(ctx, [[0.05, 0.24], [x + 0.02, 0.14], [x, 0.03]], 0.055, O.hot, 0.022); ln(ctx, [[x - 0.12, 0.02], [x + 0.06, 0.02]], 0.05, O.rust); }
    cel(ctx, blob([[0.62, 0.34], [0.40, 0.58], [0.0, 0.66], [-0.34, 0.56], [-0.42, 0.34], [-0.2, 0.16], [0.24, 0.15]], 0.04), B.sky, 0.055); cel(ctx, blob([[0.72, 0.30], [0.30, 0.52], [-0.02, 0.44], [0.2, 0.26]], 0.03), B.blue, 0.04); cel(ctx, blob([[-0.16, 0.50], [-0.24 - nod, 0.80], [-0.36 - nod, 0.92], [-0.52 - nod, 0.78], [-0.44, 0.44]], 0.03), B.sky, 0.05); for (const s of [-1, 1]) cel(ctx, poly([[-0.37, 0.48], [-0.37 + s * 0.13, 0.55], [-0.37 + s * 0.13, 0.41]], 0.03), O.hot, 0.028);
    cel(ctx, poly([[-0.52 - nod, 0.82], [-0.74 - nod, 0.75], [-0.50 - nod, 0.72]], 0.03), O.org, 0.03); cel(ctx, oval(-0.40 - nod, 0.82, 0.075, 0.075, 0, 14), C.cream, 0.025); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(-0.42 - nod, 0.82, 0.028, 0, 7); ctx.fill();
  }),
  rc_spare: S(1.1, 1.1, 0.55, 0.55, 110, 1, (ctx) => { cel(ctx, oval(0, 0, 0.44, 0.44, 0, 40), B.navy, 0.07); cel(ctx, oval(0, 0, 0.33, 0.33, 0, 34), O.org, 0.045); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; cel(ctx, oval(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.065, 0.065, 0, 14), B.navy, 0.025); } cel(ctx, oval(0, 0, 0.09, 0.09, 0, 14), C.cream, 0.03); }),
  rc_ram: S(2.3, 6.4, 1.15, 0.05, 92, 2, (ctx, i) => { // the pile driver, and the pea who rides it down
    hose(ctx, [[0, 2.2], [0.03, 4], [0, 6.6]], 0.09, C.bone, 0.035); const p = poly([[-0.92, 0.04], [0.92, 0.04], [1.0, 0.3], [1.0, 1.1], [0.72, 1.36], [-0.72, 1.36], [-1.0, 1.1], [-1.0, 0.3]], 0.05); pea(ctx, 0, 1.86, 0.52, { face: i ? 'oh' : 'happy', hat: 'helmet', sq: i ? -0.05 : 0.03, legs: [[[-0.25, -0.35], [-0.5, -0.42], [-0.6, -0.62]], [[0.25, -0.35], [0.5, -0.42], [0.6, -0.62]]], arms: [[[-0.42, 0.1], [-0.55, 0.5], [-0.05, 0.86 + i * 0.05]], [[0.42, 0.1], [0.55, 0.5], [0.05, 0.98 + i * 0.05]]] });
    cel(ctx, p, B.deep, 0.08); inside(ctx, p, () => { ctx.fillStyle = B.blue; ctx.fillRect(-1, 0.98, 2, 0.4); ctx.fillStyle = C.cream; ctx.fillRect(-1.1, 0.04, 2.2, 0.22); ctx.fillStyle = O.hot; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(-1.1 + k * 0.36, 0); ctx.lineTo(-0.92 + k * 0.36, 0); ctx.lineTo(-0.80 + k * 0.36, 0.26); ctx.lineTo(-0.98 + k * 0.36, 0.26); ctx.fill(); } }); shape(ctx, p, null, { w: 0.08 }); say(ctx, 'BONK', 0, 0.46, 0.46, C.cream, { fat: 1.35 });
  }),
  rc_mark: S(2.1, 2.1, 1.05, 1.05, 80, 1, (ctx) => { for (const [R, c] of [[0.98, O.hot], [0.72, C.cream], [0.44, O.hot]]) cel(ctx, oval(0, 0, R, R, 0, 50), c, 0.05); for (const a of [0.78, -0.78]) ln(ctx, [[-Math.cos(a) * 0.3, -Math.sin(a) * 0.3], [Math.cos(a) * 0.3, Math.sin(a) * 0.3]], 0.10, C.cream); }),
  rc_hole: S(2.24, 3.2, 1.12, 3.18, 92, 6, (ctx, k) => { // the far side of a gap: broken ties, dark works, and somebody holding on
    const v = Math.floor(k / 2), q = k % 2; ctx.fillStyle = B.night; ctx.fillRect(-1.2, -3.3, 2.4, 3.3); beam(ctx, [-1.3, -0.95], [1.3, -0.95], 0.2, W.dark, 0.05); beam(ctx, [-1.2, -1.0], [1.1, -3.1], 0.2, W.dark, 0.05); beam(ctx, [1.2, -1.0], [-1.1, -3.1], 0.2, W.deep, 0.05);
    if (v === 0) { pea(ctx, 0, -0.98 - q * 0.04, 0.46, { face: 'up', hat: 'hanky', arms: [[[-0.42, 0.1], [-0.75, 0.4], [-0.72, 0.78]], [[0.42, 0.1], [0.75, 0.4], [0.72, 0.78]]] }); }
    if (v === 1) { for (const [x, a, l] of [[-0.62, 0.16 + q * 0.05, 1.0], [0.42, -0.2 - q * 0.05, 0.75]]) { hose(ctx, [[x, -0.2], [x + 0.03, -0.45], [x + a * 0.6, -0.2 - l * 0.55]], 0.05, C.bone, 0.025); ctx.save(); ctx.translate(x + a * 0.6, -0.3 - l * 0.6); ctx.rotate(a * 2); plank(ctx, -0.42, -0.13, 0.84, 0.26, W.lit, W.mid, 0.045, 4); ctx.restore(); } }
    if (v === 2) { for (const [x, y] of [[-0.5, -0.8], [0.45, -1.05]]) for (const s of [-1, 1]) { cel(ctx, oval(x + s * 0.12, y, 0.10, 0.12 * (q && x > 0 ? 0.2 : 1), 0, 16), C.cream, 0.03); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(x + s * 0.12, y + 0.04, 0.04, 0, 7); ctx.fill(); } }
    for (let i = 0; i < 3; i++) { const x = -1.12 + i * 0.75; cel(ctx, poly([[x, 0.05], [x + 0.72, 0.05], [x + 0.70, -0.22 - (i % 2) * 0.05], [x + 0.5, -0.30], [x + 0.42, -0.22], [x + 0.2, -0.34], [x + 0.03, -0.24]], 0.04), W.lit, 0.05, i); }
  }, { cols: 6 }),
  rc_lip: S(2.2, 0.5, 1.1, 0, 90, 1, (ctx) => { ctx.fillStyle = C.ink; ctx.fillRect(-2, -1, 4, 3); ctx.fillStyle = C.cream; ctx.fillRect(-2, 0.05, 4, 0.4); ctx.fillStyle = O.hot; for (let k = -1; k < 6; k++) { ctx.beginPath(); ctx.moveTo(-1.1 + k * 0.44, 0.05); ctx.lineTo(-0.88 + k * 0.44, 0.05); ctx.lineTo(-0.66 + k * 0.44, 0.45); ctx.lineTo(-0.88 + k * 0.44, 0.45); ctx.fill(); } }, { boil: 0 }),
  rc_warn: S(1.3, 2.9, 0.65, 0.08, 70, 2, (ctx, i) => { beam(ctx, [0, 0], [0.02, 1.6], 0.12, W.lit, 0.045); const p = poly([[-0.55, 1.55], [0.55, 1.55], [0, 2.5]], 0.05); cel(ctx, p, O.hot, 0.06); say(ctx, '!', 0, 1.66, 0.52, C.cream, { fat: 1.2 }); cel(ctx, oval(0, 2.6, 0.14, 0.14, 0, 16), i ? '#fff6df' : O.org, 0.04); }),
};

// ================================================================ the ride: its hills and its corners, all by how far through it he is
const HILL = keys([[0, 0.0002], [0.035, 0.0006], [0.075, 0.0025], [0.175, 0.0027], [0.225, -0.0014], [0.265, -0.0021], [0.30, -0.0012], [0.335, 0.0024], [0.375, 0.0022], [0.415, -0.0016], [0.455, -0.0018], [0.495, 0.0016], [0.54, -0.0016], [0.585, 0.0006], [0.70, 0.0008], [0.745, -0.0018], [0.79, 0.0021], [0.835, -0.0017], [0.88, 0.0012], [0.94, -0.0006], [1, -0.0009]]);
const CORNER = keys([[0, 0], [0.365, 0], [0.41, 0.0021], [0.455, 0.0021], [0.505, -0.0023], [0.56, -0.0023], [0.605, 0], [0.71, 0], [0.76, -0.0015], [0.80, -0.0015], [0.85, 0.0014], [0.90, 0], [1, 0]]);
const PITCH = keys([[0, 0], [0.04, -3], [0.08, -15], [0.18, -15], [0.24, 2], [0.30, 19], [0.345, 3], [0.40, -5], [0.45, 9], [0.50, -3], [0.55, 9], [0.60, -2], [0.70, -2], [0.75, 11], [0.80, -6], [0.845, 9], [0.90, 0], [1, 0]]); // how far the horizon stands above or below its place, in metres at the backdrop
const TURN = keys([[0, 0], [0.39, 0], [0.48, -15], [0.60, 7], [0.72, 7], [0.80, 13], [0.88, 0], [1, 0]]);
const DROP = keys([[0, -2.6], [0.04, -3.4], [0.23, -14], [0.275, -15], [0.345, -4.2], [0.42, -8], [0.49, -5], [0.55, -8], [0.62, -5.5], [0.74, -11], [0.79, -5], [0.84, -9], [0.90, -6], [1, -3.5]]); // the park, under the track
const DUSK = keys([[0, 0], [0.25, 0.12], [0.45, 0.42], [0.62, 0.78], [0.76, 1], [1, 1]]);
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const DAY = { gloom: [0.74, 0.70, 0.76], haze: [0.96, 0.70, 0.62], key: [1, 0.99, 0.97] }, NIGHT = { gloom: [0.42, 0.62, 0.78], haze: [0.10, 0.42, 0.62], key: [1, 0.97, 0.96] };
const look = { inkA: [0.03, 0.20, 0.62], inkB: [0.98, 0.40, 0.08], ...structuredClone(DAY), far: [46, 138], bend: [0, 0.0002], spot: 0.8 };
const now0 = { u: 0, hill: 0, corner: 0, pitch: 0, turn: 0, dusk: 0 };
const through = (now) => { const r = now.game?.sim?.ride; return r?.id === 'coaster' ? clamp((now.s - r.from) / (r.to - r.from)) : null; };
const is = (info, t) => Math.floor(t * info.count) === info.k;

export default {
  id: 'coaster', look,
  sky(place) {
    Object.assign(now0, { u: 0, hill: 0, corner: 0, pitch: 0, turn: 0, dusk: 0 }); Object.assign(look, structuredClone(DAY));
    // the backdrop does not bend with the track; it tips as he goes over the hills
    const hang = (c, x, y, k = 1, more) => { const z = c.z; c.act = (q, now) => { q.x = x + now0.turn * k - now0.corner * z * z; q.y = y + now0.pitch * k - now0.hill * z * z; more?.(q, now); }; return c; }, far = { paint: 0.35, haze: -0.95 };
    const sky = front(place, 'rc_sky', 0, 0, 128, 112, 170, { haze: -0.95, ty: 1 }), y0 = sky.y; sky.act = (q) => { q.x = -28 * q.sx + 0 * now0.turn - now0.corner * 128 * 128 + 28 * q.sx; q.y = y0 - 6 + now0.pitch - now0.hill * 128 * 128 - now0.dusk * 78; };
    hang(place('rc_sun', 0, 0, 124, { haze: -0.95, scale: 1.15 }), 4, 0, 1, (q, now) => { q.y += 21 - now0.u * 74; q.roll = 0.05 * Math.sin(now.t * 0.7); });
    hang(place('rc_moon', 0, 0, 124, { haze: -0.95, scale: 0.72 }), -21, 0, 1, (q) => { q.y += -26 + 66 * clamp((now0.u - 0.42) / 0.36); });
    for (let i = 0; i < 6; i++) { const w = 100, v = 0.5 + i * 0.16, x0 = i * 17; hang(place('rc_cloud', 0, 0, 122 - i * 3, { haze: -0.80, cell: i, scale: 1.5 + (i % 3) * 0.55, paint: 0.25, sx: undefined }), 0, 0, 0.9, (q, now) => { q.x += ((x0 + now.t * v) % w) - w / 2; q.y += 17 + (i * 11) % 34 + 34 * clamp((now0.u - 0.68) * 7) * (0.5 + (i % 3) * 0.4); }); }
    // the big wheel comes nearer all through the ride
    const W0 = { x: 15, y: 16 }, size = () => 0.34 + 0.62 * now0.u ** 1.6, wheelAt = (z) => ({ x: lerp(W0.x, 9, now0.u) + now0.turn - now0.corner * z * z, y: 20 * size() - 3 + now0.pitch - now0.hill * z * z });
    place('rc_stand', 0, 0, 113, { haze: -0.8, act: (q) => { const p = wheelAt(113), k = size(); q.sx = q.sy = k; q.x = p.x; q.y = p.y - 21 * k; } });
    place('rc_wheel', 0, 0, 112, { haze: -0.8, act: (q, now) => { const p = wheelAt(112), k = size(); q.sx = q.sy = k; q.x = p.x; q.y = p.y; q.roll = now.t * 0.16; } });
    for (let i = 0; i < 12; i++) place('rc_cabin', 0, 0, 111, { haze: -0.8, cell: i, act: (q, now) => { const p = wheelAt(111), k = size(), a = now.t * 0.16 + i / 12 * TAU; q.sx = q.sy = k; q.x = p.x + Math.cos(a) * 19.2 * k; q.y = p.y + Math.sin(a) * 19.2 * k; q.roll = 0.1 * Math.sin(now.t * 2 + i); } });
    for (const x of [-64, 0, 64]) hang(place('rc_far', 0, 0, 108, { ...far, haze: -0.72 }), x, -2);
    front(place, 'rc_ground', 0, -80, 107, 130, 70, { haze: -0.55, paint: 0.6, act: (q) => { q.y = -84 + now0.pitch - now0.hill * 107 * 107; } });
    for (let i = 0; i < 3; i++) for (const x of [-60, -20, 20, 60]) hang(place('rc_trees', 0, 0, 106.5 - i, { ...far, cell: i, sx: 2.6, sy: 2.6, haze: -0.66 + i * 0.04 }), x + i * 13 - 12, -14 - i * 11);
    // fireworks, on the beat
    for (let i = 0; i < 7; i++) place('rc_burst', 0, 0, 104, { kind: 'glow', gain: 0, act: (q, now) => { const b = (now.beat + i * 0.8) / 4, n = Math.floor(b), f = (b - n) * 4 / 2.1, r = Math.sin(n * 12.98 + i * 78.2) * 43758.5, h = r - Math.floor(r), h2 = (r * 7.3) - Math.floor(r * 7.3), on = clamp((now0.u - 0.755) * 30); q.on = on > 0 && f < 1; if (!q.on) return; q.cell = Math.min(5, Math.floor(f * 6)); q.gain = 1.55 * on; const k = 3.2 + 2.6 * h2; q.sx = q.sy = k; q.x = (h - 0.5) * 66 + now0.turn - now0.corner * 104 * 104; q.y = 13 + h2 * 24 + now0.pitch - now0.hill * 104 * 104; q.roll = h; } });
    // a train on the line beside his, whenever there is one
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) place(i ? 'rc_row' : 'rc_run', s * 9.6, -3.1, 60, { fps: 9, act: (q, now) => { const p = (now.t * 0.115 + (s > 0 ? 0.5 : 0)) % 1, z = 128 - p * 190; q.z = z + i * 1.7; q.y = (i ? -2.2 : -3.35); q.on = q.z > -4 && z < 122 && beside(now0.u + z / (now.game?.sim ? now.game.sim.ride.to - now.game.sim.ride.from : 1000)) && beside(now0.u); } });
  },
  gate(place) {
    for (const s of [1, -1]) place('rc_gate', 0, 0, 0, { sx: s }); place('rc_title', 0, 8.7, -0.3, { fps: 5 });
    for (const s of [-1, 1]) { place('rc_flag', s * 4.6, 10.0, -0.2, { fps: 9, scale: 0.8, sx: s * 0.8 }); }
  },
  floor(place, z, len, x0, x1, s, g) {
    if (g?.chain) for (const x of [-LANE, 0, LANE]) if (x > x0 && x < x1) lay(place, 'rc_chain', x, 0.05, z, 0.3, len, { per: 0.9, tx: 1, act: (q, now) => { q.oy = (s + z) / 0.9 - now.t * 3.2; } });
    const a = Math.max(x0, -3.3), b = Math.min(x1, 3.3); if (b - a > 0.05) lay(place, 'rc_deck', (a + b) / 2, 0, z, b - a, len, { perX: 6.6, per: 6.4, oy: (s + z) / 6.4 });
    if (x0 < -3.31) lay(place, 'rc_edge', -3.5, 0.02, z, 0.42, len, { per: 3.2, tx: 1, oy: (s + z) / 3.2 }); if (x1 > 3.31) lay(place, 'rc_edge', 3.5, 0.02, z, 0.42, len, { per: 3.2, tx: 1, oy: (s + z) / 3.2 });
  },
  segment(place, k, rnd, info, g) {
    const t = info.t, G = DROP(t), night = DUSK(t), odd = k % 2 ? 1 : -1;
    // the works he runs on
    for (const s of [-1, 1]) { place('rc_rail', s * 3.86, 0, 6, { yaw: -Math.PI / 2, long: true, paint: 0.3 }); place('rc_truss', s * 3.74, -0.05, 6, { yaw: -Math.PI / 2, long: true, paint: 0.7 }); }
    for (const [s, z] of [[-1, 2], [1, 8]]) { const c = place('rc_lamp', s * 4.0, 0.9, z, { cell: 0 }), n = k * 2 + (s > 0 ? 1 : 0); c.act = (q, now) => { q.cell = (Math.floor(now.beat) + n) % 2 || night > 0.6 ? 1 : 0; }; if (night > 0.5) place('rc_glow', s * 4.0, 3.1, z - 0.1, { kind: 'glow', scale: 1.1, gain: 0.55 }); }
    // the park below
    // it lies flat whatever the track does: undo most of the bend for it
    const flat = (c) => { const y = c.y, tilt = c.tilt, z = c.z, floor = tilt < -1; c.act = (q, now) => { const d = Math.max(0, g.s + z + (floor ? 6 : 0) - now.s), k = now0.hill > 0 ? 0.88 : 0.4; q.y = y - now0.hill * k * d * d + (floor ? now0.hill * k * 2 * d * 6 : 0); if (floor) q.tilt = tilt - Math.atan(2 * now0.hill * k * d); }; return c; };
    flat(lay(place, 'rc_ground', 0, G - 6.5, 0, 90, 12.3, { perX: 16, per: 12, paint: 0.8, gain: 0.9 }));
    for (const s of [-1, 1]) { flat(place('rc_trees', s * (15.5 + rnd() * 1.5), G + rnd() * 1.6, 2 + rnd() * 3 + (s > 0 ? 4 : 0), { cell: Math.floor(rnd() * 2), sx: s * (1.25 + rnd() * 0.25), sy: 1.15, paint: 0.7, long: false })); if (rnd() < 0.6) flat(place('rc_trees', s * (34 + rnd() * 5), G + 1.5 + rnd() * 2, 9, { cell: Math.floor(rnd() * 2), sx: s * 1.5, sy: 1.25, paint: 0.75 })); }
    if (rnd() < 0.62) { const s = odd, v = Math.floor(rnd() * 4), c = place('rc_tents', s * (9.5 + rnd() * 8), G + 0.6 + rnd() * 1.4, 9.4, { cell: v, scale: 1.0 + rnd() * 0.5, paint: 0.55 }); flat(c); }
    // clouds and birds at eye level, up where the hills are high
    if (G < -7.5 && rnd() < 0.55) { const s = rnd() < 0.5 ? -1 : 1, y = -1 + rnd() * 6, x = s * (11 + rnd() * 9), v = 0.3 + rnd() * 0.5; place('rc_cloud', x, y, 7, { cell: Math.floor(rnd() * 2), scale: 0.8 + rnd() * 0.6, paint: 0.3, act: (q, now) => { q.x = x + Math.sin(now.t * v * 0.4 + k) * 1.5; } }); }
    if (G < -5.5 && rnd() < 0.4) { const s = rnd() < 0.5 ? -1 : 1, n = 2 + Math.floor(rnd() * 2), y = 4 + rnd() * 4; for (let i = 0; i < n; i++) place('rc_bird', 0, 0, 5 + i, { fps: 9, phase: i * 0.31, act: (q, now) => { q.x = s * (6.5 + i * 1.1) + 1.3 * Math.sin(now.t * 0.6 + k + i); q.y = y + i * 0.55 + 0.4 * Math.sin(now.t * 1.3 + i); } }); }
    const sign = (tt, i, z = 6) => { if (!is(info, tt)) return; place('rc_yoke', 0, 0, z, { paint: 0.25 }); const c = place('rc_sign', 0, 8.75, z - 0.15, { cell: i }); c.act = (q, now) => { q.roll = 0.012 * Math.sin(now.t * 1.7 + i); }; };
    const pal = (x, y, z, v = Math.floor(rnd() * 3), sc = 1) => { const c = place('rc_pea', x, y, z, { from: v * 3, count: 3, scale: sc, fps: 5, paint: 0.15 }); return c; };
    const crew = (s) => { for (let i = 0; i < 3; i++) pal(s * (4.75 + (i % 2) * 0.25), -0.02, 2.5 + i * 3); }; // the carpenters forgot
    const over = (z, fast, dir, tall = 0) => { // a line crossing above, with a train on it
      for (const s of [1, -1]) place('rc_portal', 0, tall, z, { sx: s, paint: 0.35 }); for (const s of [-1, 1]) place('rc_track', s * 18.2, 12.95 + tall, z, { paint: 0.45 }); for (let i = 0; i < 4; i++) { const c = place('rc_car', 0, 13.35 + tall, z - 0.1, { from: i ? 0 : 3, count: 3, fps: 8, sx: dir, paint: 0.1 }); c.act = (q, now) => { const L = 74, p = ((now.t * fast + k * 17) % L + L) % L; q.x = dir * (L / 2 - p + i * 4.2); q.on = Math.abs(q.x) < 26; }; } };
    // ---- the station and the lift hill
    if (t < 0.215) {
      if (k > 0) for (const s of [-1, 1]) if ((k + (s > 0 ? 1 : 0)) % 2 === 0) place('rc_flag', s * 4.5, 0, 5, { fps: 9, sx: s, phase: k * 0.2 }); g.chain = t > 0.03;
      if (k > 1 && k % 3 === 2) for (const s of [-1, 1]) place('rc_tower', s * 7.7, -8.5, 7, { paint: 0.5, sx: s }); if (k > 1 && k % 4 === 1) { const c = place('rc_winch', odd * 6.1, 0.2, 5, { fps: 8, sx: odd }); void c; }
      if (k > 1 && k % 4 === 3) crew(-odd);
    }
    sign(0.055, 5); sign(0.105, 2); sign(0.145, 1); sign(0.205, 0);
    // ---- the top, and the first drop
    if (is(info, 0.285)) { place('rc_photo', 5.9, 0.2, 5, { act: (q, now) => { q.cell = now.hit > 0.55 ? 1 : 0; } }); place('rc_glow', 4.9, 3.2, 4.9, { kind: 'glow', scale: 3, act: (q, now) => { q.gain = now.hit > 0.55 ? 1.6 : 0; } }); } sign(0.31, 4); if (is(info, 0.255)) for (const s of [-1, 1]) place('rc_flag', s * 4.4, 0, 6, { fps: 10, sx: s * 1.3, sy: 1.3 }); if (is(info, 0.275)) { sign(0.275, 3); }
    // ---- the line beside his: laid along, on its own legs
    if (beside(t)) for (const s of [-1, 1]) { lay(place, 'rc_deck', s * 9.6, -3.4, 0, 2.2, SEG, { perX: 6.6, per: 6.4, paint: 0.3 }); place('rc_tower', s * 9.6, -18.4, 6, { paint: 0.7, scale: 1 }); if (k % 3 === (s > 0 ? 0 : 1)) for (const q of [-0.75, 0.75]) pal(s * 9.6 + q, -3.5, 1, undefined, 0.9); }
    // ---- the figure of eight, through the trestle
    if (t > 0.365 && t < 0.60) { if (k % 3 === 0) over(6, 15 + (k % 2) * 4, odd, k % 2 ? 0 : 1.2); else { place('rc_tower', odd * 7.8, -8, 4, { paint: 0.55 }); if (k % 3 === 1) { pal(-6.1, 2.35, 3); pal(6.2, 2.35, 3); for (const s of [-1, 1]) place('rc_track', s * 11.8, 2.45, 3.1, { paint: 0.5 }); } } }
    // ---- the loops
    const ring = (z, n, dir, back) => { for (let d = 0; d <= back; d++) for (const sx of [1, -1]) for (const sy of [1, -1]) place('rc_ring', 0, 7.6, z + d * 1.5, { sx, sy, paint: 0.25 + d * 0.25 }); for (let i = 0; i < n; i++) { const c = place('rc_car', 0, 0, z + (back ? 0.7 : -0.12), { from: i ? 0 : 3, count: 3, fps: 8, sx: dir }); c.act = (q, now) => { const a = dir * (now.t * 1.25 + k * 0.9) - dir * i * 0.39 - Math.PI / 2; q.x = Math.cos(a) * 10.4; q.y = 7.6 + Math.sin(a) * 10.4; q.roll = a + Math.PI / 2; }; } };
    if (is(info, 0.625)) { ring(6, 4, 1, 1); for (const s of [-1, 1]) place('rc_tower', s * 15, -8, 7, { paint: 0.5, sy: 1.5 }); } if (is(info, 0.655)) sign(0.655, 5);
    { const a = Math.floor(0.68 * info.count); if (k >= a && k < a + 5) ring(6, 3, (k - a) % 2 ? -1 : 1, 0); }
    // ---- night, bulbs, fireworks
    if (t > 0.745) { if (k % 2 === 0) { place('rc_bulbs', 0, 11.1, 6, { fps: 4 }); for (const s of [-1, 1]) place('rc_flag', s * 6.9, 6.2, 6.1, { fps: 9, sx: s, paint: 0.2 }); for (const s of [-1, 1]) place('rc_tower', s * 7.4, -4, 6.2, { paint: 0.45, sx: s * 0.6 }); } if (is(info, 0.765)) over(8, 17, odd, 0); if (k % 4 === 3) crew(odd); }
    sign(0.80, 6); sign(0.90, 7);
  },
  item(it, place, g) {
    const v = (n) => Math.floor(it.rnd * n * 0.9999), z0 = 0;
    if (it.kind === 'hop') { place('rc_hop', 0, 0, z0, { cell: v(3) }); shade(place, 0, 0, 2.3); }
    else if (it.kind === 'duck') { place('rc_duck', 0, 0, 0, { cell: v(2), act: (q, now) => { q.y = Math.max(0, -0.4 - g.d) * 2.6; q.on = now.y < 3 || g.d > 1; } }); // up and out of the way once he is under it
      shade(place, 0, 0, 2.2, 0.7); }
    else if (it.kind === 'bar') { place('rc_bar', 0, 0, 0); shade(place, 0, 0, 2.3, 0.6); }
    else if (it.kind === 'wall') { place('rc_wall', 0, 0, 0, { from: v(3) * 2, count: 2, fps: 4 }); shade(place, 0, 0, 2.5, 1.1); }
    else if (it.kind === 'block') {
      const n = Math.max(1, Math.round(it.len / 3.6)); lay(place, 'rc_cover', 0, TOP, 0, 2, it.len, { ty: n, tx: 1 }); for (const s of [-1, 1]) side(place, 'rc_flank', s, 0, 0, it.len, TOP, s, { tx: n, ty: 1 });
      place('rc_nose', 0, 0, -0.03, { cell: it.ramp ? 0 : 1 }); if (it.ramp) ramp(place, 'rc_ramp', 0, 0, 1.9, TOP + 0.02); shade(place, 0, it.ramp ? -4 : 0, 2.6, 1);
    } else if (it.kind === 'mover') {
      const len = it.len, bob = (y, q0) => (q, now) => { q.y = y + 0.05 * Math.abs(Math.sin(now.t * 11 + q0)); q.roll = 0.025 * Math.sin(now.t * 9 + it.rnd * 9); };
      for (const s of [-1, 1]) side(place, 'rc_flank', s * 0.98, 0, 0.05, len, 1.55, s, { tx: 2, ty: 1 }); lay(place, 'rc_lip', 0, 1.36, 0.1, 1.9, len - 0.1, { per: 0.5, tx: 1, gain: 0.45 });
      for (let i = 0; i < 4; i++) place('rc_row', 0, 1.35, 1.25 + i * 1.5 + (i > 1 ? 0.5 : 0), { fps: 10, phase: i * 0.4, act: bob(1.3, i) }); place('rc_run', 0, 0, 0, { fps: 10, act: bob(0, 0) }); place('rc_glow', 0, 0.85, -0.25, { kind: 'glow', scale: 1.5, act: (q, now) => { q.gain = 0.75 + 0.35 * now.hit; } }); shade(place, 0, -0.1, 2.6, 1.3);
    } else if (it.kind === 'sweep') { if (it.rnd < 0.6) place('rc_pigeon', 0, 0, 0, { fps: 9, scale: 1.0, act: (q) => { const was = q.was ?? g.x; if (Math.abs(g.x - was) > 0.001) q.sx = g.x > was ? -1 : 1; q.was = g.x; } }); else place('rc_spare', 0, 0.44, 0, { act: (q) => { q.roll = -g.x / 0.42; } }); shade(place, 0, 0, 1.1, 0.6); }
    else if (it.kind === 'slam') { const m = lay(place, 'rc_mark', 0, 0.03, -0.75, 2, 1.7, { kind: 'cut' }); void m; place('rc_ram', 0, 0, 0, { act: (q) => { q.y = g.lift; q.cell = g.lift < 1 ? 1 : 0; } }); const c = shade(place, 0, 0, 2.2, 1); c.act = (q) => { q.gain = 1; q.y = 0.05; const k = 1.1 - g.lift * 0.16; q.sx = 2.2 * k / q.batch.sheet.w; }; }
    else if (it.kind === 'pit') {
      const lanes = it.wide === 3 ? [-LANE, 0, LANE] : [0]; lanes.forEach((x, i) => { place('rc_hole', x, 0, 1.76, { from: ((v(3) + i) % 3) * 2, count: 2, fps: 3 }); lay(place, 'rc_lip', x, 0.025, -2.25, 2.2, 0.5, { tx: 1, ty: 1 }); });
      if (it.wide === 3) for (const s of [-1, 1]) { place('rc_warn', s * 4.0, 0, -1.9, { fps: 4 }); place('rc_hole', s * 3.5, 0, 1.77, { cell: 4, sx: 0.36 }); lay(place, 'rc_lip', s * 3.5, 0.03, -2.25, 0.4, 0.5, { tx: 0.2, ty: 1 }); } else for (const s of [-1, 1]) side(place, 'rc_lip', s * 1.1, -1.6, -1.75, 3.5, 1.58, -s, { tx: 1, ty: 0.05, gain: 0.35 });
    }
  },
  update(now, turn) {
    const u = through(now); if (u == null) return; Object.assign(now0, { u, pitch: PITCH(u), turn: TURN(u), dusk: DUSK(u) });
    // small dips between the big ones; never so sharp a crest that what stands on it cannot be seen coming
    const dip = 0.00035 * Math.sin(now.s * 0.045) * clamp(u * 12) * clamp((1 - u) * 12); now0.hill = Math.max(-0.0022, HILL(u) + dip); now0.corner = CORNER(u);
    turn.bend[0] = now0.corner; turn.bend[1] = now0.hill; turn.roll = -now0.corner * 34 + 0.006 * Math.sin(now.t * 2.3);
    const d = now0.dusk; for (const n in DAY) look[n] = mix(DAY[n], NIGHT[n], d); look.spot = 0.75 + 0.25 * d;
  },
};
function beside(t) { return (t > 0.10 && t < 0.24) || (t > 0.77 && t < 0.93); }
void PATH;
