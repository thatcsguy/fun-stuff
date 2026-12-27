// The crown: twelve colossal ribs that rise out of the drop, bow outwards and close in over the arena like the ribs of
// a shell or the claws of a setting that has lost its stone. Each is stacked from faceted plates with a gap between
// them, like the boss's shards, with blades down its back and flanks. Pointed arches with tracery run between them.
// Some are broken. Everything here merges into two meshes: lacquered stone and strip lights.
import * as THREE from 'three';
import { TAU, onDial, sweep, merge, blade, place } from './geo.js';

export const RIB_COUNT = 12;
const R0 = 121, LEAN = 62, H = 142;                                     // foot radius, how far the tip closes in, height
const curve = (u) => {                                                  // u 0 at the platform's level, 1 at the tip. returns [radius, y]
  const th = u * 1.42; return [R0 + 9 * Math.sin(Math.min(1, u * 2.2) * Math.PI) - LEAN * (1 - Math.cos(th)) / (1 - Math.cos(1.42)), H * Math.sin(th) / Math.sin(1.42)];
};
const tag = (g, x, seed) => { const n = g.attributes.position.count, p = g.attributes.position, d = new Float32Array(n * 3); for (let i = 0; i < n; i++) { d[i * 3] = x; d[i * 3 + 1] = p.getY(i); d[i * 3 + 2] = seed; } g.setAttribute('aStrip', new THREE.BufferAttribute(d, 3)); return g; };

export function buildRibs(rng, quality = 1) {
  const stone = [], strips = [], frag = [], N = 15, cut = [1, 1, 0.52, 1, 0.80, 1, 0.38, 1, 1, 0.64, 1, 0.90];
  const up = new THREE.Vector3(0, 1, 0), P = (t, u) => { const [r, y] = curve(u); return onDial(t, r, y); };
  const tips = [];
  for (let k = 0; k < RIB_COUNT; k++) {
    const t = (k + 0.5) / RIB_COUNT, radial = onDial(t, 1, 0), side = new THREE.Vector3().crossVectors(up, radial).normalize(), top = cut[k], seed = rng();
    // the shaft below the platform
    stone.push(sweep([onDial(t, R0 - 12, -190), onDial(t, R0 - 2, -40), P(t, 0.01)], (s) => 3.2 + s * 0.6, 6, { planeNormal: side, squash: 1.1, spin: Math.PI / 6 }));
    for (let i = 0; i < 6; i++) { const y1 = -0.6 - i * 13, y0 = y1 - 11.4, w = 8.0 + i * 0.5, rr = R0 - 0.3 - i * 1.1; stone.push(sweep([onDial(t, rr, y0), onDial(t, rr, y0 + 1.4), onDial(t, rr, y1 - 3.5), onDial(t, rr, y1)], (s) => w * (s < 0.05 ? 0.66 : s < 0.4 ? 0.86 : s < 0.8 ? 1.0 : 0.74), 6, { planeNormal: side, squash: 0.92, spin: Math.PI / 6 })); }
    for (let i = 0; i < N; i++) {
      const u0 = Math.pow(i / N, 0.92), u1 = Math.pow((i + 1) / N, 0.92); if (u0 >= top) break;
      const last = u1 > top, w = 7.4 * Math.pow(1 - u0, 0.72) + 0.7, g = (u1 - u0);
      const jit = last ? 0.9 : 0, pts = [0.02, 0.10, 0.62, 0.90].map((f) => P(t, u0 + g * f)); if (last) pts[3].addScaledVector(side, (rng() - 0.5) * 6);
      // plate: narrow at the foot, flaring to a lip that overhangs the next gap
      stone.push(sweep(pts, (s) => w * (s < 0.05 ? 0.66 : s < 0.4 ? 0.86 : s < 0.8 ? 1.0 : (last ? 0.12 : 0.74)), 6, { planeNormal: side, squash: 0.92, spin: Math.PI / 6 }));
      if (!last) stone.push(sweep([P(t, u0 + g * 0.85), P(t, u0 + g * 1.12)], w * 0.42, 6, { planeNormal: side, spin: Math.PI / 6 }));       // the core showing in the gap
      const mid = P(t, u0 + g * 0.55), ahead = P(t, Math.min(1, u0 + g * 0.55 + 0.05)).sub(mid).normalize();
      // blades: one off the back, a pair off the flanks, longest a third of the way up
      const L = (9 + 13 * Math.sin(Math.min(1, u0 * 1.25 + 0.12) * Math.PI)) * (0.85 + rng() * 0.3);
      if (i % 2 === 0 || quality >= 1) { const o = mid.clone().addScaledVector(radial, w * 0.7); stone.push(sweep([o, o.clone().addScaledVector(radial, L * 0.30).addScaledVector(ahead, L * 0.35), o.clone().addScaledVector(radial, L * 0.42).addScaledVector(ahead, L)], (s) => (1 - s) * w * 0.34 + 0.05, 4, { planeNormal: side, squash: 0.45 })); }
      if (i % 2 === 1) for (const sg of [-1, 1]) { const o = mid.clone().addScaledVector(side, sg * w * 0.62); stone.push(sweep([o, o.clone().addScaledVector(side, sg * L * 0.20).addScaledVector(ahead, L * 0.3), o.clone().addScaledVector(side, sg * L * 0.26).addScaledVector(ahead, L * 0.85)], (s) => (1 - s) * w * 0.28 + 0.05, 4, { planeNormal: radial, squash: 0.5 })); }
      // the strip light, one dash per plate, set into the face that looks at the arena
      if (!last) { const inn = (f) => { const c = P(t, u0 + g * f), [ra, ya] = curve(u0 + g * f), [rb, yb] = curve(u0 + g * f + 0.01), nx = -(yb - ya), ny = rb - ra, l = Math.hypot(nx, ny); return c.addScaledVector(radial, nx / l * w * 0.90).addScaledVector(up, ny / l * w * 0.90); };
        strips.push(tag(sweep([inn(0.16), inn(0.38), inn(0.60)], Math.max(0.14, w * 0.045), 4, { planeNormal: side, squash: 1.2 }), 0, seed)); }
    }
    if (top < 1) tips.push(P(t, Math.min(1, top + 0.06)));
  }
  // tracery between the ribs. Bay k lies between rib k-1 and rib k, centred on hour k.
  const SP = 0.17, kinds = ['full', 'full', 'left', 'full', 'full', 'none', 'right', 'full', 'full', 'left', 'full', 'full'];
  for (let k = 0; k < RIB_COUNT; k++) {
    const kind = kinds[k]; if (kind === 'none') continue;
    const [sr, sy] = curve(SP), A = onDial((k - 0.5) / RIB_COUNT, sr - 1, sy), B = onDial((k + 0.5) / RIB_COUNT, sr - 1, sy), span = A.distanceTo(B), dirU = B.clone().sub(A).normalize(), out = onDial(k / RIB_COUNT, 1, 0);
    // two-centred pointed arch: each side is an arc of radius rho centred on the springing line
    const arcPts = (from, sgn, sp, rho, frac) => { const du = dirU.clone().multiplyScalar(sgn), C = from.clone().addScaledVector(du, rho), thA = Math.acos(-(rho - sp / 2) / rho), pts = [], n = 22; for (let i = 0; i <= Math.round(n * frac); i++) { const th = Math.PI - (Math.PI - thA) * (i / n); pts.push(C.clone().addScaledVector(du, Math.cos(th) * rho).addScaledVector(up, Math.sin(th) * rho)); } return pts; };
    const arch = (inset, r0, r1, frac, sides, lift = 0) => { const sp = span - inset * 2, a = A.clone().addScaledVector(dirU, inset).addScaledVector(up, lift), b = B.clone().addScaledVector(dirU, -inset).addScaledVector(up, lift);
      for (const [from, sgn] of [[a, 1], [b, -1]]) { if ((sgn === 1 && !sides.l) || (sgn === -1 && !sides.r)) continue; stone.push(sweep(arcPts(from, sgn, sp, sp * 1.12, frac), (s) => frac < 1 ? r0 * (1 - s) ** 0.5 + 0.15 : r0 + (r1 - r0) * s, 4, { planeNormal: out, squash: 1.5 })); } };
    const full = kind === 'full', sides = { l: kind !== 'right', r: kind !== 'left' }, frac = full ? 1 : 0.5 + rng() * 0.18;
    arch(0, 3.3, 2.1, frac, sides); if (quality >= 0.5) arch(6.2, 1.0, 0.8, full ? 1 : frac * 0.8, sides);
    const mid = A.clone().add(B).multiplyScalar(0.5), apex = sy + span * 0.98;
    if (full) {
      // finial over the point, a ring in the head, struts from it to the arch, and two lancets under it
      stone.push(place(blade([[0.03, -6], [1, 0], [0.03, 17]], 2.2, 1.3), mid.clone().setY(apex + 1), -k / RIB_COUNT * TAU));
      const c = mid.clone().setY(sy + span * 0.56), rr = 9.5, ringAt = (rad, a) => c.clone().addScaledVector(dirU, Math.sin(a) * rad).addScaledVector(up, Math.cos(a) * rad), ring = (rad, th, n = 40) => { const pts = []; for (let i = 0; i <= n; i++) pts.push(ringAt(rad, i / n * TAU)); return sweep(pts, th, 4, { planeNormal: out, squash: 1.4 }); };
      stone.push(ring(rr, 1.0)); strips.push(tag(ring(rr - 1.7, 0.16), 0, k * 0.13));
      if (quality >= 0.5) {
        const gone = Math.floor(rng() * 6);
        for (let i = 0; i < 6; i++) { if (i === gone) continue; const a = i / 6 * TAU; stone.push(sweep([ringAt(rr - 0.5, a), ringAt(3.2, a)], 0.42, 4, { planeNormal: out })); }
        stone.push(ring(3.2, 0.5, 18));
        if (k % 3 === 1) { const q0 = A.clone().addScaledVector(dirU, 6.2), qs = (span - 12.4) / 2; // two lancets side by side
        for (const j of [0, 1]) { const a = q0.clone().addScaledVector(dirU, qs * j), b = a.clone().addScaledVector(dirU, qs); for (const [f, s] of [[a, 1], [b, -1]]) stone.push(sweep(arcPts(f, s, qs, qs * 1.05, 1), 0.62, 4, { planeNormal: out, squash: 1.4 })); }
        stone.push(sweep([mid.clone().setY(sy - 60), mid.clone().setY(sy)], 0.75, 4, { planeNormal: out, squash: 1.3 })); }                                    // the mullion, running down into the mist
      }
    } else tips.push((sides.l ? A : B).clone().addScaledVector(up, span * 0.75).addScaledVector(dirU, (sides.l ? 1 : -1) * span * 0.22));
    // a gallery at the platform's level ties the ring together
    if (rng() > 0.25) stone.push(sweep([A.clone().setY(-9), B.clone().setY(-9)], 1.9, 4, { planeNormal: up, squash: 0.7, spin: Math.PI / 4 }));
  }
  return { stone: merge(stone), strips: merge(strips), tips };
}
