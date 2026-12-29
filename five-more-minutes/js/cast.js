// The cast. Every figure is a puppet: one function that draws it from a pose, and clips that are nothing but pose maths.
// Metres, y up, the feet stand on (0, 0). Everything that hangs or wobbles (cheeks, belly, cowlick, sweet, bags) runs a beat
// behind the thing it hangs on; that is most of the acting.
//
// The lollipop: a `<clip>_pop` sheet runs the SAME drawing as `<clip>`, but keeps only the sweet and then rubs out whatever is
// drawn over it afterwards (see `candy`). So the two always fit, whatever the pose does.
import { C, clamp, hand, hose, inside, lerp, line, noise1, oval, poly, resample, rng, shape, sheet, smooth, spline } from './ink.js';

const TAU = Math.PI * 2, cos = Math.cos, sin = Math.sin;
const mix2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
const add = (a, x, y) => [a[0] + x, a[1] + y];
const rot = (p, a, o = [0, 0]) => { const x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * cos(a) - y * sin(a), o[1] + x * sin(a) + y * cos(a)]; };
/** Rubber through `keys` ([t, a, b, c...]), t in 0..1. `loop`: the last key runs into the first. */
function keyed(keys, t, loop = false) {
  const n = keys.length, m = keys[0].length;
  if (loop) t = ((t % 1) + 1) % 1; else t = clamp(t, keys[0][0], keys[n - 1][0]);
  const g = (i) => loop ? (i < 0 ? [keys[n + i][0] - 1, ...keys[n + i].slice(1)] : i >= n ? [keys[i - n][0] + 1, ...keys[i - n].slice(1)] : keys[i]) : keys[Math.max(0, Math.min(n - 1, i))];
  let i = -1; while (i < n - 1 && g(i + 1)[0] <= t) i++;
  if (!loop) i = Math.min(Math.max(i, 0), n - 2);
  const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), h = c[0] - b[0] || 1, k = clamp((t - b[0]) / h), out = [];
  for (let q = 1; q < m; q++) {
    const m1 = (c[q] - a[q]) / ((c[0] - a[0]) || 1) * h, m2 = (d[q] - b[q]) / ((d[0] - b[0]) || 1) * h, k2 = k * k, k3 = k2 * k;
    out.push((2 * k3 - 3 * k2 + 1) * b[q] + (k3 - 2 * k2 + k) * m1 + (-2 * k3 + 3 * k2) * c[q] + (k3 - k2) * m2);
  }
  return out;
}
const wave = (p, late = 0) => cos(TAU * (p - late)); // 1 at p = late
/** A ribbon: a centre line with a width, as a closed outline. */
function ribbon(c, w, step = 0.02) {
  const p = spline(c, false, step), a = [], b = [], n = p.length;
  for (let i = 0; i < n; i++) {
    const q = p[Math.max(0, i - 1)], r = p[Math.min(n - 1, i + 1)], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1, h = w(i / (n - 1));
    a.push([p[i][0] - dy / l * h, p[i][1] + dx / l * h]); b.push([p[i][0] + dy / l * h, p[i][1] - dx / l * h]);
  }
  return [...a, ...b.reverse()];
}
const at = (ctx, x, y, r, k, f) => { ctx.save(); ctx.translate(x, y); if (r) ctx.rotate(r); if (k) { if (Array.isArray(k)) ctx.scale(k[0], k[1]); else ctx.scale(k, k); } f(); ctx.restore(); };
const dot = (ctx, x, y, rx, ry, col, r = 0) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, r, 0, 7); ctx.fill(); };

// ------------------------------------------------------------------------------------------------ the lollipop
export const RAINBOW = ['#ee2a2f', '#ff8a14', '#ffdc1e', '#35c046', '#1c86ee', '#8b3ed6'];
export const POP_R = 0.225;
/** The sweet itself, at (0, 0). `tw`: how far it has been twirled. */
function sweet(ctx, tw = 0, R = POP_R) {
  const rim = oval(0, 0, R, R, tw, 56);
  shape(ctx, rim, RAINBOW[0], { w: R * 0.17, vary: 0.15, mis: 0, boil: 0.003 });
  inside(ctx, oval(0, 0, R * 0.945, R * 0.945, 0, 56), () => {
    // six arms that wind in to the middle
    const N = 6, turn = 2.5, st = 26;
    for (let k = 0; k < N; k++) {
      const edge = (o) => Array.from({ length: st + 1 }, (_, i) => { const q = i / st, r = R * (1 - q) * 1.02, g = tw + (k + o) / N * TAU + turn * Math.pow(q, 1.25); return [cos(g) * r, sin(g) * r]; });
      const a = edge(0), b = edge(1.04).reverse();
      ctx.fillStyle = RAINBOW[k]; ctx.beginPath(); a.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      const g0 = tw + k / N * TAU; ctx.lineTo(0, 0); b.forEach((p) => ctx.lineTo(p[0], p[1]));
      for (let i = 6; i >= 0; i--) { const g = g0 + i / 6 * 1.04 / N * TAU; ctx.lineTo(cos(g) * R * 1.02, sin(g) * R * 1.02); }
      ctx.fill();
    }
    ctx.lineWidth = R * 0.10; ctx.strokeStyle = 'rgba(40,0,50,.20)'; ctx.beginPath(); ctx.arc(0, 0, R * 0.95, -2.2, 0.6); ctx.stroke(); // the far edge turns away
  }, 0);
  // wet shine
  line(ctx, Array.from({ length: 12 }, (_, i) => { const g = 1.75 + i / 11 * 1.0; return [cos(g) * R * 0.70, sin(g) * R * 0.70]; }), { w: R * 0.17, color: '#ffffff', taper: [0.5, 0.5], boil: 0.001, vary: 0.1 });
  dot(ctx, cos(1.42) * R * 0.71, sin(1.42) * R * 0.71, R * 0.075, R * 0.075, '#ffffff');
}
/** Which half of the pair is being painted. */
let layer = 'boy';
/** Lays the sweet at (x, y). Must be called outside any inner save(), so that the rubbing out lasts. */
function candy(ctx, x, y, r, tw, k = 1) {
  if (layer !== 'pop') return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 9999, 9999); ctx.restore();
  at(ctx, x, y, r, k, () => sweet(ctx, tw));
  ctx.globalCompositeOperation = 'destination-out';
}
const pair = (name, art, popPpm) => ({ // popPpm: the sweet is a plain round thing and can be coarser than the boy
  [name]: () => { const a = art(); const d = a.draw; return { ...a, trim: true, draw: (c, i) => { layer = 'boy'; d(c, i); } }; },
  [`${name}_pop`]: () => { const a = art(); const d = a.draw; return { ...a, ppm: popPpm ?? a.ppm, trim: true, draw: (c, i) => { layer = 'pop'; d(c, i); layer = 'boy'; } }; },
});
const cel = (art) => () => ({ ...art(), trim: true });

// ------------------------------------------------------------------------------------------------ the boy
const SKIN = C.peach, HAIR = C.umber;

/** A small fat hand, fingers along +x. `fist` closes it round a stick that runs up +y. */
function paw(ctx, x, y, r, k = 1, fist = false) {
  at(ctx, x, y, r, k, () => {
    if (fist) {
      shape(ctx, spline([[-0.065, -0.05], [0.0, -0.075], [0.065, -0.05], [0.078, 0.005], [0.06, 0.06], [0, 0.075], [-0.062, 0.058], [-0.08, 0.0]], true, 0.012), SKIN, { w: 0.026 });
      for (const q of [-0.025, 0.02]) line(ctx, [[0.02, q], [0.073, q + 0.004]], { w: 0.016, taper: [0.3, 1] });
    } else {
      shape(ctx, spline([[-0.03, 0.05], [0.03, 0.062], [0.05, 0.115], [0.085, 0.108], [0.085, 0.055], [0.145, 0.045], [0.15, 0.005], [0.158, -0.035], [0.12, -0.062], [0.04, -0.068], [-0.03, -0.05]], true, 0.012), SKIN, { w: 0.026 });
      line(ctx, [[0.148, 0.004], [0.10, 0.004]], { w: 0.014, taper: [1, 0.3] });
    }
  });
}
/** A shoe from behind: `sole` 0 stands on its heel, 1 shows us its whole sole. `s` side, `k` size (near feet are bigger). */
function heel(ctx, x, y, sole, r, k, s, col = C.brick, tab = C.cream) {
  at(ctx, x, y, r, k, () => {
    if (sole < 0.28) {
      const up = spline([[-0.088, 0.03], [-0.082, 0.10], [-0.05, 0.145], [0.05, 0.145], [0.082, 0.10], [0.088, 0.03], [0, 0.015]], true, 0.015);
      shape(ctx, up, col, { w: 0.030 });
      line(ctx, [[0, 0.05], [0, 0.13]], { w: 0.034, color: tab, taper: [1, 1] });
      shape(ctx, spline([[-0.10, 0.0], [-0.102, 0.035], [0, 0.045], [0.102, 0.035], [0.10, 0.0], [0, -0.01]], true, 0.015), C.bone, { w: 0.026 });
    } else {
      const h = 0.05 + 0.095 * sole, c = 0.075;
      shape(ctx, spline([[-0.083, c - h * 0.72], [-0.112, c + h * 0.35], [-0.07, c + h], [0.07, c + h], [0.112, c + h * 0.35], [0.083, c - h * 0.72], [0, c - h * 0.98]], true, 0.015), col, { w: 0.032 });
      const in_ = spline([[-0.052, c - h * 0.55], [-0.076, c + h * 0.35], [-0.045, c + h * 0.74], [0.045, c + h * 0.74], [0.076, c + h * 0.35], [0.052, c - h * 0.55], [0, c - h * 0.72]], true, 0.012);
      shape(ctx, in_, C.bone, { w: 0.016 });
      if (sole > 0.5) inside(ctx, in_, () => { for (const q of [0.52, 0.28, 0.04]) line(ctx, [[-0.07, c + h * q], [0, c + h * (q + 0.07)], [0.07, c + h * q]], { w: 0.014 }); line(ctx, [[-0.06, c - h * 0.24], [0.06, c - h * 0.24]], { w: 0.018 }); });
    }
  });
}
/** A lock of hair: root, angle, length, bend, fat. */
function lock(ctx, x, y, a, l, bend, fat, col = HAIR, shine = true) {
  const p = Array.from({ length: 5 }, (_, i) => { const q = i / 4, g = a + bend * q; return [x + cos(a) * 0 + l * q * cos(lerp(a, g, 0.8)), y + l * q * sin(lerp(a, g, 0.8))]; });
  const o = ribbon(p, (t) => fat * (t < 0.25 ? lerp(0.85, 1, t / 0.25) : Math.max(0.05, 1 - Math.pow((t - 0.25) / 0.75, 1.3))), 0.012);
  shape(ctx, o, col, { w: 0.028, vary: 0.3 });
  if (shine) line(ctx, spline(p.slice(1, 4), false, 0.012), { w: fat * 0.42, color: C.coral, taper: [0.2, 0.2] });
}
/** Hoops round a barrel: stripes that follow the belly. */
function hoops(ctx, cx, y0, y1, n, half, sag, col, seed = 0) {
  for (let i = 0; i < n; i++) {
    const y = lerp(y0, y1, i / (n - 1));
    line(ctx, spline([[cx - half, y + sag * 0.9], [cx - half * 0.5, y + sag * 0.22], [cx, y], [cx + half * 0.5, y + sag * 0.22], [cx + half, y + sag * 0.9]], false, 0.03), { w: 0.056, color: col, taper: [1, 1], vary: 0.12, seed: seed + i, boil: 0.004 });
  }
}
/** The back of his head, at its own (0, 0) = the middle of the skull. ck: how far the cheeks hang; cow: which way the cowlick blows. */
function headBack(ctx, o = {}) {
  const ck = o.ck ?? 0, turn = o.turn ?? 0;
  // cheeks and ears stick out on both sides: this is the bit you would know him by
  for (const s of [-1, 1]) {
    const w = s * turn; // the side he turns to shows more cheek
    shape(ctx, oval(s * (0.218 + 0.035 * w), -0.090 + ck * 0.9, 0.112 + 0.015 * w, 0.096 - ck * 0.4, s * 0.3, 30), SKIN, { w: 0.036 });
    line(ctx, spline([[s * (0.268 + 0.035 * w), -0.135 + ck], [s * (0.298 + 0.035 * w), -0.10 + ck], [s * (0.290 + 0.035 * w), -0.06 + ck]], false, 0.01), { w: 0.024, color: C.coral, taper: [0.3, 0.3] });
    shape(ctx, oval(s * 0.264, 0.040 + ck * 0.3, 0.056, 0.066, s * -0.25, 24), SKIN, { w: 0.030 });
    line(ctx, spline([[s * 0.27, 0.07], [s * 0.292, 0.04], [s * 0.275, 0.01]], false, 0.01), { w: 0.016, taper: [0.4, 0.4] });
  }
  // nape
  shape(ctx, spline([[-0.13, -0.05], [-0.115, -0.21], [0, -0.235], [0.115, -0.21], [0.13, -0.05]], true, 0.02), SKIN, { w: 0.026 });
  // cowlick: two locks standing up out of the whorl
  const c = o.cow ?? 0;
  lock(ctx, -0.055 + turn * 0.03, 0.20, 2.25 - c * 0.7, 0.135, 0.5 - c * 0.8, 0.040, HAIR, false);
  lock(ctx, 0.0 + turn * 0.03, 0.185, 1.72 - c * 0.7, 0.285, -1.9 - c * 1.1, 0.060);
  // one mop, cut round a bowl at home and never quite combed
  const cap = spline([[-0.252, 0.03], [-0.238, 0.135], [-0.14, 0.222], [0.0, 0.245], [0.14, 0.222], [0.238, 0.135], [0.252, 0.03], [0.225, -0.085], [0.165, -0.128], [0.115, -0.115], [0.06, -0.165], [0.0, -0.128], [-0.065, -0.170], [-0.115, -0.115], [-0.17, -0.13], [-0.225, -0.085]], true, 0.018);
  shape(ctx, cap, HAIR, { w: 0.038, vary: 0.35 });
  inside(ctx, cap, () => {
    const wx = 0.01 + turn * 0.05, wy = 0.115;
    // strands fall out of the whorl
    for (let i = 0; i < 9; i++) { const g = -2.95 + i * 0.35, e = [wx + cos(g) * 0.30, wy + sin(g) * 0.33]; line(ctx, spline([[wx + cos(g + 0.6) * 0.075, wy + sin(g + 0.6) * 0.075], [lerp(wx, e[0], 0.55) + 0.02, lerp(wy, e[1], 0.55)], e], false, 0.02), { w: i % 3 === 1 ? 0.030 : 0.013, color: i % 3 === 1 ? C.coral : C.ink, taper: [0.2, 0.25], seed: i }); }
    // the whorl: a small echo of the sweet he is carrying
    line(ctx, Array.from({ length: 26 }, (_, i) => { const q = i / 25, g = 1.2 + q * 7.4, r = 0.062 * (1 - q * 0.85); return [wx + cos(g) * r, wy + sin(g) * r]; }), { w: 0.018, color: C.coral, taper: [0.5, 0.5] });
    // light along the top edge, inside the ink
    line(ctx, spline([[-0.218, 0.02], [-0.205, 0.122], [-0.115, 0.200], [0.02, 0.217], [0.13, 0.196]], false, 0.02), { w: 0.028, color: C.bone, taper: [0.1, 0.05], seed: 4 });
  });
}

/** His face. o: look [x, y], blink 0..1 (2 = squeezed shut with joy), mouth 'grin' | 'open' | 'oh' | 'shut' | 'wail', gape 0..1, brow, ck, cow, turn -1..1. */
function headFront(ctx, o = {}) {
  const ck = o.ck ?? 0, t = o.turn ?? 0, c = o.cow ?? 0, L = o.look ?? [0, 0], g = o.gape ?? 0.6, fx = t * 0.075, br = o.brow ?? 0;
  lock(ctx, 0.055, 0.20, 0.9 - c * 0.7, 0.135, -0.5 - c * 0.8, 0.040, HAIR, false);
  lock(ctx, 0.0, 0.185, 1.42 - c * 0.7, 0.285, 1.9 - c * 1.1, 0.060);
  for (const s of [-1, 1]) { const w = 1 - s * t * 0.5; if (w > 0.6) { shape(ctx, oval(s * 0.262 - fx * 0.3, 0.030 + ck * 0.3, 0.056 * w, 0.066, s * -0.25, 24), SKIN, { w: 0.030 }); line(ctx, spline([[s * 0.272 - fx * 0.3, 0.06], [s * 0.290 - fx * 0.3, 0.032], [s * 0.272 - fx * 0.3, 0.0]], false, 0.01), { w: 0.016, taper: [0.4, 0.4] }); } }
  const drop = g * (o.mouth === 'shut' ? 0 : 0.050);
  const face = spline([[-0.240, 0.11], [-0.246, 0.0], [-0.292 + fx * 0.3, -0.085 + ck], [-0.258 + fx * 0.3, -0.178 + ck], [-0.125 + fx, -0.226 - drop], [fx, -0.238 - drop], [0.125 + fx, -0.226 - drop], [0.258 + fx * 0.3, -0.178 + ck], [0.292 + fx * 0.3, -0.085 + ck], [0.246, 0.0], [0.240, 0.11], [0, 0.22]], true, 0.018);
  shape(ctx, face, SKIN, { w: 0.038 });
  for (const s of [-1, 1]) { dot(ctx, s * 0.208 + fx * 0.6, -0.115 + ck, 0.054, 0.040, C.coral); }
  // mouth
  const mx = fx * 1.15, my = -0.150 + ck * 0.3, m = o.mouth ?? 'grin';
  if (m === 'grin' || m === 'open' || m === 'wail') {
    const w = m === 'wail' ? 0.080 : 0.094, h = 0.035 + 0.068 * g, up = m === 'wail' ? -0.018 : 0.026;
    const mo = spline([[mx - w, my + up], [mx - w * 0.5, my + up * 0.1], [mx, my - 0.004], [mx + w * 0.5, my + up * 0.1], [mx + w, my + up], [mx + w * 0.72, my - h * 0.72], [mx, my - h], [mx - w * 0.72, my - h * 0.72]], true, 0.012);
    shape(ctx, mo, C.umber, { w: 0.024, mis: 0.3 });
    inside(ctx, mo, () => {
      dot(ctx, mx + 0.01, my - h * 1.0, w * 0.68, h * 0.52, C.coral);
      if (m !== 'wail') for (const [q, ww] of [[-0.044, 0.040], [0.014, 0.034]]) shape(ctx, spline([[mx + q, my + 0.03], [mx + q + 0.002, my - 0.026], [mx + q + ww * 0.5, my - 0.032], [mx + q + ww - 0.002, my - 0.026], [mx + q + ww, my + 0.03]], true, 0.008), C.cream, { w: 0.011, mis: 0.2 }); // two in front, and a gap you could post a ticket through
    }, 0.3);
    if (m !== 'wail') for (const s of [-1, 1]) line(ctx, [[mx + s * (w + 0.012), my + up - 0.016], [mx + s * (w + 0.004), my + up + 0.018]], { w: 0.018 });
  } else if (m === 'oh') shape(ctx, oval(mx, my - 0.028, 0.040, 0.050 * (0.6 + g * 0.6), 0, 22), C.umber, { w: 0.022 });
  else line(ctx, spline([[mx - 0.075, my + 0.012], [mx, my - 0.018], [mx + 0.075, my + 0.012]], false, 0.01), { w: 0.024 });
  // eyes: tall and close together, whites with a dab of ink in them
  const bl = o.blink ?? 0;
  for (const s of [-1, 1]) {
    const ex = s * 0.090 + fx * 1.2, ey = 0.006;
    if (bl >= 2) line(ctx, spline([[ex - 0.052, ey - 0.018], [ex, ey + 0.042], [ex + 0.052, ey - 0.018]], false, 0.01), { w: 0.030, taper: [0.5, 0.5] });
    else if (bl >= 0.7) line(ctx, spline([[ex - 0.050, ey + 0.006], [ex, ey - 0.020], [ex + 0.050, ey + 0.006]], false, 0.01), { w: 0.028, taper: [0.5, 0.5] });
    else {
      const e = oval(ex, ey, 0.062, 0.084 * (1 - bl * 0.6), s * -0.06, 28); shape(ctx, e, C.cream, { w: 0.023, mis: 0.3 });
      inside(ctx, e, () => { const px = ex + L[0] * 0.030 - s * 0.006, py = ey + L[1] * 0.040; dot(ctx, px, py, 0.038, 0.054, C.ink); dot(ctx, px - 0.012, py + 0.024, 0.011, 0.015, C.cream); }, 0.3);
    }
  }
  shape(ctx, oval(fx * 1.6, -0.070, 0.028, 0.022, 0, 22), C.coral, { w: 0.017 }); // a button of a nose
  // fringe: cut at home, with the blunt scissors
  const cap = spline([[-0.262, 0.0], [-0.258, 0.115], [-0.16, 0.222], [0.0, 0.248], [0.16, 0.222], [0.258, 0.115], [0.262, 0.0], [0.236, 0.0], [0.214 + fx * 0.4, 0.105], [0.155 + fx * 0.6, 0.140], [0.085 + fx * 0.8, 0.168], [0.030 + fx, 0.128], [-0.050 + fx * 0.8, 0.168], [-0.140 + fx * 0.6, 0.142], [-0.210 + fx * 0.4, 0.105], [-0.236, 0.0]], true, 0.014);
  shape(ctx, cap, HAIR, { w: 0.034, vary: 0.35 });
  inside(ctx, cap, () => {
    for (let k = 0; k < 5; k++) line(ctx, spline([[0.01, 0.25], [-0.13 + k * 0.07 + fx * 0.6, 0.20], [-0.20 + k * 0.10 + fx, 0.11]], false, 0.02), { w: k % 2 ? 0.026 : 0.012, color: k % 2 ? C.coral : C.ink, taper: [0.3, 0.3], seed: k });
    line(ctx, spline([[-0.235, 0.06], [-0.205, 0.140], [-0.12, 0.208], [0.0, 0.226]], false, 0.02), { w: 0.024, color: C.bone, taper: [0.1, 0.1], seed: 4 });
  });
  for (const s of [-1, 1]) { const ex = s * 0.090 + fx * 1.2, ey = 0.006;
    line(ctx, spline([[ex - 0.045 * s - 0.0, ey + 0.104 + br * 0.018 + (br < 0 ? -br * 0.02 : 0)], [ex + 0.008 * s, ey + 0.116 + br * 0.016], [ex + 0.048 * s, ey + 0.098 + br * 0.03 + (br < 0 ? br * 0.03 : 0)]], false, 0.01), { w: 0.026, color: C.ink, taper: [0.4, 0.2] });
  }
}

const REST = {
  x: 0, y: 0, rot: 0, piv: [0, 0], sx: 1, sy: 1, // the whole of him, about the ground
  hx: 0, hipR: 0, // hips
  cx: 0, cy: 0, cr: 0, belly: 0, ride: 0, // chest: shift, tilt, how fat, how far the shirt has ridden up
  dx: 0, dy: 0, dr: 0, ds: [1, 1], ck: 0, cow: 0, turn: 0, // head
  L: { x: -0.10, y: 0, sole: 0, k: 1, r: 0 }, R: { x: 0.10, y: 0, sole: 0, k: 1, r: 0 },
  aL: { e: [-0.36, 0.62], h: [-0.40, 0.46], r: -1.7, k: 1 }, aR: { e: [0.40, 0.72], h: [0.42, 0.94] },
  st: 0, tw: 0, map: 0,
};
const STICK = 0.40; // hand to the middle of the sweet

/** Him, from behind. */
function boyBack(ctx, pose) {
  const p = { ...REST, ...pose };
  const pv = p.piv; ctx.translate(p.x, 0); ctx.scale(p.sx, p.sy); ctx.translate(pv[0], pv[1]); ctx.rotate(p.rot); ctx.translate(-pv[0], -pv[1]);
  const Y = p.y;
  const leg = (f, s, part) => {
    if (f.hide) return;
    const hip = [p.hx + s * 0.105, 0.36 + Y], a = [f.x + (f.sole > 0.3 ? 0 : 0), f.y + 0.10 * f.k];
    if (part === 'leg') {
      const lift = clamp(f.y / 0.36), knee = f.kn ?? [lerp(hip[0], f.x, 0.55) + s * 0.03 * (1 + lift), lerp(hip[1], a[1], 0.5) - 0.10 * lift];
      hose(ctx, [hip, knee, a], 0.105, SKIN, 0.030, s > 0 ? 5 : 4);
      // socks: his left is up, his right has given in
      if (f.sole < 0.6) {
        if (s < 0) { const q = mix2(a, knee, 0.42); hose(ctx, [a, mix2(a, q, 0.5), q], 0.100, C.cream, 0.026, 7); const u = mix2(a, knee, 0.34); const d = Math.atan2(knee[1] - a[1], knee[0] - a[0]) + Math.PI / 2; line(ctx, [[u[0] - cos(d) * 0.045, u[1] - sin(d) * 0.045], [u[0] + cos(d) * 0.045, u[1] + sin(d) * 0.045]], { w: 0.028, color: C.verm, taper: [1, 1] }); }
        else for (const q of [0.0, 0.05]) shape(ctx, oval(a[0], a[1] + 0.03 + q, 0.077 - q * 0.2, 0.034, 0.12 * s, 20), C.cream, { w: 0.022 });
      }
    } else heel(ctx, f.x, f.y, f.sole, f.r, f.k, s);
  };
  const near = (f) => f.sole > 0.28;
  if (p.under) p.under(ctx, p);
  for (const [f, s] of [[p.L, -1], [p.R, 1]]) if (!f.over) leg(f, s, 'leg');
  for (const [f, s] of [[p.L, -1], [p.R, 1]]) if (!near(f) && !f.over) leg(f, s, 'foot');

  // skin between shirt and shorts, with two dimples
  const hy = 0.36 + Y, hc = [p.hx, hy + 0.06], B = 1 + p.belly;
  const chest = [p.cx, 0.60 + Y + p.cy];
  shape(ctx, oval(lerp(hc[0], chest[0], 0.35), hy + 0.115, 0.282 * B, 0.13, p.hipR, 36), SKIN, { w: 0.036 });
  // shorts
  if (!p.noShorts) {
  ctx.save(); ctx.translate(p.hx, hy); ctx.rotate(p.hipR);
  const W = 0.248 * (1 + p.belly * 0.5), sh = spline([[-W, 0.085], [-W - 0.022, -0.02], [-W + 0.012, -0.125], [-0.115, -0.135], [-0.03, -0.115], [0, -0.075], [0.03, -0.115], [0.115, -0.135], [W - 0.012, -0.125], [W + 0.022, -0.02], [W, 0.085], [W * 0.5, 0.068], [0, 0.062], [-W * 0.5, 0.068]], true, 0.018);
  shape(ctx, sh, C.teal, { w: 0.036 });
  inside(ctx, sh, () => {
    line(ctx, spline([[-W - 0.02, 0.055], [-W * 0.5, 0.036], [0, 0.03], [W * 0.5, 0.036], [W + 0.02, 0.055]], false, 0.03), { w: 0.030, color: C.sea, taper: [1, 1] });
    line(ctx, spline([[0.005, 0.02], [-0.006, -0.03], [0, -0.08]], false, 0.02), { w: 0.018 });
    // hem of each leg
    for (const s of [-1, 1]) line(ctx, spline([[s * 0.03, -0.092], [s * 0.115, -0.108], [s * W, -0.10]], false, 0.02), { w: 0.014, taper: [0.5, 0.5] });
    ctx.fillStyle = C.deep; ctx.beginPath(); ctx.moveTo(W * 0.62, 0.1); ctx.quadraticCurveTo(W * 0.80, -0.03, W * 0.70, -0.2); ctx.lineTo(0.4, -0.2); ctx.lineTo(0.4, 0.1); ctx.fill();
  });
  // the park map, stuffed in his back pocket and flapping
  at(ctx, -0.125, 0.0, 0.16 + p.map, 1, () => {
    shape(ctx, poly([[-0.05, -0.02], [-0.058, 0.115], [-0.015, 0.095], [0.022, 0.12], [0.056, 0.10], [0.05, -0.02]], 0.02), C.cream, { w: 0.022 });
    line(ctx, [[-0.016, 0.09], [-0.012, 0.0]], { w: 0.011 }); line(ctx, [[0.022, 0.11], [0.02, 0.0]], { w: 0.011 }); line(ctx, spline([[-0.045, 0.075], [-0.02, 0.05], [0.012, 0.075], [0.04, 0.045]], false, 0.01), { w: 0.014, color: C.verm });
  });
  shape(ctx, spline([[-0.185, 0.018], [-0.065, 0.006], [-0.072, -0.065], [-0.125, -0.085], [-0.178, -0.058]], true, 0.015), C.teal, { w: 0.020 });
  ctx.restore();
  }
  for (const [f, s] of [[p.L, -1], [p.R, 1]]) if (near(f) && !f.over) leg(f, s, 'foot');

  // shirt: verm and cream hoops stretched round him, and it does not reach
  ctx.save(); ctx.translate(chest[0], chest[1]); ctx.rotate(p.cr);
  const r = p.ride, q = 0.308 * B, hem = -0.095 + r;
  const sh2 = spline([[-0.10, 0.205], [-0.185, 0.165], [-0.260, 0.07], [-q, -0.02 + r * 0.4], [-q + 0.022, hem - 0.012], [-q * 0.5, hem - 0.030], [0, hem - 0.012], [q * 0.5, hem - 0.030], [q - 0.022, hem - 0.012], [q, -0.02 + r * 0.4], [0.260, 0.07], [0.185, 0.165], [0.10, 0.205]], true, 0.02);
  const shirt = () => {
    shape(ctx, sh2, C.verm, { w: 0.040 });
    inside(ctx, sh2, () => {
      const shade = (col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0.165, 0.25); ctx.quadraticCurveTo(0.265, 0.02, 0.18, -0.25); ctx.lineTo(0.4, -0.25); ctx.lineTo(0.4, 0.25); ctx.fill(); };
      shade(C.brick);
      hoops(ctx, 0, hem + 0.062, 0.170, 3, 0.33, 0.030 + p.belly * 0.05, C.cream, 20);
      ctx.save(); ctx.beginPath(); ctx.moveTo(0.165, 0.25); ctx.quadraticCurveTo(0.265, 0.02, 0.18, -0.25); ctx.lineTo(0.4, -0.25); ctx.lineTo(0.4, 0.25); ctx.clip(); hoops(ctx, 0, hem + 0.062, 0.170, 3, 0.33, 0.030 + p.belly * 0.05, C.bone, 20); ctx.restore();
    });
  };
  shirt();
  ctx.restore();

  const T = (x, y) => add(rot([x, y], p.cr), chest[0], chest[1]);
  const arm = (s) => {
    const a = s < 0 ? p.aL : p.aR, S = T(s * 0.185, 0.105), e = add(a.e, 0, Y), h = add(a.h, 0, Y);
    if (s > 0) { // the torch arm
      const g = Math.PI / 2 + p.st, tip = add(h, cos(g) * STICK, sin(g) * STICK), low = add(h, -cos(g) * 0.09, -sin(g) * 0.09);
      if (!p.noPop) {
        line(ctx, resample([low, tip], 0.03), { w: 0.056, taper: [1, 1], vary: 0.05 }); line(ctx, resample([low, tip], 0.03), { w: 0.030, color: C.cream, taper: [1, 1], vary: 0.05 });
        candy(ctx, tip[0], tip[1], p.st, p.tw, p.pk ?? 1);
      }
      hose(ctx, [S, e, h], 0.106, SKIN, 0.030, 9); paw(ctx, h[0], h[1], p.st, 1.08, true);
    } else { hose(ctx, [S, e, h], 0.106 * (a.k > 1 ? 1.03 : 1), SKIN, 0.030, 8); paw(ctx, h[0], h[1], a.r ?? -1.6, a.k ?? 1, a.fist); }
    // sleeve
    const c1 = mix2(S, e, 0.30), c2 = mix2(S, e, 0.62), d = Math.atan2(e[1] - S[1], e[0] - S[0]);
    hose(ctx, [S, c1, c2], 0.150, C.verm, 0.030, 10 + s);
    line(ctx, [add(c2, -sin(d) * 0.066, cos(d) * 0.066), add(c2, sin(d) * 0.066, -cos(d) * 0.066)], { w: 0.045, color: C.cream, taper: [1, 1], vary: 0.1 });
    const c3 = add(c2, cos(d) * 0.03, sin(d) * 0.03); line(ctx, [add(c3, -sin(d) * 0.078, cos(d) * 0.078), add(c3, sin(d) * 0.078, -cos(d) * 0.078)], { w: 0.028, taper: [0.8, 0.8] });
  };
  if (!p.armsOver) { arm(-1); arm(1); }
  // the sleeves disappear into the shirt: lay the shoulders over them again
  const n = T(p.dx * 0.6, 0.395 + p.dy);
  ctx.save(); ctx.translate(n[0] + p.dx * 0.4, n[1]); ctx.rotate(p.dr + p.cr * 0.5); ctx.scale(p.ds[0], p.ds[1]); headBack(ctx, p); ctx.restore();
  if (p.armsOver) { arm(-1); arm(1); }
  for (const [f, s] of [[p.L, -1], [p.R, 1]]) if (f.over) { leg(f, s, 'leg'); leg(f, s, 'foot'); }
}

// ---- running. p is the stride, 0..1; the left foot lands at 0, the right at one half.
//               phase  x     y     sole  size
const STRIDE = [[0.00, 0.105, 0.115, 0, 0.88], [0.10, 0.105, 0.035, 0, 0.93], [0.22, 0.105, 0.0, 0, 1.0], [0.34, 0.125, 0.02, 0.2, 1.06], [0.45, 0.19, 0.155, 0.85, 1.12], [0.56, 0.265, 0.325, 1, 1.14], [0.67, 0.27, 0.365, 1, 1.08], [0.79, 0.20, 0.27, 0.75, 0.96], [0.90, 0.13, 0.19, 0.2, 0.88]];
const stride = (p, s) => { const [x, y, sole, k] = keyed(STRIDE, p, true); return { x: s * x, y: Math.max(0, y), sole: clamp(sole), k: k * 1.16, r: -s * 0.55 * clamp(sole) * (y > 0.1 ? 1 : 0.4) }; };
export function runPose(p) {
  const u = (p * 2) % 1, w = wave(p, 0.2); // w: 1 while he is on his left foot
  return {
    y: 0.045 - 0.055 * wave(u, 0.24), sy: 1 - 0.075 * wave(u, 0.22), sx: 1 + 0.065 * wave(u, 0.24),
    hx: -0.030 * w, hipR: 0.12 * w, cx: 0.012 * w, cr: -0.075 * w, belly: 0.075 * wave(u, 0.36), ride: 0.012 - 0.022 * wave(u, 0.36),
    dx: 0.03 * wave(p, 0.30), dy: -0.018 * wave(u, 0.34), dr: 0.06 * wave(p, 0.30), ds: [1 + 0.045 * wave(u, 0.30), 1 - 0.05 * wave(u, 0.30)],
    ck: -0.030 * wave(u, 0.40), cow: 0.30 * wave(p, 0.40) - 0.22 * wave(u, 0.42),
    L: stride(p, -1), R: stride(p + 0.5, 1),
    aL: { e: [-0.385 - 0.02 * wave(p, 0.25), 0.60 + 0.035 * wave(p, 0.5)], h: [-0.43 + 0.05 * wave(p, 0.5), 0.665 + 0.185 * wave(p, 0.55)], r: 1.35 * wave(p, 0.52) - 0.25, k: 1 - 0.10 * wave(p, 0.5), fist: true },
    aR: { e: [0.42, 0.665 + 0.02 * wave(u, 0.3)], h: [0.475 + 0.02 * wave(p, 0.35), 0.875 - 0.030 * wave(u, 0.36)] },
    st: -0.24 + 0.10 * wave(p, 0.42) , tw: 0.35 * wave(p, 0.45), map: 0.16 * wave(u, 0.45),
  };
}


// ---- a change of lane: he throws himself. d: -1 left, 1 right. The sweet is dragged along behind.
const foot = (x, y, sole = 0, k = 1.1, r = 0, o = {}) => ({ x, y, sole, k, r, ...o });
function leanPose(i, d) {
  const [rt, y, sy, st, cow, ck, hd] = [[0.10, -0.05, 0.86, 0, 0, -0.03, 0.02], [0.30, 0.03, 1.10, 0.30, 0.5, 0.01, -0.16], [0.42, 0.09, 1.03, 0.42, 0.7, 0.02, -0.26], [0.24, 0.03, 0.97, 0.10, 0.2, -0.01, -0.12], [0.05, -0.045, 0.90, -0.22, -0.35, -0.03, 0.04]][i];
  const lead = [foot(0.11, 0), foot(0.17, 0.17, 0.1, 1.0, -0.2), foot(0.24, 0.13, 0.1, 1.05, -0.3), foot(0.20, 0.0, 0, 1.14), foot(0.14, 0, 0, 1.16)][i];
  const push = [foot(-0.12, 0), foot(-0.24, 0.02, 0.6, 1.12, 0.5), foot(-0.36, 0.17, 1, 1.22, 0.95), foot(-0.33, 0.28, 1, 1.24, 0.8), foot(-0.20, 0.15, 0.8, 1.12, 0.4)][i];
  const f = (q) => ({ ...q, x: q.x * d, r: q.r * d }), L = d < 0 ? lead : push, Rr = d < 0 ? push : lead;
  const st1 = -0.26 + (d < 0 ? -0.55 : 0.55) * st * 0.9 + d * -rt * -0.0; // hangs back against the lean
  const free = [{ e: [-0.40, 0.56], h: [-0.42, 0.46], r: -1.6 }, { e: [-0.40, 0.72], h: [-0.56, 0.86], r: 2.2 }, { e: [-0.44, 0.76], h: [-0.62, 0.92], r: 2.3 }, { e: [-0.43, 0.66], h: [-0.60, 0.72], r: 3.0 }, { e: [-0.40, 0.58], h: [-0.48, 0.52], r: -2 }][i];
  return {
    piv: [0, 0.30], rot: -d * rt, y, sy, sx: 2 - sy, hx: d * 0.02 * i, cr: -d * rt * 0.25, belly: 0.05 - rt * 0.05, ride: 0.03 * Math.max(0, rt) * 2,
    dx: d * -0.03 * (rt > 0.2 ? 1 : 0), dr: -d * hd, ck, cow: d < 0 ? -cow : cow, turn: d * clamp(rt * 2.2),
    L: f(L), R: f(Rr), aL: { ...free, k: 1.05, fist: false }, aR: { e: [0.42, 0.66 + 0.05 * rt], h: [0.49, 0.88 + 0.06 * rt] }, st: st1, tw: 0.4 * rt, map: rt * 0.8,
  };
}

// ---- up: crouch, spring, tuck, hang at the top, fall with everything blown upwards, reach for the floor
function jumpPose(i) {
  const K = [
    { y: -0.13, sy: 0.80, sx: 1.17, L: foot(-0.14, 0), R: foot(0.14, 0), aL: { e: [-0.42, 0.50], h: [-0.50, 0.34], r: -1.9, k: 1.1 }, h: [0.50, 0.78], st: -0.40, ck: -0.045, cow: 0.4, ride: 0 },
    { y: 0.07, sy: 1.20, sx: 0.86, L: foot(-0.09, 0.0, 0.75, 1.05, 0.1), R: foot(0.10, 0.05, 0.9, 1.08, -0.1), aL: { e: [-0.32, 0.86], h: [-0.36, 1.10], r: 1.7 }, h: [0.44, 1.02], st: -0.12, ck: -0.05, cow: 0.9, ride: 0.02 },
    { y: 0.05, sy: 1.08, sx: 0.95, L: foot(-0.13, 0.10, 1, 1.12, 0.2), R: foot(0.15, 0.18, 1, 1.12, -0.3), aL: { e: [-0.36, 0.86], h: [-0.46, 1.08], r: 1.9 }, h: [0.47, 1.00], st: -0.18, ck: -0.03, cow: 0.6, ride: 0.03 },
    { y: 0.03, sy: 0.97, sx: 1.05, L: foot(-0.19, 0.22, 1, 1.18, 0.5), R: foot(0.20, 0.24, 1, 1.18, -0.5), aL: { e: [-0.42, 0.80], h: [-0.56, 0.98], r: 2.1 }, h: [0.49, 0.98], st: -0.26, ck: 0.0, cow: 0.1, ride: 0.05 },
    { y: 0.03, sy: 0.96, sx: 1.06, L: foot(-0.26, 0.21, 0.95, 1.2, 0.8), R: foot(0.26, 0.19, 0.95, 1.2, -0.8), aL: { e: [-0.44, 0.80], h: [-0.60, 0.94], r: 2.3 }, h: [0.50, 0.96], st: -0.32, ck: 0.03, cow: -0.2, ride: 0.055 },
    { y: 0.02, sy: 1.02, sx: 0.99, L: foot(-0.22, 0.10, 0.6, 1.14, 0.5), R: foot(0.24, 0.16, 0.9, 1.16, -0.6), aL: { e: [-0.40, 0.88], h: [-0.52, 1.10], r: 1.9 }, h: [0.48, 1.00], st: -0.24, ck: 0.05, cow: -0.4, ride: 0.07 },
    { y: 0.04, sy: 1.10, sx: 0.93, L: foot(-0.16, 0.09, 0.4, 1.08, 0.2), R: foot(0.17, 0.03, 0.2, 1.06, 0), aL: { e: [-0.36, 0.92], h: [-0.44, 1.17], r: 1.7 }, h: [0.46, 1.05], st: -0.16, ck: 0.06, cow: -0.55, ride: 0.08 },
    { y: 0.06, sy: 1.15, sx: 0.90, L: foot(-0.13, 0.0, 0, 1.1), R: foot(0.13, -0.0, 0, 1.1), aL: { e: [-0.35, 0.92], h: [-0.40, 1.17], r: 1.65 }, h: [0.46, 1.06], st: -0.12, ck: 0.06, cow: -0.55, ride: 0.075 }][i];
  return { ...K, aR: { e: [0.42, lerp(0.62, 0.72, clamp((K.h[1] - 0.78) / 0.25))], h: K.h }, belly: (1 - K.sy) * 0.4, dy: K.ck * -0.3 + (i === 0 ? -0.03 : 0), tw: -0.2 + i * 0.1, map: -0.1 + 0.1 * (i % 3), hs: 0 };
}
function landPose(i) {
  const K = [{ y: -0.14, sy: 0.74, sx: 1.22, ck: -0.06, cow: 0.7, ride: 0.0, w: 0.20, h: [0.52, 0.72], st: -0.55, aL: { e: [-0.46, 0.56], h: [-0.62, 0.62], r: 2.9, k: 1.05 }, dy: -0.05 }, { y: -0.09, sy: 0.86, sx: 1.12, ck: -0.04, cow: 0.35, ride: 0.01, w: 0.16, h: [0.50, 0.80], st: -0.36, aL: { e: [-0.44, 0.56], h: [-0.56, 0.50], r: -2.4, k: 1.05 }, dy: -0.02 }, { y: 0.03, sy: 1.08, sx: 0.95, ck: 0.02, cow: -0.35, ride: 0.03, w: 0.12, h: [0.47, 0.92], st: -0.12, aL: { e: [-0.40, 0.58], h: [-0.44, 0.52], r: -1.7, k: 1.05 }, dy: 0.015 }][i];
  return { ...K, belly: (1 - K.sy) * 0.5, L: foot(-K.w, 0), R: foot(K.w, i === 2 ? 0.07 : 0, i === 2 ? 0.5 : 0, 1.12), aR: { e: [0.43, 0.60 + (i === 2 ? 0.06 : 0)], h: K.h }, tw: -0.3 + 0.2 * i, map: [0.3, 0.1, -0.15][i] };
}

// ---- a ball of boy. Everything on him is a band round the ball at some angle; the ball turns, the bands climb over the top.
function ball(ctx, phi, sq, cy, i) {
  const RR = 0.375, near = (t) => cos(t) > 0, Yb = (t) => RR * sin(t), rad = Math.PI / 180, wrap = (t) => { t = ((t + Math.PI) % TAU + TAU) % TAU - Math.PI; return t; };
  const o = { c: [0, cy], hand: [0.40, cy + 0.02] };
  ctx.translate(0, 0);
  const S = () => { ctx.translate(0, cy); ctx.scale(2 - sq, sq); };
  const th = wrap(100 * rad + phi), tf = wrap(-142 * rad + phi);
  const face = phi > 2.0 && phi < 4.4; // half way round he looks at us, upside down
  const head = () => {
    const c = cos(th);
    if (face) { const k = (phi - 2.0) / 2.4; at(ctx, 0, lerp(-0.20, -0.06, k), 0, [1.0, -lerp(0.80, 0.92, sin(k * 3.1))], () => headFront(ctx, { blink: 2, mouth: 'grin', gape: 0.9, ck: 0.03, cow: 1.5, brow: 0.6 })); return; }
    const y = Math.max(-cy + 0.23, Yb(th) * 0.86); at(ctx, 0, y, 0, [1.0, 0.72 + 0.28 * Math.abs(sin(th))], () => { if (sin(th) < -0.1) ctx.scale(1, -1); headBack(ctx, { cow: c > 0 ? (sin(th) < -0.1 ? 1.2 : -0.4) : 0.2, ck: 0.01 }); });
  };
  const feet = () => { for (const s of [-1, 1]) { const y = Yb(tf) * 1.10, c = Math.max(0, cos(tf)); heel(ctx, s * (0.145 + 0.03 * c), y - 0.09 - 0.0 * c, 0.42 + 0.58 * c, s * -0.25 + (sin(tf) < 0 ? 0 : 0), 1.15 + 0.12 * c, s); } };
  ctx.save(); S();
  if (!near(th)) head(); if (!near(tf)) feet();
  const body = oval(0, 0, RR, RR, 0, 60);
  shape(ctx, body, C.verm, { w: 0.042 });
  inside(ctx, body, () => {
    const band = (a, b, col, edge = true) => { // from angle a to b
      const n = 14; let y0 = null, y1 = null;
      for (let k = 0; k <= n; k++) { const t = wrap(lerp(a, b, k / n) * rad + phi); if (!near(t)) continue; const y = Yb(t); y0 = y0 === null ? y : Math.min(y0, y); y1 = y1 === null ? y : Math.max(y1, y); }
      if (y0 === null) return;
      const vis = (t) => near(wrap(t * rad + phi)); if (!vis(a) || !vis(b)) { const e = vis(a) ? (Yb(wrap(a * rad + phi)) === y0 ? 1 : -1) : vis(b) ? (Yb(wrap(b * rad + phi)) === y0 ? 1 : -1) : 0; if (e > 0) y1 = RR * 1.3; if (e < 0) y0 = -RR * 1.3; }
      const bow = 0.055, curve = (y) => [[-0.5, y + bow * 1.6], [-0.22, y + bow * 0.35], [0, y], [0.22, y + bow * 0.35], [0.5, y + bow * 1.6]];
      const A = spline(curve(y0), false, 0.03), Bb = spline(curve(y1), false, 0.03);
      ctx.fillStyle = col; ctx.beginPath(); A.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); Bb.reverse().forEach((p) => ctx.lineTo(p[0], p[1])); ctx.fill();
      if (edge) { line(ctx, A, { w: 0.022, taper: [1, 1], seed: a }); line(ctx, Bb, { w: 0.022, taper: [1, 1], seed: b }); }
    };
    band(195, 245, C.teal);
    for (const a of [70, 96, 122, 148, 174]) band(a - 6.5, a + 6.5, C.cream, false);
    band(-118, -45, C.teal); band(-45, -34, SKIN);
    { const t = wrap(-82 * rad + phi); if (near(t)) { const y = Yb(t); line(ctx, [[0, y + 0.10 * cos(t)], [0, y - 0.13 * cos(t)]], { w: 0.018 }); at(ctx, -0.15, y + 0.05 * cos(t), 0.1, [1, Math.max(0.3, cos(t))], () => { shape(ctx, poly([[-0.05, -0.02], [-0.058, 0.115], [0.022, 0.12], [0.056, 0.10], [0.05, -0.02]], 0.02), C.cream, { w: 0.02 }); shape(ctx, poly([[-0.065, 0.02], [0.065, 0.01], [0.05, -0.08], [-0.05, -0.08]], 0.02), C.teal, { w: 0.02 }); }); } }
    for (const a of [-24, 2, 28]) band(a - 6.5, a + 6.5, C.cream, false);
    // shade underneath, light on top: these stay put while he turns
    ctx.save(); ctx.globalAlpha *= 0.30; ctx.fillStyle = C.umber; ctx.beginPath(); ctx.moveTo(-0.5, -0.12); ctx.quadraticCurveTo(0.02, -0.40, 0.5, 0.06); ctx.lineTo(0.5, -0.6); ctx.lineTo(-0.5, -0.6); ctx.fill(); ctx.restore();
  });
  { // shins, and the arm that hugs them
    const tk = wrap(158 * rad + phi), y0 = Yb(tf) * 1.05; if (near(tk) || near(tf)) for (const s of [-1, 1]) { const y1 = near(tk) ? Yb(tk) : -RR * 0.9 * Math.sign(-sin(tk)); hose(ctx, [[s * 0.15, y0], [s * 0.17, (y0 + y1) / 2], [s * 0.13, y1]], 0.115, SKIN, 0.028, s + 4); }
    const ta = wrap(186 * rad + phi); if (cos(ta) > 0.45) { const y = Yb(ta), k = cos(ta); hose(ctx, [[-RR * 0.92, y - 0.05], [-0.18, y + 0.03 * k], [0.05, y]], 0.10, SKIN, 0.028, 3); hose(ctx, [[-RR * 0.94, y - 0.06], [-RR * 0.66, y - 0.0]], 0.14, C.verm, 0.028, 4); paw(ctx, 0.07, y, 0, 1, true); }
  }
  { // shoulders
    const t = wrap(38 * rad + phi); if (near(t)) for (const s of [-1, 1]) { const y = Yb(t) * 0.9; shape(ctx, oval(s * (RR * 0.88 * Math.sqrt(1 - sin(t) ** 2 * 0.55)), y, 0.085, 0.095, 0, 24), C.verm, { w: 0.032 }); } }
  if (near(th)) head(); if (near(tf)) feet();
  ctx.restore();
  // speed: arcs of dry brush chasing the turn
  for (const [a0, a1, r, w, col] of [[2.35, 3.35, 0.60, 0.034, C.cream], [2.55, 3.15, 0.69, 0.022, C.cream]]) line(ctx, Array.from({ length: 16 }, (_, k) => { const g = lerp(a0, a1, k / 15) + 0.12 * sin(i * 2.1); return [cos(g) * r * 1.05, cy + sin(g) * r * 0.86]; }), { w, color: col, taper: [0.05, 0.5], seed: i });
  // the torch goes round with him
  const L = 0.36, g = phi, y = cos(g), hnd = [0.47, cy + 0.03 + 0.10 * y], tip = [0.60, Math.max(0.17, cy + 0.03 + y * (L + 0.10))], kk = 1 - 0.13 * sin(g);
  hose(ctx, [[RR * 0.80, cy + 0.10 * y], [0.42, cy - 0.02 + 0.02 * y], hnd], 0.10, SKIN, 0.028, 9);
  const low = add(hnd, (hnd[0] - tip[0]) * 0.22, (hnd[1] - tip[1]) * 0.22);
  line(ctx, resample([low, tip], 0.03), { w: 0.054, taper: [1, 1], vary: 0.05 }); line(ctx, resample([low, tip], 0.03), { w: 0.029, color: C.cream, taper: [1, 1], vary: 0.05 });
  candy(ctx, tip[0], tip[1], Math.atan2(tip[1] - hnd[1], tip[0] - hnd[0]) - Math.PI / 2, 0, [kk, kk * lerp(0.62, 1, Math.abs(y))]);
  paw(ctx, hnd[0], hnd[1], y > 0 ? -0.3 : 2.9, 1.05, true);
}
function drawRoll(ctx, i) {
  if (i === 0) return boyBack(ctx, { y: -0.17, sy: 0.72, sx: 1.22, cy: -0.03, dy: -0.10, dr: 0.04, ck: -0.03, cow: 0.5, belly: 0.10, L: foot(-0.13, 0), R: foot(0.13, 0), aL: { e: [-0.40, 0.60], h: [-0.40, 0.86], r: 1.5, k: 0.9 }, aR: { e: [0.44, 0.62], h: [0.52, 0.84] }, st: -0.35, map: 0.3 });
  if (i === 9) return boyBack(ctx, { y: -0.14, sy: 0.80, sx: 1.15, dy: -0.04, ck: -0.05, cow: -0.5, belly: 0.10, L: foot(-0.16, 0), R: foot(0.16, 0), aL: { e: [-0.44, 0.56], h: [-0.58, 0.60], r: 2.8 }, aR: { e: [0.44, 0.60], h: [0.52, 0.80] }, st: -0.45, map: -0.3 });
  const phi = [0, 38, 84, 130, 176, 222, 268, 312, 348][i] * Math.PI / 180, sq = [0, 0.90, 0.97, 1.05, 1.0, 0.94, 1.0, 1.06, 0.98][i], cy = [0, 0.38, 0.40, 0.43, 0.42, 0.40, 0.42, 0.46, 0.44][i];
  ball(ctx, phi, sq, cy, i);
}

// ---- windmills: he has clipped something and is deciding whether to fall over
function stumblePose(i) {
  const p = i / 8, die = 1 - smooth(0.55, 1, p), g = -1.9 - p * TAU * 2 * 0.94, tip = [0.12, 0.34, 0.30, 0.05, -0.20, -0.18, -0.02, 0.05][i];
  const S = [-0.20, 0.70], r = 0.40, feet = [[foot(-0.10, 0), foot(0.24, 0.20, 1, 1.15, -0.6)], [foot(-0.02, 0.0, 0, 1.12), foot(0.33, 0.30, 1, 1.2, -0.9)], [foot(-0.16, 0.05, 0.5, 1.1), foot(0.26, 0.20, 0.8, 1.15, -0.8)], [foot(-0.27, 0.22, 1, 1.18, 0.8), foot(0.05, 0.0, 0, 1.12)], [foot(-0.34, 0.27, 1, 1.2, 1.0), foot(0.10, 0.0, 0, 1.15)], [foot(-0.20, 0.12, 0.7, 1.12, 0.6), foot(0.15, 0.0, 0, 1.12)], [foot(-0.12, 0.0, 0, 1.12), foot(0.20, 0.14, 0.8, 1.12, -0.4)], [foot(-0.11, 0.01, 0, 1.12), foot(0.26, 0.30, 1, 1.2, -0.5)]][i];
  return {
    piv: [0, 0.2], rot: tip * die + tip * 0.2, y: [0.0, 0.05, 0.02, -0.04, 0.02, 0.0, -0.05, -0.02][i], sy: [0.92, 1.07, 1.03, 0.92, 1.05, 1.0, 0.92, 0.95][i], sx: [1.07, 0.95, 0.98, 1.07, 0.96, 1, 1.07, 1.04][i],
    cr: -tip * 0.3, dr: -tip * 0.7, dx: -tip * 0.10, ck: [-0.03, 0.03, 0.01, -0.04, 0.03, 0, -0.03, -0.01][i], cow: tip * 1.8, turn: -tip * 2.4, ride: 0.03, belly: 0.03,
    L: feet[0], R: feet[1], aL: { e: [-0.41 + 0.03 * cos(g), S[1] - 0.02 + sin(g) * 0.17], h: [-0.50 + cos(g) * 0.13, S[1] + 0.02 + sin(g) * r], r: sin(g) > 0 ? 1.8 : -1.8, k: 1.08 + 0.1 * cos(g) },
    aR: { e: [0.43, 0.66], h: [0.50 + 0.03 * sin(p * 12) * die, 0.86 + 0.08 * cos(p * 12) * die] }, st: -0.25 - tip * 0.9 + 0.1 * sin(p * 14) * die, tw: 0.5 * sin(p * 9), map: 0.4 * sin(p * 14) * die,
    over: (ctx) => { if (p < 0.75) for (let k = 0; k < 3; k++) { const q = (p * 2.2 + k / 3) % 1, s = -1, x = -0.20 - 0.10 * k - q * 0.28 - tip * 0.6, y = 1.22 + q * 0.16 - q * q * 0.42; at(ctx, x, y, -s * (0.5 + q), 1 - q * 0.3, () => shape(ctx, spline([[0, 0.065], [0.032, -0.01], [0, -0.042], [-0.032, -0.01]], true, 0.01), C.cream, { w: 0.018, mis: 0.4 })); } },
  };
}

// ---- sugar rush: from the shorts down he is a cartwheel of ink and shoes
function legWheel(ctx, i) {
  const c = [0, 0.205], rx = 0.315, ry = 0.20, a = -i / 6 * TAU / 3;
  const arc = (r0, r1, a0, a1, w, col, sd, tp = [0.05, 0.9]) => line(ctx, Array.from({ length: 26 }, (_, k) => { const q = k / 25, g = lerp(a0, a1, q), r = lerp(r0, r1, q); return [c[0] + cos(g) * rx * r, c[1] + sin(g) * ry * r]; }), { w, color: col, taper: tp, seed: sd + i });
  // dust and draught behind it
  for (let k = 0; k < 4; k++) { const q = (i / 6 + k * 0.27) % 1, s = k % 2 ? 1 : -1; line(ctx, [[s * (0.30 + q * 0.12), 0.02 + 0.03 * k], [s * (0.44 + q * 0.16), 0.03 + 0.05 * k + q * 0.03]], { w: 0.030, color: C.cream, taper: [1, 0.05], seed: k + i }); }
  dot(ctx, c[0], c[1], rx * 0.98, ry * 0.98, C.deep);
  for (let k = 0; k < 3; k++) { const g = a + k / 3 * TAU; arc(0.74, 0.70, g + 1.85, g + 0.25, 0.085, SKIN, k + 5, [0.05, 1]); arc(0.40, 0.36, g + 2.3, g + 0.5, 0.040, C.cream, k + 12); }
  arc(0.12, 0.98, a * 3 + 9.5, a * 3, 0.020, C.ink, 3, [0.5, 0.5]);
  for (let k = 0; k < 3; k++) { const g = a + k / 3 * TAU; arc(1.02, 1.02, g + 1.75, g + 0.1, 0.105, C.ink, k + 1, [0.05, 1]); arc(1.02, 1.02, g + 1.45, g + 0.1, 0.055, C.brick, k + 2, [0.05, 1]); arc(1.09, 1.07, g + 1.2, g + 0.1, 0.018, C.bone, k + 3, [0.05, 1]); }
  for (let k = 0; k < 3; k++) { const g = a + k / 3 * TAU, x = c[0] + cos(g) * rx * 1.02, y = c[1] + sin(g) * ry * 1.02; at(ctx, x, y, Math.atan2(sin(g) * rx, cos(g) * ry) - Math.PI / 2, 1, () => heel(ctx, 0, -0.075, 1, 0, 0.98, 1)); }
}
function sugarPose(i) {
  const p = i / 6, b = wave(p * 2), q = i % 2 ? 1 : -1;
  return {
    y: 0.10 + 0.02 * b, sy: 1.03 + 0.025 * q, sx: 0.99 - 0.02 * q, rot: 0.02 * q, cr: 0.03 * b, dx: 0.012 * q, dy: 0.01 * -q, dr: -0.04 * b, ck: 0.035 + 0.018 * q, cow: -0.35 + 0.22 * wave(p, 0.2), ride: 0.05 + 0.012 * q, belly: 0.04 * b,
    L: { hide: 1 }, R: { hide: 1 }, under: (ctx) => legWheel(ctx, i),
    aL: { e: [-0.40, 0.64 + 0.02 * b], h: [-0.62, 0.62 + 0.04 * wave(p, 0.2)], r: 3.05 + 0.25 * wave(p, 0.3), k: 1.12 }, aR: { e: [0.42, 0.70], h: [0.485 + 0.012 * q, 0.94 + 0.015 * b] }, st: -0.24 + 0.07 * wave(p, 0.25), tw: -i / 6 * TAU, map: 0.5 + 0.2 * q,
  };
}

// ---- balloons: he hangs from his free hand and pedals
const GRIP = [-0.17, 1.50];
function floatPose(i) {
  const p = i / 6, sw = wave(p, 0.1), l = (o) => { const g = (p + o) * TAU; return foot(0.12 * (o ? 1 : -1) + 0.02 * cos(g), 0.10 + 0.085 * sin(g), 0.55 + 0.45 * cos(g), 1.12, (o ? -1 : 1) * 0.25); };
  return {
    piv: GRIP, rot: 0.10 + 0.075 * sw, y: 0.04, sy: 1.02, sx: 0.99, hipR: 0.06 * wave(p, 0.25), hx: 0.02 * wave(p, 0.25), cr: -0.10, ride: 0.075, belly: 0.03, dx: 0.035, dr: -0.10 - 0.05 * wave(p, 0.2), ck: 0.012 * wave(p, 0.3), cow: 0.25 * wave(p, 0.35), turn: 0.35,
    L: l(0), R: l(0.5), aL: { e: [-0.24, 1.10], h: [GRIP[0], GRIP[1]], r: 0, k: 1.1, fist: true }, armsOver: false, aR: { e: [0.46, 0.68 + 0.01 * sw], h: [0.545, 0.88 + 0.02 * wave(p, 0.3)] }, st: -0.30 - 0.10 * wave(p, 0.35), tw: 0.3 * wave(p, 0.4), map: 0.12 * wave(p, 0.3),
  };
}
const TOY = [['#ee2a2f', '#ff8a86'], ['#ffd21e', '#fff2a0'], ['#1c86ee', '#93cdff'], ['#35c046', '#a5ecab'], ['#ff8a14', '#ffc888'], ['#8b3ed6', '#cfa3f7'], ['#ff5fa8', '#ffb7d9']];
/** One balloon with its knot, hanging point at the knot. */
function balloon(ctx, x, y, r, a, c, w = 0.034) {
  at(ctx, x, y, a, 1, () => {
    const b = spline([[0, 0.02], [r * 0.55, r * 0.42], [r * 0.95, r * 1.25], [r * 0.62, r * 2.08], [0, r * 2.35], [-r * 0.62, r * 2.08], [-r * 0.95, r * 1.25], [-r * 0.55, r * 0.42]], true, 0.02);
    shape(ctx, poly([[-0.032, -0.022], [0.032, -0.022], [0, 0.03]], 0.02), c[0], { w: w * 0.7 }); shape(ctx, b, c[0], { w });
    line(ctx, spline([[-r * 0.58, r * 1.25], [-r * 0.46, r * 1.75], [-r * 0.12, r * 2.02]], false, 0.02), { w: r * 0.18, color: '#ffffff', taper: [0.3, 0.3], vary: 0.1 });
    inside(ctx, b, () => { ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#2a0840'; ctx.beginPath(); ctx.moveTo(r * 0.45, r * 2.6); ctx.quadraticCurveTo(r * 0.95, r * 1.0, 0, 0); ctx.lineTo(r * 2, 0); ctx.lineTo(r * 2, r * 2.6); ctx.fill(); ctx.restore(); });
  });
}
function bunch(ctx, p, s = 1, tail = 0.12) { // strings meet at (0, 0)
  const B = [[-0.30, 0.52, 0.17, 0.30, 2], [0.30, 0.50, 0.17, -0.30, 3], [0.0, 0.66, 0.18, 0.0, 5], [-0.155, 0.40, 0.165, 0.12, 0], [0.165, 0.38, 0.165, -0.14, 1]];
  const pos = B.map(([x, y, r, a, c], k) => { const w = wave(p, 0.15 * k); return [x * s + 0.022 * w, y * s + 0.015 * wave(p, 0.15 * k + 0.25), r * s, a - 0.07 * w, c]; });
  for (const [x, y] of pos) line(ctx, spline([[x, y], [x * 0.42 + 0.01, y * 0.45], [0, 0]], false, 0.03), { w: 0.018, taper: [1, 1] });
  if (tail) line(ctx, spline([[0, 0], [0.02, -tail * 0.5], [-0.01, -tail]], false, 0.02), { w: 0.018, taper: [1, 0.3] });
  for (const [x, y, r, a, c] of pos) balloon(ctx, x, y, r, a, TOY[c]);
}

// ---- the bumper car, from behind. He sits in it with one arm up
function drawDrive(ctx, i) {
  const p = i / 4, b = 0.018 * wave(p), t = 0.02 * wave(p, 0.25);
  ctx.rotate(t);
  // the pole to the ceiling, with a flag for want of a ceiling
  line(ctx, resample([[-0.47, 0.5 + b], [-0.50, 1.40 + b]], 0.04), { w: 0.055, taper: [1, 1] }); line(ctx, resample([[-0.47, 0.5 + b], [-0.50, 1.385 + b]], 0.04), { w: 0.026, color: C.bone, taper: [1, 1] });
  const f = (q) => 0.02 * sin(TAU * (p - q)); shape(ctx, spline([[-0.50, 1.40 + b], [-0.36, 1.375 + b + f(0.1)], [-0.22, 1.33 + b + f(0.35)], [-0.35, 1.27 + b + f(0.2)], [-0.50, 1.22 + b]], true, 0.02), C.coral, { w: 0.028 });
  dot(ctx, -0.50, 1.42 + b, 0.03, 0.03, C.ink);
  boyBack(ctx, { y: 0.10 + b, sy: 1, L: { hide: 1 }, R: { hide: 1 }, noShorts: 1, cr: 0.02 * wave(p, 0.1), dr: 0.05 * wave(p, 0.3), dy: 0.012 * wave(p, 0.4), ck: -0.02 * wave(p, 0.35), cow: 0.25 * wave(p, 0.3), ride: 0.03, aL: { e: [-0.36, 0.52], h: [-0.24, 0.40], r: 0.6 }, aR: { e: [0.40, 0.82], h: [0.50, 1.06 + 0.02 * wave(p, 0.2)] }, st: -0.18 + 0.10 * wave(p, 0.35), tw: 0.3 * wave(p, 0.4) });
  ctx.translate(0, b);
  // the tub
  const tub = spline([[-0.60, 0.20], [-0.63, 0.40], [-0.55, 0.60], [-0.38, 0.665], [-0.20, 0.60], [0, 0.575], [0.20, 0.60], [0.38, 0.665], [0.55, 0.60], [0.63, 0.40], [0.60, 0.20], [0, 0.13]], true, 0.02);
  shape(ctx, tub, C.sea, { w: 0.044 });
  inside(ctx, tub, () => {
    ctx.fillStyle = C.teal; ctx.beginPath(); ctx.moveTo(0.36, 0.8); ctx.quadraticCurveTo(0.56, 0.4, 0.36, 0); ctx.lineTo(1, 0); ctx.lineTo(1, 0.8); ctx.fill();
    line(ctx, spline([[-0.545, 0.36], [-0.50, 0.53], [-0.38, 0.605]], false, 0.02), { w: 0.036, color: C.cream, taper: [0.2, 0.2] });
    line(ctx, spline([[-0.64, 0.335], [0, 0.275], [0.64, 0.335]], false, 0.03), { w: 0.05, color: C.verm, taper: [1, 1] });
  });
  shape(ctx, oval(0, 0.415, 0.145, 0.135, 0, 40), C.cream, { w: 0.030 });
  // his number is five
  at(ctx, 0, 0.415, 0, 1, () => { line(ctx, spline([[0.055, 0.075], [0, 0.072], [-0.042, 0.075]], false, 0.01), { w: 0.036, color: C.verm, taper: [1, 1] }); line(ctx, spline([[-0.042, 0.075], [-0.048, 0.02], [0.0, 0.028], [0.052, -0.005], [0.045, -0.058], [0.0, -0.082], [-0.052, -0.055]], false, 0.01), { w: 0.036, color: C.verm, taper: [1, 0.8] }); });
  for (const s of [-1, 1]) { shape(ctx, oval(s * 0.44, 0.435, 0.062, 0.062, 0, 22), s < 0 ? C.coral : C.brick, { w: 0.028 }); dot(ctx, s * 0.44 - 0.018, 0.455, 0.016, 0.016, C.cream); }
  // rubber all round
  const bump = spline([[-0.68, 0.175], [-0.69, 0.10], [-0.60, 0.035], [0, -0.005], [0.60, 0.035], [0.69, 0.10], [0.68, 0.175], [0.60, 0.235], [0, 0.20], [-0.60, 0.235]], true, 0.02);
  shape(ctx, bump, C.umber, { w: 0.044 }); inside(ctx, bump, () => line(ctx, spline([[-0.64, 0.165], [-0.4, 0.165], [0, 0.145], [0.4, 0.165]], false, 0.03), { w: 0.026, color: C.coral, taper: [0.1, 0.1] }));
  // sparks off the floor
  for (let k = 0; k < 3; k++) { const s = k === 1 ? -1 : 1, q = (p + k * 0.37) % 1, x = s * (0.66 + q * 0.14), y = 0.02 + 0.14 * q; line(ctx, [[x, y], [x + s * 0.05, y + 0.05]], { w: 0.03, color: C.cream, taper: [1, 0.1], seed: k + i }); }
}

// ---- splat, slide, stars
export function star(ctx, x, y, r, a, col, w = 0.026, inner = 0.46) {
  shape(ctx, poly(Array.from({ length: 10 }, (_, k) => { const g = a + Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * inner : r; return [x + cos(g) * q, y + sin(g) * q]; }), r * 0.3), col, { w, mis: 0.4 });
}
function crashPose(i) {
  const splay = (y, sx, sy, k, st, dy = 0) => ({ y, sx, sy, dy, ds: [1.08, 0.94], belly: 0.12, ride: 0.05, ck: 0.02, cow: 0.2, L: foot(-0.34, 0.10 + k, 0.9, 1.15, 0.9), R: foot(0.34, 0.10 + k, 0.9, 1.15, -0.9), aL: { e: [-0.40, 0.86], h: [-0.58, 1.06], r: 2.2, k: 1.15 }, aR: { e: [0.43, 0.76], h: [0.54, 0.98] }, st, tw: 0.2 * i });
  const sit = (st, w, t) => ({ y: -0.245, sy: 1, sx: 1, belly: 0.10, ride: 0.0, ck: -0.04, cow: -0.5 + w, cr: t, dr: t * 2.2, dx: t * 0.4, L: foot(-0.36, 0.0, 0, 1.15, 0.5), R: foot(0.36, 0.0, 0, 1.15, -0.5), aL: { e: [-0.42, 0.56], h: [-0.47, 0.36], r: -1.8 }, aR: { e: [0.45, 0.62], h: [0.53, 0.82] }, st, tw: 0.2 * i,
    over: (c) => { for (let k = 0; k < 4; k++) { const g = (k / 4 + i * 0.125) * TAU, x = cos(g) * 0.33, y = 0.985 + 0.075 * sin(g); star(c, x, y + (sin(g) > 0 ? 0.03 : 0), 0.058 - 0.012 * sin(g), g, k % 2 ? C.coral : C.cream, 0.022); } } });
  const burst = (r0, r1) => (c) => { for (let k = 0; k < 11; k++) { const g = k / 11 * TAU + 0.2; line(c, [[cos(g) * r0 * 1.05, 0.64 + sin(g) * r0], [cos(g) * r1 * 1.05, 0.64 + sin(g) * r1]], { w: 0.042, color: k % 3 ? C.cream : C.coral, taper: [0.2, 1], seed: k }); } };
  return [{ ...splay(0.06, 1.20, 0.90, 0.02, -0.34), under: burst(0.66, 0.84) }, { ...splay(0.05, 1.05, 1.04, 0.0, -0.18), under: burst(0.80, 0.88) }, splay(0.02, 1.10, 0.97, -0.02, -0.30), { ...splay(-0.10, 1.04, 1.02, -0.06, -0.40, 0.02), ck: 0.05, cow: -0.4, ride: 0.10 }, sit(-0.55, 0.3, -0.05), sit(-0.38, 0, 0.05)][i];
}

// ------------------------------------------------------------------------------------------------ the boy, from the front
/** A shoe coming at us. sole: 0 flat on the floor, 1 we see the bottom of it. */
function toe(ctx, f, s) {
  if (f.hide) return;
  if (f.sole > 0.5) return heel(ctx, f.x, f.y, f.sole, f.r, f.k, s);
  at(ctx, f.x, f.y, f.r, f.k, () => {
    shape(ctx, spline([[-0.10, 0.02], [-0.092, 0.085], [-0.055, 0.135], [0.055, 0.135], [0.092, 0.085], [0.10, 0.02], [0, 0.0]], true, 0.015), C.brick, { w: 0.030 });
    shape(ctx, spline([[-0.085, 0.02], [-0.075, 0.062], [0, 0.085], [0.075, 0.062], [0.085, 0.02], [0, 0.005]], true, 0.012), C.cream, { w: 0.022 });
    line(ctx, [[-0.03, 0.118], [0.03, 0.100]], { w: 0.016, color: C.cream, taper: [1, 1] }); line(ctx, [[0.03, 0.118], [-0.03, 0.100]], { w: 0.016, color: C.cream, taper: [1, 1] });
    line(ctx, spline([[-0.105, 0.012], [0, -0.004], [0.105, 0.012]], false, 0.02), { w: 0.034, taper: [1, 1] });
  });
}
const FREST = { ...REST, aP: { e: [-0.41, 0.66], h: [-0.47, 0.88] }, aF: { e: [0.36, 0.60], h: [0.40, 0.46], r: -1.5 }, look: [0, 0] };
/** From the front the torch is on our left. `popOver`: the sweet is held in front of him, not beside him. */
function boyFront(ctx, pose) {
  const p = { ...FREST, ...pose }, pv = p.piv, Y = p.y;
  ctx.translate(p.x, 0); ctx.scale(p.sx, p.sy); ctx.translate(pv[0], pv[1]); ctx.rotate(p.rot); ctx.translate(-pv[0], -pv[1]);
  if (p.under) p.under(ctx);
  const hy = 0.36 + Y, B = 1 + p.belly, chest = [p.cx, 0.60 + Y + p.cy], T = (x, y) => add(rot([x, y], p.cr), chest[0], chest[1]);
  const leg = (f, s) => {
    if (f.hide) return; const hip = [p.hx + s * 0.105, hy], a = [f.x, f.y + 0.11 * f.k], knee = f.kn ?? [lerp(hip[0], f.x, 0.55) + s * 0.025, lerp(hip[1], a[1], 0.5) + 0.02];
    hose(ctx, [hip, knee, a], 0.105, SKIN, 0.030, 5 + s);
    if (f.sole < 0.6) { if (s > 0) { hose(ctx, [a, mix2(a, knee, 0.22), mix2(a, knee, 0.45)], 0.10, C.cream, 0.026, 7); const u = mix2(a, knee, 0.36); line(ctx, [[u[0] - 0.045, u[1]], [u[0] + 0.045, u[1]]], { w: 0.026, color: C.verm, taper: [1, 1] }); } else for (const q of [0.0, 0.05]) shape(ctx, oval(a[0], a[1] + 0.03 + q, 0.077 - q * 0.2, 0.034, -0.1, 20), C.cream, { w: 0.022 }); }
  };
  const lf = [[p.L, -1], [p.R, 1]];
  for (const [f, s] of lf) if (!f.over) { leg(f, s); toe(ctx, f, s); }
  shape(ctx, oval(lerp(p.hx, chest[0], 0.35), hy + 0.115, 0.285 * B, 0.135, p.hipR, 36), SKIN, { w: 0.036 });
  if (!p.noShorts) {
    ctx.save(); ctx.translate(p.hx, hy); ctx.rotate(p.hipR);
    const W = 0.248 * (1 + p.belly * 0.5), sh = spline([[-W, 0.085], [-W - 0.022, -0.02], [-W + 0.012, -0.125], [-0.115, -0.135], [-0.03, -0.115], [0, -0.085], [0.03, -0.115], [0.115, -0.135], [W - 0.012, -0.125], [W + 0.022, -0.02], [W, 0.085], [W * 0.5, 0.045], [0, 0.03], [-W * 0.5, 0.045]], true, 0.018);
    shape(ctx, sh, C.teal, { w: 0.036 });
    inside(ctx, sh, () => {
      line(ctx, spline([[-W - 0.02, 0.055], [-W * 0.5, 0.013], [0, -0.002], [W * 0.5, 0.013], [W + 0.02, 0.055]], false, 0.03), { w: 0.030, color: C.sea, taper: [1, 1] });
      line(ctx, spline([[0.0, -0.01], [0.012, -0.05], [0, -0.09]], false, 0.02), { w: 0.018 });
      ctx.fillStyle = C.deep; ctx.beginPath(); ctx.moveTo(W * 0.62, 0.1); ctx.quadraticCurveTo(W * 0.80, -0.03, W * 0.70, -0.2); ctx.lineTo(0.4, -0.2); ctx.lineTo(0.4, 0.1); ctx.fill();
    });
    ctx.restore();
  }
  line(ctx, spline([[chest[0] * 0.5 - 0.014, hy + 0.075], [chest[0] * 0.5, hy + 0.064], [chest[0] * 0.5 + 0.014, hy + 0.076]], false, 0.005), { w: 0.018 }); // his button
  ctx.save(); ctx.translate(chest[0], chest[1]); ctx.rotate(p.cr);
  const r = p.ride, q = 0.308 * B, hem = -0.080 + r, sh2 = spline([[-0.10, 0.205], [-0.185, 0.165], [-0.260, 0.07], [-q, -0.02 + r * 0.4], [-q + 0.022, hem - 0.012], [-q * 0.5, hem - 0.040], [0, hem - 0.050], [q * 0.5, hem - 0.040], [q - 0.022, hem - 0.012], [q, -0.02 + r * 0.4], [0.260, 0.07], [0.185, 0.165], [0.10, 0.205]], true, 0.02);
  shape(ctx, sh2, C.verm, { w: 0.040 });
  inside(ctx, sh2, () => {
    const cut = () => { ctx.beginPath(); ctx.moveTo(0.165, 0.25); ctx.quadraticCurveTo(0.265, 0.02, 0.18, -0.25); ctx.lineTo(0.4, -0.25); ctx.lineTo(0.4, 0.25); };
    cut(); ctx.fillStyle = C.brick; ctx.fill(); hoops(ctx, 0, hem + 0.025, 0.145, 3, 0.33, 0.055, C.cream, 20); ctx.save(); cut(); ctx.clip(); hoops(ctx, 0, hem + 0.025, 0.145, 3, 0.33, 0.055, C.bone, 20); ctx.restore();
  });
  ctx.restore();
  const sleeve = (S, e, s) => { const c1 = mix2(S, e, 0.30), c2 = mix2(S, e, 0.62), d = Math.atan2(e[1] - S[1], e[0] - S[0]); hose(ctx, [S, c1, c2], 0.150, C.verm, 0.030, 10 + s); line(ctx, [add(c2, -sin(d) * 0.066, cos(d) * 0.066), add(c2, sin(d) * 0.066, -cos(d) * 0.066)], { w: 0.045, color: C.cream, taper: [1, 1], vary: 0.1 }); const c3 = add(c2, cos(d) * 0.03, sin(d) * 0.03); line(ctx, [add(c3, -sin(d) * 0.078, cos(d) * 0.078), add(c3, sin(d) * 0.078, -cos(d) * 0.078)], { w: 0.028, taper: [0.8, 0.8] }); };
  const free = () => { const S = T(0.185, 0.105), e = add(p.aF.e, 0, Y), h = add(p.aF.h, 0, Y); hose(ctx, [S, e, h], 0.106, SKIN, 0.030, 8); paw(ctx, h[0], h[1], p.aF.r, p.aF.k ?? 1, p.aF.fist); sleeve(S, e, 1); };
  const torch = () => {
    const S = T(-0.185, 0.105), e = add(p.aP.e, 0, Y), h = add(p.aP.h, 0, Y), g = Math.PI / 2 + p.st, L = p.stick ?? STICK, tip = add(h, cos(g) * L, sin(g) * L), low = add(h, -cos(g) * 0.09, -sin(g) * 0.09);
    line(ctx, resample([low, tip], 0.03), { w: 0.056, taper: [1, 1], vary: 0.05 }); line(ctx, resample([low, tip], 0.03), { w: 0.030, color: C.cream, taper: [1, 1], vary: 0.05 });
    candy(ctx, tip[0], tip[1], p.st, p.tw, p.pk ?? 1);
    hose(ctx, [S, e, h], 0.106, SKIN, 0.030, 9); paw(ctx, h[0], h[1], p.st, 1.08, true); sleeve(S, e, -1);
  };
  const head = () => { const n = T(p.dx * 0.6, 0.395 + p.dy); ctx.save(); ctx.translate(n[0] + p.dx * 0.4, n[1]); ctx.rotate(p.dr + p.cr * 0.5); ctx.scale(p.ds[0], p.ds[1]); headFront(ctx, p); if (p.onFace) p.onFace(ctx); ctx.restore(); };
  if (p.popOver) { free(); head(); torch(); if (p.after) p.after(ctx, T); } else { free(); torch(); head(); }
  for (const [f, s] of lf) if (f.over) { leg(f, s); toe(ctx, f, s); }
}
/** From foot to foot, far too excited to stand; a look over the shoulder to see who is coming. */
function idlePose(i) {
  const p = i / 12, u = (p * 2) % 1, w = wave(p, 0.25), hop = Math.max(0, wave(u, 0.5)), sq = Math.max(0, wave(u, 0.02));
  const up = (s) => { const k = Math.max(0, -s * w); return foot(s * (0.12 + 0.05 * k), k * 0.20 + hop * 0.05, k > 0.55 ? 0.35 : 0, 1.12, s * -0.35 * k); };
  const back = smooth(0.0, 0.10, p) * (1 - smooth(0.36, 0.46, p)); // looks round during the first hop
  return {
    y: hop * 0.075 - sq * 0.05, sy: 1 + 0.06 * hop - 0.08 * sq, sx: 1 - 0.05 * hop + 0.075 * sq, hx: 0.035 * w, hipR: 0.10 * w, cx: 0.015 * w, cr: -0.07 * w, belly: 0.06 * wave(u, 0.16), ride: 0.012 + 0.018 * wave(u, 0.62),
    dx: -0.03 * wave(p, 0.35), dr: 0.07 * wave(p, 0.35), dy: 0.012 * wave(u, 0.6), ds: [1 + 0.03 * wave(u, 0.14), 1 - 0.035 * wave(u, 0.14)], ck: -0.022 * wave(u, 0.18), cow: 0.28 * wave(p, 0.42) - 0.15 * wave(u, 0.2),
    turn: 0.95 * back, look: [lerp(-0.1, 1.0, back), lerp(0.1, 0.15, back)], blink: 0, mouth: 'grin', gape: lerp(0.75, 0.35, back) + 0.15 * hop, brow: 0.5 + 0.5 * hop,
    L: up(-1), R: up(1), aP: { e: [-0.42, 0.65 + 0.03 * hop], h: [-0.475, 0.86 + 0.05 * hop] }, st: 0.22 + 0.10 * wave(p, 0.45), tw: 0.35 * wave(p, 0.5),
    aF: { e: [0.40, 0.60 + 0.05 * wave(u, 0.55)], h: [0.44 + 0.02 * wave(u, 0.1), 0.80 + 0.09 * wave(u, 0.6)], r: 1.45 + 0.4 * wave(u, 0.7), k: 1, fist: true },
  };
}
/** The big lick. The tongue is drawn after the sweet, so it lies over it. */
function lickPose(i) {
  const k = [0, 0.1, 0.35, 0.0, 0.18, 0.42, 0.68, 0.92, 1, 0.4][i], out = [0, 0, 0, 0.8, 1, 1, 1, 0.9, 0, 0][i], ant = [0, 0.6, 1, 0.3, 0, 0, 0, 0, 0, 0][i], joy = [0, 0, 0, 0, 0, 0, 0, 0.2, 1, 0.7][i];
  return {
    popOver: true, y: -0.05 * ant + 0.05 * joy, sy: 1 - 0.05 * ant + 0.05 * joy, sx: 1 + 0.045 * ant - 0.04 * joy, cr: 0.02 + 0.05 * out, hx: 0.02, belly: 0.04 * ant + 0.05 * joy, ride: 0.01 + 0.03 * joy,
    dx: 0.05 * ant - 0.05 * out, dr: -0.10 * ant + 0.16 * out - 0.05 * joy, dy: -0.01 * ant + 0.03 * k * out, turn: -0.55 * out - 0.25 * ant, look: out ? [-0.9, lerp(-0.7, 0.8, k)] : [-0.9, -0.1], blink: joy > 0.5 ? 2 : 0, brow: 0.4 + 0.6 * out,
    mouth: joy > 0.5 ? 'shut' : 'open', gape: out ? 1 : 0.35 + 0.55 * ant, ck: -0.01 * ant + 0.025 * joy, cow: 0.3 * ant - 0.45 * out * k + 0.4 * joy,
    L: foot(-0.13, 0), R: foot(0.14, joy > 0.9 ? 0.07 : 0, joy > 0.9 ? 0.3 : 0, 1.1, joy > 0.9 ? -0.3 : 0), aP: { e: [-0.42, 0.44], h: [-0.40 - 0.03 * joy, 0.475 - 0.02 * out + 0.03 * k * out] }, st: 0.12 - 0.03 * out + 0.10 * joy, tw: lerp(0, 0.7, k) , stick: 0.37,
    aF: joy > 0.5 ? { e: [0.40, 0.58], h: [0.30, 0.50], r: 2.7, k: 1 } : { e: [0.40, 0.60 + 0.04 * out], h: [0.46, 0.76 + 0.06 * out], r: 1.2, k: 1, fist: true },
    after: out < 0.05 ? null : (ctx, T) => { // from the mouth, across the sweet, bottom to top
      const m = add(T(-0.070, 0.218), 0, 0.0), tipY = lerp(0.66, 1.02, k), tx = lerp(-0.50, -0.56, k), mid = [lerp(-0.30, -0.34, k), lerp(0.68, 0.93, k)];
      const o = ribbon([m, mid, [tx, tipY]], (q) => (0.050 + 0.052 * Math.sin(q * Math.PI * 0.62)) * (q < 0.12 ? Math.sqrt(Math.max(0.02, 1 - (1 - q / 0.12) ** 2)) : 1) * (q > 0.78 ? Math.sqrt(Math.max(0.02, 1 - ((q - 0.78) / 0.22) ** 2)) : 1), 0.012);
      shape(ctx, o, C.coral, { w: 0.030 }); line(ctx, spline([m, mid, [lerp(mid[0], tx, 0.75), lerp(mid[1], tipY, 0.75)]], false, 0.02), { w: 0.020, color: C.brick, taper: [0.8, 0.2] });
      for (let q = 0; q < 2; q++) { const s = q ? 1 : -1; dot(ctx, tx - 0.05 - 0.05 * q, tipY + s * 0.09 + 0.03, 0.013, 0.019, C.cream); }
    },
  };
}
function frontRunPose(i) {
  const p = i / 12, u = (p * 2) % 1, w = wave(p, 0.2);
  // coming at us: the knee that is forward shows its sole at the top of the kick
  const st = (q, s) => { const [x, y, sole, k] = keyed([[0.00, 0.13, 0.10, 0.9, 1.22], [0.09, 0.115, 0.01, 0, 1.14], [0.22, 0.105, 0.0, 0, 1.05], [0.36, 0.11, 0.05, 0, 0.94], [0.50, 0.16, 0.18, 0, 0.84], [0.62, 0.20, 0.25, 0, 0.82], [0.76, 0.19, 0.25, 0.1, 0.96], [0.90, 0.17, 0.22, 0.85, 1.16]], q, true); return foot(s * x, Math.max(0, y), clamp(sole), k * 1.05, -s * 0.4 * clamp(y / 0.25), { over: q % 1 > 0.70 }); };
  return {
    y: 0.045 - 0.055 * wave(u, 0.24), sy: 1 - 0.075 * wave(u, 0.22), sx: 1 + 0.065 * wave(u, 0.24), hx: -0.030 * w, hipR: 0.10 * w, cx: 0.012 * w, cr: -0.075 * w, belly: 0.075 * wave(u, 0.36), ride: 0.015 - 0.022 * wave(u, 0.36),
    dx: 0.03 * wave(p, 0.3), dy: -0.018 * wave(u, 0.34), dr: 0.06 * wave(p, 0.3), ds: [1 + 0.045 * wave(u, 0.3), 1 - 0.05 * wave(u, 0.3)], ck: -0.030 * wave(u, 0.4), cow: 0.30 * wave(p, 0.4) - 0.22 * wave(u, 0.42),
    look: [0.1, 0.15], mouth: 'grin', gape: 0.8 + 0.2 * wave(u, 0.5), brow: 0.6 + 0.3 * wave(u, 0.5), blink: 0, L: st(p, -1), R: st(p + 0.5, 1),
    aP: { e: [-0.42, 0.665 + 0.02 * wave(u, 0.3)], h: [-0.475 - 0.02 * wave(p, 0.35), 0.875 - 0.03 * wave(u, 0.36)] }, st: 0.22 + 0.10 * wave(p, 0.42), tw: 0.35 * wave(p, 0.45),
    aF: { e: [0.40, 0.60 - 0.035 * wave(p, 0.5)], h: [0.42 - 0.05 * wave(p, 0.5), 0.665 - 0.185 * wave(p, 0.55)], r: 1.57 - 1.2 * wave(p, 0.5) , k: 1 - 0.12 * wave(p, 0.5), fist: true },
  };
}

// ------------------------------------------------------------------------------------------------ mum and dad
// Mum is an exclamation mark, dad is a full stop. The cowlick runs in the family, and so do the cheeks.
const gait = (p, s, o) => { // a run or a walk: x how far apart, lift how high the heel comes up, out how far it flies sideways
  const [x, y, sole, k] = keyed(STRIDE, p, true), f = clamp(y / 0.36);
  return { x: s * (o.x + (x - 0.105) * o.out), y: Math.max(0, y) * o.lift, sole: clamp(sole) * (o.sole ?? 1), k: k * o.k, r: -s * o.turn * clamp(sole) * f };
};
const cheeks = (ctx, x, y, r, ck, w = 0.034) => { for (const s of [-1, 1]) { shape(ctx, oval(s * x, y + ck, r * 1.12, r - ck * 0.4, s * 0.3, 28), SKIN, { w }); line(ctx, spline([[s * (x + r * 0.45), y + ck - r * 0.45], [s * (x + r * 0.72), y + ck], [s * (x + r * 0.60), y + ck + r * 0.4]], false, 0.01), { w: 0.024, color: C.coral, taper: [0.3, 0.3] }); } };
const ears = (ctx, x, y, r) => { for (const s of [-1, 1]) { shape(ctx, oval(s * x, y, r * 0.85, r, s * -0.25, 22), SKIN, { w: 0.030 }); line(ctx, spline([[s * (x + 0.006), y + r * 0.5], [s * (x + r * 0.4), y], [s * (x + 0.008), y - r * 0.45]], false, 0.01), { w: 0.016 }); } };

/** The prize: an octopus of plush as big as a sofa cushion. It faces backwards and is having a lovely time. `fl`: how the arms stream, -1..1; `p` drives the wiggle. */
function octopus(ctx, p, fl = 0, k = 1) {
  ctx.save(); ctx.scale(k, k);
  for (const [i, x] of [[0, -0.20], [5, 0.20], [1, -0.12], [4, 0.12], [2, -0.04], [3, 0.05]]) {
    const w = wave(p, 0.12 * i), w2 = wave(p, 0.12 * i + 0.25), dx = x * 1.1, far = Math.abs(x) / 0.2, sd = x < 0 ? -1 : 1, c = [[x, -0.10], [x + dx * 0.5 + 0.02 * w, -0.22 + fl * 0.04], [x + dx * 0.9 + 0.04 * w2, -0.33 + fl * (0.05 + 0.10 * far)], [x + dx * 1.4 + 0.05 * w, -0.43 + 0.05 * far + fl * (0.07 + 0.20 * far)], [x + dx * 1.9 + sd * 0.05 + 0.04 * w2, -0.50 + 0.13 * far + fl * (0.10 + 0.26 * far)]];
    const o = ribbon(c, (q) => 0.056 * (1 - q * 0.62), 0.02); shape(ctx, o, i % 2 ? C.coral : C.verm, { w: 0.030, seed: i });
    for (const q of [1, 2, 3]) dot(ctx, lerp(c[q][0], c[q + 1][0], 0.3), lerp(c[q][1], c[q + 1][1], 0.3) - 0.012, 0.017, 0.013, C.cream);
  }
  const b = spline([[-0.20, -0.11], [-0.265, 0.06], [-0.225, 0.24], [-0.08, 0.335], [0.08, 0.335], [0.225, 0.24], [0.265, 0.06], [0.20, -0.11], [0, -0.15]], true, 0.02);
  shape(ctx, b, C.coral, { w: 0.040 });
  inside(ctx, b, () => {
    ctx.fillStyle = C.verm; ctx.beginPath(); ctx.moveTo(0.10, 0.36); ctx.quadraticCurveTo(0.235, 0.08, 0.08, -0.2); ctx.lineTo(0.4, -0.2); ctx.lineTo(0.4, 0.4); ctx.fill();
    line(ctx, spline([[-0.215, 0.10], [-0.18, 0.22], [-0.08, 0.29]], false, 0.02), { w: 0.034, color: C.peach, taper: [0.2, 0.2] });
    line(ctx, spline([[0.0, 0.34], [0.02, 0.26], [0.0, 0.19]], false, 0.02), { w: 0.014 }); for (const y of [0.30, 0.25, 0.21]) line(ctx, [[-0.012, y], [0.034, y]], { w: 0.012 });
  });
  for (const s of [-1, 1]) { shape(ctx, oval(s * 0.088, 0.075, 0.060, 0.066, 0, 24), C.cream, { w: 0.022 }); if (s < 0) dot(ctx, s * 0.088 + 0.012, 0.070, 0.024, 0.028, C.ink); else { line(ctx, [[0.062, 0.098], [0.110, 0.052]], { w: 0.022, taper: [1, 1] }); line(ctx, [[0.110, 0.098], [0.062, 0.052]], { w: 0.022, taper: [1, 1] }); } dot(ctx, s * 0.165, -0.015, 0.032, 0.022, C.verm); }
  line(ctx, spline([[-0.065, -0.030], [0, -0.066], [0.065, -0.030]], false, 0.01), { w: 0.024 });
  ctx.restore();
}
/** The jacket he refused to wear, held by the collar. a: which way it streams. */
function jacket(ctx, x, y, a, p, k = 1) {
  at(ctx, x, y, a, k, () => {
    const f = (q, z) => 0.045 * z * sin(TAU * (p - q));
    for (const s of [-1, 1]) { const o = ribbon([[s * 0.09, -0.07], [s * 0.20, -0.15 + f(0.1, 1)], [s * 0.24, -0.29 + f(0.25, 1.4)]], (q) => 0.055 + 0.01 * q, 0.02); shape(ctx, o, C.sea, { w: 0.028 }); line(ctx, [[s * 0.185, -0.275 + f(0.25, 1.4)], [s * 0.295, -0.295 + f(0.25, 1.4)]], { w: 0.030, color: C.verm, taper: [1, 1] }); }
    const o = spline([[-0.075, 0.0], [-0.135, -0.07], [-0.155 + f(0.1, 0.6), -0.22], [-0.175 + f(0.2, 1), -0.38 + f(0.1, 0.5)], [0 + f(0.25, 1), -0.41 + f(0.3, 0.6)], [0.175 + f(0.2, 1), -0.37 + f(0.4, 0.6)], [0.155 + f(0.1, 0.6), -0.22], [0.135, -0.07], [0.075, 0.0], [0, -0.03]], true, 0.018);
    shape(ctx, o, C.sea, { w: 0.032 });
    inside(ctx, o, () => { ctx.fillStyle = C.teal; ctx.fillRect(0.06, -0.5, 0.3, 0.6); line(ctx, spline([[0, -0.02], [f(0.1, 0.5), -0.2], [f(0.25, 1), -0.42]], false, 0.02), { w: 0.016 }); });
    for (const q of [-0.13, -0.22, -0.31]) dot(ctx, 0.03 + f(0.2, -q * 2), q, 0.015, 0.015, C.cream);
  });
}
/** A bag on two strings, hanging from (0, 0). */
function tote(ctx, a, k = 1) {
  at(ctx, 0, 0, a, k, () => {
    line(ctx, spline([[-0.085, -0.17], [-0.06, -0.06], [0, 0], [0.06, -0.06], [0.085, -0.17]], false, 0.02), { w: 0.026, taper: [1, 1] });
    // what they have not managed to lose yet
    shape(ctx, spline([[-0.10, -0.16], [-0.12, -0.05], [-0.07, -0.02], [-0.03, -0.07], [-0.02, -0.17]], true, 0.012), C.bone, { w: 0.020 }); shape(ctx, box2(0.03, -0.17, 0.06, 0.13), C.verm, { w: 0.020 }); shape(ctx, box2(0.037, -0.05, 0.046, 0.03), C.cream, { w: 0.016 });
    const o = spline([[-0.145, -0.15], [-0.16, -0.30], [-0.135, -0.42], [0, -0.445], [0.135, -0.42], [0.16, -0.30], [0.145, -0.15], [0, -0.165]], true, 0.02); shape(ctx, o, C.bone, { w: 0.032 });
    inside(ctx, o, () => { ctx.fillStyle = C.coral; ctx.fillRect(-0.3, -0.36, 0.6, 0.055); }); star(ctx, 0, -0.27, 0.062, 0.1, C.verm, 0.018);
  });
}
const box2 = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 0.02);
/** An open hand with the fingers spread, along +x. */
function splay(ctx, x, y, r, k, side = 1) {
  at(ctx, x, y, r, [k, k * side], () => {
    for (const [a, l] of [[0.62, 0.10], [0.18, 0.125], [-0.26, 0.115]]) hose(ctx, [[0.03, a * 0.04], [0.03 + cos(a) * l * 0.6, sin(a) * l * 0.6], [0.03 + cos(a) * l, sin(a) * l]], 0.044, SKIN, 0.022, a * 9);
    hose(ctx, [[0.0, -0.03], [0.015, -0.075], [0.045, -0.105]], 0.044, SKIN, 0.022, 3);
    shape(ctx, oval(0.02, -0.004, 0.056, 0.058, 0, 24), SKIN, { w: 0.024 }); ctx.save(); ctx.scale(0.7, 0.7); dot(ctx, 0.045, 0, 0.05, 0.05, SKIN); ctx.restore();
  });
}

const DOTS = [[-0.10, 1.28], [0.06, 1.22], [-0.03, 1.10], [0.10, 1.05], [-0.13, 0.98], [0.02, 0.93], [0.15, 0.86], [-0.08, 0.80], [-0.21, 0.76], [0.08, 0.70], [0.23, 0.68], [-0.15, 0.62], [0.0, 0.60]];
/** Mum from behind, 1.85 m to the top of the bun. */
function mumBack(ctx, pose) {
  const p = { y: 0, sy: 1, sx: 1, rot: 0, piv: [0, 0], hx: 0, sw: 0, cx: 0, cr: 0, dx: 0, dy: 0, dr: 0, ck: 0, cow: 0, scarf: 0, scp: 0, ...pose }, Y = p.y;
  ctx.scale(p.sx, p.sy); ctx.translate(p.piv[0], p.piv[1]); ctx.rotate(p.rot); ctx.translate(-p.piv[0], -p.piv[1]);
  const shoe = (f, s) => heel(ctx, f.x, f.y, f.sole, f.r, f.k, s, C.umber, C.umber);
  const leg = (f, s) => { const hip = [p.hx + s * 0.075, 0.78 + Y], a = [f.x, f.y + 0.10 * f.k], up = clamp(f.y / 0.45); hose(ctx, [hip, [lerp(hip[0], f.x, 0.5) - s * 0.03 * up, lerp(hip[1], a[1], 0.5) - 0.10 * up], a], 0.088, C.bone, 0.028, 5 + s); };
  const lf = [[p.L, -1], [p.R, 1]];
  for (const [f, s] of lf) { leg(f, s); if (f.sole <= 0.28) shoe(f, s); }
  if (p.under) p.under(ctx, Y);
  // the dress: one long bell with dots on
  const w = p.sw, S = (x, y) => add(rot([x, y - 0.9], p.cr), p.cx, 0.9 + Y), hem = 0.555 + Y;
  const pts = [S(-0.085, 1.43), S(-0.150, 1.36), S(-0.130, 1.20), S(-0.095, 1.04), [-0.185 + p.hx, 0.86 + Y], [-0.285 + w, hem + 0.02 + w * 0.4], [-0.14 + w * 1.1, hem - 0.03], [0.0 + w * 1.1, hem + 0.005], [0.14 + w * 1.1, hem - 0.03], [0.285 + w, hem + 0.02 - w * 0.4], [0.185 + p.hx, 0.86 + Y], S(0.095, 1.04), S(0.130, 1.20), S(0.150, 1.36), S(0.085, 1.43)];
  const d = spline(pts, true, 0.022); shape(ctx, d, C.teal, { w: 0.040 });
  inside(ctx, d, () => {
    ctx.fillStyle = C.deep; ctx.beginPath(); ctx.moveTo(0.075, 1.5); ctx.quadraticCurveTo(0.05, 1.1, 0.12 + w, 0.4); ctx.lineTo(0.6, 0.4); ctx.lineTo(0.6, 1.5); ctx.fill();
    for (const [x, y] of DOTS) { const q = clamp((1.0 - y) / 0.4), z = y > 1 ? S(x, y) : [x + w * q + p.hx * (1 - q), y + Y]; dot(ctx, z[0], z[1], 0.022, 0.022, C.cream); }
    for (const x of [-0.14, 0.02, 0.15]) line(ctx, spline([[x * 0.4 + p.hx, 0.98 + Y], [x * 0.8 + w * 0.5, 0.78 + Y], [x + w, hem - 0.02]], false, 0.03), { w: 0.014, taper: [0.1, 0.6] });
    line(ctx, spline([S(-0.14, 1.035), S(0, 1.015), S(0.14, 1.035)], false, 0.02), { w: 0.050, color: C.verm, taper: [1, 1] });
  });
  for (const x of [-1, 1]) shape(ctx, spline([S(0, 1.022), S(x * 0.075, 1.062), S(x * 0.085, 1.005)], true, 0.012), C.verm, { w: 0.020 }); shape(ctx, oval(...S(0, 1.022), 0.02, 0.022, 0, 14), C.verm, { w: 0.018 });
  for (const [f, s] of lf) if (f.sole > 0.28) shoe(f, s);
  if (p.behind) p.behind(ctx, S);
  // neck, scarf, head
  const n = S(p.dx, 1.60 + p.dy);
  hose(ctx, [S(0, 1.38), [lerp(S(0, 1.38)[0], n[0], 0.5), 1.45 + Y], [n[0], n[1] - 0.06]], 0.075, SKIN, 0.026);
  const armsDrawn = () => { for (const s of [-1, 1]) { const a = s < 0 ? p.aL : p.aR; if (!a) continue; const sh = S(s * 0.125, 1.345), e = add(a.e, 0, Y), h = add(a.h, 0, Y); if (a.under) a.under(ctx, h); hose(ctx, [sh, e, h], 0.080, SKIN, 0.027, 7 + s); if (a.splay) splay(ctx, h[0], h[1], a.r, a.k ?? 1, s); else paw(ctx, h[0], h[1], a.r ?? -1.6, (a.k ?? 1) * 0.92, a.fist); const c = mix2(sh, e, 0.36); hose(ctx, [sh, mix2(sh, c, 0.5), c], 0.118, C.teal, 0.030, 12 + s); if (a.over) a.over(ctx, h, e); } };
  if (!p.armsLast) armsDrawn();
  // the scarf streams behind, which is towards us
  const sf = (x, l, o) => { const c = [S(x * 0.4, 1.435)]; for (let i = 1; i <= 4; i++) { const k = i / 4; c.push(add(c[0], x * k * 1.2 + 0.05 * k * sin(TAU * (p.scp - o - k * 0.5)), -l * k * (1 - p.scarf) + p.scarf * l * k * 0.6)); } shape(ctx, ribbon(c, (q) => 0.030 + 0.028 * q, 0.02), C.verm, { w: 0.026 }); line(ctx, spline(c.slice(1), false, 0.02), { w: 0.018, color: C.coral, taper: [0.1, 0.6] }); };
  sf(0.10, 0.30, 0.15); sf(-0.06, 0.26, 0);
  shape(ctx, spline([S(-0.105, 1.41), S(-0.10, 1.465), S(0, 1.475), S(0.10, 1.465), S(0.105, 1.41), S(0, 1.385)], true, 0.015), C.verm, { w: 0.030 });
  ctx.save(); ctx.translate(n[0], n[1]); ctx.rotate(p.dr);
  cheeks(ctx, 0.150, -0.070, 0.076, p.ck * 0.8); ears(ctx, 0.172, 0.015, 0.045);
  for (const s of [-1, 1]) dot(ctx, s * 0.185, -0.045 + p.ck * 0.6, 0.017, 0.022, C.cream); // earrings
  const hair = spline([[-0.168, 0.01], [-0.150, 0.115], [-0.06, 0.172], [0.06, 0.172], [0.150, 0.115], [0.168, 0.01], [0.125, -0.085], [0.05, -0.122], [0, -0.108], [-0.05, -0.122], [-0.125, -0.085]], true, 0.015);
  // cowlick out of the bun
  const by = 0.225 + p.ck * -0.5; lock(ctx, 0.0, by + 0.05, 1.72 - p.cow * 0.7, 0.215, -1.9 - p.cow, 0.046);
  shape(ctx, hair, HAIR, { w: 0.034, vary: 0.35 });
  inside(ctx, hair, () => { for (let i = 0; i < 9; i++) { const g = -2.9 + i * 0.33; line(ctx, spline([[cos(g) * 0.20, sin(g) * 0.20 + 0.03], [cos(g) * 0.10, sin(g) * 0.09 + 0.09], [0, 0.17]], false, 0.02), { w: i % 3 === 1 ? 0.024 : 0.012, color: i % 3 === 1 ? C.coral : C.ink, taper: [0.2, 0.6], seed: i }); } line(ctx, spline([[-0.142, 0.03], [-0.125, 0.10], [-0.05, 0.148]], false, 0.02), { w: 0.020, color: C.bone, taper: [0.1, 0.1] }); });
  const bun = oval(0, by, 0.098, 0.082, 0, 30); shape(ctx, bun, HAIR, { w: 0.032 }); line(ctx, Array.from({ length: 22 }, (_, i) => { const q = i / 21, g = 2.6 - q * 7, r = 0.066 * (1 - q * 0.8); return [cos(g) * r, by + sin(g) * r * 0.85]; }), { w: 0.018, color: C.coral, taper: [0.3, 0.6] });
  line(ctx, [[-0.12, by - 0.035], [0.125, by + 0.05]], { w: 0.030, taper: [1, 1] }); line(ctx, [[-0.115, by - 0.033], [0.12, by + 0.048]], { w: 0.014, color: C.cream, taper: [1, 1] }); // a hairpin: a lolly stick
  ctx.restore();
  if (p.armsLast) armsDrawn();
  if (p.front) p.front(ctx, S);
}
const mumRun = (p) => {
  const u = (p * 2) % 1, w = wave(p, 0.2), g = (q, s) => gait(q, s, { x: 0.085, out: 1.15, lift: 1.55, k: 0.92, turn: 0.75 });
  return {
    y: 0.05 - 0.055 * wave(u, 0.24), sy: 1 - 0.045 * wave(u, 0.22), sx: 1 + 0.04 * wave(u, 0.24), hx: -0.025 * w, sw: 0.055 * wave(p, 0.36), cx: 0.02 * w, cr: -0.055 * w, dx: 0.02 * wave(p, 0.3), dy: -0.016 * wave(u, 0.34), dr: 0.08 * wave(p, 0.32), ck: -0.018 * wave(u, 0.4), cow: 0.35 * wave(p, 0.42) - 0.2 * wave(u, 0.42), scarf: 0.42 + 0.10 * wave(u, 0.4), scp: p * 2,
    L: g(p, -1), R: g(p + 0.5, 1),
    aL: { e: [-0.34, 1.13], h: [-0.30, 0.93 + 0.02 * wave(u, 0.4)], r: 0.1, k: 1, under: (ctx) => { ctx.save(); ctx.translate(-0.43 + 0.012 * w, 1.02 + 0.05 - 0.035 * wave(u, 0.44)); ctx.rotate(0.10 + 0.09 * wave(p, 0.42)); octopus(ctx, p * 2, 0.35 + 0.55 * wave(u, 0.08), 0.98); ctx.restore(); } },
    aR: { e: [0.36 + 0.02 * wave(p, 0.5), 1.16 + 0.03 * wave(p, 0.0)], h: [0.47 + 0.03 * wave(p, 0.1), 1.44 + 0.07 * wave(p, 0.02)], r: 1.35 - 0.35 * wave(p, 0.1), k: 1.02, splay: true, over: (ctx, h, e) => { ctx.save(); ctx.translate(e[0] + 0.02, e[1] - 0.02); tote(ctx, 0.10 + 0.34 * wave(p, 0.40), 0.92); ctx.restore(); } },
  };
};
function mumGrab(i) {
  const k = [-0.6, 0.35, 1, 1, 0.7, 0.2][i], shut = i > 3, up = Math.max(0, k), dn = Math.max(0, -k);
  const h = (s) => [s * lerp(0.42, shut ? 0.12 : 0.20, up) , lerp(1.02, 1.93, up)];
  return {
    y: 0.02 - 0.16 * dn + 0.05 * up, sy: 1 - 0.10 * dn + 0.07 * up - (i === 4 ? 0.06 : 0), sx: 1 + 0.08 * dn - 0.04 * up, hx: 0.03, sw: 0.04 - 0.08 * up, cr: -0.03 + 0.04 * (i % 2), dy: -0.045 * up, dr: 0.10 * (i % 2 ? 1 : -1) * 0.5, ck: 0.02 * up - 0.02 * dn, cow: 0.5 * dn - 0.6 * up, scarf: 0.35 + 0.5 * up, scp: i / 6, armsLast: true,
    L: i < 1 ? foot(-0.10, 0, 0, 0.95) : { x: -0.17 - 0.05 * up, y: 0.10 + 0.40 * up, sole: 1, k: 1.02, r: 0.7 }, R: i < 1 ? foot(0.12, 0, 0, 0.95) : foot(0.07, 0.02 * up, i === 2 || i === 3 ? 0.5 : 0, 0.98),
    // the octopus has had to hold on by itself
    behind: (ctx, S) => { const o = S(-0.10 - 0.02 * up, 1.10 - 0.06 * up + 0.04 * (i === 4 ? 1 : 0)); ctx.save(); ctx.translate(o[0], o[1]); ctx.rotate(0.28 + 0.12 * wave(i / 6, 0.2)); octopus(ctx, i / 6, 0.2 + 0.7 * up, 0.94); ctx.restore(); },
    aL: { e: [-0.34, lerp(1.10, 1.52, up)], h: h(-1), r: lerp(-1.2, shut ? 1.25 : 1.75, up), k: 1.1, splay: !shut, fist: false }, aR: { e: [0.34, lerp(1.10, 1.52, up)], h: h(1), r: lerp(-1.9, shut ? 1.9 : 1.4, up), k: 1.1, splay: !shut, over: (ctx, hh, e) => { ctx.save(); ctx.translate(e[0], e[1] - 0.02); tote(ctx, 0.6 * dn + 0.5 * up * (i % 2 ? 1 : 0.6), 0.88); ctx.restore(); } },
  };
}

/** The folding pushchair nobody has needed for four years. Slung on his back; it bites. (0, 0) is its middle, open: 0..1. */
function pushchair(ctx, open, spin) {
  for (const s of [-1, 1]) { hose(ctx, [[s * (0.05 + 0.05 * open), -0.36], [s * (0.07 + 0.02 * open), 0.05], [s * (0.06 + 0.07 * open), 0.42], [s * (0.05 + 0.07 * open), 0.53], [s * (0.13 + 0.07 * open), 0.55], [s * (0.15 + 0.07 * open), 0.47]], 0.034, C.bone, 0.024, s + 2); }
  const o = spline([[-0.095, 0.32], [-0.115 - 0.05 * open, 0.05], [-0.10 - 0.03 * open, -0.26], [0, -0.31], [0.10 + 0.03 * open, -0.26], [0.115 + 0.05 * open, 0.05], [0.095, 0.32], [0, 0.345]], true, 0.02); shape(ctx, o, C.sea, { w: 0.034 });
  inside(ctx, o, () => { for (const y of [-0.22, -0.06, 0.10, 0.26]) line(ctx, spline([[-0.25, y + 0.03], [0, y], [0.25, y + 0.03]], false, 0.03), { w: 0.06, color: C.cream, taper: [1, 1], vary: 0.1 }); ctx.fillStyle = 'rgba(23,73,74,.45)'; ctx.fillRect(0.045, -0.5, 0.3, 1); });
  for (const y of [-0.13, 0.19]) line(ctx, spline([[-0.13 - 0.04 * open, y], [0, y - 0.015], [0.13 + 0.04 * open, y]], false, 0.02), { w: 0.030, color: C.umber, taper: [1, 1] });
  for (const s of [-1, 1]) at(ctx, s * (0.10 + 0.05 * open), -0.39, spin * s, 1, () => { shape(ctx, oval(0, 0, 0.078, 0.078, 0, 26), C.umber, { w: 0.030 }); shape(ctx, oval(0, 0, 0.034, 0.034, 0, 16), C.cream, { w: 0.016 }); line(ctx, [[-0.03, 0], [0.03, 0]], { w: 0.014, taper: [1, 1] }); line(ctx, [[0, -0.03], [0, 0.03]], { w: 0.014, taper: [1, 1] }); });
}
/** Two stars on springs: he bought them at ten in the morning and has forgotten that he is wearing them. */
function boppers(ctx, y, a, b, p) {
  for (const s of [-1, 1]) {
    const tip = [s * 0.17 + a, y + 0.27 + b * s * 0.5 - Math.abs(a) * 0.2], root = [s * 0.075, y - 0.01], pts = Array.from({ length: 40 }, (_, i) => { const q = i / 39, m = [lerp(root[0], tip[0], q) + 0.03 * s * sin(q * Math.PI), lerp(root[1], tip[1], q)]; return [m[0] + 0.022 * cos(q * TAU * 4.5), m[1] + 0.008 * sin(q * TAU * 4.5)]; });
    line(ctx, pts, { w: 0.016, taper: [1, 1] }); star(ctx, tip[0], tip[1] + 0.045, 0.074, -a * 1.5 + 0.1 * s, s < 0 ? C.coral : C.cream, 0.026);
  }
}
/** Dad from behind, 1.6 m and as wide as he can manage. */
function dadBack(ctx, pose) {
  const p = { y: 0, sy: 1, sx: 1, rot: 0, piv: [0, 0], hx: 0, hipR: 0, cx: 0, cr: 0, belly: 0, dx: 0, dy: 0, dr: 0, ck: 0, cow: 0, ba: 0, bb: 0, cam: 0, chair: null, ...pose }, Y = p.y;
  ctx.scale(p.sx, p.sy); ctx.translate(p.piv[0], p.piv[1]); ctx.rotate(p.rot); ctx.translate(-p.piv[0], -p.piv[1]);
  const lf = [[p.L, -1], [p.R, 1]], shoe = (f, s) => heel(ctx, f.x, f.y, f.sole, f.r, f.k, s, C.umber, C.bone);
  const leg = (f, s) => { const hip = [p.hx + s * 0.155, 0.55 + Y], a = [f.x, f.y + 0.12 * f.k], up = clamp(f.y / 0.35), kn = [lerp(hip[0], f.x, 0.55) + s * 0.03, lerp(hip[1], a[1], 0.5) - 0.06 * up], cuff = mix2(a, kn, 0.35); hose(ctx, [hip, kn, a], 0.10, C.cream, 0.028, 4 + s); hose(ctx, [hip, mix2(hip, kn, 0.7), kn, cuff], 0.205, C.brick, 0.034, 5 + s); };
  for (const [f, s] of lf) { leg(f, s); if (f.sole <= 0.28) shoe(f, s); }
  // trousers up to here, shirt from there
  const B = 1 + p.belly, S = (x, y) => add(rot([x, y - 0.75], p.cr), p.cx, 0.75 + Y);
  const seat = spline([[p.hx - 0.33 * B, 0.80 + Y], [p.hx - 0.365 * B, 0.66 + Y], [p.hx - 0.27, 0.49 + Y], [p.hx - 0.06, 0.47 + Y], [p.hx, 0.52 + Y], [p.hx + 0.06, 0.47 + Y], [p.hx + 0.27, 0.49 + Y], [p.hx + 0.365 * B, 0.66 + Y], [p.hx + 0.33 * B, 0.80 + Y], [p.hx, 0.77 + Y]], true, 0.022);
  shape(ctx, seat, C.brick, { w: 0.040 });
  inside(ctx, seat, () => { line(ctx, spline([[p.hx, 0.74 + Y], [p.hx + 0.012, 0.62 + Y], [p.hx, 0.52 + Y]], false, 0.02), { w: 0.020 }); ctx.fillStyle = C.umber; ctx.beginPath(); ctx.moveTo(p.hx + 0.23, 0.9 + Y); ctx.quadraticCurveTo(p.hx + 0.31, 0.65 + Y, p.hx + 0.19, 0.4 + Y); ctx.lineTo(0.8, 0.4 + Y); ctx.lineTo(0.8, 0.9 + Y); ctx.fill(); });
  shape(ctx, box2(p.hx + 0.10, 0.60 + Y, 0.115, 0.085), C.brick, { w: 0.020 }); dot(ctx, p.hx + 0.157, 0.625 + Y, 0.012, 0.012, C.cream);
  for (const [f, s] of lf) if (f.sole > 0.28) shoe(f, s);
  const sh = spline([S(-0.12, 1.245), S(-0.235, 1.19), S(-0.325, 1.05), [S(-0.385 * B, 0.88)[0], S(-0.385 * B, 0.88)[1]], S(-0.345 * B, 0.775), S(-0.17, 0.735), S(0, 0.728), S(0.17, 0.735), S(0.345 * B, 0.775), S(0.385 * B, 0.88), S(0.325, 1.05), S(0.235, 1.19), S(0.12, 1.245)], true, 0.022);
  shape(ctx, sh, C.bone, { w: 0.042 });
  inside(ctx, sh, () => {
    // a holiday shirt, with fish on
    for (const [x, y, a] of [[-0.24, 1.08, 0.3], [-0.07, 1.14, -0.4], [0.13, 1.10, 0.2], [-0.30, 0.90, -0.2], [-0.13, 0.95, 0.4], [0.05, 0.92, -0.1], [0.23, 0.94, 0.5], [-0.20, 0.80, 0.1], [0.0, 0.79, 0.4], [0.19, 0.79, -0.3]]) { const z = S(x * B, y); at(ctx, z[0], z[1], a, 1, () => { ctx.fillStyle = C.sea; ctx.beginPath(); ctx.ellipse(0, 0, 0.038, 0.021, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(0.030, 0); ctx.lineTo(0.060, 0.022); ctx.lineTo(0.060, -0.022); ctx.fill(); }); }
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = C.umber; ctx.beginPath(); const a = S(0.20, 1.3), b = S(0.36, 1.0), c = S(0.22, 0.6); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.lineTo(1, c[1]); ctx.lineTo(1, a[1]); ctx.fill(); ctx.restore();
    // braces, and what running does to a shirt
    for (const s of [-1, 1]) line(ctx, spline([S(s * 0.19, 1.24), S(s * 0.05, 1.0), S(0, 0.93)], false, 0.02), { w: 0.050, color: C.deep, taper: [1, 1], vary: 0.1 }); line(ctx, [S(0, 0.95), S(0, 0.72)], { w: 0.050, color: C.deep, taper: [1, 1], vary: 0.1 });
  });
  shape(ctx, oval(...S(0, 0.945), 0.033, 0.033, 0, 18), C.coral, { w: 0.020 });
  // the camera swings out on its strap
  { const a = S(0.24, 1.10), q = p.cam, e = [a[0] + 0.21 + 0.10 * q, a[1] - 0.34 + 0.16 * Math.max(0, q)]; line(ctx, spline([S(0.12, 1.22), add(mix2(a, e, 0.45), 0.04, 0.02), e], false, 0.02), { w: 0.026, taper: [1, 1] }); at(ctx, e[0], e[1] - 0.05, 0.5 * q, 1, () => { shape(ctx, box2(-0.085, -0.055, 0.17, 0.11), C.umber, { w: 0.028 }); shape(ctx, box2(-0.02, 0.055, 0.06, 0.03), C.umber, { w: 0.02 }); shape(ctx, oval(0, 0, 0.042, 0.042, 0, 20), C.cream, { w: 0.022 }); dot(ctx, 0, 0, 0.018, 0.018, C.ink); }); }
  if (p.chair) { const o = S(p.chair.x ?? 0.02, p.chair.y ?? 0.97); ctx.save(); ctx.translate(o[0], o[1]); ctx.rotate(p.chair.r); pushchair(ctx, p.chair.open, p.chair.spin); ctx.restore(); }
  const arms = () => { for (const s of [-1, 1]) { const a = s < 0 ? p.aL : p.aR; if (!a) continue; const r = S(s * 0.245, 1.11), e = add(a.e, 0, Y), h = add(a.h, 0, Y); if (a.under) a.under(ctx, h); hose(ctx, [r, e, h], 0.112, SKIN, 0.030, 7 + s); if (a.splay) splay(ctx, h[0], h[1], a.r, (a.k ?? 1) * 1.15, s); else paw(ctx, h[0], h[1], a.r ?? -1.6, (a.k ?? 1) * 1.12, a.fist); const c = mix2(r, e, 0.55), d = Math.atan2(e[1] - r[1], e[0] - r[0]); hose(ctx, [r, mix2(r, c, 0.5), c], 0.172, C.bone, 0.034, 12 + s); line(ctx, [add(c, -sin(d) * 0.08 + cos(d) * 0.03, cos(d) * 0.08 + sin(d) * 0.03), add(c, sin(d) * 0.08 + cos(d) * 0.03, -cos(d) * 0.08 + sin(d) * 0.03)], { w: 0.040, color: C.sea, taper: [1, 1] }); if (a.over) a.over(ctx, h, e); } };
  if (!p.armsLast) arms();
  // head: a boiled egg with a fringe round the back, and the cowlick, all alone up there
  const n = S(p.dx, 1.36 + p.dy); ctx.save(); ctx.translate(n[0], n[1]); ctx.rotate(p.dr);
  boppers(ctx, 0.20, p.ba, p.bb);
  cheeks(ctx, 0.190, -0.075, 0.088, p.ck * 0.8, 0.036); ears(ctx, 0.222, 0.030, 0.056);
  lock(ctx, 0.0, 0.185, 1.72 - p.cow * 0.7, 0.23, -1.9 - p.cow, 0.044);
  const sk = spline([[-0.205, 0.02], [-0.185, 0.130], [-0.09, 0.205], [0.0, 0.218], [0.09, 0.205], [0.185, 0.130], [0.205, 0.02], [0.170, -0.12], [0.08, -0.165], [-0.08, -0.165], [-0.170, -0.12]], true, 0.018);
  shape(ctx, sk, SKIN, { w: 0.038, vary: 0.35 });
  inside(ctx, sk, () => {
    const hb = spline([[-0.30, 0.085], [-0.19, 0.055], [-0.10, 0.030], [0, 0.020], [0.10, 0.030], [0.19, 0.055], [0.30, 0.085], [0.30, -0.12], [0.13, -0.095], [0.06, -0.135], [0, -0.10], [-0.06, -0.135], [-0.13, -0.095], [-0.30, -0.12]], true, 0.018); shape(ctx, hb, HAIR, { w: 0.028 });
    for (let i = 0; i < 9; i++) { const x = -0.18 + i * 0.045; line(ctx, spline([[x, 0.05 + Math.abs(x) * 0.15], [x * 1.05, -0.03], [x * 0.95, -0.10]], false, 0.02), { w: i % 3 === 1 ? 0.024 : 0.012, color: i % 3 === 1 ? C.coral : C.ink, taper: [0.2, 0.3], seed: i }); }
    line(ctx, spline([[-0.135, 0.115], [-0.095, 0.158], [-0.04, 0.178]], false, 0.01), { w: 0.030, color: C.cream, taper: [0.3, 0.3] }); // the shine
    line(ctx, spline([[-0.06, -0.143], [0, -0.150], [0.06, -0.143]], false, 0.01), { w: 0.016 });
  });
  line(ctx, spline([[-0.200, 0.095], [-0.12, 0.195], [0, 0.228], [0.12, 0.195], [0.200, 0.095]], false, 0.02), { w: 0.034, taper: [0.8, 0.8] }); line(ctx, spline([[-0.196, 0.098], [-0.12, 0.193], [0, 0.226], [0.12, 0.193], [0.196, 0.098]], false, 0.02), { w: 0.014, color: C.coral, taper: [0.8, 0.8] });
  ctx.restore();
  if (p.armsLast) arms();
  if (p.front) p.front(ctx, S);
}
const dadRun = (p) => {
  const u = (p * 2) % 1, w = wave(p, 0.2), g = (q, s) => gait(q, s, { x: 0.165, out: 1.0, lift: 0.92, k: 1.22, turn: 0.6 });
  return {
    y: 0.05 - 0.065 * wave(u, 0.24), sy: 1 - 0.075 * wave(u, 0.22), sx: 1 + 0.065 * wave(u, 0.24), hx: -0.045 * w, cx: 0.015 * w, cr: -0.085 * w, belly: 0.07 * wave(u, 0.38), dx: 0.035 * wave(p, 0.30), dy: -0.025 * wave(u, 0.36), dr: 0.10 * wave(p, 0.32), ck: -0.026 * wave(u, 0.42), cow: 0.4 * wave(p, 0.42) - 0.2 * wave(u, 0.42),
    ba: -0.10 * wave(p, 0.48), bb: 0.05 * wave(u, 0.5), cam: 0.55 * wave(u, 0.46) + 0.2, chair: { r: -0.42 + 0.10 * wave(p, 0.44), open: 0.5 + 0.5 * wave(u, 0.42), spin: p * TAU, y: 0.985 - 0.03 * wave(u, 0.46) },
    L: g(p, -1), R: g(p + 0.5, 1),
    // left hand: the jacket, held up for him to change his mind
    aL: { e: [-0.50, 1.12 + 0.03 * wave(u, 0.4)], h: [-0.56 + 0.03 * wave(p, 0.4), 1.40 + 0.045 * wave(u, 0.42)], r: 1.7, k: 1, fist: true, over: (ctx, h) => jacket(ctx, h[0] - 0.01, h[1] + 0.05, -0.45 + 0.35 * wave(p, 0.45), p * 2, 1.0) },
    aR: { e: [0.49, 0.95 + 0.04 * wave(p, 0.5)], h: [0.56 - 0.06 * wave(p, 0.0), 0.99 + 0.20 * wave(p, 0.05)], r: 1.3 * wave(p, 0.02), k: 1.02 + 0.08 * wave(p, 0.5), splay: true },
  };
};
function dadGrab(i) {
  const k = [-0.6, 0.35, 1, 1, 0.7, 0.2][i], shut = i > 3, up = Math.max(0, k), dn = Math.max(0, -k), h = (s) => [s * lerp(0.58, shut ? 0.16 : 0.27, up), lerp(0.86, 1.72, up)];
  return {
    y: 0.02 - 0.15 * dn + 0.05 * up, sy: 1 - 0.13 * dn + 0.09 * up - (i === 4 ? 0.08 : 0), sx: 1 + 0.11 * dn - 0.06 * up, hx: -0.03, cr: 0.03 * (i % 2 ? 1 : -1), belly: 0.05 * dn, dy: -0.04 * up, dr: 0.05 * (i % 2 ? -1 : 1), ck: 0.03 * up - 0.03 * dn, cow: 0.5 * dn - 0.6 * up, ba: [0.05, -0.03, 0.08, -0.08, 0.10, -0.05][i], bb: [-0.08, 0.05, 0.02, -0.03, 0.08, -0.04][i], cam: 0.2 + 1.1 * up, armsLast: true,
    chair: { r: -0.42 + 0.25 * up * (i % 2 ? 1 : 0.6), open: up, spin: i * 0.8, y: 0.985 + 0.04 * up },
    L: i < 1 ? foot(-0.18, 0, 0, 1.2) : foot(-0.14, 0.02 * up, i === 2 || i === 3 ? 0.5 : 0, 1.2), R: i < 1 ? foot(0.20, 0, 0, 1.2) : foot(0.27 + 0.05 * up, 0.08 + 0.27 * up, 1, 1.3, -0.7),
    aL: { e: [-0.46, lerp(1.0, 1.40, up)], h: h(-1), r: lerp(-1.2, shut ? 1.25 : 1.75, up), k: 1.05, splay: !shut, under: (ctx, hh) => { if (i) jacket(ctx, hh[0], hh[1] + 0.03, -1.1 - 0.35 * up + 0.2 * (i % 2), i / 6, 0.92); } }, aR: { e: [0.46, lerp(1.0, 1.40, up)], h: h(1), r: lerp(-1.9, shut ? 1.9 : 1.4, up), k: 1.05, splay: !shut },
  };
}

// ---- the two of them from the front, waiting
/** A grown-up's face on the family skull. lid 0..1 how far the lids are down; arch: which brow is up. */
function kinFace(ctx, o) {
  const ck = o.ck ?? 0, L = o.look ?? [0, 0], r = o.r ?? 0.05;
  for (const s of [-1, 1]) dot(ctx, s * (o.lash ? 0.148 : 0.151), -0.085 + ck, 0.040, 0.029, C.coral);
  for (const s of [-1, 1]) {
    const ex = s * 0.058 * o.w, ey = 0.0, y = ey + r * 1.35 - o.lid * r * 2.7, e = resample([...oval(ex, ey, r, r * 1.35, Math.PI / 2, 40)].filter((q) => q[1] <= y + 0.001), 0.01); shape(ctx, e, C.cream, { w: o.lash ? 0.011 : 0.016, mis: 0.3 }); // an eye with the top cut off by its lid
    inside(ctx, e, () => dot(ctx, ex + L[0] * 0.020, ey + L[1] * 0.024 - 0.012, 0.025, 0.034, C.ink), 0.3);
    const hw = r * Math.sqrt(Math.max(0, 1 - ((y - ey) / (r * 1.35)) ** 2)) + 0.010; line(ctx, spline([[ex - hw, y - 0.004], [ex, y + 0.010], [ex + hw, y - 0.004]], false, 0.01), { w: o.lash ? 0.020 : 0.026, taper: [0.7, 0.7] });
    if (o.lash) for (const q of [0, 1]) line(ctx, [[ex + s * (hw - 0.012), y - q * 0.014], [ex + s * (hw + 0.026), y + 0.022 - q * 0.024]], { w: 0.016, taper: [1, 0.3] });
    const up = o.arch === s ? 0.028 : 0, z = o.lash ? s * 0.012 : 0; line(ctx, resample([[ex - 0.034 + z, y + 0.052 + up + (s > 0 ? 0.004 : -0.008)], [ex + 0.034 + z, y + 0.052 + up + (s > 0 ? -0.008 : 0.004)]], 0.01), { w: 0.024, color: HAIR, taper: [0.5, 0.5] });
  }
  shape(ctx, oval(0, -0.070, 0.030, 0.024, 0, 20), C.coral, { w: 0.018 });
  if (o.mouth === 'pant') { const h = 0.028 + 0.018 * o.gape, m = oval(0.0, -0.132, 0.042, h, 0, 22); shape(ctx, m, C.umber, { w: 0.020 }); inside(ctx, m, () => dot(ctx, 0, -0.132 - h, 0.034, h * 0.9, C.coral)); }
  else line(ctx, spline([[-0.050, -0.118], [0.005, -0.136], [0.062, -0.106]], false, 0.01), { w: 0.022 });
}
function dadFront(ctx, p) {
  const b = wave(p), b2 = wave(p, 0.15); // short of breath
  for (const s of [-1, 1]) { hose(ctx, [[s * 0.155, 0.52], [s * 0.175, 0.32], [s * 0.18, 0.15]], 0.205, C.brick, 0.034, 5 + s); at(ctx, s * 0.19, 0, s > 0 ? -0.25 : 0.1, 1.35, () => { shape(ctx, spline([[-0.095, 0.0], [-0.09, 0.08], [0, 0.125], [0.09, 0.08], [0.095, 0.0]], true, 0.015), C.umber, { w: 0.028 }); line(ctx, [[-0.10, 0.005], [0.10, 0.005]], { w: 0.030, taper: [1, 1] }); }); }
  shape(ctx, spline([[-0.33, 0.78], [-0.365, 0.64], [-0.27, 0.46], [-0.06, 0.45], [0, 0.50], [0.06, 0.45], [0.27, 0.46], [0.365, 0.64], [0.33, 0.78], [0, 0.72]], true, 0.022), C.brick, { w: 0.040 });
  const B = 1 + 0.025 * b, y = 0.015 * b, sh = spline([[-0.12, 1.245 + y], [-0.235, 1.19 + y], [-0.325, 1.05 + y], [-0.395 * B, 0.86], [-0.33 * B, 0.735], [-0.17, 0.675], [0, 0.66], [0.17, 0.675], [0.33 * B, 0.735], [0.395 * B, 0.86], [0.325, 1.05 + y], [0.235, 1.19 + y], [0.12, 1.245 + y]], true, 0.022);
  shape(ctx, sh, C.bone, { w: 0.042 });
  inside(ctx, sh, () => {
    for (const [x, q, a] of [[-0.25, 1.04, 0.3], [-0.12, 1.12, -0.4], [0.13, 1.10, 0.2], [-0.28, 0.86, -0.2], [-0.12, 0.93, 0.4], [0.10, 0.90, -0.1], [0.26, 0.96, 0.5], [-0.17, 0.75, 0.1], [0.07, 0.73, 0.4], [0.24, 0.78, -0.3]]) at(ctx, x, q, a, 1, () => { ctx.fillStyle = C.sea; ctx.beginPath(); ctx.ellipse(0, 0, 0.038, 0.021, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(0.030, 0); ctx.lineTo(0.060, 0.022); ctx.lineTo(0.060, -0.022); ctx.fill(); });
    for (const s of [-1, 1]) line(ctx, spline([[s * 0.17, 1.26], [s * 0.225, 1.0], [s * 0.20, 0.68]], false, 0.02), { w: 0.050, color: C.deep, taper: [1, 1], vary: 0.1 });
    line(ctx, spline([[0, 1.24], [0.014, 0.95], [0, 0.66]], false, 0.02), { w: 0.018 }); for (const q of [1.08, 0.94, 0.80]) dot(ctx, 0.03, q, 0.014, 0.014, C.ink);
  });
  // camera on his tummy
  line(ctx, spline([[-0.10, 1.23], [-0.12, 1.05], [-0.02, 0.90 + y]], false, 0.02), { w: 0.024, taper: [1, 1] }); line(ctx, spline([[0.10, 1.23], [0.12, 1.05], [0.06, 0.90 + y]], false, 0.02), { w: 0.024, taper: [1, 1] });
  at(ctx, 0.02, 0.86 + y * 1.5, 0.05 * b2, 1.05, () => { shape(ctx, box2(-0.085, -0.055, 0.17, 0.11), C.umber, { w: 0.028 }); shape(ctx, box2(-0.02, 0.055, 0.06, 0.03), C.umber, { w: 0.02 }); shape(ctx, oval(0, 0, 0.044, 0.044, 0, 20), C.cream, { w: 0.022 }); dot(ctx, 0, 0, 0.018, 0.018, C.ink); });
  // our left: the jacket over his arm. Our right: mopping his brow
  const slv = (r, e) => { const c = mix2(r, e, 0.55); hose(ctx, [r, mix2(r, c, 0.5), c], 0.172, C.bone, 0.034, 12); const d = Math.atan2(e[1] - r[1], e[0] - r[0]); line(ctx, [add(c, -sin(d) * 0.08 + cos(d) * 0.03, cos(d) * 0.08 + sin(d) * 0.03), add(c, sin(d) * 0.08 + cos(d) * 0.03, -cos(d) * 0.08 + sin(d) * 0.03)], { w: 0.040, color: C.sea, taper: [1, 1] }); };
  { const r = [-0.245, 1.11 + y], e = [-0.46, 0.92], h = [-0.33, 0.80 + y]; hose(ctx, [r, e, h], 0.112, SKIN, 0.030, 7); jacket(ctx, -0.44, 0.88, 0.05 * b2, p, 0.95); hose(ctx, [[-0.47, 0.88], h], 0.112, SKIN, 0.030, 7); paw(ctx, h[0], h[1], -0.3, 1.1); slv(r, e); }
  ctx.save(); ctx.translate(0, 1.36 + y * 1.4); ctx.rotate(0.05 + 0.02 * b2);
  boppers(ctx, 0.20, 0.045 * wave(p, 0.3), 0.03 * wave(p, 0.4));
  ears(ctx, 0.222, 0.030, 0.056); lock(ctx, 0.0, 0.185, 1.42 - 0.12 * b2, 0.23, 1.9, 0.044);
  shape(ctx, spline([[-0.205, 0.06], [-0.185, 0.145], [-0.09, 0.210], [0.0, 0.222], [0.09, 0.210], [0.185, 0.145], [0.205, 0.06], [0.215, -0.02], [0.262, -0.075], [0.235, -0.155], [0.11, -0.205], [0, -0.215], [-0.11, -0.205], [-0.235, -0.155], [-0.262, -0.075], [-0.215, -0.02]], true, 0.018), SKIN, { w: 0.038 });
  for (const s of [-1, 1]) shape(ctx, spline([[s * 0.205, 0.10], [s * 0.232, 0.03], [s * 0.205, -0.035], [s * 0.172, 0.03]], true, 0.012), HAIR, { w: 0.022 });
  line(ctx, spline([[-0.135, 0.130], [-0.095, 0.168], [-0.04, 0.186]], false, 0.01), { w: 0.026, color: C.cream, taper: [0.3, 0.3] });
  kinFace(ctx, { w: 1.12, r: 0.050, lid: 0.32, look: [0.1, 0], mouth: 'pant', gape: b, arch: 0, ck: 0.008 * b });
  for (const s of [-1, 1]) { ctx.lineWidth = 0.018; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.arc(s * 0.070, -0.004, 0.078, 0, 7); ctx.stroke(); line(ctx, [[s * 0.148, 0.01], [s * 0.205, 0.03]], { w: 0.018, taper: [1, 1] }); } line(ctx, spline([[-0.015, 0.02], [0, 0.03], [0.015, 0.02]], false, 0.005), { w: 0.016, taper: [1, 1] });
  line(ctx, spline([[-0.200, 0.110], [-0.12, 0.202], [0, 0.232], [0.12, 0.202], [0.200, 0.110]], false, 0.02), { w: 0.034, taper: [0.8, 0.8] }); line(ctx, spline([[-0.196, 0.113], [-0.12, 0.200], [0, 0.230], [0.12, 0.200], [0.196, 0.113]], false, 0.02), { w: 0.014, color: C.coral, taper: [0.8, 0.8] });
  ctx.restore();
  { const r = [0.245, 1.11 + y], q = 0.05 * sin(TAU * p), e = [0.50, 1.20 + y], h = [0.265 + q, 1.52 + y * 1.4]; hose(ctx, [r, e, h], 0.112, SKIN, 0.030, 8); shape(ctx, spline([[h[0] - 0.12, h[1] + 0.05], [h[0] - 0.02, h[1] + 0.09], [h[0] + 0.05, h[1] + 0.02], [h[0] + 0.02, h[1] - 0.10], [h[0] - 0.05, h[1] - 0.05], [h[0] - 0.11, h[1] - 0.07]], true, 0.015), C.cream, { w: 0.024 }); paw(ctx, h[0] + 0.01, h[1], 2.7, 1.1, true); slv(r, e); }
}
function mumFront(ctx, p) {
  const b = wave(p, 0.4), tap = Math.max(0, wave(p * 2)), y = 0.006 * b;
  for (const s of [-1, 1]) { const up = s > 0 ? tap : 0; hose(ctx, [[s * 0.075, 0.70], [s * 0.085, 0.40], [s * 0.09, 0.10]], 0.088, C.bone, 0.028, 5 + s); at(ctx, s * 0.105, 0, s * -0.12 + (s > 0 ? up * 0.32 : 0), 0.95, () => { shape(ctx, spline([[-0.075, 0.0], [-0.08, 0.075], [0, 0.120], [0.08, 0.075], [0.085, 0.0]], true, 0.015), C.umber, { w: 0.028 }); shape(ctx, spline([[-0.045, 0.085], [0, 0.055], [0.045, 0.085], [0, 0.12]], true, 0.01), C.bone, { w: 0.016 }); }); }
  const pts = [[-0.085, 1.43], [-0.150, 1.36], [-0.130, 1.20], [-0.095, 1.04], [-0.185, 0.84], [-0.265, 0.575], [-0.13, 0.535], [0.0, 0.565], [0.13, 0.535], [0.265, 0.575], [0.185, 0.84], [0.095, 1.04], [0.130, 1.20], [0.150, 1.36], [0.085, 1.43]].map(([a, c]) => [a, c + (c > 1 ? y : 0)]), d = spline(pts, true, 0.022);
  shape(ctx, d, C.teal, { w: 0.040 });
  inside(ctx, d, () => { ctx.fillStyle = C.deep; ctx.beginPath(); ctx.moveTo(0.075, 1.5); ctx.quadraticCurveTo(0.05, 1.1, 0.14, 0.4); ctx.lineTo(0.6, 0.4); ctx.lineTo(0.6, 1.5); ctx.fill(); for (const [x, q] of DOTS) dot(ctx, -x * 0.95, q, 0.022, 0.022, C.cream); for (const x of [-0.12, 0.03, 0.14]) line(ctx, spline([[x * 0.4, 0.98], [x * 0.8, 0.78], [x, 0.55]], false, 0.03), { w: 0.014, taper: [0.1, 0.6] }); line(ctx, spline([[-0.14, 1.035], [0, 1.015], [0.14, 1.035]], false, 0.02), { w: 0.050, color: C.verm, taper: [1, 1] }); });
  hose(ctx, [[0, 1.38], [0, 1.48], [0.005, 1.54]], 0.075, SKIN, 0.026);
  // head, one eyebrow up
  ctx.save(); ctx.translate(0.0, 1.60 + y * 1.5); ctx.rotate(-0.07 + 0.015 * b);
  const by = 0.225; lock(ctx, 0.0, by + 0.05, 1.42 - 0.15 * b, 0.215, 1.9, 0.046);
  shape(ctx, oval(0, by, 0.098, 0.082, 0, 30), HAIR, { w: 0.032 }); line(ctx, [[-0.125, by + 0.045], [0.12, by - 0.03]], { w: 0.030, taper: [1, 1] }); line(ctx, [[-0.12, by + 0.043], [0.115, by - 0.028]], { w: 0.014, color: C.cream, taper: [1, 1] });
  ears(ctx, 0.172, 0.010, 0.045); for (const s of [-1, 1]) dot(ctx, s * 0.187, -0.048, 0.017, 0.022, C.cream);
  shape(ctx, spline([[-0.165, 0.08], [-0.168, 0.0], [-0.205, -0.070], [-0.180, -0.140], [-0.075, -0.180], [0, -0.188], [0.075, -0.180], [0.180, -0.140], [0.205, -0.070], [0.168, 0.0], [0.165, 0.08], [0, 0.16]], true, 0.015), SKIN, { w: 0.036 });
  const hp = spline([[-0.178, -0.02], [-0.172, 0.095], [-0.07, 0.175], [0.07, 0.175], [0.172, 0.095], [0.178, -0.02], [0.145, 0.055], [0.05, 0.118], [-0.03, 0.125], [-0.145, 0.055]], true, 0.012); shape(ctx, hp, HAIR, { w: 0.032 });
  inside(ctx, hp, () => { for (const [x, w] of [[-0.13, 0.022], [-0.07, 0.012], [0.09, 0.012], [0.14, 0.022]]) line(ctx, spline([[-0.02 + x * 0.2, 0.19], [x * 0.75, 0.14], [x * 1.15, 0.03]], false, 0.02), { w, color: w > 0.02 ? C.coral : C.ink, taper: [0.3, 0.3] }); });
  kinFace(ctx, { w: 1.22, r: 0.046, lid: 0.20, look: [-0.05, -0.05], mouth: 'smirk', arch: 1, lash: true });
  ctx.restore();
  shape(ctx, spline([[-0.115, 1.405 + y], [-0.10, 1.465 + y], [0, 1.45 + y], [0.10, 1.465 + y], [0.115, 1.405 + y], [0, 1.36 + y]], true, 0.015), C.verm, { w: 0.030 }); shape(ctx, spline([[0.02, 1.40 + y], [0.085, 1.27 + y], [0.02, 1.24 + y], [-0.03, 1.38 + y]], true, 0.012), C.verm, { w: 0.024 });
  // arms: the watch, and the finger that taps it
  const slv = (r, e) => hose(ctx, [r, mix2(r, e, 0.18), mix2(r, e, 0.36)], 0.118, C.teal, 0.030, 12);
  { const r = [-0.125, 1.345 + y], e = [-0.37, 1.12], h = [-0.035, 1.335 + y - 0.075 * tap]; ctx.save(); ctx.translate(e[0] + 0.03, e[1]); tote(ctx, 0.05 * b, 0.92); ctx.restore();
    const r2 = [0.125, 1.345 + y], e2 = [0.36, 1.07], h2 = [0.0, 1.10 + y], w = mix2(e2, h2, 0.72); hose(ctx, [r2, e2, h2], 0.080, SKIN, 0.027, 8); paw(ctx, h2[0] - 0.01, h2[1], 3.1, 0.92, true);
    line(ctx, [[w[0], w[1] + 0.052], [w[0] - 0.004, w[1] - 0.052]], { w: 0.050, color: C.umber, taper: [1, 1] }); shape(ctx, oval(w[0], w[1] + 0.012, 0.052, 0.052, 0, 24), C.cream, { w: 0.024 }); line(ctx, [[w[0], w[1] + 0.042], [w[0], w[1] + 0.012], [w[0] + 0.020, w[1] + 0.006]], { w: 0.013, taper: [1, 1] }); slv(r2, e2);
    hose(ctx, [r, e, h], 0.080, SKIN, 0.027, 7); hose(ctx, [h, [h[0] + 0.05, h[1] - 0.02], [w[0] - 0.015, h[1] - 0.095]], 0.042, SKIN, 0.022, 3); paw(ctx, h[0], h[1], -0.3, 0.86, true); slv(r, e); }
}

function parentsWait(ctx, i) {
  const p = i / 6;
  at(ctx, -1.03, 0.47, 0.10, 0.95, () => pushchair(ctx, 0.12, 0.4)); // given up on, propped against nothing
  at(ctx, -0.42, 0, 0, 1, () => dadFront(ctx, p));
  at(ctx, 0.52, 0, 0, 1, () => mumFront(ctx, p));
  at(ctx, 0.98, 0.365 + 0.008 * wave(p, 0.5), -0.08, 0.92, () => octopus(ctx, p, 0.10 + 0.05 * wave(p, 0.3))); // waiting too
}

// ---- "Okay. NOW it's time to go." Dad and mum walk away from us, hand in hand; he hangs over dad's shoulder and looks back at the park.
function drawCaught(ctx, i) {
  const p = i / 12, u = (p * 2) % 1, w = wave(p, 0.2), bob = 0.022 - 0.028 * wave(u, 0.24), MX = -0.66, DX = 0.30;
  const g = (q, sd, o) => gait(q, sd, o), hold = [-0.225, 0.84 + 0.02 * wave(p, 0.2)]; // where the two hands meet
  // the wrong hand of mum's has the prize, the right one has dad
  ctx.save(); ctx.translate(MX, 0);
  mumBack(ctx, { y: bob, sy: 1 - 0.02 * wave(u, 0.22), sx: 1 + 0.018 * wave(u, 0.24), hx: 0.02 * w, sw: -0.03 * wave(p, 0.36), cr: 0.03 * w, dx: 0.012, dy: -0.008 * wave(u, 0.34), dr: -0.09 + 0.03 * wave(p, 0.3), turn: 0.4, cow: 0.2 * wave(u, 0.42), scarf: 0.05 + 0.05 * wave(u, 0.4), scp: p * 2, ck: -0.01 * wave(u, 0.4),
    L: g(p + 0.5, -1, { x: 0.085, out: 0.55, lift: 0.75, k: 0.92, turn: 0.4 }), R: g(p, 1, { x: 0.085, out: 0.55, lift: 0.75, k: 0.92, turn: 0.4 }),
    aL: { e: [-0.32, 1.12], h: [-0.27, 0.93], r: 0.1, under: (c) => { c.save(); c.translate(-0.41, 1.05 - 0.018 * wave(u, 0.42)); c.rotate(0.08 + 0.05 * wave(p, 0.42)); octopus(c, p * 2, 0.10 + 0.22 * wave(u, 0.1), 0.95); c.restore(); } },
    aR: { e: [0.27, 1.07], h: [hold[0] - MX, hold[1] - bob], r: -1.2, fist: true } });
  ctx.restore();
  // dad
  const kick = Math.max(0, wave(p, 0.1)), pat = Math.max(0, wave(u, 0.55));
  ctx.save(); ctx.translate(DX, 0);
  const d = { y: bob, sy: 1 - 0.03 * wave(u, 0.22), sx: 1 + 0.026 * wave(u, 0.24), hx: -0.03 * w, cr: -0.035 * w, belly: 0.03 * wave(u, 0.38), dx: -0.075, dy: -0.012 * wave(u, 0.36), dr: 0.10 + 0.03 * wave(p, 0.3), ck: -0.014 * wave(u, 0.42), cow: 0.25 * wave(u, 0.42), ba: -0.03 + -0.05 * wave(p, 0.48), bb: 0.03 * wave(u, 0.5), cam: -0.1,
    L: g(p, -1, { x: 0.165, out: 0.45, lift: 0.5, k: 1.2, turn: 0.3 }), R: g(p + 0.5, 1, { x: 0.165, out: 0.45, lift: 0.5, k: 1.2, turn: 0.3 }), aL: { e: [-0.47, 1.0], h: [hold[0] - DX, hold[1] - bob], r: -1.9, fist: true }, aR: null };
  dadBack(ctx, d);
  // the boy: his seat on the shoulder, his front down dad's back, his face turned up to us
  const sw = 0.035 * wave(p, 0.42), top = [0.235, 1.265 + bob], X = 0.265 + sw * 0.6, hy = 0.745 + bob * 1.3 - 0.018 * wave(u, 0.42);
  for (const s of [-1, 1]) { const k = s < 0 ? kick : 1 - kick, f = [top[0] + s * 0.095 + 0.02, top[1] + 0.19 + 0.17 * k]; hose(ctx, [[top[0] + s * 0.08, top[1] + 0.02], mix2(top, f, 0.6), f], 0.10, SKIN, 0.028, s + 3); shape(ctx, oval(f[0], f[1] - 0.02, 0.072, 0.036, 0, 18), C.cream, { w: 0.022 }); at(ctx, f[0], f[1] - 0.01, s * -0.25, 1.0, () => toe(ctx, { x: 0, y: 0, sole: 0, k: 1, r: 0 }, s)); }
  const seat = spline([[top[0] - 0.235, top[1] - 0.06], [top[0] - 0.20, top[1] + 0.085], [top[0] - 0.05, top[1] + 0.125], [top[0] + 0.10, top[1] + 0.115], [top[0] + 0.225, top[1] + 0.055], [top[0] + 0.245, top[1] - 0.07], [top[0], top[1] - 0.10]], true, 0.02); shape(ctx, seat, C.teal, { w: 0.036 }); inside(ctx, seat, () => line(ctx, spline([[top[0] - 0.24, top[1] - 0.03], [top[0], top[1] - 0.06], [top[0] + 0.25, top[1] - 0.04]], false, 0.02), { w: 0.030, color: C.sea, taper: [1, 1] }));
  shape(ctx, spline([[top[0] - 0.225, top[1] - 0.05], [top[0], top[1] - 0.075], [top[0] + 0.23, top[1] - 0.055], [X + 0.24, top[1] - 0.15], [X - 0.23, top[1] - 0.15]], true, 0.02), SKIN, { w: 0.030 });
  const shirt = spline([[top[0] - 0.225, top[1] - 0.095], [top[0], top[1] - 0.125], [top[0] + 0.235, top[1] - 0.10], [X + 0.275, top[1] - 0.20], [X + 0.285, top[1] - 0.34], [X + 0.205, hy + 0.04], [X, hy - 0.05], [X - 0.205, hy + 0.04], [X - 0.28, top[1] - 0.34], [X - 0.27, top[1] - 0.20]], true, 0.02); shape(ctx, shirt, C.verm, { w: 0.040 });
  inside(ctx, shirt, () => { ctx.fillStyle = C.brick; ctx.beginPath(); ctx.moveTo(X + 0.17, 2); ctx.quadraticCurveTo(X + 0.25, 1.1, X + 0.16, 0.6); ctx.lineTo(2, 0.6); ctx.lineTo(2, 2); ctx.fill(); hoops(ctx, X, hy + 0.09, top[1] - 0.185, 4, 0.33, 0.03, C.cream, 20); });
  // dad's arm goes round him, and pats
  { const r = [0.335, 1.08 + bob], e = [0.60, 1.20 + bob], h = [0.33, 1.365 + bob + 0.055 * pat]; hose(ctx, [r, e, h], 0.112, SKIN, 0.030, 8); paw(ctx, h[0], h[1], 2.95, 1.12); const c = mix2(r, e, 0.62); hose(ctx, [r, mix2(r, c, 0.5), c], 0.172, C.bone, 0.034, 13); const a = Math.atan2(e[1] - r[1], e[0] - r[0]); line(ctx, [add(c, -sin(a) * 0.08, cos(a) * 0.08), add(c, sin(a) * 0.08, -cos(a) * 0.08)], { w: 0.040, color: C.sea, taper: [1, 1] }); }
  // reaching arm, torch arm
  const slv = (S, e) => { const c = mix2(S, e, 0.6), a = Math.atan2(e[1] - S[1], e[0] - S[0]); hose(ctx, [S, mix2(S, c, 0.5), c], 0.150, C.verm, 0.030, 10); line(ctx, [add(c, -sin(a) * 0.066, cos(a) * 0.066), add(c, sin(a) * 0.066, -cos(a) * 0.066)], { w: 0.045, color: C.cream, taper: [1, 1], vary: 0.1 }); };
  const sR = [X + 0.17, hy + 0.10], eR = [X + 0.41, hy - 0.03 + 0.01 * wave(u, 0.4)], hR = [X + 0.485, hy + 0.17 + 0.02 * wave(u, 0.45)], st = -0.20 + 0.07 * wave(p, 0.5), q0 = Math.PI / 2 + st, tip = add(hR, cos(q0) * 0.38, sin(q0) * 0.38), low = add(hR, -cos(q0) * 0.09, -sin(q0) * 0.09);
  line(ctx, resample([low, tip], 0.03), { w: 0.056, taper: [1, 1], vary: 0.05 }); line(ctx, resample([low, tip], 0.03), { w: 0.030, color: C.cream, taper: [1, 1], vary: 0.05 });
  candy(ctx, tip[0], tip[1], st, 0.25 * wave(p, 0.5));
  hose(ctx, [sR, eR, hR], 0.106, SKIN, 0.030, 9); paw(ctx, hR[0], hR[1], st, 1.08, true); slv(sR, eR);
  const re = 0.5 + 0.5 * wave(u, 0.6), sL = [X - 0.17, hy + 0.09], eL = [X - 0.34, hy - 0.10], hL = [X - 0.44 - 0.03 * re, hy - 0.28 - 0.05 * re]; hose(ctx, [sL, eL, hL], 0.110, SKIN, 0.030, 8); splay(ctx, hL[0], hL[1], -2.05 + 0.15 * (re - 0.5), 1.18 + 0.12 * re, -1); slv(sL, eL);
  ctx.save(); ctx.translate(X - 0.01, hy + 0.035); ctx.rotate(0.05 + 0.06 * wave(p, 0.35)); headFront(ctx, { mouth: 'wail', gape: 0.35 + 0.45 * re, look: [-0.25, -0.15], brow: 1.1, ck: 0.018 - 0.02 * wave(u, 0.42), cow: 0.25 * wave(p, 0.45) }); ctx.restore();
  ctx.restore();
}

// ------------------------------------------------------------------------------------------------ peas: they run the place
/** v: 0 pleased with everything, 1 worried, 2 has seen worse. act: arms and mood. */
function pea(ctx, v, o) {
  const dn = o.dn ?? 0, sx = 1 + 0.12 * dn, sy = 1 - 0.12 * dn, rad = 0.385, cy = 0.755 - 0.10 * dn + (o.y ?? 0), lean = o.lean ?? 0;
  for (const s of [-1, 1]) {
    const f = o.feet ? o.feet[s < 0 ? 0 : 1] : [s * (0.25 + 0.02 * dn), 0], kn = o.feet ? [(s * 0.17 + f[0]) / 2 + s * 0.09, (cy - rad + f[1]) / 2 + 0.05] : [s * (0.36 + 0.09 * dn), (cy - rad) / 2 + 0.06];
    hose(ctx, [[s * 0.17 + lean * 0.5, cy - rad * 0.72], kn, [f[0], f[1] + 0.08]], 0.085, C.deep, 0.026, s + 5);
    shape(ctx, spline([[-0.10, 0], [-0.10, 0.08], [0.01, 0.125], [0.16, 0.08], [0.20, 0]].map(([x, y]) => [f[0] + s * x, f[1] + y]), true, 0.02), C.umber, { w: 0.028 });
  }
  const arm = (a) => { if (!a) return; const S = [a.s * rad * 0.90 * sx + lean, cy + 0.06]; hose(ctx, [S, a.e, a.h], 0.076, C.sea, 0.026, a.s + 8); if (a.flat) { shape(ctx, spline([[a.h[0] - 0.125, a.h[1] + 0.06], [a.h[0] - 0.08, a.h[1] - 0.012], [a.h[0] + 0.02, a.h[1] - 0.03], [a.h[0] + 0.10, a.h[1] - 0.005], [a.h[0] + 0.13, a.h[1] + 0.06], [a.h[0], a.h[1] + 0.072]], true, 0.015), C.cream, { w: 0.024 }); for (const q of [-0.04, 0.04]) line(ctx, [[a.h[0] + q, a.h[1] + 0.055], [a.h[0] + q, a.h[1] + 0.022]], { w: 0.014 }); } else at(ctx, a.h[0], a.h[1], a.r, [a.k ?? 1, (a.k ?? 1) * a.s], () => { // a white glove
      if (a.stop) { for (const [g, l] of [[0.50, 0.12], [0.16, 0.145], [-0.18, 0.14], [-0.52, 0.115]]) hose(ctx, [[0.05, g * 0.10], [0.05 + cos(g) * l * 0.6, sin(g) * l * 0.6], [0.05 + cos(g) * l, sin(g) * l]], 0.052, C.cream, 0.022, g * 9); hose(ctx, [[0.02, -0.04], [0.03, -0.10], [0.06, -0.13]], 0.050, C.cream, 0.022, 3); }
      shape(ctx, a.stop ? oval(0.045, 0, 0.080, 0.080, 0, 24) : spline([[-0.02, 0.055], [0.05, 0.065], [0.075, 0.105], [0.105, 0.095], [0.10, 0.055], [0.165, 0.045], [0.175, 0.0], [0.155, -0.045], [0.08, -0.066], [-0.02, -0.052]], true, 0.012), C.cream, { w: 0.024 });
      if (!a.stop) { line(ctx, [[0.165, 0.012], [0.11, 0.012]], { w: 0.013 }); line(ctx, [[0.16, -0.020], [0.11, -0.018]], { w: 0.013 }); } shape(ctx, oval(-0.018, 0, 0.026, 0.062, 0, 18), C.cream, { w: 0.020 });
    }); };
  for (const a of o.arms) if (!a.over) arm(a);
  const body = oval(lean * 0.6, cy, rad * sx, rad * sy, 0, 50);
  shape(ctx, body, C.sea, { w: 0.042, seed: v });
  inside(ctx, body, () => {
    ctx.fillStyle = C.mint; ctx.beginPath(); ctx.ellipse(-0.165 + lean, cy + 0.20 * sy, 0.125, 0.065, 0.5, 0, 7); ctx.fill();
    // waistcoat: half a pod, brass buttons
    const y0 = cy - 0.115 * sy; ctx.fillStyle = C.night; ctx.beginPath(); ctx.moveTo(-1, y0 + 0.05); ctx.quadraticCurveTo(lean - 0.2, y0 - 0.05, lean, y0 - 0.14); ctx.quadraticCurveTo(lean + 0.2, y0 - 0.05, 1, y0 + 0.05); ctx.lineTo(1, cy - 1); ctx.lineTo(-1, cy - 1); ctx.fill();
    line(ctx, spline([[-0.5, y0 + 0.02], [lean - 0.2, y0 - 0.04], [lean, y0 - 0.14], [lean + 0.2, y0 - 0.04], [0.5, y0 + 0.02]], false, 0.03), { w: 0.022, color: C.teal, taper: [1, 1] });
    dot(ctx, lean, y0 - 0.195, 0.015, 0.015, C.bone);
  });
  // bow tie
  { const y = cy - 0.215 * sy, f = 0.02 * dn; for (const s of [-1, 1]) shape(ctx, spline([[lean, y], [lean + s * 0.10, y + 0.052 + f], [lean + s * 0.135, y - f], [lean + s * 0.10, y - 0.052 - f]], true, 0.012), C.verm, { w: 0.022 }); shape(ctx, oval(lean, y, 0.026, 0.030, 0, 16), C.verm, { w: 0.018 }); }
  // face
  const fx = lean * 1.3, ey = cy + 0.095 * sy, mood = o.mood;
  if (mood === 'shock') {
    for (const s of [-1, 1]) { shape(ctx, oval(fx + s * 0.082, ey + 0.045, 0.074, 0.105, 0, 26), C.cream, { w: 0.022 }); dot(ctx, fx + s * 0.082, ey + 0.045, 0.018, 0.024, C.ink); line(ctx, spline([[fx + s * 0.03, ey + 0.185], [fx + s * 0.09, ey + 0.205], [fx + s * 0.14, ey + 0.175]], false, 0.01), { w: 0.022 }); }
    shape(ctx, oval(fx, ey - 0.130, 0.050, 0.058, 0, 22), C.umber, { w: 0.022 });
  } else {
    if (v === 0) { for (const s of [-1, 1]) { line(ctx, spline([[fx + s * 0.050, ey - 0.005], [fx + s * 0.105, ey + 0.045], [fx + s * 0.160, ey - 0.012]], false, 0.02), { w: 0.026 }); dot(ctx, fx + s * 0.185, ey - 0.080, 0.062, 0.046, C.coral); } }
    else if (v === 1) for (const s of [-1, 1]) { shape(ctx, oval(fx + s * 0.075, ey + 0.012, 0.062, 0.080, 0, 24), C.cream, { w: 0.020 }); const L = o.look ?? [0, 0]; dot(ctx, fx + s * 0.075 + L[0] * 0.025, ey + 0.012 + L[1] * 0.032, 0.026, 0.034, C.ink); }
    else for (const s of [-1, 1]) { dot(ctx, fx + s * 0.085, ey - 0.005, 0.021, 0.030, C.ink); line(ctx, resample([[fx + s * 0.035, ey + 0.045 - (mood === 'stern' ? 0.012 : 0)], [fx + s * 0.140, ey + 0.048 + (mood === 'stern' ? 0.02 : 0)]], 0.02), { w: 0.030 }); }
    const my = ey - 0.115;
    if (v === 2) for (const s of [-1, 1]) shape(ctx, spline([[fx, my + 0.040], [fx + s * 0.080, my + 0.045], [fx + s * 0.170, my - 0.005 + 0.03 * (o.dn ?? 0)], [fx + s * 0.065, my - 0.018]], true, 0.012), C.umber, { w: 0.018 });
    if (mood === 'strain') { if (v !== 2) { shape(ctx, spline([[fx - 0.085, my + 0.030], [fx + 0.085, my + 0.030], [fx + 0.075, my - 0.035], [fx - 0.075, my - 0.035]], true, 0.012), C.cream, { w: 0.020 }); for (const q of [-0.04, 0, 0.04]) line(ctx, [[fx + q, my + 0.028], [fx + q, my - 0.030]], { w: 0.011 }); } }
    else if (mood === 'stern') { if (v !== 2) line(ctx, spline([[fx - 0.05, my - 0.012], [fx, my + 0.004], [fx + 0.05, my - 0.012]], false, 0.01), { w: 0.024 }); }
    else if (v !== 2) { const m = spline([[fx - 0.085, my + 0.028], [fx, my + 0.008], [fx + 0.085, my + 0.028], [fx + 0.055, my - 0.040], [fx, my - 0.056], [fx - 0.055, my - 0.040]], true, 0.012); shape(ctx, m, C.umber, { w: 0.022 }); inside(ctx, m, () => dot(ctx, fx, my - 0.055, 0.045, 0.026, C.coral)); }
  }
  // cap: a drum with a peak
  const ty = cy + rad * sy, hat = o.hat ?? { x: 0, y: 0, r: 0 };
  at(ctx, lean + hat.x, ty - 0.035 + hat.y, hat.r + (v === 2 ? 0.10 : v === 1 ? -0.10 : 0), 1, () => {
    shape(ctx, spline([[-0.200, 0.0], [-0.215, 0.13], [-0.15, 0.175], [0.15, 0.175], [0.215, 0.13], [0.200, 0.0], [0, -0.035]], true, 0.015), C.verm, { w: 0.032 });
    line(ctx, spline([[-0.200, 0.035], [0, 0.0], [0.200, 0.035]], false, 0.02), { w: 0.046, color: C.cream, taper: [1, 1] }); star(ctx, 0, 0.098, 0.050, 0, C.cream, 0.016);
    shape(ctx, spline([[-0.205, 0.0], [0, -0.045], [0.205, 0.0], [0.13, -0.062], [0, -0.085], [-0.13, -0.062]], true, 0.012), C.umber, { w: 0.024 });
  });
  for (const a of o.arms) if (a.over) arm(a);
  if (o.sweat !== undefined) for (let k = 0; k < 2; k++) { const q = (o.sweat + k * 0.5) % 1, s = k ? 1 : -1, x = s * (0.42 + q * 0.18) + lean, y = cy + 0.34 + q * 0.10 - q * q * 0.40; shape(ctx, spline([[x, y + 0.055], [x + 0.026, y - 0.008], [x, y - 0.034], [x - 0.026, y - 0.008]], true, 0.01), C.cream, { w: 0.015, mis: 0.4 }); }
}
const peaWave = (ctx, i) => { const v = Math.floor(i / 6), p = (i % 6) / 6, a = 0.5 + 0.5 * wave(p), dn = 0.35 + 0.65 * wave(p * 2) * 0.5; // the whole arm says: this way, this way
  pea(ctx, v, { dn, lean: 0.05 * wave(p, 0.2) - 0.02, look: [0.4, -0.2], hat: { x: 0, y: 0.018 * wave(p * 2, 0.3), r: 0.06 * wave(p, 0.3) }, arms: [{ s: -1, e: [-0.55, lerp(0.70, 1.00, a)], h: [lerp(-0.60, -0.62, a), lerp(0.98, 1.38, a)], r: lerp(2.5, 1.35, a) }, { s: 1, e: [0.55, 0.66], h: [0.60, 0.42 + 0.02 * wave(p, 0.3)], r: -0.35 }] }); };
const peaHold = (ctx, i) => { const v = Math.floor(i / 8), p = (i % 8) / 8, dn = Math.pow(0.5 + 0.5 * wave(p), 1.5), q = 0.012 * (i % 2 ? 1 : -1); // his hands do not move: something is standing on them
  pea(ctx, v, { dn, lean: q + (v === 1 ? 0.03 : v === 2 ? -0.03 : 0), mood: 'strain', look: [0.2, 0.9], sweat: p, hat: { x: 0, y: -0.01, r: 0.03 * wave(p, 0.2) }, arms: [-1, 1].map((s) => ({ s, e: [s * (0.60 + 0.07 * dn), 1.14 - 0.05 * dn], h: [s * 0.42, 1.525], flat: true })) }); };
const peaShock = (ctx, i) => { const p = i / 5, up = sin(clamp(p * 1.05) * Math.PI), dn = [1, -0.9, -0.7, -0.2, 0.3, 1.0][i], y = [0, 0.20, 0.30, 0.27, 0.13, 0][i];
  pea(ctx, 1, { dn, y, lean: 0.03 * i - 0.05, mood: 'shock', feet: i === 0 || i === 5 ? null : [[-0.36 - 0.03 * i, y * 0.75 + 0.05], [0.34, y * 1.0 + 0.10]], hat: { x: 0.10 * p, y: [0, 0.14, 0.34, 0.40, 0.30, 0.10][i], r: [0, -0.3, -0.7, -1.1, -0.6, -0.2][i] }, arms: [-1, 1].map((s) => ({ s, e: [s * lerp(0.52, 0.60, up), 0.80 + y + 0.12 * up], h: [s * (0.62 + 0.08 * up + 0.02 * (i % 2)), 0.62 + y + 0.56 * up], r: s > 0 ? lerp(-0.4, 0.9, up) : lerp(3.5, 2.24, up), stop: true, k: 0.9 })) }); };
const peaStop = (ctx, i) => { const p = i / 4, b = wave(p); pea(ctx, 2, { dn: 0.25 + 0.2 * b, mood: 'stern', lean: 0.02, hat: { x: 0, y: 0, r: 0 }, arms: [{ s: -1, e: [-0.54, 0.66], h: [-0.33, 0.52], r: 0.4 }, { s: 1, over: true, e: [0.50, 0.90], h: [0.40 + 0.012 * b, 1.10 + 0.015 * b], r: 1.57, stop: true, k: 1.65 + 0.10 * b }] }); };

// ------------------------------------------------------------------------------------------------ the public
// Two tones each, no more ink than they need: they are weather.
const FOLK = ['#7d4b3a', '#b0805f', '#5b3529', '#c79a78', '#8f5d45', '#a87457'];
function visitor(ctx, v, j) {
  const sk = FOLK[v], b = j ? 0.030 : 0, L = { w: 0.030, vary: 0.2 }, H = [1.42, 1.18, 1.05, 1.36, 1.36, 0.98][v] + b, hw = 0.135;
  const legs = (x, top, col, wd = 0.10, sh = C.night) => { for (const s of [-1, 1]) { hose(ctx, [[s * x * 0.8, top], [s * x, top * 0.5], [s * x, 0.07]], wd, col, 0.026, 4 + s); shape(ctx, oval(s * (x + 0.025), 0.045, 0.085, 0.050, 0, 18), sh, { w: 0.024 }); } };
  const coat = (pts, col, shade) => { const o = spline([...pts, ...pts.map(([x, y]) => [-x, y]).reverse()], true, 0.025); shape(ctx, o, col, L); inside(ctx, o, () => { ctx.fillStyle = shade; ctx.beginPath(); ctx.moveTo(0.09, 2); ctx.quadraticCurveTo(0.15, 0.9, 0.08, 0); ctx.lineTo(1, 0); ctx.lineTo(1, 2); ctx.fill(); }); };
  const arm = (r, e, h, col, wd = 0.095) => { hose(ctx, [r, e, h], wd, col, 0.026, 9); shape(ctx, oval(h[0], h[1], 0.052, 0.052, 0, 18), sk, { w: 0.022 }); };
  const head = (y, r = hw, f = 0) => { shape(ctx, oval(0, y, r, r * 1.12, 0, 30), sk, L); for (const s of [-1, 1]) dot(ctx, s * 0.048 + f, y + 0.015, 0.013, 0.020, C.ink); line(ctx, spline([[-0.042 + f, y - 0.048], [f, y - (j ? 0.075 : 0.064)], [0.042 + f, y - 0.048]], false, 0.01), { w: 0.018 }); };
  if (v === 0) { // long gentleman in a boater, with an ice cream that is winning
    legs(0.085, 0.72, C.bone); coat([[0.07, H - 0.03], [0.17, H - 0.10], [0.175, 1.0], [0.19, 0.62], [0.0, 0.60]], C.teal, C.deep); for (const x of [-0.10, 0.0, 0.1]) line(ctx, [[x, 1.28 + b], [x * 1.15, 0.66]], { w: 0.018, color: C.sea, taper: [1, 1] });
    arm([-0.15, H - 0.13], [-0.27, 1.02], [-0.22, 0.80], C.teal); head(H + 0.12); shape(ctx, oval(0, H + 0.205, 0.235, 0.040, 0.03, 26), C.bone, L); shape(ctx, box2(-0.125, H + 0.21, 0.25, 0.095), C.bone, L); line(ctx, [[-0.12, H + 0.232], [0.12, H + 0.232]], { w: 0.036, color: C.brick, taper: [1, 1] });
    arm([0.15, H - 0.13], [0.30, 1.06], [0.235, 1.24 + b], C.teal); shape(ctx, poly([[0.195, 1.33 + b], [0.285, 1.33 + b], [0.24, 1.18 + b]], 0.02), C.bone, { w: 0.02 }); shape(ctx, spline([[0.18, 1.33 + b], [0.19, 1.42 + b], [0.24, 1.47 + b], [0.29, 1.42 + b], [0.30, 1.33 + b]], true, 0.012), C.coral, { w: 0.022 });
  } else if (v === 1) { // grandmother: shawl, stick, handbag
    legs(0.075, 0.35, C.bone, 0.085); coat([[0.06, H - 0.02], [0.19, H - 0.10], [0.24, 0.80], [0.27, 0.30], [0.0, 0.27]], C.brick, C.umber); coat([[0.06, H], [0.20, H - 0.08], [0.275, H - 0.36], [0.0, H - 0.52]], C.bone, '#c7ae86'); for (const x of [-0.16, -0.06, 0.05, 0.15]) line(ctx, [[x, H - 0.40 - 0.1 * (1 - Math.abs(x) * 5)], [x, H - 0.47 - 0.1 * (1 - Math.abs(x) * 5)]], { w: 0.016 });
    head(H + 0.10); shape(ctx, spline([[-0.145, H + 0.08], [-0.15, H + 0.19], [0, H + 0.265], [0.15, H + 0.19], [0.145, H + 0.08], [0.07, H + 0.185], [-0.07, H + 0.185]], true, 0.015), C.bone, L); shape(ctx, oval(0, H + 0.295, 0.072, 0.06, 0, 20), C.bone, L); for (const s of [-1, 1]) { ctx.lineWidth = 0.014; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.arc(s * 0.050, H + 0.115, 0.040, 0, 7); ctx.stroke(); }
    arm([0.19, H - 0.20], [0.30, 0.82], [0.31, 0.66 + b], C.brick); line(ctx, spline([[0.24, 0.70 + b], [0.28, 0.76 + b], [0.33, 0.70 + b], [0.335, 0.02]], false, 0.03), { w: 0.036, taper: [1, 1] });
    arm([-0.19, H - 0.20], [-0.30, 0.78], [-0.24, 0.66], C.brick); shape(ctx, spline([[-0.33, 0.62], [-0.15, 0.62], [-0.13, 0.45], [-0.35, 0.45]], true, 0.015), C.umber, { w: 0.026 });
  } else if (v === 2) { // big girl, small girl's balloon
    legs(0.08, 0.40, sk, 0.075, C.brick); coat([[0.06, H - 0.02], [0.13, H - 0.09], [0.12, 0.75], [0.25, 0.36], [0.0, 0.33]], C.coral, C.verm); line(ctx, [[-0.13, 0.72], [0.13, 0.72]], { w: 0.036, color: C.cream, taper: [1, 1] });
    for (const s of [-1, 1]) { lock(ctx, s * 0.12, H + 0.16, s > 0 ? -0.5 + b * 5 : Math.PI + 0.5 - b * 5, 0.22, s * -0.9, 0.050, C.night, false); } head(H + 0.12, 0.142); shape(ctx, spline([[-0.15, H + 0.10], [-0.14, H + 0.22], [0, H + 0.285], [0.14, H + 0.22], [0.15, H + 0.10], [0.0, H + 0.20]], true, 0.015), C.night, L);
    arm([-0.11, H - 0.12], [-0.23, 0.80], [-0.20, 0.62], C.coral, 0.080); arm([0.11, H - 0.12], [0.26, 0.92], [0.25, 1.12 + b], C.coral, 0.080); line(ctx, spline([[0.25, 1.05 + b], [0.27, 1.25 + b], [0.25, 1.42 + b]], false, 0.02), { w: 0.014, taper: [1, 1] }); shape(ctx, oval(0.25, 1.56 + b * 1.6, 0.115, 0.140, 0, 26), C.bone, L); line(ctx, spline([[0.185, 1.56 + b * 1.6], [0.20, 1.62 + b * 1.6], [0.235, 1.655 + b * 1.6]], false, 0.01), { w: 0.020, color: C.cream });
  } else if (v === 3) { // father with a passenger
    legs(0.095, 0.62, C.umber, 0.12); coat([[0.08, H - 0.12], [0.20, H - 0.18], [0.21, 0.95], [0.20, 0.58], [0.0, 0.56]], C.bone, '#c7ae86'); head(H - 0.02); shape(ctx, spline([[-0.10, H - 0.075], [0, H - 0.055], [0.10, H - 0.075], [0.09, H - 0.17], [0, H - 0.20], [-0.09, H - 0.17]], true, 0.012), C.umber, L); line(ctx, spline([[-0.03, H - 0.115], [0, H - 0.125], [0.03, H - 0.115]], false, 0.01), { w: 0.016, color: C.cream });
    ctx.save(); ctx.translate(0, H + 0.20); ctx.scale(0.74, 0.74); for (const s of [-1, 1]) { hose(ctx, [[s * 0.11, 0.0], [s * 0.16, -0.12], [s * 0.15, -0.30]], 0.085, C.teal, 0.03, 3); dot(ctx, s * 0.15, -0.34, 0.06, 0.05, C.ink); } coat([[0.05, 0.27], [0.12, 0.21], [0.16, 0.0], [0.0, -0.06]], C.verm, C.brick); for (const s of [-1, 1]) arm([s * 0.10, 0.20], [s * 0.24, 0.22 + b * 2], [s * 0.27, 0.40 + b * 4], C.verm, 0.08); head(0.37, 0.135); shape(ctx, spline([[-0.145, 0.38], [-0.12, 0.49], [0, 0.535], [0.12, 0.49], [0.145, 0.38], [0.0, 0.465]], true, 0.015), C.umber, L); ctx.restore();
    for (const s of [-1, 1]) arm([s * 0.18, H - 0.24], [s * 0.31, H - 0.16], [s * 0.145, H + 0.02], C.bone);
  } else if (v === 4) { // lady in a headscarf, and the good popcorn
    legs(0.075, 0.30, C.umber, 0.085); coat([[0.05, H - 0.02], [0.16, H - 0.12], [0.155, 0.95], [0.255, 0.20], [0.0, 0.17]], C.deep, C.night); head(H + 0.10); const o = spline([[-0.165, H + 0.09], [-0.145, H + 0.235], [0, H + 0.295], [0.145, H + 0.235], [0.165, H + 0.09], [0.195, H - 0.10], [0.06, H - 0.20], [-0.10, H - 0.17], [-0.195, H - 0.10]], true, 0.015);
    ctx.save(); ctx.beginPath(); o.forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.ellipse(0, H + 0.115, 0.098, 0.115, 0, 0, 7, true); ctx.fillStyle = C.coral; ctx.fill('evenodd'); ctx.restore(); shape(ctx, o, null, L); shape(ctx, oval(0, H + 0.115, 0.098, 0.115, 0, 26), null, { w: 0.022 }); line(ctx, spline([[-0.13, H + 0.0], [0.02, H - 0.08], [0.15, H - 0.09]], false, 0.02), { w: 0.018 });
    arm([-0.14, H - 0.16], [-0.27, 1.00], [-0.10, 0.93], C.deep); shape(ctx, spline([[-0.12, 1.12], [-0.08, 1.19], [-0.02, 1.16], [0.04, 1.20], [0.10, 1.15], [0.13, 1.10], [0, 1.06]], true, 0.012), C.cream, { w: 0.022 }); shape(ctx, poly([[-0.12, 1.11], [0.13, 1.11], [0.10, 0.88], [-0.09, 0.88]], 0.02), C.verm, L); for (const x of [-0.04, 0.05]) line(ctx, [[x * 1.1, 1.10], [x * 0.8, 0.89]], { w: 0.028, color: C.cream, taper: [1, 1] }); arm([0.14, H - 0.16], [0.28, 1.05], [j ? 0.075 : 0.06, j ? 1.36 : 1.17], C.deep);
  } else { // flat cap, on wheels, not to be hurried
    for (const s of [-1, 1]) { ctx.lineWidth = 0.032; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.ellipse(s * 0.30, 0.27, 0.075, 0.265, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 0.014; ctx.strokeStyle = C.bone; ctx.beginPath(); ctx.ellipse(s * 0.30, 0.27, 0.050, 0.225, 0, 0, 7); ctx.stroke(); }
    shape(ctx, spline([[-0.23, 0.95], [-0.24, 0.45], [0.24, 0.45], [0.23, 0.95], [0, 1.0]], true, 0.02), C.brick, L); coat([[0.06, H - 0.02], [0.18, H - 0.09], [0.20, 0.60], [0.21, 0.44], [0.0, 0.42]], C.sea, C.teal); for (const s of [-1, 1]) { hose(ctx, [[s * 0.09, 0.50], [s * 0.12, 0.42], [s * 0.115, 0.16]], 0.125, C.umber, 0.028, 4 + s); shape(ctx, oval(s * 0.125, 0.115, 0.080, 0.055, 0, 18), C.night, { w: 0.024 }); }
    head(H + 0.12); for (const s of [-1, 1]) shape(ctx, spline([[0, H + 0.082], [s * 0.05, H + 0.088], [s * 0.095, H + 0.055], [s * 0.03, H + 0.052]], true, 0.01), C.cream, { w: 0.014 }); shape(ctx, spline([[-0.165, H + 0.17], [-0.13, H + 0.265], [0.02, H + 0.29], [0.15, H + 0.245], [0.175, H + 0.17], [0, H + 0.175]], true, 0.015), C.umber, L);
    arm([-0.16, H - 0.12], [-0.31, 0.68], [-0.29, 0.52], C.sea); arm([0.16, H - 0.12], [0.34, 0.80], j ? [0.36, 1.08] : [0.33, 0.98], C.sea);
  }
}

// ------------------------------------------------------------------------------------------------ things to pick up
function ticket(ctx, i) { // about its own upright axis; eight drawings are half a turn, and both sides are the same
  const g = i / 8 * Math.PI, c = cos(g), w = Math.max(0.10, Math.abs(c)), bob = 0.018 * cos(TAU * i / 8), W = 0.262, H = 0.170;
  ctx.translate(0, 0.30 + bob); ctx.rotate(0.24); ctx.scale(1, 1);
  const n = 0.052, k = (x) => x * w, notch = (s) => Array.from({ length: 9 }, (_, q) => { const a = -Math.PI / 2 + q / 8 * Math.PI; return [s * (W - cos(a) * n), s * sin(a) * n]; });
  const o = resample([[-W, -H], [W, -H], ...notch(1), [W, H], [-W, H], ...notch(-1).map(([x, y]) => [x, y]), [-W, -H]].map(([x, y]) => [k(x), y]), 0.02).slice(0, -1);
  if (w < 0.98) { const d = 0.030 * Math.sqrt(1 - w * w) * (c > 0 ? 1 : -1); shape(ctx, o.map(([x, y]) => [x + d, y - 0.006]), C.brick, { w: 0.030, mis: 0 }); }
  shape(ctx, o, C.verm, { w: 0.034, mis: 0.3 });
  if (w > 0.2) { const q = 0.80; ctx.save(); ctx.scale(w, 1); const inn = spline([[-W * q, -H * 0.74], [-W * q, -n * 1.35], [-W * q + n * 0.85, 0], [-W * q, n * 1.35], [-W * q, H * 0.74], [0, H * 0.75], [W * q, H * 0.74], [W * q, n * 1.35], [W * q - n * 0.85, 0], [W * q, -n * 1.35], [W * q, -H * 0.74], [0, -H * 0.75]], true, 0.01); ctx.fillStyle = C.cream; ctx.beginPath(); poly([[-W * q, -H * 0.72], [W * q, -H * 0.72], [W * q, H * 0.72], [-W * q, H * 0.72]], 0.02).forEach((p, z) => z ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.fill(); void inn;
    star(ctx, 0, 0, 0.102, 0, C.verm, 0.024); for (const s of [-1, 1]) for (const y of [-0.075, -0.025, 0.025, 0.075]) dot(ctx, s * 0.158, y, 0.013, 0.013, C.verm); ctx.restore(); }
  else line(ctx, [[0, -H * 0.7], [0, H * 0.7]], { w: 0.022, color: C.cream, taper: [1, 1] });
}
const FULL = { ink: '#141b2a', red: '#ee2a2f', dred: '#b81430', yel: '#ffd21e', org: '#ff8a14', pink: '#ff7dbb', lpink: '#ffb9da', dpink: '#e64f9b', blue: '#1c86ee', lblue: '#93cdff', grn: '#35c046', vio: '#8b3ed6', white: '#ffffff', cone: '#ffc56b' };
const FK = (w = 0.036) => ({ w, color: FULL.ink, mis: 0.3 });
function magnet(ctx, i) {
  const p = i / 6; ctx.translate(0, 0.46 + 0.025 * wave(p)); ctx.rotate(0.16 * wave(p, 0.25));
  const U = (r0, r1, a0, a1) => { const n = 22, a = [], b = []; for (let q = 0; q <= n; q++) { const g = lerp(a0, a1, q / n); a.push([cos(g) * r1, sin(g) * r1]); b.push([cos(g) * r0, sin(g) * r0]); } return [a, b.reverse()]; };
  const [a, b] = U(0.115, 0.285, Math.PI, TAU), body = resample([[-0.285, 0.24], ...a, [0.285, 0.24], [0.115, 0.24], ...b, [-0.115, 0.24], [-0.285, 0.24]], 0.02).slice(0, -1);
  shape(ctx, body, FULL.red, FK(0.044));
  inside(ctx, body, () => { ctx.fillStyle = FULL.dred; ctx.beginPath(); ctx.ellipse(0.02, 0.03, 0.29, 0.30, 0, 0, 7); ctx.ellipse(-0.03, 0.05, 0.27, 0.28, 0, 0, 7, true); ctx.fill('evenodd'); ctx.fillStyle = FULL.white; ctx.fillRect(-0.4, 0.105, 0.8, 0.3); line(ctx, [[-0.3, 0.105], [0.3, 0.105]], { w: 0.026, color: FULL.ink, taper: [1, 1] }); ctx.fillStyle = '#c9d8ee'; ctx.fillRect(0.225, 0.12, 0.1, 0.2); ctx.fillRect(-0.170, 0.12, 0.06, 0.2); line(ctx, Array.from({ length: 12 }, (_, q) => { const g = 3.35 + q / 11 * 0.95; return [cos(g) * 0.225, sin(g) * 0.225]; }), { w: 0.036, color: FULL.white, taper: [0.4, 0.3] }); }, 0.3);
  shape(ctx, body, null, FK(0.044));
  for (const s of [-1, 1]) { const z = (k) => 0.022 * ((k + i) % 2 ? 1 : -1), pts = [[s * 0.20, 0.285], [s * 0.20 + z(0), 0.325], [s * 0.20 + z(1), 0.360], [s * 0.20 + z(0), 0.400]]; line(ctx, resample(pts, 0.015), { w: 0.050, color: FULL.ink, taper: [1, 0.5], boil: 0 }); line(ctx, resample(pts, 0.015), { w: 0.028, color: FULL.yel, taper: [1, 0.5], boil: 0 }); }
}
/** A cloud: a ring of round lumps. f(lump) -> how much it is swollen. */
const cloud = (rx, ry, n, bump, turn = 0, f = () => 1) => Array.from({ length: n * 12 }, (_, i) => { const g = i / (n * 12) * TAU, q = Math.abs(sin(g * n / 2)), r = 1 - bump + bump * 1.35 * Math.pow(q, 0.62) * f(Math.floor(i / 12)); return [cos(g + turn) * r * rx, sin(g + turn) * r * ry]; });
function cottonCandy(ctx, i) {
  const p = i / 6, w = wave(p), sq = 1 + 0.035 * wave(p, 0.25); ctx.translate(0, 0.02 + 0.02 * w); ctx.rotate(0.10 * wave(p, 0.2));
  const cone = poly([[-0.105, 0.36], [0.105, 0.36], [0.0, 0.0]], 0.02); shape(ctx, cone, FULL.cone, FK(0.036)); inside(ctx, cone, () => { for (const y of [0.30, 0.20, 0.10]) line(ctx, [[-0.12, y + 0.02], [0.12, y - 0.03]], { w: 0.034, color: FULL.white, taper: [1, 1] }); });
  ctx.translate(0, 0.57); ctx.scale(sq, 2 - sq);
  const cl = cloud(0.290, 0.262, 8, 0.20, 0.25 + 0.07 * wave(p, 0.1), (k) => 1 + 0.16 * wave(p, k * 0.37)); shape(ctx, cl, FULL.pink, FK(0.042));
  inside(ctx, cl, () => { dot(ctx, 0.12, -0.12, 0.22, 0.17, FULL.dpink, 0.6); dot(ctx, -0.02, 0.02, 0.215, 0.19, FULL.pink); dot(ctx, -0.10, 0.11, 0.115, 0.085, FULL.lpink, 0.6); line(ctx, Array.from({ length: 40 }, (_, q) => { const k = q / 39, g = 0.6 + k * 10 + TAU * p / 1, r = 0.19 * (1 - k * 0.9); return [cos(g) * r, sin(g) * r * 0.9]; }), { w: 0.020, color: FULL.dpink, taper: [0.2, 0.6], boil: 0.002 }); dot(ctx, -0.145, 0.150, 0.040, 0.024, FULL.white, 0.7); });
}
function toyCar(ctx, i) {
  const p = i / 6, b = 0.02 * Math.abs(sin(TAU * p)); ctx.translate(0, 0.03 + b); ctx.rotate(0.07 * wave(p, 0.2)); ctx.scale(0.62, 0.66);
  line(ctx, [[0.30, 0.55], [0.36, 1.10]], { w: 0.070, color: FULL.ink, taper: [1, 1] }); line(ctx, [[0.30, 0.55], [0.36, 1.08]], { w: 0.034, color: '#c9d8ee', taper: [1, 1] }); star(ctx, 0.365, 1.15, 0.13, TAU * p / 5, FULL.yel, 0.045);
  shape(ctx, spline([[-0.26, 0.55], [-0.27, 0.86], [-0.10, 0.95], [0.10, 0.95], [0.27, 0.86], [0.26, 0.55]], true, 0.02), FULL.blue, FK(0.055)); line(ctx, spline([[-0.185, 0.64], [-0.185, 0.80], [-0.08, 0.87]], false, 0.02), { w: 0.034, color: FULL.lblue });
  const tub = spline([[-0.60, 0.20], [-0.63, 0.42], [-0.50, 0.62], [-0.25, 0.68], [0.25, 0.68], [0.50, 0.62], [0.63, 0.42], [0.60, 0.20], [0, 0.13]], true, 0.02); shape(ctx, tub, FULL.red, FK(0.060));
  inside(ctx, tub, () => { ctx.fillStyle = FULL.dred; ctx.beginPath(); ctx.moveTo(0.36, 0.8); ctx.quadraticCurveTo(0.56, 0.4, 0.36, 0); ctx.lineTo(1, 0); ctx.lineTo(1, 0.8); ctx.fill(); line(ctx, spline([[-0.545, 0.38], [-0.47, 0.55], [-0.33, 0.61]], false, 0.02), { w: 0.045, color: FULL.white, taper: [0.2, 0.2] }); });
  for (const s of [-1, 1]) { shape(ctx, oval(s * 0.40, 0.415, 0.110, 0.115, 0, 26), FULL.yel, FK(0.045)); dot(ctx, s * 0.40 - 0.03, 0.445, 0.034, 0.034, FULL.white); } 
  star(ctx, 0, 0.40, 0.155, 0, FULL.white, 0.045);
  const bump = spline([[-0.68, 0.175], [-0.69, 0.10], [-0.60, 0.035], [0, -0.005], [0.60, 0.035], [0.69, 0.10], [0.68, 0.175], [0.60, 0.235], [0, 0.20], [-0.60, 0.235]], true, 0.02); shape(ctx, bump, FULL.yel, FK(0.060)); inside(ctx, bump, () => { line(ctx, spline([[-0.68, 0.06], [0, 0.015], [0.68, 0.06]], false, 0.03), { w: 0.06, color: FULL.org, taper: [1, 1] }); line(ctx, spline([[-0.60, 0.185], [-0.35, 0.170], [-0.1, 0.155]], false, 0.03), { w: 0.030, color: FULL.white, taper: [0.2, 0.2] }); });
}
function rosette(ctx, i) {
  const p = i / 6, w = wave(p); ctx.translate(0, 0.52 + 0.02 * w); ctx.rotate(0.08 * wave(p, 0.25));
  for (const s of [-1, 1]) { const f = 0.03 * wave(p, 0.35), o = poly([[s * 0.02, -0.10], [s * 0.17, -0.16], [s * 0.225 + f, -0.46], [s * 0.145 + f, -0.41], [s * 0.075 + f, -0.49], [s * 0.0, -0.20]], 0.02); shape(ctx, o, s < 0 ? FULL.blue : FULL.vio, FK(0.036)); line(ctx, [[s * 0.075, -0.20], [s * 0.125 + f, -0.40]], { w: 0.020, color: s < 0 ? FULL.lblue : '#cfa3f7' }); }
  const n = 12, pts = []; for (let k = 0; k < n * 2; k++) { const g = k / (n * 2) * TAU + TAU * p / 12, r = k % 2 ? 0.245 : 0.315; pts.push([cos(g) * r, sin(g) * r]); } const fr = spline(pts, true, 0.012); shape(ctx, fr, FULL.org, FK(0.042));
  inside(ctx, fr, () => { for (let k = 0; k < n; k++) { const g = (k + 0.5) / n * TAU + TAU * p / 12; line(ctx, [[cos(g) * 0.16, sin(g) * 0.16], [cos(g) * 0.25, sin(g) * 0.25]], { w: 0.018, color: '#c75a00', taper: [1, 0.3] }); } });
  shape(ctx, oval(0, 0, 0.215, 0.215, 0, 44), FULL.yel, FK(0.034)); line(ctx, Array.from({ length: 10 }, (_, q) => { const g = 1.9 + q / 9 * 0.9; return [cos(g) * 0.178, sin(g) * 0.178]; }), { w: 0.022, color: FULL.white });
  // x2
  const t = [[-0.125, 0.045, -0.025, -0.075], [-0.030, 0.045, -0.130, -0.075]], two = spline([[0.018, 0.055], [0.040, 0.100], [0.090, 0.112], [0.128, 0.075], [0.112, 0.025], [0.060, -0.030], [0.015, -0.082], [0.075, -0.080], [0.140, -0.082]], false, 0.008);
  for (const [col, ww] of [[FULL.ink, 0.082], [FULL.red, 0.044]]) { for (const [a, b, c, d] of t) line(ctx, resample([[a, b], [c, d]], 0.02), { w: ww, color: col, taper: [1, 1], vary: 0.05, boil: 0.002 }); line(ctx, two, { w: ww * 1.08, color: col, taper: [1, 1], vary: 0.05, boil: 0.002 }); }
}
// ---- small stuff
function puff(ctx, i) { // dust: swells, opens, goes to crumbs
  const p = i / 5, r = lerp(0.10, 0.24, Math.sqrt(p)), y = 0.12 + 0.13 * p, th = 1 - smooth(0.25, 1.05, p);
  if (p < 0.5) { const o = cloud(r * 1.30, r * 0.95, 6, 0.24, 0.3 + i, (k) => 1 + 0.2 * sin(k * 5 + i)).map(([x, z]) => [x, y + z]); shape(ctx, o, C.cream, { w: 0.026 }); line(ctx, spline([[r * 0.2, y - r * 0.45], [r * 0.7, y - r * 0.2], [r * 0.75, y + r * 0.2]], false, 0.01), { w: 0.022, color: C.bone }); }
  else for (let k = 0; k < 6; k++) { const g = k / 6 * TAU + 0.3, q = r * lerp(0.75, 1.2, p), k2 = r * 0.62 * th * (0.8 + 0.3 * sin(k * 7)) + 0.012; shape(ctx, oval(cos(g) * q * 1.25, y + sin(g) * q * 0.85, k2 * 1.1, k2, g, 20), C.cream, { w: 0.022 * (0.4 + th) }); }
}
const speedline = (ctx, i) => { ctx.translate(-0.42, 0); const r = rng(i * 7 + 3); for (let k = 0; k < 4; k++) { const x = 0.12 + k * 0.19 + r() * 0.06, y0 = 0.1 + r() * 0.5, l = 0.7 + r() * 0.8; line(ctx, resample([[x, y0], [x + (r() - 0.5) * 0.02, y0 + l]], 0.05), { w: 0.018 + r() * 0.030, color: C.cream, taper: [0.05, 0.4], seed: k + i * 9 }); } };
const softShadow = (ctx) => { ctx.save(); ctx.scale(1, 0.42); const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 0.5); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(0.55, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, 7); ctx.fill(); ctx.restore(); };

const PLAY = { boil: 0.004, seed: 1, mis: 0.6 };
const boySheet = (n, ppm, pose, o = {}) => sheet(2.7, o.h ?? 2.7, 1.25, 0.35, ppm, n, (ctx, i) => { const p = pose(i); boyBack(ctx, p); if (p.over) p.over(ctx); }, PLAY);
const frontSheet = (n, ppm, pose) => sheet(2.7, 2.7, 1.45, 0.35, ppm, n, (ctx, i) => boyFront(ctx, pose(i)), PLAY);
const kin = (n, ppm, f) => cel(() => sheet(2.8, 2.8, 1.4, 0.3, ppm, n, f, { boil: 0.005, seed: 3, mis: 0.7 }));
export const ART = {
  ...pair('boy_run', () => boySheet(12, 170, (i) => runPose(i / 12)), 140),
  ...pair('boy_leanL', () => boySheet(5, 120, (i) => leanPose(i, -1)), 95),
  ...pair('boy_leanR', () => boySheet(5, 120, (i) => leanPose(i, 1)), 95),
  ...pair('boy_jump', () => boySheet(8, 115, jumpPose), 95),
  ...pair('boy_land', () => boySheet(3, 120, landPose), 95),
  ...pair('boy_roll', () => sheet(2.6, 2.2, 1.2, 0.35, 140, 10, drawRoll, PLAY), 95),
  ...pair('boy_stumble', () => boySheet(8, 104, stumblePose), 95),
  ...pair('boy_sugar', () => boySheet(6, 125, sugarPose), 95),
  ...pair('boy_float', () => boySheet(6, 115, floatPose), 95),
  boy_float_balloons_pop: cel(() => sheet(2.2, 2.9, 1.1, 0.1, 90, 6, (ctx, i) => { ctx.translate(GRIP[0], GRIP[1]); ctx.rotate((0.10 + 0.075 * wave(i / 6, 0.1)) * 0.35); bunch(ctx, i / 6); }, PLAY)),
  ...pair('boy_drive', () => sheet(2.3, 2.3, 1.1, 0.3, 115, 4, drawDrive, PLAY), 95),
  ...pair('boy_crash', () => boySheet(6, 98, crashPose), 95),
  mum_run: kin(12, 72, (ctx, i) => mumBack(ctx, mumRun(i / 12))),
  dad_run: kin(12, 72, (ctx, i) => dadBack(ctx, dadRun(i / 12))),
  mum_grab: kin(6, 62, (ctx, i) => mumBack(ctx, mumGrab(i))),
  dad_grab: kin(6, 62, (ctx, i) => dadBack(ctx, dadGrab(i))),
  ...pair('front_idle', () => frontSheet(12, 42, idlePose)),
  ...pair('front_lick', () => frontSheet(10, 56, lickPose)),
  ...pair('front_run', () => frontSheet(12, 56, frontRunPose)),
  ...pair('front_caught', () => sheet(3.4, 2.4, 1.75, 0.15, 38, 12, drawCaught, { boil: 0.005, seed: 1, mis: 0.6 })),
  parents_wait: cel(() => sheet(3.2, 2.8, 1.45, 0.3, 40, 6, parentsWait, { boil: 0.005, seed: 3, mis: 0.7 })), // these three are here for want of the large ones in assets/ui
  // the park
  pea_wave: cel(() => sheet(2.2, 2.0, 1.1, 0.1, 56, 18, peaWave, { seed: 21, boil: 0.005, mis: 0.8 })),
  pea_hold: cel(() => sheet(2.2, 2.0, 1.1, 0.1, 52, 24, peaHold, { seed: 22, boil: 0.005, mis: 0.8 })),
  pea_shock: cel(() => sheet(2.4, 2.4, 1.2, 0.1, 56, 6, peaShock, { seed: 23, boil: 0.005, mis: 0.8 })),
  pea_stop: cel(() => sheet(2.2, 2.0, 1.1, 0.1, 60, 4, peaStop, { seed: 24, boil: 0.005, mis: 0.8 })),
  crowd: cel(() => sheet(1.2, 2.1, 0.6, 0.06, 56, 12, (ctx, i) => visitor(ctx, Math.floor(i / 2), i % 2), { seed: 31, boil: 0.006, mis: 0.8 })),
  // to pick up
  ticket: cel(() => sheet(0.9, 0.8, 0.45, 0.05, 110, 8, ticket, { seed: 41, boil: 0.003, mis: 0.6 })),
  magnet_pop: cel(() => sheet(1.1, 1.2, 0.55, 0.05, 92, 6, magnet, { seed: 42, boil: 0.003 })),
  candy_pop: cel(() => sheet(1.1, 1.2, 0.55, 0.05, 92, 6, cottonCandy, { seed: 43, boil: 0.003 })),
  balloons_pop: cel(() => sheet(1.4, 1.4, 0.7, 0.15, 86, 6, (ctx, i) => { ctx.translate(0, 0.02 + 0.02 * wave(i / 6)); bunch(ctx, i / 6, 0.72, 0); }, { seed: 44, boil: 0.003 })),
  bumper_pop: cel(() => sheet(1.2, 1.2, 0.6, 0.08, 92, 6, toyCar, { seed: 45, boil: 0.003 })),
  double_pop: cel(() => sheet(1.1, 1.2, 0.55, 0.05, 92, 6, rosette, { seed: 46, boil: 0.003 })),
  // small stuff
  puff: cel(() => sheet(1.0, 0.9, 0.5, 0.16, 80, 6, puff, { seed: 51, boil: 0.004 })),
  star: cel(() => sheet(0.5, 0.5, 0.25, 0.25, 110, 4, (ctx, i) => star(ctx, 0, 0, [0.13, 0.18, 0.15, 0.09][i], i * 0.32, i % 2 ? C.cream : C.coral, 0.028), { seed: 52, boil: 0.003 })),
  speedline: cel(() => sheet(1.1, 2.2, 0.5, 0.0, 70, 3, speedline, { seed: 53 })),
  shadow: () => sheet(1.0, 0.44, 0.5, 0.22, 100, 1, softShadow, { seed: 54 }),
};

// Which cells are which clip, and how fast. fps is what looks right at a normal running pace; the run may be sped up with the ground.
// `pop`: the full-colour sheet that lies over it, cell for cell (its own w, h, ax, ay, the same anchor point). `next`: what follows a clip that ends.
const clip = (sheet, count, fps, loop, o = {}) => ({ sheet, from: 0, count, fps, loop, ...o });
const boy = (name, count, fps, loop, o = {}) => clip(`boy_${name}`, count, fps, loop, { pop: `boy_${name}_pop`, ...o });
const front = (name, count, fps, loop, o = {}) => clip(`front_${name}`, count, fps, loop, { pop: `front_${name}_pop`, ...o });
const faces = (sheet, count, fps, loop) => [0, 1, 2].map((v) => ({ sheet, from: v * count, count, fps, loop }));
export const ANIM = {
  boy: {
    run: boy('run', 12, 24, true),
    leanL: boy('leanL', 5, 24, false, { next: 'run' }), leanR: boy('leanR', 5, 24, false, { next: 'run' }),
    jump: boy('jump', 8, 12, false, { next: 'land' }), // better: pick the cell by height, 0..3 on the way up, 4 at the top, 5..7 coming down
    land: boy('land', 3, 24, false, { next: 'run' }), roll: boy('roll', 10, 18, false, { next: 'run' }), stumble: boy('stumble', 8, 16, false, { next: 'run' }),
    sugar: boy('sugar', 6, 24, true), float: boy('float', 6, 10, true, { over: 'boy_float_balloons_pop' }), drive: boy('drive', 4, 14, true),
    crash: boy('crash', 6, 12, false, { next: 'dazed' }), dazed: { ...boy('crash', 2, 5, true), from: 4 },
  },
  front: { idle: front('idle', 12, 16, true), lick: front('lick', 10, 12, false, { next: 'idle' }), run: front('run', 12, 24, true), caught: front('caught', 12, 14, true) },
  mum: { run: clip('mum_run', 12, 24, true), grab: clip('mum_grab', 6, 14, false, { next: 'run' }) },
  dad: { run: clip('dad_run', 12, 24, true), grab: clip('dad_grab', 6, 14, false, { next: 'run' }) },
  parents: { wait: clip('parents_wait', 6, 8, true) },
  // three faces each: wave[0] is pleased, [1] is keen, [2] has a moustache
  pea: { wave: faces('pea_wave', 6, 10, true), hold: faces('pea_hold', 8, 12, true), shock: [clip('pea_shock', 6, 14, false)], stop: [clip('pea_stop', 4, 8, true)] },
  crowd: { cheer: Array.from({ length: 6 }, (_, v) => ({ sheet: 'crowd', from: v * 2, count: 2, fps: 3, loop: true })) },
  pickup: { ticket: clip('ticket', 8, 14, true), magnet: clip('magnet_pop', 6, 10, true), candy: clip('candy_pop', 6, 10, true), balloons: clip('balloons_pop', 6, 8, true), bumper: clip('bumper_pop', 6, 10, true), double: clip('double_pop', 6, 10, true) },
  fx: { puff: clip('puff', 6, 18, false), star: clip('star', 4, 12, true), speedline: clip('speedline', 3, 16, true), shadow: clip('shadow', 1, 1, true) },
};

// How finely each is painted, over the figures above: by how near the camera it comes. The parents run right under the lens.
const FINER = [[/^boy_/, 1.36], [/^(mum|dad)_/, 2.1], [/^pea_/, 1.7], [/^crowd/, 1.6], [/^(ticket|magnet|candy|bumper|double|balloons)/, 1.6], [/^(puff|star)/, 1.3]];
for (const name of Object.keys(ART)) { const k = FINER.find(([r]) => r.test(name))?.[1]; if (k) { const f = ART[name]; ART[name] = () => { const a = f(); return { ...a, ppm: Math.round(a.ppm * k) }; }; } }
