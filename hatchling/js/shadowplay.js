// Shadow-plays: a lantern's light throws a moving picture on a wall, like a magic lantern with paper puppets.
//
//   const s = makeShadowplay(mesh, 'lights', ctx)      ctx = { renderer, scene, camera, quality }
//   s.play({ from }).then(...)                          from: Vector3, Object3D or function giving the lamp the picture comes from.
//                                                       With it, a dusty beam joins the lamp to the wall. Optional.
//   s.update(dt, t)                                     every frame, before the scene is rendered. Costs nothing while idle.
//   s.stop()  s.time  s.playing  s.seek(seconds)
//   REELS                                               names, durations and the moments music can lean on
//
// The mesh keeps its own material: the picture is light added over it, so it only needs to be a flat wall. Which way is up
// is worked out from the world, not from the UVs. The puppets are drawn as triangles into colour channels, one per depth
// (R far, G middle, B near); a shader then blurs each depth by its own amount, slides them against each other as the flame
// sways, puts the light in, and adds flicker, lens edge and iris.
import * as THREE from 'three';
import { G, HASH, mulberry, clamp, lerp, smooth, damp } from './glsl.js';

export const REELS = {
  lights: { duration: 20, beats: [{ t: 0, name: 'open' }, { t: 3.3, name: 'lamp_lit' }, { t: 4, name: 'feeding' }, { t: 7.3, name: 'lamp_fails_1' }, { t: 8.7, name: 'lamp_fails_2' }, { t: 11.4, name: 'lamp_fails_3' }, { t: 12.6, name: 'whales_leave' }, { t: 16, name: 'alone' }, { t: 18.6, name: 'close' }] },
  egg: { duration: 18, beats: [{ t: 0, name: 'open' }, { t: 5.9, name: 'arrive' }, { t: 7.7, name: 'egg_set_down' }, { t: 9, name: 'nuzzle' }, { t: 10.6, name: 'leaves' }, { t: 13, name: 'clouds_close' }, { t: 15.2, name: 'dark' }, { t: 16.6, name: 'close' }] },
};

// ---- timing --------------------------------------------------------------------------------------------------------
const TAU = Math.PI * 2, k01 = (t, a, b) => clamp((t - a) / (b - a)), ease = (t, a, b) => smooth(a, b, t);
const back = (t, a, b, o = 1.7) => { const x = clamp((t - a) / (b - a)) - 1; return 1 + (o + 1) * x * x * x + o * x * x; };                 // overshoots, then settles
// smooth interpolation through [t, v] keys that never overshoots; equal neighbours make a true hold
function track(keys) {
  const T = keys.map((k) => k[0]), Y = keys.map((k) => k[1]), n = T.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (T[i + 1] - T[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
  return (t) => { if (t <= T[0]) return Y[0]; if (t >= T[n - 1]) return Y[n - 1]; let i = 0; while (t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = (t - T[i]) / h, a = u * u, b = a * u; return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + u) * h * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h * m[i + 1]; };
}
// a path a whale's nose follows, given as [t, x, y]; the body trails along the same curve
function path(keys) {
  const P = []; for (const k of keys) { const l = P[P.length - 1]; if (!l || Math.hypot(k[1] - l[0], k[2] - l[1]) > 1e-4) P.push([k[1], k[2]]); }
  const at = (i) => P[clamp(i, 0, P.length - 1)], pts = [], arcAt = [0]; let L = 0;
  for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [i ? at(i - 1) : [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], at(i), at(i + 1), i + 2 < P.length ? at(i + 2) : [2 * at(i + 1)[0] - at(i)[0], 2 * at(i + 1)[1] - at(i)[1]]]; for (let j = pts.length ? 1 : 0; j <= 40; j++) { const u = j / 40, q = [0, 1].map((e) => .5 * (2 * b[e] + (c[e] - a[e]) * u + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * u * u + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * u * u * u)), l = pts[pts.length - 1]; if (l) L += Math.hypot(q[0] - l[0], q[1] - l[1]); pts.push([q[0], q[1], L]); } arcAt.push(L); }
  let j = -1, last = null; const prog = track(keys.map((k) => { if (!last || Math.hypot(k[1] - last[0], k[2] - last[1]) > 1e-4) j++; last = [k[1], k[2]]; return [k[0], arcAt[j]]; }));
  const point = (a) => { const n = pts.length; if (a <= 0) { const d = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]) || 1; return [pts[0][0] + (pts[3][0] - pts[0][0]) / d * a, pts[0][1] + (pts[3][1] - pts[0][1]) / d * a]; } let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = lo + hi >> 1; pts[m][2] > a ? hi = m : lo = m; } const p = pts[lo], q = pts[hi], u = clamp((a - p[2]) / Math.max(1e-6, q[2] - p[2])); return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)]; };
  return { arc: prog, point };
}

// ---- drawing -------------------------------------------------------------------------------------------------------
const FAR = 0, MID = 1, NEAR = 2, MAXL = 34;
const prof = (keys) => { const f = track(keys.map((k) => [k[0], k[1]])); return (s) => f(s); };
const SHAPE = {
  grown: { top: prof([[0, 0], [.012, .040], [.05, .078], [.13, .104], [.27, .110], [.48, .092], [.70, .056], [.88, .025], [1, .013]]), bot: prof([[0, 0], [.012, .034], [.05, .056], [.13, .082], [.28, .118], [.42, .124], [.60, .092], [.80, .044], [.93, .020], [1, .012]]), eye: [.150, -.012, .013], fl: .30, crest: .24, tail: .20 },
  calf: { top: prof([[0, 0], [.012, .070], [.05, .128], [.14, .172], [.28, .170], [.48, .125], [.70, .070], [.88, .030], [1, .016]]), bot: prof([[0, 0], [.012, .060], [.05, .098], [.14, .150], [.30, .195], [.44, .175], [.62, .105], [.80, .050], [.93, .024], [1, .015]]), eye: [.215, -.020, .034], fl: .27, crest: .15, tail: .22 },
};
// A small drawing surface with the canvas 2D calls the puppets use, writing triangles into one buffer. The whole picture
// is one draw call: every vertex carries (channel mask * coverage, value) and a single blend does both jobs, painting a
// channel to a value (ink) and scaling it down (cut). Canvas 2D itself needs 20 ms a frame for the same picture.
const VMAX = 60000;
class Brush {
  constructor() { this.pos = new Float32Array(VMAX * 2); this.col = new Uint8Array(VMAX * 4); this.idx = new Uint32Array(VMAX * 4); this.m = [1, 0, 0, 1, 0, 0]; this.stack = []; this.reset(); this.lineWidth = 1; this.c = [255, 0, 0, 255]; }
  reset() { this.n = this.k = 0; this.sub = []; this.cur = null; this.stack.length = 0; }
  setTransform(...m) { this.m = m; } save() { this.stack.push(this.m); } restore() { this.m = this.stack.pop(); }
  mul(a, b, c, d, e, f) { const m = this.m; this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; }
  translate(x, y) { this.mul(1, 0, 0, 1, x, y); } scale(x, y) { this.mul(x, 0, 0, y, 0, 0); } rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.mul(c, s, -s, c, 0, 0); }
  beginPath() { this.sub = []; this.cur = null; }
  put(x, y) { const m = this.m; this.cur.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]); this.lx = x; this.ly = y; }
  moveTo(x, y) { this.cur = []; this.cur.closed = false; this.sub.push(this.cur); this.put(x, y); } lineTo(x, y) { if (!this.cur) this.moveTo(x, y); else this.put(x, y); } closePath() { if (this.cur) this.cur.closed = true; }
  rect(x, y, w, h) { this.moveTo(x, y); this.put(x + w, y); this.put(x + w, y + h); this.put(x, y + h); this.cur.closed = this.cur.convex = true; this.cur = null; }
  arc(x, y, r, a, b, ccw) { this.ellipse(x, y, r, r, 0, a, b, ccw); }
  ellipse(x, y, rx, ry, rot, a, b, ccw) { let d = b - a; if (ccw && d > 0) d -= TAU; if (!ccw && d < 0) d += TAU; const full = Math.abs(d) > TAU - 1e-4, px = Math.max(rx, ry) * Math.abs(this.m[0] || 1), n = Math.max(4, Math.ceil(clamp(4 + Math.sqrt(px) * 3.2, 8, 64) * Math.abs(d) / TAU)); const fresh = !this.cur; for (let i = 0; i <= n - (full ? 1 : 0); i++) { const t = a + d * i / n; this.lineTo(x + Math.cos(t) * rx, y + Math.sin(t) * ry); } if (fresh) { this.cur.convex = true; if (full) { this.cur.closed = true; this.cur = null; } } }
  bezierCurveTo(ax, ay, bx, by, x, y) { const X = this.lx, Y = this.ly; for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t; this.put(p * X + q * ax + r * bx + s * x, p * Y + q * ay + r * by + s * y); } }
  vert(x, y, c = this.c) { const n = this.n; if (n >= VMAX) return 0; this.pos[n * 2] = x; this.pos[n * 2 + 1] = y; this.col.set(c, n * 4); return this.n++; }
  tri(a, b, c) { if (this.k + 3 > this.idx.length) return; const I = this.idx; I[this.k++] = a; I[this.k++] = b; I[this.k++] = c; }
  fill() { for (const s of this.sub) { const n = s.length / 2; if (n < 3) continue; const o = this.n; if (s.convex || n === 3) { for (let i = 0; i < n; i++) this.vert(s[i * 2], s[i * 2 + 1]); for (let i = 1; i < n - 1; i++) this.tri(o, o + i, o + i + 1); } else { const P = []; for (let i = 0; i < n; i++) { P.push(new THREE.Vector2(s[i * 2], s[i * 2 + 1])); this.vert(s[i * 2], s[i * 2 + 1]); } for (const f of THREE.ShapeUtils.triangulateShape(P, [])) this.tri(o + f[0], o + f[1], o + f[2]); } } }
  stroke() { const m = this.m, w = this.lineWidth * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) / 2; for (const s of this.sub) { const q = []; for (let i = 0; i < s.length; i += 2) if (!q.length || Math.hypot(s[i] - q[q.length - 1][0], s[i + 1] - q[q.length - 1][1]) > .05) q.push([s[i], s[i + 1]]); if (s.closed && q.length > 2 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < .05) q.pop(); const n = q.length, C = s.closed && n > 2; if (n < 2) continue; const o = this.n;
      for (let i = 0; i < n; i++) { const a = q[C ? (i + n - 1) % n : Math.max(0, i - 1)], b = q[C ? (i + 1) % n : Math.min(n - 1, i + 1)], p = q[i]; let ax = p[0] - a[0], ay = p[1] - a[1], bx = b[0] - p[0], by = b[1] - p[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la) { ax /= la; ay /= la; } else { ax = bx / lb; ay = by / lb; } if (lb) { bx /= lb; by /= lb; } else { bx = ax; by = ay; } let nx = -(ay + by), ny = ax + bx; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const k = w * Math.min(1.8, 1 / Math.max(.3, nx * -ay + ny * ax)); this.vert(p[0] + nx * k, p[1] + ny * k); this.vert(p[0] - nx * k, p[1] - ny * k); if (i || C) { const e = o + i * 2, d = i ? e - 2 : o + (n - 1) * 2; this.tri(d, d + 1, e); this.tri(e, d + 1, e + 1); } }
      if (!C && w > 1.2 && this.c[3]) for (const p of [q[0], q[n - 1]]) { const e = this.n; for (let i = 0; i < 12; i++) this.vert(p[0] + Math.cos(i / 12 * TAU) * w, p[1] + Math.sin(i / 12 * TAU) * w); for (let i = 1; i < 11; i++) this.tri(e, e + i, e + i + 1); } } }
  strip(A, B) { const m = this.m, o = this.n; for (let i = 0; i < A.length; i++) { for (const q of [A[i], B[i]]) this.vert(m[0] * q[0] + m[2] * q[1] + m[4], m[1] * q[0] + m[3] * q[1] + m[5]); if (i) { const e = o + i * 2; this.tri(e - 2, e - 1, e); this.tri(e, e - 1, e + 1); } } }
}
class Pen {
  constructor(w, h) { this.g = new Brush(); this.w = w; this.h = h; this.L = []; this.cam = [8, 4.5, 1]; }
  begin(cx, cy, zoom) { this.g.reset(); this.cam = [cx, cy, zoom]; this.L.length = 0; }
  layer(ch, par = 1) { this.ch = ch; const [cx, cy, z] = this.cam, s = this.h / 9 * (1 + (z - 1) * par), x = 8 + (cx - 8) * par, y = 4.5 + (cy - 4.5) * par; this.S = s; this.T = [s, 0, 0, -s, this.w / 2 - x * s, this.h / 2 + y * s]; this.g.setTransform(...this.T); this.ink(1); }
  tone(a, v) { const c = [0, 0, 0, Math.round(255 * clamp(v))]; c[this.ch] = Math.round(255 * clamp(a)); return c; }
  ink(d) { this.g.c = this.tone(1, d); return this; }        // paint this depth to darkness d
  cut(a) { this.g.c = this.tone(a, 0); return this; }         // let light a through what is there
  cutGlow(x, y, r, a) { const g = this.g, m = g.m, N = 28, X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5], R = r * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), o = g.vert(X, Y, this.tone(a, 0)); [[.35, .72], [.7, .25], [1, 0]].forEach(([f, k], j) => { const c = this.tone(a * k, 0); for (let i = 0; i < N; i++) { const t = i / N * TAU; g.vert(X + Math.cos(t) * R * f, Y + Math.sin(t) * R * f, c); const e = o + 1 + j * N, i2 = (i + 1) % N; if (!j) g.tri(o, e + i, e + i2); else { g.tri(e - N + i, e + i, e + i2); g.tri(e - N + i, e + i2, e - N + i2); } } }); }
  poly(p, close = true) { const g = this.g; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); if (close) g.closePath(); return this; }
  strip(A, B) { this.g.strip(A, B); return this; }
  fill() { this.g.fill(); return this; }
  line(w) { this.g.lineWidth = w; this.g.stroke(); return this; }
  dot(x, y, r, ry = r) { this.g.beginPath(); this.g.ellipse(x, y, r, ry, 0, 0, TAU); return this; }
  rect(x, y, w, h) { this.g.beginPath(); this.g.rect(x, y, w, h); return this; }
  // light: tint 0 amber lamp, 1 pale whale-light
  light(x, y, r, k, tint = 0) { if (k < .004 || this.L.length >= MAXL) return; const T = this.T; this.L.push([(x * T[0] + T[4]) / this.w, 1 - (y * T[3] + T[5]) / this.h, r * this.S / this.h, k, tint]); }
  at(x, y, rot, sc, f) { const g = this.g; g.save(); g.translate(x, y); g.rotate(rot); g.scale(sc, sc); f(g); g.restore(); }
}
// a fin or a leaf: bends along its length, pointed at the tip
function leaf(p, x, y, a, len, w, bend, d = 1, vein = 0) {
  const A = [], B = [], N = 14; let px = x, py = y, an = a; const mid = []; for (let i = 0; i <= N; i++) { const u = i / N, ww = w * Math.pow(Math.sin(Math.PI * Math.pow(u, .62)), .8) * (1 - .25 * u) + (i ? 0 : w * .34); mid.push([px, py]); A.push([px - Math.sin(an) * ww * .42, py + Math.cos(an) * ww * .42]); B.push([px + Math.sin(an) * ww * .58, py - Math.cos(an) * ww * .58]); an += bend / N; px += Math.cos(an) * len / N; py += Math.sin(an) * len / N; }
  p.ink(d).strip(A, B); if (vein) p.cut(vein).poly(mid.slice(1, N - 1), false).line(w * .075);
  return mid;
}
// The glass whale. o: L length, side (1 back is to the left of travel), fill 0..1 light inside, amp swim strength, kind, look (head bend), flap, open (mouth)
function whale(p, trk, t, o) {
  const S = SHAPE[o.kind || 'grown'], L = o.L, sd = o.side || 1, M = 34, a0 = trk.arc(t), v = (trk.arc(t + .05) - trk.arc(t - .05)) / .1 / L, ph = t * (o.rate || 2.3) + (o.ph || 0) + a0 / L * 2.2, amp = (o.amp ?? 1) * (.028 + .030 * clamp(v * 1.6)), bob = Math.sin(t * 1.25 + (o.ph || 0)) * .018 * L * (1 - clamp(v * 2)), den = o.d ?? .86;
  const C = []; for (let i = 0; i <= M; i++) { const s = i / M, q = trk.point(a0 - s * L * .98); C.push([q[0], q[1] + bob]); }
  const norms = () => C.map((c, i) => { const a = C[Math.max(0, i - 1)], b = C[Math.min(M, i + 1)], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [-dy / l * sd, dx / l * sd, dx / l, dy / l]; }); let N = norms();
  const look = (o.look || 0) * L; C.forEach((c, i) => { const s = i / M, w = (Math.pow(s, 1.6) * Math.sin(ph - s * 3.4) * 1.9 - (1 - s) * .20 * Math.sin(ph + .4)) * amp * L + look * Math.pow(Math.max(0, 1 - s / .42), 2); c[0] += N[i][0] * w; c[1] += N[i][1] * w; }); N = norms();
  const up = (s, h) => { const f = clamp(s) * M, i = Math.min(M - 1, f | 0), u = f - i, n = N[i], m = N[i + 1]; return [lerp(C[i][0], C[i + 1][0], u) + lerp(n[0], m[0], u) * h * L, lerp(C[i][1], C[i + 1][1], u) + lerp(n[1], m[1], u) * h * L]; }, ang = (s) => { const n = N[Math.round(clamp(s) * M)]; return Math.atan2(n[3], n[2]); };
  const flap = Math.sin(ph * .5) * (.5 + .5 * clamp(v * 2)) + (o.flap || 0);
  // far fins first, a little paler
  { const q = up(.36, -.05); leaf(p, q[0], q[1], ang(.36) + Math.PI + sd * (.95 + .35 * flap), L * S.fl * .82, L * .080, -sd * .5, den * .62); }
  { const q = up(.23, S.top(.23) * .9); leaf(p, q[0], q[1], ang(.23) + Math.PI - sd * (.62 + .12 * flap), L * S.crest * .8, L * .042, sd * .6, den * .62, .5); }
  // tail: two lobes hinged on the stock, folding with the beat
  { const q = up(1, 0), a = ang(1) + Math.PI, b = Math.cos(ph - 3.9) * .35; leaf(p, q[0], q[1], a - sd * (.62 + b), L * S.tail, L * .078, sd * .55, den, .45); leaf(p, q[0], q[1], a + sd * (.52 - b), L * S.tail * .86, L * .070, -sd * .6, den * .85, .45); }
  // dorsal ruffle
  { const A = [], B = []; for (let i = 0; i <= 40; i++) { const s = .40 + .48 * i / 40, h = S.top(s), r = .036 * Math.sin(Math.PI * Math.pow(i / 40, .7)) * (.72 + .28 * Math.abs(Math.sin(i * .62 + ph * .3))); A.push(up(s, h + r)); B.push(up(s, h - .012)); } p.ink(den * .72).strip(A, B); }
  // body
  const top = [], bot = []; const E = [0, .004, .012, .025, .045, .07, .1]; for (let i = 0; i < 46; i++) { const s = i < E.length ? E[i] : .1 + (i - E.length + 1) / (46 - E.length) * .9; top.push(up(s, S.top(s))); bot.push(up(s, -S.bot(s))); }
  p.ink(den).strip(top, bot); p.ink(1).poly([...top, ...bot.reverse()]).line(L * .010);
  // light inside the glass: a long bright heart, spots down the flank, a soft belly
  const f = clamp(o.fill || 0); { const q = up(.46, -.012), r = up(.30, -.02), z = up(.64, .0); p.cutGlow(q[0], q[1], L * .20, .30 + .70 * f); p.cutGlow(r[0], r[1], L * .13, .22 + .62 * f); p.cutGlow(z[0], z[1], L * .12, .15 + .6 * f); if (f > .02) { const gl = o.glow ?? 1; p.light(q[0], q[1], L * .24, .46 * f * gl, 1); p.light(r[0], r[1], L * .13, .32 * f * gl, 1); } }
  p.cut(.55 + .4 * f); for (let i = 0; i < 13; i++) { const s = .28 + .60 * i / 12, q = up(s, S.top(s) * (.52 + .18 * Math.sin(i * 2.3))); p.dot(q[0], q[1], L * (.0062 - .0030 * i / 12) * (1 + .3 * Math.sin(i * 4.1))).fill(); }
  // smile and eye
  const [es, eh, er] = S.eye, op = o.open || 0; { const m = []; for (let i = 0; i <= 10; i++) { const s = .006 + (es - .03) * i / 10; m.push(up(s, -.030 - .010 * Math.sin(i / 10 * 3.1) - (o.kind === 'calf' ? .022 : 0) + .018 * (i / 10) * (i / 10) - op * .012 * (1 - i / 10))); } p.cut(.8).poly(m, false).line(L * (.0055 + .020 * op)); }
  { const q = up(es, eh), bl = o.blink ? .12 : 1; p.at(q[0], q[1], ang(es), 1, () => { p.cut(.92).dot(0, 0, L * er * 1.5, L * er * 1.5 * bl).fill(); p.ink(1).dot(L * er * .12, 0, L * er * .98, L * er * .98 * bl).fill(); if (bl > .5) p.cut(.95).dot(L * er * .42, L * er * .38, L * er * .30).fill(); }); }
  // near fins
  { const q = up(.23, S.top(.23) * .92); leaf(p, q[0], q[1], ang(.23) + Math.PI - sd * (.80 + .14 * flap), L * S.crest, L * .050, sd * .75, den, .5); }
  { const q = up(.33, -.062); leaf(p, q[0], q[1], ang(.33) + Math.PI + sd * (.72 + .5 * flap), L * S.fl, L * .098, -sd * .55, Math.min(1, den + .1), .45); }
  return { mouth: up(.004, -.022), chin: up(.10, -S.bot(.10)), up, ang };
}
// The keeper: a walking lantern. Origin between the feet, h its height. o: lamp 0..1, armL armR (0 hangs, 1 straight up), tilt of the cap, lean, step, sit, squash
function keeper(p, x, y, h, o = {}) {
  const st = o.step || 0, sit = o.sit || 0, dn = o.d ?? 1, lamp = o.lamp ?? 1; p.at(x, y, -(o.lean || 0), h, (g) => {
    g.scale(1 + .10 * (o.squash || 0), 1 - .13 * (o.squash || 0)); const d = -.085 * sit;
    for (const s of [-1, 1]) { const lift = Math.max(0, Math.sin(st + (s > 0 ? Math.PI : 0))) * .055, fx = s * (.105 + .04 * sit) + Math.cos(st + (s > 0 ? Math.PI : 0)) * .035 * (st ? 1 : 0); p.ink(dn).rect(fx - .038, .05 + lift, .076, .14 + d - lift * .6).fill(); g.beginPath(); g.ellipse(fx + .012, .042 + lift, .082, .052, 0, 0, Math.PI); g.lineTo(fx - .07, lift); g.lineTo(fx + .094, lift); g.closePath(); g.fill(); }
    g.translate(0, d + (st ? Math.abs(Math.sin(st)) * .012 : 0)); p.ink(dn).dot(0, .275, .262, .112).fill(); p.rect(-.17, .36, .34, .055).fill();
    const Gx = .235, Gy = .20, gy = .60; p.ink(.16 + .52 * (1 - lamp)).dot(0, gy, Gx, Gy).fill(); p.ink(dn).dot(0, gy, Gx, Gy).line(.018); for (const a of [.45, 1]) { g.beginPath(); g.ellipse(0, gy, Gx * (a === 1 ? 1.06 : a), Gy * 1.02, 0, 0, TAU); p.line(.013); } p.rect(-.262, .478, .524, .017).fill(); p.rect(-.235, .69, .47, .010).fill();
    p.ink(dn).dot(0, gy - .03, .035, .062).fill(); p.cut(.95 * clamp(lamp * 1.4)).dot(0, gy + .005, .052, .078).fill();
    // cap
    g.save(); g.translate(0, .775); g.rotate(o.tilt || 0); p.ink(dn).poly([[-.185, 0], [.185, 0], [.175, .025], [.105, .065], [.095, .095], [-.095, .095], [-.105, .065], [-.175, .025]]).fill(); p.rect(-.075, .09, .15, .03).fill(); g.beginPath(); g.ellipse(0, .118, .10, .048, 0, 0, Math.PI); p.fill(); p.dot(0, .172, .022).fill(); g.beginPath(); g.ellipse(0, .075, .142, .165, 0, 0, Math.PI); p.line(.014); g.beginPath(); g.ellipse(0, .075, .142, .165, 0, 1.15, 2.0); p.line(.030); p.cut(.8); for (let i = -2; i < 3; i++) p.dot(i * .026, .104, .0075, .006).fill(); g.restore();
    // paddle arms
    for (const s of [-1, 1]) { const a = s < 0 ? o.armL || 0 : o.armR || 0, an = -Math.PI / 2 + s * (.12 + a * 2.75), X = s * .275, Y = .487; p.ink(dn).dot(X, Y, .030).fill(); g.save(); g.translate(X, Y); g.rotate(an); g.beginPath(); g.moveTo(0, .016); g.bezierCurveTo(.10, s * .055 + .03, .22, s * .05 + .075, .325, s * .015 + .02); g.bezierCurveTo(.345, s * .005, .335, -.03, .30, -.045); g.bezierCurveTo(.2, -.06 + s * .03, .1, -.02 + s * .03, 0, -.016); g.closePath(); g.fill(); g.restore(); }
  });
  const lx = x + Math.sin(o.lean || 0) * h * .6, ly = y + (.6 - .085 * sit) * h; p.light(lx, ly, h * .20, 1.25 * lamp); p.light(lx, ly, h * .62, .20 * lamp); return [lx, ly];
}
// A street lamp big enough for a whale to drink from. Returns where its light is.
function lamppost(p, x, y, h, s, lit, d = 1) {
  const g = p.g; p.ink(d).poly([[x - .085 * s, y], [x + .085 * s, y], [x + .045 * s, y + h], [x - .045 * s, y + h]]).fill(); p.poly([[x - .34 * s, y], [x + .34 * s, y], [x + .24 * s, y + .16 * s], [x + .10 * s, y + .30 * s], [x - .10 * s, y + .30 * s], [x - .24 * s, y + .16 * s]]).fill();
  for (let q = .55; q < h - .15; q += .27) p.rect(x - .15 * s, y + q, .30 * s, .035).fill(); for (const e of [-1, 1]) { g.beginPath(); g.arc(x + e * .20 * s, y + h - .16 * s, .15 * s, e > 0 ? Math.PI : 0, e > 0 ? Math.PI * 1.9 : -Math.PI * .9, e < 0); p.line(.035 * s); }
  p.at(x, y + h, 0, s, () => {
    p.ink(d).poly([[-.30, 0], [.30, 0], [.22, .10], [-.22, .10]]).fill(); p.ink(.12 + .55 * (1 - clamp(lit))).dot(0, .48, .40, .40).fill(); p.ink(d).dot(0, .48, .40, .40).line(.034); g.beginPath(); g.ellipse(0, .48, .18, .40, 0, 0, TAU); p.line(.022); p.rect(-.42, .36, .84, .022).fill(); p.rect(-.38, .62, .76, .018).fill();
    p.poly([[-.42, .82], [.42, .82], [.26, .95], [.16, 1.08], [-.16, 1.08], [-.26, .95]]).fill(); g.beginPath(); g.ellipse(0, 1.10, .20, .12, 0, 0, Math.PI); p.fill(); p.dot(0, 1.24, .045).fill(); p.cut(.95 * clamp(lit * 1.5)).dot(0, .47, .085, .15).fill();
  });
  const c = [x, y + h + .48 * s]; p.light(c[0], c[1], .34 * s, 1.7 * lit); p.light(c[0], c[1], 1.25 * s, .42 * lit); return c;
}
// paper cloud: a flat-bottomed heap of round scallops with cut curls
function cloud(p, x, y, w, h, seed, d) {
  const r = mulberry(seed), g = p.g, n = Math.max(4, Math.round(w / h * 2.2)), c = []; for (let i = 0; i <= n; i++) { const u = i / n, e = Math.sin(Math.PI * clamp(.10 + .80 * u)); c.push([x - w / 2 + w * u, y + h * .20 * e * (.4 + r() * .9), h * (.24 + .34 * e * (.7 + .5 * r()))]); }
  p.ink(d); g.beginPath(); for (const q of c) { g.moveTo(q[0] + q[2], q[1]); g.arc(q[0], q[1], q[2], 0, TAU); } g.fill('nonzero'); p.poly([[x - w / 2, y - h * .22], [x + w / 2, y - h * .22], [x + w / 2 - h * .1, y + h * .1], [x - w / 2 + h * .1, y + h * .1]]).fill();
  p.cut(.42); for (let i = 1; i < c.length; i += 2) { const q = c[i], b = q[2] * .62; g.beginPath(); for (let k = 0; k <= 22; k++) { const a = .4 + k / 22 * 4.6, rr = b * (1 - k / 22 * .72); g[k ? 'lineTo' : 'moveTo'](q[0] + Math.cos(a) * rr, q[1] + Math.sin(a) * rr); } p.line(h * .028); }
}
// Far city, the keepers' own: domes with lanterns on top, tall rings a whale can swim through, lamp terraces, lantern
// towers, arcades of round openings. No roofs, doors or windows of a human kind. Its lamps go out with `lit`.
const CITY = (() => { const r = mulberry(47), o = [], order = [0, 2, 1, 3, 0, 4, 2, 3, 1, 0, 2, 4, 3]; for (let x = -4, i = 0; x < 20; i++) { const k = order[i % order.length], w = [1.9, 2.3, 2.1, .8, 2.9][k] * (.85 + r() * .35), h = [1.0, 1.9, 1.5, 2.5, .85][k] * (.8 + r() * .5) + .7 * Math.exp(-Math.pow((x - 9) / 5, 2)); o.push({ x, w, h, k, s: [r(), r(), r(), r(), r(), r(), r(), r()] }); x += w * (.93 + r() * .14); } return o; })();
function city(p, base, d, lit) {
  const g = p.g, on = (q) => (lit > .01 ? clamp((lit - q) * 14 + .5) : 0), glim = (x, y, r, q) => { const k = on(q); if (k > 0) p.cut(k).dot(x, y, r, r * 1.15).fill(); p.ink(d); };
  const lantern = (x, y, s, q) => { p.ink(d).rect(x - .022 * s, y, .044 * s, .20 * s).fill(); p.dot(x, y + .31 * s, .12 * s, .125 * s).fill(); p.poly([[x - .15 * s, y + .39 * s], [x + .15 * s, y + .39 * s], [x + .05 * s, y + .52 * s], [x - .05 * s, y + .52 * s]]).fill(); glim(x, y + .30 * s, .075 * s, q); };
  for (const b of CITY) { const { x: X, w: W, h: H, k, s: q } = b, C = X + W / 2, T = base + H; p.ink(d);
    if (k === 0) { p.rect(X + W * .06, -1, W * .88, T + 1).fill(); p.rect(X, T - .07, W, .12).fill(); g.beginPath(); g.ellipse(C, T, W * .44, W * .46, 0, 0, Math.PI); g.fill(); lantern(C, T + W * .45, 1.15, q[0]); p.cut(.8).dot(C, T - H * .02 + W * .10, W * .20).fill(); for (let i = -2; i < 3; i++) glim(C + i * W * .16, base + H * .28, .05, q[i + 3]); }
    else if (k === 1) { const R = W * .50, y = T + R * .35; p.ink(d).poly([[C - R * 1.12, -1], [C + R * 1.12, -1], [C + R * 1.0, base + H * .35], [C + R * 1.08, y], [C - R * 1.08, y], [C - R * 1.0, base + H * .35]]).fill(); p.dot(C, y, R * 1.12).fill(); p.cut(1).dot(C, y, R * .80).fill(); p.ink(d); for (const e of [-1, 1]) lantern(C + e * R * .78, y + R * .78, .8, q[e + 3]); p.rect(C - R * .22, y + R * 1.08, R * .44, .10).fill(); }
    else if (k === 2) { const n = 4; for (let i = 0; i < n; i++) { const w = W * (1 - i * .215), y = base + H * (i + 1) / n; p.ink(d).rect(C - w / 2, -1, w, y + 1).fill(); p.rect(C - w / 2 - .05, y - .06, w + .1, .07).fill(); for (const e of [-1, 1]) lantern(C + e * (w / 2 - .10), y, .78, q[(i * 2 + (e > 0 ? 1 : 0)) % 8]); } lantern(C, T, 1.25, q[7]); p.cut(.8).dot(C, base + H * .42, Math.min(W * .15, H * .16)).fill(); }
    else if (k === 3) { p.poly([[X - W * .05, -1], [X + W * 1.05, -1], [X + W * .74, T], [X + W * .26, T]]).fill(); p.rect(X + W * .08, T - .03, W * .84, .09).fill(); p.dot(C, T + W * .36, W * .30, W * .32).fill(); p.poly([[C - W * .40, T + W * .60], [C + W * .40, T + W * .60], [C + W * .12, T + W * .92], [C - W * .12, T + W * .92]]).fill(); p.dot(C, T + W * 1.02, W * .07).fill(); const e = on(q[2]); if (e > 0) p.cut(e * .9).dot(C, T + W * .36, W * .21, W * .23).fill(); p.cut(.75).dot(C, base + H * .55, W * .13).fill(); }
    else { p.rect(X, -1, W, T + 1).fill(); p.rect(X - .06, T - .05, W + .12, .10).fill(); p.cut(.8); for (let i = 0; i < 3; i++) p.dot(X + W * (.19 + .31 * i), base + H * .52, W * .115).fill(); for (let i = 0; i < 4; i++) lantern(X + W * (.04 + .307 * i), T, .78, q[i]); }
  }
}
// specks of light drawn from a lamp to a mouth
function sip(p, a, b, k, t, n = 6) { if (k < .02) return; for (let i = 0; i < n; i++) { const u = (t * .85 + i / n) % 1, e = u * u * (3 - 2 * u), w = Math.sin(u * Math.PI); p.light(lerp(a[0], b[0], e) + Math.sin(t * 5 + i * 2.1) * .06 * w, lerp(a[1], b[1], e) + .28 * w + Math.sin(t * 4 + i * 1.3) * .05 * w, .085, 1.3 * k * Math.sqrt(w), 0); } }
const sputter = (t, a, b) => { if (t < a) return 1; if (t > b) return 0; const u = (t - a) / (b - a), n = Math.sin(t * 31) * Math.sin(t * 47 + 1) + Math.sin(t * 13 + 2) * .5; return clamp((1 - u * .75) * (n > lerp(-1.2, .55, u) ? 1 : .18)); };

// ---- the reels -----------------------------------------------------------------------------------------------------
// Each returns the frame's mood: { sky brightness, warm 0..1, stars, iris [x, y, r] in picture units }
const reels = {
  lights() {
    const L1 = { x: 4.0, h: 2.65, s: 1.3 }, L2 = { x: 8.7, h: 3.75, s: 1.6 }, L3 = { x: 12.3, h: 2.5, s: 1.3 }, base = 1.15;
    const mum = path([[-1, -2.6, 8.0], [1.4, 3.2, 7.2], [3.5, 7.0, 5.80], [10.9, 7.0, 5.80], [12.2, 9.4, 6.4], [13.6, 11.2, 8.6], [15.4, 12.2, 14.5]]);
    const calf = path([[-1, -4.4, 5.0], [2, -.2, 5.0], [4.0, 2.95, 4.48], [8.9, 2.95, 4.48], [10.0, 4.4, 4.5], [11.2, 5.75, 3.6], [12.2, 6.18, 3.02], [13.6, 6.18, 3.02], [14.4, 6.95, 3.7], [15.4, 7.2, 6.4], [16.6, 6.8, 12.5]]);
    const dad = path([[0, 14.6, 14], [2.8, 15.0, 8.2], [4.2, 14.5, 5.5], [5.0, 13.34, 4.44], [7.6, 13.34, 4.44], [9.2, 11.3, 5.0], [10.8, 10.4, 7.7], [12.4, 10.3, 12.5]]);
    const f1 = path([[-2, 3, 7.9], [16, 15.5, 8.7]]), f2 = path([[-2, 11, 6.6], [14, 4.6, 7.9], [18, 2, 9.6]]), zoom = track([[0, 1.06], [6, 1], [12.6, 1.04], [16.6, 1.75], [20, 1.95]]), cx = track([[0, 7.7], [6, 8.1], [12.6, 8.1], [16.6, 7.75], [20, 7.6]]), cy = track([[0, 4.6], [6, 4.5], [12.6, 4.5], [16.6, 3.2], [20, 2.95]]);
    const climb = track([[.2, .0], [.8, .55], [1.3, 1.0], [1.8, 1.55], [2.4, 1.72], [4.2, 1.72], [5.0, 0]]), kx = track([[5.2, 11.7], [9.3, 7.35], [20, 7.35]]);
    return (p, t) => {
      p.begin(cx(t), cy(t), zoom(t)); const pop = back(t, 3.25, 3.75, 3), l1 = sputter(t, 7.5, 8.7), l2 = t < 10.6 ? sputter(t, 9.2, 13) * (t > 9.2 ? .9 : 1) : sputter(t, 10.4, 11.4), l3 = t < 3.25 ? 0 : pop * sputter(t, 6.2, 7.3), town = 1 - k01(t, 6, 11.4), all = (l1 + l2 * 1.4 + l3) / 3.4, dusk = track([[0, 1], [6.5, 1], [11.6, .50], [15, .40], [20, .30]])(t);
      p.layer(FAR, .28); whale(p, f1, t, { L: 2.4, d: .9, fill: .1, amp: 1.2 }); whale(p, f2, t, { L: 1.7, side: -1, d: .8, ph: 2, fill: .08, amp: 1.2 }); p.layer(FAR, .45); p.g.save(); p.g.translate(8.3, 1.5); p.g.scale(1.32, 1.32); p.g.translate(-8, -1.55); city(p, 1.55, .74, town); p.g.restore();
      // clouds slide in above once the whales go
      const cl = ease(t, 12.6, 16.6); p.layer(FAR, .35); const dn = 1.5 * ease(t, 12.8, 18); p.rect(-6, 8.15 - dn + 3 * (1 - cl), 28, 5).fill(); cloud(p, 8, 8.0 - dn + 3 * (1 - cl), 10, 1.9, 8, .9); cloud(p, 2.0 - 9 * (1 - cl), 7.35 - dn, 8.6, 1.9, 3, .80); cloud(p, 14.0 + 9 * (1 - cl), 7.5 - dn, 9, 2.0, 5, .80);
      p.layer(MID); p.ink(1).rect(-6, -3, 28, 3 + base).fill(); for (let i = -3; i < 13; i++) { p.cut(.55).dot(i * 1.7 + .5, base - .62, .34, .34).fill(); p.rect(i * 1.7 + .16, base - 1.6, .68, .98).fill(); } p.ink(1).rect(-6, base - .06, 28, .12).fill();
      const a = lamppost(p, L1.x, base, L1.h, L1.s, l1), b = lamppost(p, L2.x, base, L2.h, L2.s, l2), c = lamppost(p, L3.x, base, L3.h, L3.s, l3);
      const soft = 1 - .62 * ease(t, 7.2, 10.5), e1 = ease(t, 3.8, 4.5) * (1 - ease(t, 9.4, 10.3)) * l2, e2 = ease(t, 4.3, 4.9) * l1, e3 = ease(t, 5.2, 5.7) * l3;
      const W3 = whale(p, dad, t, { L: 3.5, glow: soft, side: -1, ph: 1.1, fill: .10 + .55 * ease(t, 5.3, 7.2) * (1 - .8 * ease(t, 9, 12)), look: -.02 * e3, open: e3 }), W1 = whale(p, mum, t, { L: 5.6, glow: soft, fill: .10 + .70 * ease(t, 4, 7.5) * (1 - .55 * ease(t, 11, 14)), look: .015 * e1 - .05 * ease(t, 9.4, 10.2) * (1 - ease(t, 11.2, 12.2)), open: e1, blink: t > 10.1 && t < 10.25 }), W2 = whale(p, calf, t, { L: 2.1, glow: soft, kind: 'calf', rate: 3.6, ph: .7, amp: 1.25, fill: .15 + .65 * ease(t, 4.6, 7) * (1 - .5 * ease(t, 12, 15)), look: .03 * e2 + (t > 12 && t < 14 ? .03 * Math.sin((t - 12) * 5) : 0), open: e2, blink: t > 12.9 && t < 13.05 });
      sip(p, b, W1.mouth, e1, t); sip(p, a, W2.mouth, e2, t + .4, 4); sip(p, c, W3.mouth, e3, t + .8, 5);
      // the keeper: climbs and lights a lamp, slides down, runs to the last one, is left there
      const up = t < 5.2, clm = up ? climb(t) : 0, wlk = t > 5.2 && t < 9.3 ? 1 : 0, reach = ease(t, 2.5, 3.0) * (1 - ease(t, 3.9, 4.3)), hop = t > 9.5 && t < 11.3 ? Math.abs(Math.sin((t - 9.5) * 5.2)) * .16 : 0, sit = ease(t, 15.2, 16.0), wave = ease(t, 12.2, 12.6) * (1 - ease(t, 14.6, 15.2)), plead = ease(t, 9.4, 9.8) * (1 - ease(t, 11.5, 12.1)), kl = t < 15 ? 1 : lerp(1, .30, ease(t, 15, 17)) * (1 + .18 * Math.sin(t * 3.1)) * (t > 17.2 && t < 17.32 ? .4 : 1), swing = up && t < 2.4 ? Math.sin(t * 9) : 0;
      keeper(p, up ? L3.x - .60 : kx(t), base + clm + hop, 1.62, { step: wlk ? t * 13 : up && t < 2.4 ? t * 9 : 0, lamp: kl, armR: up ? .45 + .35 * swing * (1 - reach) + .42 * reach : .10 * wlk * Math.sin(t * 13) + .82 * plead + .72 * wave + .10 * wave * Math.sin(t * 9), armL: up ? .45 - .35 * swing * (1 - reach) : -.10 * wlk * Math.sin(t * 13) + .82 * plead * (.8 + .2 * Math.sin(t * 10)), lean: up ? .10 : wlk * .10 - .06 * plead, tilt: up ? .10 + .16 * reach : lerp(.18 * plead + .20 * wave, 0, sit) + sit * lerp(.26, -.20, ease(t, 17.6, 18.5)), sit, squash: .8 * (k01(t, 4.95, 5.05) - ease(t, 5.05, 5.4)) + .5 * sit * (1 - ease(t, 16, 16.5)) });
      p.layer(NEAR, 1.6); p.g.translate(0, .30); p.ink(.96); const r = (x, y, w) => { p.rect(x, -3, w, 3 + y).fill(); p.dot(x + w / 2, y, w * .42).fill(); p.rect(x + w / 2 - .03, y, .06, w * .42 + .35).fill(); }; r(-1.9, 1.9, 2.5); r(15.0, 1.5, 2.3); p.rect(-4, -3, 26, 3.45).fill();
      for (let i = 0; i < 26; i++) { const x = -2.5 + i * .84 + Math.sin(i * 5.1) * .3; leaf(p, x, .40, 1.57 + .35 * Math.sin(i * 3.3) + .05 * Math.sin(t * 1.1 + i), .34 + .20 * Math.abs(Math.sin(i * 2.2)), .07, .5 * Math.sin(i * 7.7), .96); }
      p.layer(MID); const iz = track([[0, 0], [1.3, 1.25], [17.8, 1.25], [19.2, .20], [19.75, .17], [20, 0]])(t), mix_ = ease(t, 16.5, 18.6);
      return { sky: .40 * dusk * (.62 + .38 * all), warm: .45 + .55 * all, stars: .7 * ease(t, 9, 12) * (1 - .7 * cl), iris: [...pic(p, lerp(8, 7.35, mix_), lerp(4.5, base + .85, mix_)), iz] };
    };
  },
  egg() {
    const fy = 2.35, D = [10.7, 2.75], R = 2.75, cr = [9.35, fy], lt = [12.05, fy];
    const mum = path([[-1.5, -4.0, 8.4], [1.4, 1.6, 7.2], [3.8, 5.6, 5.3], [5.9, 8.35, 4.25], [7.8, 8.35, 4.25], [8.9, 8.86, 4.08], [10.2, 8.86, 4.08], [11.3, 10.2, 4.35], [12.3, 11.3, 5.9], [13.4, 11.4, 9.2], [15, 10.9, 15]]);
    const b2 = path([[-2, -7.5, 8.2], [2, -.4, 7.6], [5.5, 6.2, 7.0], [8.8, 10.5, 6.95], [10, 11.6, 7.5], [11.4, 12.6, 9.8], [13, 13.2, 15]]), b3 = path([[-1, -5.6, 5.4], [2.6, -.2, 4.7], [5.2, 3.3, 4.2], [8.8, 4.1, 4.3], [10.2, 5.6, 5.4], [11.6, 6.6, 8.6], [13, 7.2, 14]]), f1 = path([[-2, -1, 8.2], [18, 17, 8.8]]);
    const zoom = track([[0, 1], [4, 1.03], [7.6, 1.32], [10.4, 1.36], [12.6, 1.08], [14, 1.10], [17, 1.8], [18, 1.85]]), cx = track([[0, 7.6], [4, 7.9], [7.6, 8.5], [10.4, 8.7], [12.6, 9.1], [14, 9.3], [17, 9.95], [18, 9.95]]), cy = track([[0, 4.7], [4, 4.6], [7.6, 3.9], [10.4, 3.9], [12.6, 4.7], [14, 4.5], [17, 3.35], [18, 3.3]]);
    const arc = (p, a, b, r, w) => { const g = p.g; g.beginPath(); g.arc(D[0], D[1], r, a, b); p.line(w); };
    return (p, t) => {
      p.begin(cx(t), cy(t), zoom(t)); const dark = ease(t, 12.6, 15.4), gl = (1 - ease(t, 12.9, 15.2)) * (.96 + .04 * Math.sin(t * 17)), near = ease(t, 8.0, 8.8) * (1 - ease(t, 10.0, 10.6)), pulse = .5 + .5 * Math.sin(t * TAU / 1.9);
      p.layer(FAR, .25); whale(p, f1, t, { L: 1.5, d: .85, fill: .1, amp: 1.2 }); p.layer(FAR, .5); whale(p, b2, t, { L: 2.9, d: .92, fill: .30, ph: 1.4 }); p.layer(FAR, .45); p.ink(.6).poly([[-6, -2], [-6, 1.6], [-2, 2.3], [1, 1.7], [4, 2.5], [7, 1.9], [12, 2.6], [16, 1.8], [23, 2.6], [23, -2]]).fill(); p.g.save(); p.g.translate(1.2, .2); p.g.scale(.52, .52); city(p, 1.6, .52, 1 - ease(t, 10.5, 13.5)); p.g.restore();
      // clouds close over the whole sky
      const cl = ease(t, 11.4, 15.0); p.layer(FAR, .5); cloud(p, 2.6 - 10 * (1 - cl), 6.5, 9.5, 2.0, 13, .72); cloud(p, 14.6 + 10 * (1 - cl), 6.8, 9.5, 2.1, 17, .72); cloud(p, 8.6, 7.9 + 4 * (1 - cl), 12, 2.0, 19, .9);
      // hill
      p.layer(MID); const hill = [[-8, -4], [-8, .2]]; for (let x = -7.5; x <= 24; x += .25) hill.push([x, x < 7.6 ? .35 + (fy - .47) * Math.pow(smooth(-1.5, 7.9, x), 1.5) + .05 * Math.sin(x * 3.1) : x < 13.9 ? fy - .12 : .3 + (fy - .47) * (1 - smooth(13.9, 21, x)) + .05 * Math.sin(x * 2.7)]); hill.push([24, -4]); p.ink(1).poly(hill).fill();
      // observatory, cut open like a doll's house: floor, right wall and dome; the left shutter is folded back
      const g = p.g, sh = ease(t, 12.9, 15.0); p.ink(1).rect(7.75, fy - .2, 5.95, .2).fill(); p.rect(13.32, fy, .20, D[1] - fy + .05).fill(); p.rect(7.85, fy, .20, D[1] - fy).fill(); arc(p, 0, 1.22, R - .02, .20); arc(p, lerp(.10, 1.16, sh), lerp(1.28, Math.PI + .02, sh), R + .13, .13); p.rect(7.7, D[1] - .05, .5, .12).fill(); p.rect(13.2, D[1] - .05, .5, .12).fill();
      for (let i = 0; i < 6; i++) { const a = .12 + i * .2; p.dot(D[0] + Math.cos(a) * (R - .19), D[1] + Math.sin(a) * (R - .19), .045).fill(); } p.cut(.7); for (let i = 0; i < 6; i++) { const a = .16 + i * .2; p.dot(D[0] + Math.cos(a) * (R - .02), D[1] + Math.sin(a) * (R - .02), .038).fill(); }
      p.ink(.42); for (let i = 1; i < 7; i++) { g.beginPath(); g.ellipse(D[0], D[1], R * Math.abs(Math.cos(i / 7 * Math.PI)), R, 0, 0, Math.PI); p.line(.035); } g.beginPath(); g.arc(D[0], D[1], R, 0, Math.PI); p.line(.07); p.rect(D[0] - R * .87, D[1] + R * .5, R * 1.74, .035).fill();
      // the great light
      p.ink(1).poly([[lt[0] - .42, fy], [lt[0] + .42, fy], [lt[0] + .16, fy + .28], [lt[0] + .11, fy + .95], [lt[0] - .11, fy + .95], [lt[0] - .16, fy + .28]]).fill(); p.at(lt[0], fy + .9, 0, .88, () => { p.ink(1).poly([[-.32, 0], [.32, 0], [.24, .12], [-.24, .12]]).fill(); p.ink(.10 + .6 * (1 - gl)).dot(0, .55, .46, .46).fill(); p.ink(1).dot(0, .55, .46, .46).line(.034); for (const w of [.16, .32]) { g.beginPath(); g.ellipse(0, .55, w, .46, 0, 0, TAU); p.line(.02); } p.rect(-.5, .53, 1, .03).fill(); p.poly([[-.36, .98], [.36, .98], [.2, 1.14], [-.2, 1.14]]).fill(); p.dot(0, 1.2, .07).fill(); });
      const gy = fy + .9 + .55 * .88; p.light(lt[0], gy, .40, 1.9 * gl); p.light(lt[0], gy, 1.7, .55 * gl);
      // cradle
      p.ink(1).poly([[cr[0] - .28, fy], [cr[0] + .28, fy], [cr[0] + .09, fy + .16], [cr[0] + .09, fy + .34], [cr[0] - .09, fy + .34], [cr[0] - .09, fy + .16]]).fill(); g.beginPath(); g.ellipse(cr[0], fy + .68, .43, .38, 0, Math.PI * 1.08, Math.PI * 1.92); p.line(.07);
      // pod
      whale(p, b3, t, { L: 2.3, kind: 'calf', rate: 3.4, fill: .35, amp: 1.2, ph: 2.2, look: -.02 * ease(t, 6, 7) * (1 - ease(t, 9, 10)) }); 
      const W = whale(p, mum, t, { L: 5.2, fill: .62 - .15 * dark, look: .030 * near * (.75 + .25 * Math.sin(t * 2.6)) * -1 - .012 * ease(t, 6.4, 7.6) * (1 - ease(t, 10, 10.6)), flap: .35 * (1 - ease(t, 6.4, 7.4)), blink: t > 8.6 && t < 9.7 });
      // egg: carried under the chin, lowered, settled
      const put = ease(t, 6.35, 7.7), rest = [cr[0], fy + .80], hold = [W.chin[0] + .10, W.chin[1] - .36], bounce = t > 7.7 ? Math.exp(-(t - 7.7) * 5) * Math.sin((t - 7.7) * 16) * .05 : 0, ex = lerp(hold[0], rest[0], put), ey = lerp(hold[1], rest[1], put * put * (3 - 2 * put)) + bounce + .10 * Math.sin(put * Math.PI), er = .43, ek = 1 + .35 * near * pulse + .15 * pulse;
      p.ink(.10).dot(ex, ey, er * .86, er).fill(); p.ink(.95).dot(ex, ey, er * .86, er).line(.034); p.at(ex, ey, .5 + .12 * Math.sin(t * 2.4) * (1 + near), er, () => { g.beginPath(); g.moveTo(.42, .22); g.bezierCurveTo(.50, -.30, .10, -.55, -.25, -.42); g.bezierCurveTo(-.52, -.30, -.58, .02, -.48, .26); g.bezierCurveTo(-.40, .10, -.32, -.02, -.12, .00); g.bezierCurveTo(-.10, .30, .10, .52, .30, .46); g.bezierCurveTo(.40, .42, .42, .34, .42, .22); g.closePath(); p.ink(.92); g.fill(); p.dot(-.50, .34, .13, .07).fill(); p.cut(.9).dot(.20, .20, .055).fill(); });
      p.light(ex, ey, er * 1.05, 1.25 * ek * lerp(1, .13, dark), 1); p.light(ex, ey, er * 3.0, .30 * ek * lerp(1, .13, dark), 1);
      // the keeper of the light: arms up to guide the egg in, waves, sits down beside it
      const kx = track([[0, 11.0], [4.6, 11.0], [5.8, 10.40], [13.8, 10.40], [14.6, 10.28]])(t), wk = (t > 4.6 && t < 5.8) || (t > 13.8 && t < 14.6) ? 1 : 0, gd = ease(t, 5.6, 6.2) * (1 - ease(t, 7.8, 8.4)), wv = ease(t, 11, 11.4) * (1 - ease(t, 12.9, 13.4)), sit = ease(t, 14.6, 15.3), kl = lerp(1, .13, ease(t, 13.8, 16.4)) * (1 + .1 * Math.sin(t * 3.3)); keeper(p, kx, fy, 1.2, { step: wk ? t * 12 : 0, lamp: kl * .8, armL: .72 * gd + .06 * Math.sin(t * 7) * gd + .80 * wv + .12 * wv * Math.sin(t * 10), armR: .62 * gd, lean: -.08 * gd - .05 * sit, tilt: .14 * gd + .22 * wv + .20 * sit, sit, squash: .4 * (sit - ease(t, 15.3, 15.8)) });
      p.layer(NEAR, 1.55); p.g.translate(0, .95); p.ink(.96); p.poly([[-5, -4], [-5, 1.2], [-1.5, .95], [1, .35], [5, .02], [11, -.1], [15, .3], [18, 1.1], [22, 1.3], [22, -4]]).fill(); for (let i = 0; i < 30; i++) { const x = -3 + i * .74 + Math.sin(i * 5.1) * .25, y = x < 1 ? .75 - x * .25 : x > 14.5 ? .2 + (x - 14.5) * .24 : 0; leaf(p, x, y - .1, 1.57 + .4 * Math.sin(i * 3.3) + .05 * Math.sin(t * 1.1 + i), .40 + .30 * Math.abs(Math.sin(i * 2.2)), .08, .6 * Math.sin(i * 7.7), .96); }
      p.layer(MID); const iz = track([[0, 0], [1.3, 1.25], [15.6, 1.25], [17.1, .27], [17.6, .24], [18, 0]])(t), m = ease(t, 14.6, 16.8), q = pic(p, lerp(8.5, rest[0] + .16, m), lerp(4.5, rest[1] - .05, m)); return { sky: lerp(.34, .055, dark) * lerp(1, .16, ease(t, 15.2, 16.9)), warm: lerp(.62, .35, dark), stars: 1 - cl, iris: [...q, iz] };
    };
  },
};
const pic = (p, x, y) => { const T = p.T; return [(x * T[0] + T[4]) / p.w, 1 - (y * T[3] + T[5]) / p.h]; };

// ---- light ---------------------------------------------------------------------------------------------------------
const COMP = (taps) => /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tInk, uNoise; uniform float uT, uSky, uWarm, uStars, uGain; uniform vec3 uIris; uniform vec2 uSway; uniform vec4 uL[${MAXL}]; uniform float uTint[${MAXL}];
${HASH}
float ink(vec2 uv, float r, int c){ float a = 0., j = ign(gl_FragCoord.xy) * 6.2832; for (int i = 0; i < ${taps}; i++) { float f = (float(i) + .5) / ${taps}., an = j + float(i) * 2.39996; a += textureLod(tInk, uv + vec2(cos(an) * .5625, sin(an)) * r * sqrt(f), 0.)[c]; } return a / ${taps}.; }
void main(){
  vec2 q = vUv - .5, e = q * vec2(1.7778, 1.); float r2 = dot(e, e); vec2 uv = .5 + q * (1. - .035 * r2); uv = .5 + (uv - .5) * 1.02;
  float soft = 1. + 1.6 * r2, F = ink(uv + uSway * .15, .0050 * soft, 0), M = ink(uv - uSway * .55, .0022 * soft, 1), N = ink(uv - uSway * 1.7, .0085 * soft, 2);
  // the lit paper: brighter in the middle, a little uneven, a horizon glow
  float n = texture2D(uNoise, uv * vec2(1.3, .8)).r, fib = texture2D(uNoise, uv * vec2(5., 9.)).b; vec3 warm = mix(vec3(1., .43, .15), vec3(1., .47, .17), uWarm), pale = mix(vec3(1., .54, .27), vec3(1., .60, .28), uWarm);
  vec3 bg = mix(warm, pale, smoothstep(.75, .0, length((uv - vec2(.5, .42)) * vec2(1.5, 1.3)))) * uSky * (1.12 - .84 * smoothstep(.12, .95, uv.y)) * (.70 + .50 * n + .12 * fib);
  vec2 sc = uv * vec2(64., 36.), id = floor(sc); vec3 h = h33(vec3(id, 3.)); if (h.z > .86) { float d = length(fract(sc) - .25 - .5 * h.xy); bg += vec3(1., .82, .58) * smoothstep(.16, .03, d) * uStars * (.35 + .9 * h.x) * (.75 + .25 * sin(uT * (1.5 + 3. * h.y) + h.x * 40.)) * smoothstep(.35, .75, uv.y) * .8; }
  vec3 glow = vec3(0.), halo = vec3(0.); for (int i = 0; i < ${MAXL}; i++) { vec4 l = uL[i]; if (l.w <= 0.) continue; vec2 d = (uv - l.xy) * vec2(1.7778, 1.); float x = dot(d, d) / (l.z * l.z); vec3 c = mix(vec3(1., .56, .22), vec3(1., .75, .45), uTint[i]); float g = exp(-x * 1.15); glow += c * g * l.w * 1.7; halo += c * l.w * l.z / (1. + x * 2.2) * .30; }
  vec3 col = bg * (1. - F * .74) + glow * (1. - .4 * F) + halo * .5; col *= (1. - .975 * M); col += halo * .16; col *= 1. - .98 * N;
  // specks on the glass, lens edge with a breath of colour, iris
  float hair = smoothstep(.985, 1., texture2D(uNoise, uv * 1.7 + floor(uT * 1.5) * .37).b) * .10; col *= 1. - hair;
  vec2 a = abs(e) / vec2(.875, .485); float ed = pow(pow(a.x, 5.) + pow(a.y, 5.), .2); vec3 lens = vec3(smoothstep(1.015, .88, ed), smoothstep(1., .87, ed), smoothstep(.985, .85, ed)); col *= lens * (1. - .38 * smoothstep(.25, .95, sqrt(r2)));
  vec2 id2 = (vUv - uIris.xy) * vec2(1.7778, 1.); float rr = length(id2), I = smoothstep(uIris.z, uIris.z - .035 - .10 * uIris.z, rr) * step(.001, uIris.z); col *= I;
  float dim = lens.g * I; gl_FragColor = vec4(col * uGain, dim); }`;

let shared = null;
function rig(tier) { // drawing buffer, composite pass and their targets: one set, shared by every wall, made on first play
  if (shared) return shared; const [w, h, taps] = { low: [768, 432, 4], med: [1024, 576, 7], high: [1408, 792, 10] }[tier], pen = new Pen(w, h), ink = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, samples: tier === 'low' ? 2 : 4 }), geo = new THREE.BufferGeometry(), B = pen.g;
  const ap = new THREE.BufferAttribute(B.pos, 2).setUsage(THREE.DynamicDrawUsage), ac = new THREE.BufferAttribute(B.col, 4, true).setUsage(THREE.DynamicDrawUsage), ix = new THREE.BufferAttribute(B.idx, 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', ap); geo.setAttribute('tone', ac); geo.setIndex(ix);
  const im = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'shadowplay-ink', transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uS: { value: new THREE.Vector2(2 / w, 2 / h) } }, vertexShader: 'attribute vec4 tone; uniform vec2 uS; varying vec4 c; void main(){ c = tone; gl_Position = vec4(position.x * uS.x - 1., 1. - position.y * uS.y, 0., 1.); }', fragmentShader: 'varying vec4 c; void main(){ gl_FragColor = c; }' })); im.frustumCulled = false; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); const is = new THREE.Scene(); is.add(im);
  const flush = (r) => { for (const [a, n] of [[ap, B.n * 2], [ac, B.n * 4], [ix, B.k]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } geo.setDrawRange(0, B.k); r.setRenderTarget(ink); r.setClearColor(0, 1); r.clear(true, false, false); r.render(is, shared.cam); };
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), u = { tInk: { value: ink.texture }, uNoise: G.uNoise, uT: { value: 0 }, uSky: { value: 1 }, uWarm: { value: 1 }, uStars: { value: 0 }, uGain: { value: 1 }, uIris: { value: new THREE.Vector3(.5, .5, 0) }, uSway: { value: new THREE.Vector2() }, uL: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, uTint: { value: new Float32Array(MAXL) } };
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: COMP(taps) })); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q);
  return shared = { pen, flush, rt, u, s, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), owner: null };
}
const tierOf = (q) => { const n = typeof q === 'string' ? q : q && (q.name || q.id); if (n === 'low' || n === 'med' || n === 'high') return n; if (q && q.msaa !== undefined) return q.msaa >= 4 ? 'high' : q.msaa > 0 ? 'med' : 'low'; return 'med'; };

export function makeShadowplay(mesh, reel, ctx, opts = {}) {
  const name = reels[reel] ? reel : 'lights', dur = REELS[name].duration, tier = tierOf(ctx.quality), R = rig(tier), draw = reels[name](); if (!reels[reel]) console.warn(`shadowplay: no reel "${reel}", using "lights"`);
  // the wall, measured in the world: centre, which way it faces, its own right and up
  mesh.updateWorldMatrix(true, false); const src = mesh.geometry, P = src.attributes.position, n = new THREE.Vector3(), v = new THREE.Vector3(), NM = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld); if (!src.attributes.normal) src.computeVertexNormals(); for (let i = 0; i < P.count; i++) n.add(v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(NM)); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize(); if (opts.flip) n.negate();
  const upW = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3().crossVectors(upW, n); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize(); const up = new THREE.Vector3().crossVectors(n, right), box = [1e9, -1e9, 1e9, -1e9, -1e9], pos = new Float32Array(P.count * 3), st = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); const a = v.dot(right), b = v.dot(up); box[0] = Math.min(box[0], a); box[1] = Math.max(box[1], a); box[2] = Math.min(box[2], b); box[3] = Math.max(box[3], b); box[4] = Math.max(box[4], v.dot(n)); st[i * 2] = a; st[i * 2 + 1] = b; v.addScaledVector(n, .012); pos.set([v.x, v.y, v.z], i * 3); }
  const W = box[1] - box[0], H = box[3] - box[2], pw = Math.min(W, H * 16 / 9) * (opts.size || 1.03), ph = pw * 9 / 16, ca = (box[0] + box[1]) / 2, cb = (box[2] + box[3]) / 2; for (let i = 0; i < P.count; i++) { st[i * 2] = (st[i * 2] - ca) / pw + .5; st[i * 2 + 1] = (st[i * 2 + 1] - cb) / ph + .5; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('st', new THREE.BufferAttribute(st, 2)); if (src.attributes.uv) geo.setAttribute('uv', src.attributes.uv); if (src.index) geo.setIndex(src.index);
  const wm = [].concat(mesh.material)[0], map = wm && wm.map ? wm.map : null, u = { tPic: { value: R.rt.texture }, uMap: { value: map }, uK: { value: 0 }, uNoise: G.uNoise, uTime: G.uTime };
  const over = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'shadowplay', uniforms: u, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    vertexShader: `attribute vec2 st; varying vec2 vS, vU; varying vec3 vP; void main(){ vS = st; ${src.attributes.uv ? 'vU = uv;' : 'vU = st;'} vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vS, vU; varying vec3 vP; uniform sampler2D tPic, uNoise${map ? ', uMap' : ''}; uniform float uK, uTime; void main(){ vec4 c = texture2D(tPic, vS); if (any(greaterThan(abs(vS - .5), vec2(.5)))) c = vec4(0.);
      float g = ${map ? 'clamp(.35 + dot(texture2D(uMap, vU).rgb, vec3(.33)) * 2.2, .5, 1.25)' : '.80 + .35 * texture2D(uNoise, vec2(vP.x + vP.z, vP.y) * .31).b'}; vec3 spill = textureLod(tPic, clamp(vS, .02, .98), 6.5).rgb * .05; gl_FragColor = vec4((c.rgb * 1.75 * g + spill * c.a) * uK, c.a * .86 * uK); }` })); over.renderOrder = 3; over.visible = false; over.frustumCulled = false; over.userData.noShadow = true; ctx.scene.add(over);
  // the beam in the dusty air between lamp and wall
  let beam = null, bu = null; if (tier !== 'low') {
    bu = { tPic: u.tPic, uK: u.uK, uNoise3: G.uNoise3, uTime: G.uTime, uS: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3().addScaledVector(right, ca).addScaledVector(up, cb).addScaledVector(n, box[4] + .03) }, uX: { value: right.clone().multiplyScalar(pw / 2) }, uY: { value: up.clone().multiplyScalar(ph / 2) }, uN: { value: n }, uA: { value: opts.beam ?? 1 } }; const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(15), 3)); bg.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 3, 2, 1, 4, 3]);
    beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({ name: 'shadowplay-beam', uniforms: bu, transparent: true, depthWrite: false, toneMapped: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `precision highp sampler3D; varying vec3 vP; uniform sampler2D tPic; uniform sampler3D uNoise3; uniform float uK, uTime, uA; uniform vec3 uS, uC, uX, uY, uN;\n${HASH}
        vec3 pj(vec3 P){ vec3 a = P - uS; float D = dot(uC - uS, uN), w = dot(a, uN) / D; vec3 q = uS + a / max(w, 1e-3) - uC; return vec3(dot(q, uX) / dot(uX, uX), dot(q, uY) / dot(uY, uY), w); }
        void main(){ vec3 d = vP - cameraPosition; float T = length(d); d /= T; float L = min(T, 9.), j = ign(gl_FragCoord.xy); vec3 acc = vec3(0.); const int N = ${tier === 'high' ? 22 : 13};
          for (int i = 0; i < N; i++) { vec3 P = vP - d * L * (float(i) + j) / float(N); vec3 q = pj(P); if (q.z < .02 || q.z > 1. || any(greaterThan(abs(q.xy), vec2(1.)))) continue; vec4 c = textureLod(tPic, q.xy * .5 + .5, 2.6 + 1.5 * (1. - q.z)); float n = texture(uNoise3, P * .35 + vec3(uTime * .02, -uTime * .012, 0.)).r; acc += c.rgb * (.35 + 1.3 * n) / (.10 + q.z * q.z) ; }
          float cs = max(dot(d, normalize(uC - uS)), 0.); gl_FragColor = vec4(acc * L / float(N) * .0105 * (.6 + 1.2 * cs * cs) * .8 * uK * uA, 1.); }` })); beam.renderOrder = 12; beam.visible = false; beam.frustumCulled = false; beam.userData.noReflect = true; ctx.scene.add(beam);
  }
  const S = { mesh, reel: name, duration: dur, time: 0, playing: false, overlay: over, beam };
  let done = null, from = null, k = 0, sway = new THREE.Vector2(), hold = false;
  const src3 = (o) => (typeof from === 'function' ? from() : from && from.isObject3D ? o.setFromMatrixPosition(from.matrixWorld) : from);
  function frame(dt, t) {
    const r = ctx.renderer, U = R.u, m = draw(R.pen, clamp(S.time, 0, dur - .001)); U.uT.value = t; U.uSky.value = m.sky; U.uWarm.value = m.warm; U.uStars.value = m.stars; U.uIris.value.set(...m.iris);
    const fl = 1 + .035 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1) + .025 * Math.sin(t * 23.7); U.uGain.value = fl * (1 + .8 * Math.exp(-S.time * 3.2) * Math.abs(Math.sin(S.time * 26)) * (S.time < 1.5 ? 1 : 0)); sway.x = damp(sway.x, .0026 * Math.sin(t * 1.3) + .0012 * Math.sin(t * 3.7 + 1), 6, dt); sway.y = damp(sway.y, .0018 * Math.sin(t * 1.7 + 2) + .0008 * Math.sin(t * 5.1), 6, dt); U.uSway.value.copy(sway);
    for (let i = 0; i < MAXL; i++) { const l = R.pen.L[i]; if (l) { U.uL.value[i].set(l[0], l[1], l[2], l[3]); U.uTint.value[i] = l[4]; } else U.uL.value[i].set(0, 0, 1, 0); }
    const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; R.flush(r); r.setRenderTarget(R.rt); r.render(R.s, R.cam); r.setRenderTarget(old); r.autoClear = ac;
    if (beam) { const p = src3(v); beam.visible = !!p; if (p) { bu.uS.value.copy(p); const a = beam.geometry.attributes.position, c = bu.uC.value, X = bu.uX.value, Y = bu.uY.value; a.setXYZ(0, p.x, p.y, p.z); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j], e) => a.setXYZ(e + 1, c.x + X.x * i + Y.x * j, c.y + X.y * i + Y.y * j, c.z + X.z * i + Y.z * j)); a.needsUpdate = true; } }
  }
  const end = () => { S.playing = false; hold = false; if (R.owner === S) R.owner = null; k = u.uK.value = 0; over.visible = false; if (beam) beam.visible = false; if (done) { const d = done; done = null; d(); } };
  let acc = 1; // low tier redraws the picture 30 times a second, to spare the processor
  // R.owner: the picture is shared, so starting one play ends any other
  S.play = (o = {}) => { if (S.playing) end(); if (R.owner && R.owner !== S) R.owner.stop(); R.owner = S; from = o.from || null; S.time = o.at || 0; S.playing = true; k = 0; acc = 1; return new Promise((res) => { done = res; }); };
  S.stop = end; S.seek = (t) => { S.time = t; };
  S.update = (dt, t = G.uTime.value) => { if (!S.playing) return; S.time += dt; if (S.time >= dur) { end(); return; } k = damp(k, 1, 6, dt); u.uK.value = k; over.visible = true; if (tier === 'low') { acc += dt; if (acc < 1 / 31) return; dt = Math.min(acc, .05); acc = 0; } frame(dt, t); };
  // draw the shaders once while loading, so the first play does not hitch
  S.warm = () => { over.visible = true; if (beam) { from = bu.uC.value.clone().addScaledVector(n, 3); } frame(.016, 0); if (beam) beam.visible = true; return () => { if (!S.playing) { over.visible = false; if (beam) beam.visible = false; from = null; } }; };
  S.dispose = () => { end(); ctx.scene.remove(over); over.geometry.dispose(); over.material.dispose(); if (beam) { ctx.scene.remove(beam); beam.geometry.dispose(); beam.material.dispose(); } };
  void hold; return S;
}
