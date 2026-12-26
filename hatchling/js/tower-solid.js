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
