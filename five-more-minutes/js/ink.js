// The drawing kit: everything in the show is inked and painted with these few tools.
// All drawing happens in metres with y up. An Art is a cel not painted yet; paint() puts its redrawings side by side. Runs in a worker.

/** Paint pots. Mixed so that they survive the two-colour print in film.ts. */
export const C = {
  ink: '#10201f',
  cream: '#fbeed2',
  bone: '#e9d3ae',
  peach: '#f3b48e',
  coral: '#e8714a',
  verm: '#d23e22',
  brick: '#8e2f1f',
  umber: '#4a251d',
  mint: '#b5d8c6',
  sea: '#74b3a0',
  teal: '#2f7a74',
  deep: '#17494a',
  night: '#0d2b2f',
};

export function rng(seed ) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const hash = (n ) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export function noise1(x , seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return (hash(i + seed * 57.3) * (1 - u) + hash(i + 1 + seed * 57.3) * u) * 2 - 1;
}
export const lerp = (a , b , t ) => a + (b - a) * t;
export const clamp = (x , a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a , b , x ) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Catmull-Rom through control points, resampled evenly. */
export function spline(pts , closed = false, step = 0.02) {
  const n = pts.length;
  if (n < 3 && !closed) return resample(pts, step);
  const out = [];
  const g = (i ) => closed ? pts[(i + n) % n] : i < 0 ? [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]] : i >= n ? [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]] : pts[i];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    const k = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      const f = (q ) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
export function resample(pts , step ) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 1; j <= k; j++) out.push([lerp(a[0], b[0], j / k), lerp(a[1], b[1], j / k)]);
  }
  return out;
}

/** The current cel's hand: set by the Sheet so each redrawing wobbles differently. */
export const hand = { seed: 1, boil: 0.006, misX: 0.012, misY: -0.01 };

function wobble(pts , seed , amt ) {
  let d = 0;
  return pts.map((p, i) => {
    if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    return [p[0] + noise1(d * 5, seed) * amt, p[1] + noise1(d * 5 + 40, seed) * amt] ;
  });
}

/** An inked line with weight: swells, thins, tapers, and never sits quite still. */
export function line(ctx , pts , o = {}) {
  const w = o.w ?? 0.03, seed = (o.seed ?? 1) + hand.seed * 13.7, vary = o.vary ?? 0.35;
  const p = wobble(pts, seed, o.boil ?? hand.boil);
  const n = p.length, L = [], R = [];
  const [ta, tb] = o.taper ?? [0.35, 0.35];
  let d = 0;
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    if (i) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    const t = i / (n - 1);
    let k = 1 + noise1(d * 2.3, seed + 9) * vary;
    k *= lerp(ta, 1, smooth(0, 0.18, t)) * lerp(tb, 1, smooth(0, 0.18, 1 - t));
    const h = w * 0.5 * k;
    L.push([p[i][0] - dy / l * h, p[i][1] + dx / l * h]);
    R.push([p[i][0] + dy / l * h, p[i][1] - dx / l * h]);
  }
  ctx.fillStyle = o.color ?? C.ink;
  ctx.beginPath();
  L.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath(); ctx.fill();
  // round the ends
  for (const [q, k] of [[p[0], ta], [p[n - 1], tb]] ) { ctx.beginPath(); ctx.arc(q[0], q[1], w * 0.5 * k, 0, 7); ctx.fill(); }
}

export function trace(ctx , pts , dx = 0, dy = 0) {
  ctx.beginPath();
  pts.forEach((q, i) => i ? ctx.lineTo(q[0] + dx, q[1] + dy) : ctx.moveTo(q[0] + dx, q[1] + dy));
  ctx.closePath();
}

/** Flat cel paint (never quite inside the lines) and its ink outline, heavier low and right. */
export function shape(ctx , pts , fill , o = {}) {
  const m = o.mis ?? 1;
  if (fill) { trace(ctx, pts, hand.misX * m, hand.misY * m); ctx.fillStyle = fill; ctx.fill(); }
  if (o.line === false) return;
  const w = o.w ?? 0.03, seed = (o.seed ?? 2) + hand.seed * 7.3, vary = o.vary ?? 0.3;
  const p = wobble(pts, seed, o.boil ?? hand.boil), n = p.length;
  // close the wobble smoothly
  const ex = p[0][0] - pts[0][0], ey = p[0][1] - pts[0][1], fx = p[n - 1][0] - pts[n - 1][0], fy = p[n - 1][1] - pts[n - 1][1];
  for (let i = Math.floor(n * 0.8); i < n; i++) { const t = (i - n * 0.8) / (n * 0.2); p[i][0] += (ex - fx) * t; p[i][1] += (ey - fy) * t; }
  let area = 0;
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = area > 0 ? 1 : -1;
  const out = [], inn = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const nx = dy / l * s, ny = -dx / l * s; // outward
    const ang = i / n * Math.PI * 2;
    const k = (1 + 0.35 * (nx * 0.55 - ny * 0.8)) * (1 + vary * (Math.sin(ang * 2 + seed) * 0.5 + Math.sin(ang * 5 + seed * 2.1) * 0.4));
    const h = Math.max(w * 0.22, w * 0.5 * k);
    out.push([p[i][0] + nx * h, p[i][1] + ny * h]); inn.push([p[i][0] - nx * h, p[i][1] - ny * h]);
  }
  ctx.fillStyle = o.color ?? C.ink;
  ctx.beginPath();
  out.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
  inn.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
  ctx.fill('evenodd');
}

/** Paint something only inside a shape (stripes, shade tones, highlights). */
export function inside(ctx , pts , f , mis = 1) {
  ctx.save(); trace(ctx, pts, hand.misX * mis, hand.misY * mis); ctx.clip(); f(); ctx.restore();
}

export const oval = (x , y , rx , ry , rot = 0, n = 40) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2, c = Math.cos(a) * rx, s = Math.sin(a) * ry;
  return [x + c * Math.cos(rot) - s * Math.sin(rot), y + c * Math.sin(rot) + s * Math.cos(rot)] ;
});
export const poly = (pts , step = 0.04) => resample([...pts, pts[0]], step).slice(0, -1);
export const box = (x , y , w , h , skew = 0) => poly([[x, y], [x + w, y + skew], [x + w, y + h + skew], [x, y + h]]);

/** A rubber limb: boneless, same width all the way down, ink edge both sides. */
export function hose(ctx , pts , w , fill , ink = 0.028, seed = 3) {
  const p = wobble(spline(pts, false, 0.02), seed + hand.seed * 3.1, hand.boil * 0.7);
  const go = (lw , col , dx , dy ) => {
    ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0] + dx, q[1] + dy) : ctx.moveTo(q[0] + dx, q[1] + dy));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
  };
  go(w + ink * 1.9, C.ink, 0, 0);
  go(w - ink * 0.1, fill, hand.misX * 0.35, hand.misY * 0.35);
}

/** Watercolour: many thin torn washes, a darker tide line at the edge. Leaves white of the paper where it likes. */
export function wash(ctx , pts , color , o = {}) {
  const layers = o.layers ?? 7, bleed = o.bleed ?? 0.08, r = rng((o.seed ?? 5) + 11);
  ctx.save();
  for (let k = 0; k < layers; k++) {
    const s = r() * 100, b = bleed * (0.3 + r());
    let d = 0;
    const q = pts.map((p, i) => {
      if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      return [p[0] + noise1(d * 0.9, s) * b + noise1(d * 4, s) * b * 0.25, p[1] + noise1(d * 0.9 + 77, s) * b + noise1(d * 4 + 9, s) * b * 0.25] ;
    });
    trace(ctx, q); ctx.globalAlpha = (o.alpha ?? 1) * (k === 0 ? 0.62 : 0.26); ctx.fillStyle = color; ctx.fill();
    if (k > layers - 3) { ctx.globalAlpha = (o.alpha ?? 1) * (o.edge ?? 0.3); ctx.lineWidth = 0.02 + r() * 0.03; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.stroke(); ctx.restore(); }
  }
  ctx.restore();
}

/** Dry-brush hatching for cast shade on painted scenery. */
export function hatch(ctx , x0 , y0 , x1 , y1 , n , color , w = 0.02, slant = 0.4, alpha = 0.5) {
  const r = rng(n * 7 + Math.round(x0 * 13));
  ctx.save(); ctx.globalAlpha *= alpha;
  for (let i = 0; i < n; i++) {
    const y = lerp(y0, y1, (i + r() * 0.6) / n);
    line(ctx, resample([[x0 + r() * 0.1, y], [x1 - r() * 0.2, y + slant * (x1 - x0)]], 0.08), { w: w * (0.6 + r()), color, seed: i, taper: [0.4, 0.1] });
  }
  ctx.restore();
}

/** (ax, ay) is the point, in metres from the lower left, that sits at the cel's origin. */

export const sheet = (w , h , ax , ay , ppm , n , draw , o = {}) => ({ w, h, ax, ay, ppm, n, draw, shadow: o.shadow ?? 0, boil: o.boil ?? 0.006, mis: o.mis ?? 1, seed: o.seed ?? 1 });

/** Draws all of a cel's versions, side by side. */
export function paint(a ) {
  const cw = Math.ceil(a.w * a.ppm), ch = Math.ceil(a.h * a.ppm), cv = new OffscreenCanvas(cw * a.n, ch), main = cv.getContext('2d', { willReadFrequently: true }) , tmp = new OffscreenCanvas(cw, ch), ctx = tmp.getContext('2d', { willReadFrequently: true }) ;
  for (let i = 0; i < a.n; i++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, cw, ch); ctx.setTransform(a.ppm, 0, 0, -a.ppm, a.ax * a.ppm, ch - a.ay * a.ppm);
    const r = rng(a.seed * 31 + i * 7 + 3); hand.seed = a.seed * 3 + i; hand.boil = a.boil; hand.misX = (0.010 + r() * 0.008) * a.mis; hand.misY = (-0.012 + r() * 0.008) * a.mis;
    ctx.save(); a.draw(ctx, i); ctx.restore();
    main.save(); main.beginPath(); main.rect(cw * i, 0, cw, ch); main.clip(); main.drawImage(tmp, cw * i, 0); main.restore();
  }
  return cv;
}
