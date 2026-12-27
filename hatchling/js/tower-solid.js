// The storm tower as the whale feels it: one solid turned shape, no doors, no windows, no way in. js/hatchling.js keeps her out of it whatever she is up to, and sends her round it.
// Heights and radii are from the walls of tower.glb with the outer ramp, the brackets and the gallery taken in. Proof: art/characters/whale/out/in.cjs
import { clamp, angDelta } from './glsl.js';
const WALL = [[20, 9.35], [23.2, 12.7]], LOW = [[64.05, 12.65], [65, 5.2]] /* a scripted pose may lean in over the rail */, HIGH = [[65.15, 12.7], [67.2, 5.2]], TOP = [[76, 5.2], [79, 0]];
const lean = [...WALL, ...LOW, ...TOP], full = [...WALL, ...HIGH, ...TOP];
/** how far out the tower reaches at a height. over: she may lean over the rail; gap 0..1: she is lying across the break in the ramp, so there the wall itself is the limit */
export function towerR(y, over, gap = 0) {
  const P = over ? lean : full; let r = P[0][1]; if (y >= P[P.length - 1][0]) return 0; for (let i = 1; i < P.length; i++) if (y > P[i - 1][0]) r = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * clamp((y - P[i - 1][0]) / (P[i][0] - P[i - 1][0]));
  return gap && y < 38.5 ? Math.min(r, 12.7 - 3.35 * gap) : r;
}
/** how far a ball has to be from the axis to clear it */
export function clearOf(y, r, over, gap) { let m = 0; for (const k of [-1, -.7, 0, .7, 1]) m = Math.max(m, towerR(y + k * r, over, gap) + r * Math.sqrt(1 - k * k)); return m; }
/** Where to head for, to reach T from p without going through: T itself, or a point part of the way round. W keeps the way round it chose. */
export function around(p, T, r, over, gap, W) {
  let R = 0; for (let k = 0; k <= 4; k++) R = Math.max(R, clearOf(p.y + (T.y - p.y) * k / 4, r, over, gap)); { const need = clearOf(T.y, r, over, gap), t = Math.hypot(T.x, T.z) || .01; if (t < need) { const a = t < 1 ? Math.atan2(p.z, p.x) : Math.atan2(T.z, T.x); T.x = Math.cos(a) * need; T.z = Math.sin(a) * need; } }
  const dx = T.x - p.x, dz = T.z - p.z, L2 = dx * dx + dz * dz, u = L2 > .01 ? clamp(-(p.x * dx + p.z * dz) / L2) : 0, near = Math.hypot(p.x + dx * u, p.z + dz * u); if (near > R - .25 || L2 < 1) { W.s = 0; return false; }
  const a = Math.atan2(p.z, p.x); let d = angDelta(a, Math.atan2(T.z, T.x)); if (Math.abs(d) < .12) { W.s = 0; return false; } if (!W.s) W.s = Math.sign(d); else if (Math.sign(d) !== W.s && Math.abs(d) > 2.2) d += W.s * Math.PI * 2; else W.s = Math.sign(d);
  const q = Math.min(Math.abs(d), .75), out = R + .5, b = a + W.s * q, rp = Math.hypot(p.x, p.z), rr = Math.max(out, rp + (Math.hypot(T.x, T.z) - rp) * q / Math.abs(d)); T.x = Math.cos(b) * rr; T.z = Math.sin(b) * rr; T.y = p.y + (T.y - p.y) * Math.min(1, 1.5 * q / Math.abs(d)); return true;
}

// What stands on the ground round the tower, for her belly and her fins: the paving, the rails, the posts, the rocks. One height for every .4 m, taken once from the drawn meshes and the walkable shell while the zone loads (a generator, for run() in js/slice.js: 50 ms of work in small pieces), and then every
// height spread out as a steep cone. So she is over a post before she comes to it, and never steps up. js/hatchling.js, above(). top() is what really stands there, without the cones: the highest within .1 m of the place's own square; at the tower's door, what stands under the lintel, for she puts her nose in below it; and all along a rail or a rock's face, not only at its corners. js/hatchling.js, feel()
const C = .4, R0 = 52, NC = Math.ceil(2 * R0 / C) + 1, TOP_Y = 12, NONE = -50;
export function* groundMap(z) {
  const H = new Float32Array(NC * NC).fill(NONE), T = H.slice(); let bar = false, X = new Float32Array(3000); const D0 = z.gates.gate_01 && z.gates.gate_01.p, put = (x, y, w) => { if (y > TOP_Y || x * x + w * w < 92) return; const i = Math.round((x + R0) / C), j = Math.round((w + R0) / C); if (i < 0 || j < 0 || i >= NC || j >= NC) return; const n = j * NC + i; if (y > H[n] && !bar) H[n] = y; if (y > T[n] && !(D0 && y > D0.y + 1.2 && Math.hypot(x - D0.x, w - D0.z) < 2.2)) T[n] = y; };
  z.root.updateMatrixWorld(true); const all = []; z.root.traverse((o) => { if (o.isMesh) all.push(o); }); let work = 0; yield;
  each: for (const o of all) {
    if (o.userData.vista || o.userData.ghost) continue; for (let q = o; q && q !== z.root; q = q.parent) if (/^(col_|trigger|water|rain|light_|vista|cam_|flight|storm|whale)/.test(q.name)) continue each;
    const m = [].concat(o.material)[0]; if (!m || m.blending === 2 || /add_glow|rosefall|trickle|spill/.test(m.name)) continue; const P = o.geometry.attributes.position, M = o.matrixWorld.clone(), g = o.geometry; if (!P) continue; if (!g.boundingSphere) g.computeBoundingSphere(); const c = g.boundingSphere, v = c.center.clone();
    for (let k = 0, n = o.isInstancedMesh ? o.count : 1; k < n; k++) { if (o.isInstancedMesh) { o.getMatrixAt(k, M); M.premultiply(o.matrixWorld); } v.copy(c.center).applyMatrix4(M); const r = c.radius * M.getMaxScaleOnAxis(); if (v.y - r > TOP_Y || Math.hypot(v.x, v.z) - r > R0 * 1.42) continue; if (X.length < P.count * 3) X = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); X[i * 3] = v.x; X[i * 3 + 1] = v.y; X[i * 3 + 2] = v.z; put(v.x, v.y, v.z); if (++work > 4000) { work = 0; yield; } }
      const I = g.index, N = I ? I.count : P.count; for (let i = 0; i + 2 < N; i += 3) { const a = (I ? I.getX(i) : i) * 3, b = (I ? I.getX(i + 1) : i + 1) * 3, c = (I ? I.getX(i + 2) : i + 2) * 3, ux = X[b] - X[a], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vz = X[c + 2] - X[a + 2], d2 = Math.max(ux * ux + uz * uz, vx * vx + vz * vz, (vx - ux) ** 2 + (vz - uz) ** 2);
        if (d2 > C * C * .5 && Math.min(X[a + 1], X[b + 1], X[c + 1]) < TOP_Y) { const s = Math.min(160, Math.ceil(Math.sqrt(d2) / (C * .6))), uy = X[b + 1] - X[a + 1], vy = X[c + 1] - X[a + 1]; bar = true; for (let q = 0; q <= s; q++) for (let k = 0; k <= s - q; k++) { const e = q / s, f = k / s; put(X[a] + ux * e + vx * f, X[a + 1] + uy * e + vy * f, X[a + 2] + uz * e + vz * f); } bar = false; work += s * s >> 1; } if (++work > 8000) { work = 0; yield; } } }
  }
  for (let j = 0; j < NC; j++) { yield; for (let i = 0; i < NC; i++) { const x = i * C - R0, w = j * C - R0; if (x * x + w * w < 92 || x * x + w * w > R0 * R0) continue; const h = z.col.ground(x, TOP_Y, w, TOP_Y + 1, () => false); if (h) put(x, h.y, w); } } yield;
  const S = 1.5 * C, D = S * Math.SQRT2, up = (n, q, d) => { if (H[q] - d > H[n]) H[n] = H[q] - d; };
  for (let j = 1; j < NC - 1; j++) for (let i = 1; i < NC - 1; i++) { const n = j * NC + i; up(n, n - 1, S); up(n, n - NC, S); up(n, n - NC - 1, D); up(n, n - NC + 1, D); } yield;
  for (let j = NC - 2; j > 0; j--) for (let i = NC - 2; i > 0; i--) { const n = j * NC + i; up(n, n + 1, S); up(n, n + NC, S); up(n, n + NC + 1, D); up(n, n + NC - 1, D); }
  return { top(x, w) { const a = (x + R0) / C, b = (w + R0) / C, i0 = Math.round(a - .25), i1 = Math.round(a + .25), j0 = Math.round(b - .25), j1 = Math.round(b + .25); if (i0 < 0 || j0 < 0 || i1 >= NC || j1 >= NC) return NONE; return Math.max(T[j0 * NC + i0], T[j0 * NC + i1], T[j1 * NC + i0], T[j1 * NC + i1]); },
    at(x, w) { const a = (x + R0) / C, b = (w + R0) / C, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i > NC - 2 || j > NC - 2) return NONE; const u = a - i, t = b - j, n = j * NC + i; return (H[n] * (1 - u) + H[n + 1] * u) * (1 - t) + (H[n + NC] * (1 - u) + H[n + NC + 1] * u) * t; } };
}
