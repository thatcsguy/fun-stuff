// A pillar wider than the stored one. Its shards keep their size, so a wide one needs more of them: they are lent by the whirlwind (the parts `vortex` and `flocks`), and fly back into it when the
// pillar comes apart. Which shard is lent to which tower, and its place there, is fixed here once; how many are out at a time depends on the width.
//
// The stored tower is a six-sided tube of 1.5 m to its corners (own metres). A face k times as wide is the same face k times over, side by side, so the pattern and the density stay. Three things differ
// from the stored one: it goes down to the floor at full width, with a gold and lit course at its foot (the stored one tapers to a point there), and it has a lid, since from above one looks into it; and its open joints are closed.
import * as THREE from 'three';

export const PILLAR = { R: 1.5, AP: 1.3, S: 1.5, PHI: Math.PI / 6, TILES: 2.7, MAX: 3.4, BROAD: 1.8 };      // radius to the corners, to the faces, width of a face, where the first face looks; the most tiles there are shards for (wider: they stand a little further apart), the greatest width; how much broader its plates are, as long as ever, so that they close up and it reads as solid
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), NONE = -1;

export const PLACE = 20;      // floats per shard in the table of places: twelve for the wide pillars, eight for the giant tower (doom.js)
/** For every shard three vec4s: (slot, place along the face in faces | how far out on the lid, distance from the axis | x, height), its attitude there, (face | -1 on the lid, the shard it looks like, light or -1, z on the lid). slots: { q, pivot, part } per tower. */
export function pillarPlaces(form) {
  const d = form.data, N = d.length / 20, out = new Float32Array(N * PLACE), towers = form.parts.map((p, i) => ({ p, i })).filter(({ p }) => /^tower_\d+$/.test(p.name)), slotOf = new Map(towers.map(({ i }, s) => [i, s])), pool = form.parts.map((p, i) => (/^(vortex|flocks)$/.test(p.name) ? i : -9));
  for (let i = 0; i < N; i++) out[i * PLACE] = NONE;
  const own = towers.map(() => []), lend = towers.map(() => []); let n = 0; for (let i = 0; i < N; i++) { const p = d[i * 20 + 14], s = slotOf.get(p); if (s !== undefined) own[s].push(i); else if (pool[p] === p) lend[n++ % towers.length].push(i); }
  const m = new THREE.Matrix4(), v = V(0, 0, 0), q = new THREE.Quaternion(), look = (normal, up, inv) => q.setFromRotationMatrix(m.makeBasis(V(0, 0, 0).crossVectors(normal, up), normal, up)).premultiply(inv);
  const close = (y) => 0.98 + (y - 0.98 - 0.32 * ((y > 3.3) + (y > 6.5) + (y > 9.7))) * 1.08;      // the stored one has three open joints: a wide one is cover, light must not come through it
  const slots = towers.map(({ p, i }, s) => {
    const up = new THREE.Quaternion().setFromUnitVectors(V(...p.axis), UP), inv = up.clone().invert(), tile = []; let foot = 0;
    for (const j of own[s]) {
      const o = j * 20; v.set(d[o] - p.pivot[0], d[o + 1] - p.pivot[1], d[o + 2] - p.pivot[2]).applyQuaternion(up); let e;
      if (v.y < 2) { const row = foot % 3, k = Math.floor(foot++ / 3), face = k % 6, a = PILLAR.PHI + face * Math.PI / 3; look(V(Math.cos(a), 0, Math.sin(a)), UP, inv); e = { u: (Math.floor(k / 6) + 0.25 + 0.5 * (row % 2)) / 12, a: PILLAR.AP, y: close(0.98 + row * 0.4), face, q: q.toArray(), glow: row ? -1 : 0.75 }; }
      else { const face = Math.round((Math.atan2(v.z, v.x) - PILLAR.PHI) / (Math.PI / 3)), a = PILLAR.PHI + face * Math.PI / 3; e = { u: (v.z * Math.cos(a) - v.x * Math.sin(a)) / PILLAR.S + 0.5, a: v.x * Math.cos(a) + v.z * Math.sin(a), y: close(v.y), face, q: [d[o + 3], d[o + 4], d[o + 5], d[o + 6]], glow: -1 }; }
      tile.push({ ...e, j });
    }
    const put = (id, a, b, c) => out.set([s, ...a, ...b, ...c], id * PLACE), side = (id, e, c) => put(id, [e.u + c, e.a, e.y], e.q, [((e.face % 6) + 6) % 6, e.j, e.glow, 0]);
    tile.forEach((e) => side(e.j, e, 0)); const L = lend[s]; let k = 0;
    for (let c = 1; c < PILLAR.TILES; c++) for (const e of tile) if (e.u + c < PILLAR.TILES && k < L.length) side(L[k++], e, c);
    for (let ring = 0; k < L.length; ring++) { const ap = 0.2 + ring * 0.34, w = ap * 2 / Math.sqrt(3), c = Math.max(1, Math.round(w / 0.155)); for (let f = 0; f < 6; f++) for (let h = 0; h < c && k < L.length; h++) {      // the lid: ring about ring, each a little lower than the one inside it
      const a = PILLAR.PHI + f * Math.PI / 3, t = ((h + 0.5 + (ring % 2 ? 0.25 : -0.25)) / c - 0.5) * w, x = Math.cos(a) * ap - Math.sin(a) * t, z = Math.sin(a) * ap + Math.cos(a) * t, slope = 0.16; look(V(Math.cos(a) * slope, 1, Math.sin(a) * slope).normalize(), V(Math.cos(a), -slope, Math.sin(a)).normalize(), inv);
      const e = tile[(k * 7 + 211) % tile.length]; put(L[k++], [ap, x, 10.75 - ap * slope], q.toArray(), [-1, e.j, ring % 5 === 4 ? 0.5 : -1, z]); } }
    return { part: i, q: inv, pivot: p.pivot, own: own[s].length };
  });
  return { array: out, slots };
}
/** how many shards a tower k times as wide as the stored one borrows, about */
export const lentShards = (k) => (k > 1.01 ? 1750 * (Math.min(k, PILLAR.TILES) - 1) + 97 * k * k : 0);
