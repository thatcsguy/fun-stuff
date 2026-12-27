// Small geometry helpers for the arena's architecture. Everything comes out non-indexed with flat face normals:
// the look is cut stone and machined blades, like the boss's shards.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
// position round the arena: turn 0 = -Z, growing clockwise seen from above
export const onDial = (turn, radius, y = 0, out = new THREE.Vector3()) => out.set(Math.sin(turn * TAU) * radius, y, -Math.cos(turn * TAU) * radius);

export function flat(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k);
  // make the faces point outwards (signed volume test), then flat normals
  const p = n.attributes.position.array; let vol = 0;
  for (let i = 0; i < p.length; i += 9) vol += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  if (vol < 0) for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; }
  n.computeVertexNormals();
  return n;
}

// surface of revolution from a profile of [radius, y] pairs
export function lathe(profile, segments, phiStart = 0) {
  return flat(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), segments, phiStart, TAU));
}

// a faceted bar swept along a polyline. radius: number or (t 0..1) => number. planeNormal keeps the section square to a flat curve.
export function sweep(points, radius, sides = 4, { planeNormal = null, squash = 1, spin = 0 } = {}) {
  const rf = typeof radius === 'function' ? radius : () => radius, n = points.length, pos = [], face = [];
  const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), rings = [];
  let prevA = null;
  for (let i = 0; i < n; i++) {
    t.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    if (planeNormal) { b.copy(planeNormal).normalize(); a.crossVectors(b, t).normalize(); }
    else { a.copy(prevA || (Math.abs(t.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0))); a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a).normalize(); prevA = a.clone(); }
    const r = Math.max(1e-3, rf(i / (n - 1))), ring = [];
    for (let k = 0; k < sides; k++) { const ang = spin + k / sides * TAU; ring.push(points[i].clone().addScaledVector(a, Math.cos(ang) * r).addScaledVector(b, Math.sin(ang) * r * squash)); }
    rings.push(ring);
  }
  const put = (v) => pos.push(v.x, v.y, v.z);
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const k1 = (k + 1) % sides, p00 = rings[i][k], p01 = rings[i][k1], p10 = rings[i + 1][k], p11 = rings[i + 1][k1];
    put(p00); put(p10); put(p11); put(p00); put(p11); put(p01);
    const h0 = p00.distanceTo(p01) / 2, h1 = p10.distanceTo(p11) / 2, y0 = i / (n - 1), y1 = (i + 1) / (n - 1), L = points[0].distanceTo(points[n - 1]);
    for (const [a, h, v] of [[-1, h0, y0], [-1, h1, y1], [1, h1, y1], [-1, h0, y0], [1, h1, y1], [1, h0, y0]]) face.push(a * h, h, v * L, L);
  }
  // end caps (fans), so a broken end does not show its inside
  for (const [ring, c, flip] of [[rings[0], points[0], false], [rings[n - 1], points[n - 1], true]]) for (let k = 0; k < sides; k++) { const k1 = (k + 1) % sides; if (flip) { put(c); put(ring[k]); put(ring[k1]); } else { put(c); put(ring[k1]); put(ring[k]); } }
  // the first side face must point away from the centre line; if it does not, turn every triangle over
  {
    const v0 = new THREE.Vector3(pos[0], pos[1], pos[2]), v1 = new THREE.Vector3(pos[3], pos[4], pos[5]), v2 = new THREE.Vector3(pos[6], pos[7], pos[8]);
    const nrm = v1.clone().sub(v0).cross(v2.clone().sub(v0)), mid = v0.clone().add(v1).add(v2).divideScalar(3), axis = points[0].clone().add(points[1]).multiplyScalar(0.5);
    if (nrm.dot(mid.sub(axis)) < 0) {
      for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const s = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = s; }
      for (let i = 0; i < face.length; i += 12) for (let k = 0; k < 4; k++) { const s = face[i + 4 + k]; face[i + 4 + k] = face[i + 8 + k]; face[i + 8 + k] = s; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  while (face.length < pos.length / 3 * 4) face.push(0, 99, 0, 0);                          // the end caps carry no face data
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4));                      // metres across the face from its middle, half its width, metres along, length: for bevels and engraving in the shader
  g.computeVertexNormals();
  return g;
}

// make sure a swept bar's faces point away from its own centre line (cheap check on the whole piece)
export function outward(g) {
  g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), p = g.attributes.position.array, nn = g.attributes.normal.array; let s = 0;
  for (let i = 0; i < p.length; i += 9) s += (p[i] - c.x) * nn[i] + (p[i + 1] - c.y) * nn[i + 1] + (p[i + 2] - c.z) * nn[i + 2];
  if (s < 0) { for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } g.computeVertexNormals(); }
  return g;
}

// a table-cut blade: a six-sided gem stretched tall. The face towards +Z is flat on to the viewer and carries the strip light.
// profile: [radius 0..1, y] pairs; sx, sz: half widths in metres.
export function blade(profile, sx, sz) {
  const g = lathe(profile, 6, Math.PI / 6);
  g.scale(sx, 1, sz); g.computeVertexNormals();
  return g;
}

// per-vertex data for strip lights: x = metres from the strip's centre line (99 on faces that carry no strip), y = height, z = a random number per piece
export function tagStrip(g, { axis = 'z', seed = 0, min = 0.8 } = {}) {
  const p = g.attributes.position, nrm = g.attributes.normal, d = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const facing = axis === 'z' ? nrm.getZ(i) : axis === 'x' ? nrm.getX(i) : nrm.getY(i);
    d[i * 3] = facing > min ? p.getX(i) : 99; d[i * 3 + 1] = p.getY(i); d[i * 3 + 2] = seed;
  }
  g.setAttribute('aStrip', new THREE.BufferAttribute(d, 3));
  return g;
}

export function place(g, position, rotY = 0, rotX = 0, rotZ = 0, scale = 1) {
  const m = new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')), new THREE.Vector3(scale, scale, scale));
  g.applyMatrix4(m); return g;
}

export function merge(list) {
  // every piece must carry the same attributes: give pieces without strip data a "no strip" record
  const any = list.some((g) => g.attributes.aStrip);
  if (any) for (const g of list) if (!g.attributes.aStrip) { const d = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < d.length; i += 3) { d[i] = 99; } g.setAttribute('aStrip', new THREE.BufferAttribute(d, 3)); }
  if (list.some((g) => g.attributes.aFace)) for (const g of list) if (!g.attributes.aFace) { const d = new Float32Array(g.attributes.position.count * 4); for (let i = 1; i < d.length; i += 4) d[i] = 99; g.setAttribute('aFace', new THREE.BufferAttribute(d, 4)); }
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return out;
}
