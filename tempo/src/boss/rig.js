// CPU side of QUORUM's posing: a few dozen parts with pivots, two-bone arms, the wyrm's path frames and the hit volumes.
// The shards themselves are posed on the GPU from the transforms solved here.
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const DEG = Math.PI / 180;
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/** rotation whose X axis is `a` and whose Z axis is as near `n` as that allows */
function basis(a, n, out) { _x.copy(a).normalize(); _z.copy(n).addScaledVector(_x, -n.dot(_x)); if (_z.lengthSq() < 1e-8) _z.set(_x.y, _x.z, _x.x).cross(_x); _z.normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }

export class Rig {
  constructor(form) {
    this.form = form;
    this.parts = form.parts.map((p, i) => ({
      index: i, name: p.name, parent: p.parent == null ? -1 : p.parent, pivot: V(...p.pivot), axis: p.axis ? V(...p.axis).normalize() : null, space: p.space || 'world',
      arena: /^(tower_\d+|motes)$/.test(p.name), q: new THREE.Quaternion(), t: V(0, 0, 0), wq: new THREE.Quaternion(), wt: V(0, 0, 0), bits: 0, dissolve: 0, bend: 0, burst: 0, meta: p,
    }));
    this.index = {}; for (const p of this.parts) this.index[p.name] = p.index;
    this.towers = this.parts.filter((p) => /^tower_\d+$/.test(p.name)); this.arms = {};
  }
  part(name) { const i = this.index[name]; return i === undefined ? null : this.parts[i]; }
  /** a part and everything hanging from it */
  under(name) { const set = new Set(), root = this.index[name]; for (const p of this.parts) if (p.index === root || set.has(p.parent)) set.add(p.index); return this.parts.filter((p) => set.has(p.index)); }
  match(re) { return this.parts.filter((p) => re.test(p.name)); }
  clear() { for (const p of this.parts) { p.q.identity(); p.t.set(0, 0, 0); p.bits = 0; } }
  /** add a rotation (degrees, about the boss's own X, Y, Z at the part's pivot) on top of what the part has */
  rot(name, x, y, z) { const p = this.part(name); if (p) p.q.premultiply(_q.setFromEuler(_e.set(x * DEG, y * DEG, z * DEG, 'YXZ'))); }
  spin(name, axis, rad) { const p = this.part(name); if (p) p.q.premultiply(_q.setFromAxisAngle(axis, rad)); }
  move(name, x, y, z) { const p = this.part(name); if (p) { p.t.x += x; p.t.y += y; p.t.z += z; } }

  /** transform of every part in the boss's own space: x' = wq * x + wt */
  solve() {
    for (const p of this.parts) {
      const lt = _v.copy(p.pivot).applyQuaternion(p.q).negate().add(p.pivot).add(p.t), par = p.parent >= 0 ? this.parts[p.parent] : null;      // q*x + (pivot - q*pivot + t)
      if (!par) { p.wq.copy(p.q); p.wt.copy(lt); } else { p.wq.copy(par.wq).multiply(p.q); p.wt.copy(lt).applyQuaternion(par.wq).add(par.wt); }
    }
  }
  /**
   * Then the root: arena furniture (towers, motes) is already in world space and is left alone. With `airborne`, the parts marked `free` (the swarm) go where the boss goes
   * but do not turn with it, and their own axis stands on the boss's position: an axis off to one side would swing round as it turns.
   */
  root(q, t, airborne = false) { for (const p of this.parts) if (p.arena) continue; else if (airborne && p.free) { p.wt.add(t); p.wt.x -= p.pivot.x; p.wt.z -= p.pivot.z; } else { p.wq.premultiply(q); p.wt.applyQuaternion(q).add(t); } }
  write(partQ, partT, partX) { for (const p of this.parts) { partQ[p.index].set(p.wq.x, p.wq.y, p.wq.z, p.wq.w); partT[p.index].set(p.wt.x, p.wt.y, p.wt.z, p.burst); p.burst = 0; partX[p.index].set(p.bits, p.dissolve, p.bend, p.pivot.y); } }
  /** where a stored-pose point attached to a part is now */
  at(part, rest, out) { const p = typeof part === 'string' ? this.part(part) : part; return p ? out.copy(rest).applyQuaternion(p.wq).add(p.wt) : out.copy(rest); }

  // ---- arms: two-bone reach in the boss's own space
  makeArm(sd) {
    const U = this.part('upper_arm_' + sd), F = this.part('forearm_' + sd), H = this.part('hand_' + sd); if (!U || !F || !H) return null;
    const fingers = this.match(new RegExp('^finger_' + sd + '\\d+$')), dir = V(0, 0, 0); for (const f of fingers) dir.add(f.axis); if (!fingers.length) dir.copy(H.pivot).sub(F.pivot); dir.normalize();
    const a0 = F.pivot.clone().sub(U.pivot), b0 = H.pivot.clone().sub(F.pivot), d0 = H.pivot.clone().sub(U.pivot).normalize(), pole0 = a0.clone().addScaledVector(d0, -a0.dot(d0)).normalize(), n0 = V(0, 0, 0).crossVectors(d0, pole0).normalize();
    const spread = fingers.length > 1 ? fingers[fingers.length - 1].pivot.clone().sub(fingers[0].pivot).normalize() : V(1, 0, 0), palm0 = V(0, 0, 0).crossVectors(spread, dir).normalize(); if (sd === 'l') palm0.negate();
    return (this.arms[sd] = { U, F, H, fingers, la: a0.length(), lb: b0.length(), dir0: dir, palm0, spread0: spread, pole0, hand0: H.pivot.clone(), shoulder0: U.pivot.clone(),
      invU: basis(a0, n0, new THREE.Quaternion()).invert(), invF: basis(b0, n0, new THREE.Quaternion()).invert(), invH: basis(dir, palm0, new THREE.Quaternion()).invert(),
      elbow: V(0, 0, 0), wrist: V(0, 0, 0), shoulder: V(0, 0, 0) });
  }
  /** Bend one arm so the wrist reaches `target`; `pole` is the side the elbow swings to; `dir` and `palm` aim the fingers (null: they follow the forearm). Call after solve(); solve() again afterwards. */
  reach(sd, target, pole, dir, palm) {
    const A = this.arms[sd]; if (!A) return;
    const S = this.at(this.parts[A.U.parent], A.U.pivot, A.shoulder), D = _a.copy(target).sub(S), d = Math.min(A.la + A.lb - 0.04, Math.max(Math.abs(A.la - A.lb) + 0.4, D.length())); D.normalize();
    const pp = _b.copy(pole).addScaledVector(D, -pole.dot(D)); if (pp.lengthSq() < 1e-6) pp.set(0, -1, 0).addScaledVector(D, D.y); pp.normalize();
    const c = (A.la * A.la + d * d - A.lb * A.lb) / (2 * A.la * d), s = Math.sqrt(Math.max(0, 1 - c * c)), n = _c.crossVectors(D, pp).normalize();
    A.elbow.copy(S).addScaledVector(D, A.la * c).addScaledVector(pp, A.la * s); A.wrist.copy(S).addScaledVector(D, d);
    basis(_d.copy(A.elbow).sub(S), n, _qu).multiply(A.invU); basis(_d.copy(A.wrist).sub(A.elbow), n, _qf).multiply(A.invF);
    if (dir) basis(dir, palm, _qh).multiply(A.invH); else _qh.copy(_qf);
    A.U.q.copy(_q2.copy(this.parts[A.U.parent].wq).invert().multiply(_qu)); A.F.q.copy(_q2.copy(_qu).invert().multiply(_qf)); A.H.q.copy(_q2.copy(_qf).invert().multiply(_qh));
  }
  /** fan the fingers out (degrees between neighbours) and curl them towards the palm */
  fingers(sd, spread, curl) {
    const A = this.arms[sd]; if (!A) return; const n = A.fingers.length, up = _a.crossVectors(A.dir0, A.spread0).normalize();
    A.fingers.forEach((f, i) => { f.q.setFromAxisAngle(up, (i - (n - 1) / 2) * spread * DEG).premultiply(_q.setFromAxisAngle(A.spread0, curl * DEG)); const tip = this.part(f.name + '_tip'); if (tip) tip.q.setFromAxisAngle(A.spread0, curl * 0.9 * DEG); });
  }
}
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0), _qu = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _qh = new THREE.Quaternion();

// ---------------------------------------------------------------- the wyrm's path
export class WyrmPath {
  constructor(bodyLength, segs) {
    this.L = bodyLength; this.segs = segs; this.head = 0; this.length = 1; this.closed = false; this.wiggle = 0.35; this.amp = 1; this._up = V(0, 1, 0);
    this.P = Array.from({ length: segs + 1 }, () => V(0, 0, 0)); this.Q = Array.from({ length: segs + 1 }, () => new THREE.Quaternion());
  }
  /** points: Vector3[] or [x,y,z][] in the order the wyrm travels them. */
  setPoints(points, o = {}) {
    const pts = points.map((p) => (p.isVector3 ? p.clone() : V(...p)));
    this.closed = !!o.closed; const c = new THREE.CatmullRomCurve3(pts, this.closed, 'centripetal'), n = Math.max(600, pts.length * 24), raw = c.getPoints(n);
    const len = [0]; for (let i = 1; i <= n; i++) len.push(len[i - 1] + raw[i].distanceTo(raw[i - 1]));
    this.length = len[n]; const M = this.M = Math.max(16, Math.ceil(this.length / 0.4)), T = this.table = new Float32Array((M + 1) * 3); let k = 0;      // evenly spaced table, so a lookup is one lerp
    for (let j = 0; j <= M; j++) { const s = (j / M) * this.length; while (k < n - 1 && len[k + 1] < s) k++; const f = len[k + 1] > len[k] ? (s - len[k]) / (len[k + 1] - len[k]) : 0; _v.copy(raw[k]).lerp(raw[k + 1], clamp01(f)); T[j * 3] = _v.x; T[j * 3 + 1] = _v.y; T[j * 3 + 2] = _v.z; }
    this.head = o.head != null ? o.head : this.closed ? 0 : this.length;
  }
  _at(s, out) { const T = this.table, M = this.M; let f = (s / this.length) * M; if (this.closed) f = ((f % M) + M) % M; else f = Math.min(M, Math.max(0, f)); const i = Math.min(M - 1, Math.floor(f)), r = f - i, a = i * 3; return out.set(T[a] + (T[a + 3] - T[a]) * r, T[a + 1] + (T[a + 4] - T[a + 1]) * r, T[a + 2] + (T[a + 5] - T[a + 2]) * r); }
  pointAt(s, out, tan) {
    if (tan) { const a = this.closed ? s - 0.6 : Math.min(this.length - 1.2, Math.max(0, s - 0.6)); this._at(a, _b); this._at(a + 1.2, tan).sub(_b).normalize(); }
    this._at(s, out);
    if (!this.closed && (s < 0 || s > this.length)) { const e = s < 0 ? 0 : this.length - 1.2; this._at(e, _b); this._at(e + 1.2, _c).sub(_b).normalize(); out.addScaledVector(_c, s < 0 ? s : s - this.length); }
    return out;
  }
  /** fills the frames from the neck (index 0) to the tail tip. `floor`: keep the spine at least this high. */
  sample(time, floor = 0) {
    const n = this.segs, T = _sT, up = _sU.copy(this._up), side = _sS;
    for (let j = 0; j <= n; j++) {
      const s = (j / n) * this.L, P = this.P[j]; this.pointAt(this.head - s, P, T);
      up.addScaledVector(T, -up.dot(T)); if (up.lengthSq() < 1e-6) up.set(1, 0, 0).addScaledVector(T, -T.x); up.normalize();
      _z.set(0, 1, 0).addScaledVector(T, -T.y); const k = _z.length(); if (k > 0.15) up.lerp(_z.multiplyScalar(1 / k), j === 0 ? 0.06 : 0.14 * k * k).normalize();     // drifts back to upright, without flipping on vertical stretches
      if (j === 0) this._up.copy(up);
      side.crossVectors(up, T).normalize();
      if (this.wiggle) { const env = Math.min(1, s / 14) * Math.min(1, (this.L - s) / 20 + 0.3) * this.amp; P.addScaledVector(side, Math.sin(s * 0.11 - time * 1.3) * this.wiggle * env).addScaledVector(up, Math.sin(s * 0.07 - time * 0.9 + 1.3) * this.wiggle * 0.5 * env); }
      if (P.y < floor) P.y = floor;
      this.Q[j].setFromRotationMatrix(_m.makeBasis(side, up, T)); if (j > 0 && this.Q[j].dot(this.Q[j - 1]) < 0) { const q = this.Q[j]; q.set(-q.x, -q.y, -q.z, -q.w); }
    }
  }
  write(splineP, splineQ) { for (let j = 0; j <= this.segs; j++) { const p = this.P[j], q = this.Q[j]; splineP[j].set(p.x, p.y, p.z, 0); splineQ[j].set(q.x, q.y, q.z, q.w); } }
  /** spine-space point (x side, y up, z along; neck 0, tail -L) to world. Ahead of the neck the neck frame is used rigidly. */
  toWorld(pt, out) { const s = Math.min(this.L, Math.max(0, -pt.z)), f = (s / this.L) * this.segs, i0 = Math.min(this.segs - 1, Math.floor(f)), r = f - i0; _q.copy(this.Q[i0]).slerp(this.Q[i0 + 1], r); out.set(pt.x, pt.y, pt.z + s).applyQuaternion(_q); return out.add(_v.copy(this.P[i0]).lerp(this.P[i0 + 1], r)); }
}
const _sT = V(0, 0, 0), _sU = V(0, 0, 0), _sS = V(0, 0, 0);

// ---------------------------------------------------------------- hit volumes
/** Capsule around the shards of the named parts in the stored pose: { a, b, radius }. rq: the share of shards inside the radius. */
export function fitCapsule(form, ids, o = {}) {
  const d = form.data, n = d.length / 20, set = new Set(ids), pts = [];
  for (let i = 0; i < n; i++) {
    const k = i * 20, s = d[k + 7]; if (!set.has(d[k + 14]) || (i % 3 && s < 0.8 && !o.step)) continue;
    const x = d[k + 3], y = d[k + 4], z = d[k + 5], w = d[k + 6], ex = 2 * (x * z + w * y), ey = 2 * (y * z - w * x), ez = 1 - 2 * (x * x + y * y), m = s < 0.8 ? 1 : Math.min(80, Math.ceil(s * s * 16));      // a long blade counts along its whole length
    for (let j = 0; j < m; j++) { const t = m > 1 ? (j / (m - 1) - 0.5) * s : 0; pts.push(d[k] + ex * t, d[k + 1] + ey * t, d[k + 2] + ez * t); }
  }
  const m = pts.length / 3; if (m < 4) return null;
  const c = V(0, 0, 0); for (let i = 0; i < m; i++) { c.x += pts[i * 3]; c.y += pts[i * 3 + 1]; c.z += pts[i * 3 + 2]; } c.multiplyScalar(1 / m);
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < m; i++) { const x = pts[i * 3] - c.x, y = pts[i * 3 + 1] - c.y, z = pts[i * 3 + 2] - c.z; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
  const ax = o.axis ? o.axis.clone().normalize() : V(0.3, 1, 0.2).normalize();
  if (!o.axis) for (let k = 0; k < 24; k++) ax.set(xx * ax.x + xy * ax.y + xz * ax.z, xy * ax.x + yy * ax.y + yz * ax.z, xz * ax.x + yz * ax.y + zz * ax.z).normalize();      // principal axis by power iteration
  const along = new Float32Array(m), perp = new Float32Array(m);
  for (let i = 0; i < m; i++) { const x = pts[i * 3] - c.x, y = pts[i * 3 + 1] - c.y, z = pts[i * 3 + 2] - c.z, a = x * ax.x + y * ax.y + z * ax.z; along[i] = a; perp[i] = Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a)); }
  along.sort(); perp.sort();
  const r = perp[Math.floor(m * (o.rq ?? 0.8))], lo = along[Math.floor(m * 0.04)], hi = along[Math.floor(m * 0.96)], h = Math.max(0, (hi - lo) / 2 - r * 0.6), mid = (hi + lo) / 2;
  return { a: c.clone().addScaledVector(ax, mid - h), b: c.clone().addScaledVector(ax, mid + h), radius: r };
}
