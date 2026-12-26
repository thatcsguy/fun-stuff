// Static triangle collision: a uniform grid, a capsule controller that floats over steps, and rays for the camera.
import * as THREE from 'three';
import { now } from './slice.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
export class Collider {
  constructor(cell = 1) { this.cell = cell; this.tris = []; this.grid = new Map(); this.stamp = new Int32Array(0); this.tick = 0; this.min = new THREE.Vector3(1e9, 1e9, 1e9); this.max = new THREE.Vector3(-1e9, -1e9, -1e9); this.movers = []; }
  // group: 0 solid, 1 railing (camera ignores it, nobody stands on it, blocks the walker well above its top), 2 closed door, 3 open door
  addMesh(mesh, group = 0, minArea = 0) { return now(this.addMeshS(mesh, group, minArea)); }
  *addMeshS(mesh, group = 0, minArea = 0) {
    mesh.updateWorldMatrix(true, false);
    const p = mesh.geometry.attributes.position, ix = mesh.geometry.index, n = ix ? ix.count : p.count; let added = 0;
    for (let i = 0; i < n; i += 3) {
      if (i % 768 === 0) yield; const g = (k, o) => o.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
      g(0, _a); g(1, _b); g(2, _c);
      const nx = (_b.y - _a.y) * (_c.z - _a.z) - (_b.z - _a.z) * (_c.y - _a.y), ny = (_b.z - _a.z) * (_c.x - _a.x) - (_b.x - _a.x) * (_c.z - _a.z), nz = (_b.x - _a.x) * (_c.y - _a.y) - (_b.y - _a.y) * (_c.x - _a.x), l = Math.hypot(nx, ny, nz);
      if (l < 1e-9 || l * .5 < minArea) continue;
      const T = { ax: _a.x, ay: _a.y, az: _a.z, bx: _b.x, by: _b.y, bz: _b.z, cx: _c.x, cy: _c.y, cz: _c.z, nx: nx / l, ny: ny / l, nz: nz / l, g: group, on: true }; this.add(T); added++;
      if (group === 1 && Math.abs(ny / l) < .5) for (const u of [.6, 1.2, 1.8]) this.add({ ...T, ay: T.ay + u, by: T.by + u, cy: T.cy + u, air: true }); // felt by the walker only, never by rays
    }
    return added;
  }
  add(t) {
    const i = this.tris.length; this.tris.push(t); const s = this.cell, F = Math.floor;
    const x0 = Math.min(t.ax, t.bx, t.cx), x1 = Math.max(t.ax, t.bx, t.cx), y0 = Math.min(t.ay, t.by, t.cy), y1 = Math.max(t.ay, t.by, t.cy), z0 = Math.min(t.az, t.bz, t.cz), z1 = Math.max(t.az, t.bz, t.cz);
    this.min.min(_a.set(x0, y0, z0)); this.max.max(_a.set(x1, y1, z1));
    // thin slabs: keep only the cells the plane really crosses
    for (let x = F(x0 / s); x <= F(x1 / s); x++) for (let y = F(y0 / s); y <= F(y1 / s); y++) for (let z = F(z0 / s); z <= F(z1 / s); z++) {
      const d = (x + .5) * s * t.nx + (y + .5) * s * t.ny + (z + .5) * s * t.nz - (t.ax * t.nx + t.ay * t.ny + t.az * t.nz);
      if (Math.abs(d) > s * .5 * (Math.abs(t.nx) + Math.abs(t.ny) + Math.abs(t.nz)) + 1e-4) continue;
      const k = this.key(x, y, z); if (k < 0) continue; let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(i);
    }
  }
  // small-integer keys: x and z within 1024 cells of the origin, y within 128
  key(x, y, z) { return y < -128 || y > 127 || x < -1024 || x > 1023 || z < -1024 || z > 1023 ? -1 : (x + 1024) * 524288 + (y + 128) * 2048 + (z + 1024); }
  setGroup(g, on) { for (const t of this.tris) if (t.g === g) t.on = on; }
  query(x0, y0, z0, x1, y1, z1, out) {
    out.length = 0; if (this.stamp.length < this.tris.length) this.stamp = new Int32Array(this.tris.length); const k = ++this.tick, s = this.cell, F = Math.floor; if (!(x1 - x0 < 64 * s && y1 - y0 < 64 * s && z1 - z0 < 64 * s)) return out; // nobody is that big: a number has gone wrong
    for (let x = F(x0 / s); x <= F(x1 / s); x++) for (let y = F(y0 / s); y <= F(y1 / s); y++) for (let z = F(z0 / s); z <= F(z1 / s); z++) { const c = this.grid.get(this.key(x, y, z)); if (c) for (const i of c) if (this.stamp[i] !== k) { this.stamp[i] = k; if (this.tris[i].on) out.push(this.tris[i]); } }
    for (const m of this.movers) if (m.on) m.query(x0, y0, z0, x1, y1, z1, out);
    return out;
  }
  // nearest hit along a ray. skip: predicate on triangle
  ray(ox, oy, oz, dx, dy, dz, len, skip) {
    const s = this.cell, F = Math.floor; let best = Math.min(len, 4096 * s) /* the grid is 2048 cells wide: a ray with no end would walk on for ever */, hit = null; const k = ++this.tick; if (this.stamp.length < this.tris.length) this.stamp = new Int32Array(this.tris.length);
    let x = F(ox / s), y = F(oy / s), z = F(oz / s); const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ix = dx ? 1 / Math.abs(dx) : 1e9, iy = dy ? 1 / Math.abs(dy) : 1e9, iz = dz ? 1 / Math.abs(dz) : 1e9;
    let tx = (dx > 0 ? (x + 1) * s - ox : ox - x * s) * ix, ty = (dy > 0 ? (y + 1) * s - oy : oy - y * s) * iy, tz = (dz > 0 ? (z + 1) * s - oz : oz - z * s) * iz, t = 0;
    while (t <= best) {
      const c = this.grid.get(this.key(x, y, z));
      if (c) for (const i of c) {
        if (this.stamp[i] === k) continue; this.stamp[i] = k; const T = this.tris[i]; if (!T.on || T.air || (skip && skip(T))) continue;
        const dn = dx * T.nx + dy * T.ny + dz * T.nz; if (Math.abs(dn) < 1e-7) continue;
        const h = ((T.ax - ox) * T.nx + (T.ay - oy) * T.ny + (T.az - oz) * T.nz) / dn; if (h < 0 || h >= best) continue;
        const px = ox + dx * h, py = oy + dy * h, pz = oz + dz * h;
        if (inTri(px, py, pz, T)) { best = h; hit = T; }
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += s * ix; } else if (ty < tz) { y += sy; t = ty; ty += s * iy; } else { z += sz; t = tz; tz += s * iz; }
    }
    for (const m of this.movers) if (m.on) { const h = m.c.ray(ox - m.off.x, oy - m.off.y, oz - m.off.z, dx, dy, dz, best, skip); if (h) { best = h.d; hit = h.t; } }
    return hit ? { d: best, t: hit } : null;
  }
  ground(x, y, z, down, skip) { const h = this.ray(x, y, z, 0, -1, 0, down, (t) => Math.abs(t.ny) < .5 || (skip && skip(t))); return h ? { y: y - h.d, n: h.t } : null; }
}
// Collision that slides as one piece: a gate, a lift, the whale's back. Built where it stands closed, then moved by `off`.
// The walker is carried along by the mover it stands on.
// What is solid to the eye, roughly: a grid of filled cells made from the scenery itself, for asking whether a camera could see something.
export class Voxels {
  constructor(min, max, s = .4) { this.s = s; this.o = min.clone(); const d = this.d = [0, 1, 2].map((i) => Math.max(1, Math.ceil((max.getComponent(i) - min.getComponent(i)) / s))); while (d[0] * d[1] * d[2] > 9e7) { this.s *= 1.3; for (let i = 0; i < 3; i++) d[i] = Math.ceil(d[i] / 1.3); } this.b = new Uint32Array((d[0] * d[1] * d[2] >> 5) + 1); }
  set(x, y, z) { const s = this.s, d = this.d, i = (x - this.o.x) / s | 0, j = (y - this.o.y) / s | 0, k = (z - this.o.z) / s | 0; if (i < 0 || j < 0 || k < 0 || i >= d[0] || j >= d[1] || k >= d[2]) return; const n = i + d[0] * (j + d[1] * k); this.b[n >> 5] |= 1 << (n & 31); }
  get(x, y, z) { const s = this.s, d = this.d, i = (x - this.o.x) / s | 0, j = (y - this.o.y) / s | 0, k = (z - this.o.z) / s | 0; if (x < this.o.x || y < this.o.y || z < this.o.z || i >= d[0] || j >= d[1] || k >= d[2]) return false; const n = i + d[0] * (j + d[1] * k); return (this.b[n >> 5] >>> (n & 31) & 1) === 1; }
  addMesh(o) { now(this.addMeshS(o)); }
  *addMeshS(o) {
    const g = o.geometry, P = g.attributes.position, I = g.index, m = o.matrixWorld.elements, n = P.count, W = new Float32Array(n * 3), h = this.s * .8; for (let i = 0; i < n; i++) { if ((i & 4095) === 4095) yield; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); W[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; W[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; W[i * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
    const N = I ? I.count : n; for (let t = 0; t < N; t += 3) { if (t % 1536 === 0) yield; const a = (I ? I.getX(t) : t) * 3, b = (I ? I.getX(t + 1) : t + 1) * 3, c = (I ? I.getX(t + 2) : t + 2) * 3, ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2], K = Math.min(400, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / h)) || 1;
      if (K === 1) { this.set(W[a] + (ux + vx) / 3, W[a + 1] + (uy + vy) / 3, W[a + 2] + (uz + vz) / 3); continue; } for (let i = 0; i <= K; i++) for (let j = 0; j <= K - i; j++) { const u = i / K, v = j / K; this.set(W[a] + ux * u + vx * v, W[a + 1] + uy * u + vy * v, W[a + 2] + uz * u + vz * v); } }
  }
  // is there something between a and b, not counting the first `near` and the last `far` metres
  blocked(a, b, near = 0, far = 0) { const L = a.distanceTo(b), h = this.s * .5; for (let t = near; t < L - far; t += h) { const k = t / L; if (this.get(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k)) return true; } return false; }
}
export class Mover {
  constructor(cell = 1) { this.c = new Collider(cell); this.off = new THREE.Vector3(); this.on = true; this.shift = []; this.at = new THREE.Vector3(NaN, 0, 0); }
  addMesh(mesh, group = 0, minArea = 0) { const i = this.c.tris.length; this.c.addMesh(mesh, group, minArea); for (let k = i; k < this.c.tris.length; k++) this.c.tris[k].mv = this; this.at.x = NaN; }
  add(t) { t.mv = this; this.c.add(t); this.at.x = NaN; }
  query(x0, y0, z0, x1, y1, z1, out) {
    const o = this.off, T = this.c.tris; if (x1 < this.c.min.x + o.x || x0 > this.c.max.x + o.x || y1 < this.c.min.y + o.y || y0 > this.c.max.y + o.y || z1 < this.c.min.z + o.z || z0 > this.c.max.z + o.z) return;
    if (!this.at.equals(o) || this.shift.length !== T.length) { this.at.copy(o); this.shift = T.map((t) => ({ ...t, ax: t.ax + o.x, bx: t.bx + o.x, cx: t.cx + o.x, ay: t.ay + o.y, by: t.by + o.y, cy: t.cy + o.y, az: t.az + o.z, bz: t.bz + o.z, cz: t.cz + o.z })); }
    for (const t of this.shift) if (t.on && Math.min(t.ax, t.bx, t.cx) <= x1 && Math.max(t.ax, t.bx, t.cx) >= x0 && Math.min(t.ay, t.by, t.cy) <= y1 && Math.max(t.ay, t.by, t.cy) >= y0 && Math.min(t.az, t.bz, t.cz) <= z1 && Math.max(t.az, t.bz, t.cz) >= z0) out.push(t);
  }
}
function inTri(px, py, pz, T) {
  const e = (ax, ay, az, bx, by, bz) => { const ux = bx - ax, uy = by - ay, uz = bz - az, vx = px - ax, vy = py - ay, vz = pz - az; return (uy * vz - uz * vy) * T.nx + (uz * vx - ux * vz) * T.ny + (ux * vy - uy * vx) * T.nz; };
  return e(T.ax, T.ay, T.az, T.bx, T.by, T.bz) >= -1e-6 && e(T.bx, T.by, T.bz, T.cx, T.cy, T.cz) >= -1e-6 && e(T.cx, T.cy, T.cz, T.ax, T.ay, T.az) >= -1e-6;
}
// closest point on triangle to p (Ericson)
function closest(px, py, pz, T, o) {
  const abx = T.bx - T.ax, aby = T.by - T.ay, abz = T.bz - T.az, acx = T.cx - T.ax, acy = T.cy - T.ay, acz = T.cz - T.az, apx = px - T.ax, apy = py - T.ay, apz = pz - T.az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) return o.set(T.ax, T.ay, T.az);
  const bpx = px - T.bx, bpy = py - T.by, bpz = pz - T.bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return o.set(T.bx, T.by, T.bz);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return o.set(T.ax + abx * v, T.ay + aby * v, T.az + abz * v); }
  const cpx = px - T.cx, cpy = py - T.cy, cpz = pz - T.cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return o.set(T.cx, T.cy, T.cz);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return o.set(T.ax + acx * w, T.ay + acy * w, T.az + acz * w); }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return o.set(T.bx + (T.cx - T.bx) * w, T.by + (T.cy - T.by) * w, T.bz + (T.cz - T.bz) * w); }
  const k = 1 / (va + vb + vc), v = vb * k, w = vc * k; return o.set(T.ax + abx * v + acx * w, T.ay + aby * v + acy * w, T.az + abz * v + acz * w);
}

const list = [], q = new THREE.Vector3(), rail = (t) => t.g === 1;
const LIP = .37, slid = { x: 0, z: 0 }, STEP = .2, R = .27, H = 1.0, GRAV = 9.8;
// The hop is wide and floaty but no higher than a plain one would be, so it clears gaps generously and railings never.
// HOP_G is weaker gravity for the hop only: walking off an edge falls at full weight. CARRY pushes a walking hop forward. GRACE is how long after an edge a hop still counts.
const RISE = .386, HOP_G = 7.2, HOP_V = Math.sqrt(2 * HOP_G * RISE), CARRY = 1.4, CARRY_MAX = 2.45, GRACE = .2;
export class Walker {
  constructor(col) { this.col = col; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.grounded = false; this.air = 0; this.coyote = 0; this.buffer = 0; this.safe = []; this.safeT = 0; this.gn = new THREE.Vector3(0, 1, 0); this.fallFrom = 0; this.landed = 0; this.fell = false; this.mv = null; this.mvAt = new THREE.Vector3(); this.stp = STEP; this.push = this.lipT = this.slipT = this.jam = 0; this.jamD = 0; this.jamAt = new THREE.Vector3(); this.side = 1; }
  place(p) { this.p.copy(p); this.v.set(0, 0, 0); const g = this.col.ground(p.x, p.y + .5, p.z, 4, rail); if (g) this.p.y = g.y; this.safe = [this.p.clone()]; this.fallFrom = this.p.y; this.grounded = true; this.air = 0; this.fell = false; this.float = false; this.mv = null; }
  probe(up) { // highest floor under a small footprint
    let y = -1e9, n = null, hits = 0; const px = this.p.x, pz = this.p.z, py = this.p.y + this.stp + .03;
    for (let i = 0; i < 5; i++) { const a = i * Math.PI / 2 + .4, r = i ? .13 : 0; const g = this.col.ground(px + Math.cos(a) * r, py, pz + Math.sin(a) * r, this.stp + .03 + up, rail); if (g) { hits++; if (g.y > y) { y = g.y; n = g.n; } } }
    return n ? { y, n, hits } : null;
  }
  step(dt, wish, jump) {
    if (this.mv && this.grounded && this.mv.on) { const o = this.mv.off, a = this.mvAt; this.p.x += o.x - a.x; this.p.y += o.y - a.y; this.p.z += o.z - a.z; this.fallFrom = this.p.y; a.copy(o); }
    if (jump) this.buffer = .14; this.buffer -= dt; this.coyote -= dt;
    const n = Math.max(1, Math.ceil(dt * Math.max(4, this.v.length()) / .06)); this.landed = 0; this.out = false;
    const x0 = this.p.x, z0 = this.p.z; for (let i = 0; i < n; i++) this.sub(dt / n, wish); this.help(dt, wish, x0, z0);
    if (this.grounded) {
      this.safeT += dt; if (this.safeT > .22) { const s = this.probe(.12); if (s && s.hits === 5 && !this.mv && this.clear()) { this.safe.push(this.p.clone()); if (this.safe.length > 6) this.safe.shift(); } this.safeT = 0; }
    }
    this.fell = this.out || !this.grounded && (this.air > 2.2 || (this.fallFrom - this.p.y > 1.25 && !this.col.ground(this.p.x, this.p.y + .1, this.p.z, .9, rail))); // a long hop down steps is about to land, not falling
  }
  // is there room for the robot to stand here?
  free(x, z) {
    const y = this.p.y; this.col.query(x - R, y + STEP, z - R, x + R, y + H, z + R, list); for (const t of list) for (let s = 0; s < 3; s++) { const cy = y + STEP + R + (H - STEP - 2 * R) * s * .5; closest(x, cy, z, t, q); if (Math.hypot(x - q.x, cy - q.y, z - q.z) < R - .02) return false; } return !!this.col.ground(x, y + .4, z, .8, rail);
  }
  // A player who pushes and gets nowhere: round a post or a sitting robot, over a low lip, and in the end back to the last good floor
  help(dt, wish, x0, z0) {
    this.lipT -= dt; this.slipT -= dt; this.stp = this.lipT > 0 ? LIP : STEP; const w = Math.hypot(wish.x, wish.z); if (w < .3 || !this.grounded || this.mv) { this.push = 0; if (w < .3) this.jam = Math.max(0, this.jam - dt * 2); return; }
    const dx = wish.x / w, dz = wish.z / w, went = ((this.p.x - x0) * dx + (this.p.z - z0) * dz) / dt, p = this.p; if (p.distanceToSquared(this.jamAt) > 1) { this.jamAt.copy(p); this.jam = this.jamD = 0; }
    if (went > w * .3) { this.push = Math.max(0, this.push - dt); return; }
    if (this.v.x * dx + this.v.z * dz < -.02 || this.free(p.x + dx * .12, p.z + dz * .12)) { this.push = 0; return; } /* only turning round, or only slow to start: nothing is in the way */ this.push += dt;
    if (this.slipT <= 0 && this.push > .07) for (const d of [.3, .5, .7]) { let ok = 0; for (const s of [this.side, -this.side]) { const ax = p.x - dz * s * d, az = p.z + dx * s * d; if (this.free(ax, az) && this.free(ax + dx * .45, az + dz * .45) && this.free(ax + dx * .8, az + dz * .8)) { ok = s; break; } } if (ok) { this.side = ok; this.slipT = .14; break; } }
    if (this.push > .45 && this.slipT <= 0) { let g = null; for (const r of [.3, .4, .5]) { const k = this.col.ground(p.x + dx * r, p.y + LIP + .02, p.z + dz * r, LIP + .02 - STEP * .6, rail); if (k && Math.abs(k.n.ny) > .72 && (!g || k.y > g.y)) g = k; } if (g && g.y - p.y > STEP * .6) { this.lipT = .5; this.push = 0; } }
    this.jam += dt; this.jamD |= 1 << (((Math.atan2(dx, dz) / Math.PI + 1) * 4 | 0) & 7); let n = 0; for (let b = this.jamD; b; b &= b - 1) n++; if (this.jam > 6 && n > 3) { this.jam = this.jamD = 0; this.fell = this.out = true; }
  }
  clear() { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; if (!this.col.ground(this.p.x + Math.cos(a) * .45, this.p.y + .4, this.p.z + Math.sin(a) * .45, .75, rail)) return false; } return true; }
  respawn() { const s = this.safe.length > 2 ? this.safe[this.safe.length - 2] : this.safe[0]; this.p.copy(s); this.v.set(0, 0, 0); this.grounded = true; this.air = 0; this.fell = this.float = false; this.mv = null; this.fallFrom = s.y; this.safe = [s.clone()]; }
  sub(dt, want) {
    let wish = want; if (this.slipT > 0) { const s = this.side; wish = slid; wish.x = want.x * .35 - want.z * s * .9; wish.z = want.z * .35 + want.x * s * .9; }
    const v = this.v, p = this.p, k = 1 - Math.exp(-dt * (this.grounded ? 11 : 3.2));
    const start = this.buffer > 0 && (this.grounded || this.coyote > 0), w = Math.hypot(wish.x, wish.z), c = (start || this.float) && w > .01 ? Math.max(1, Math.min(CARRY, CARRY_MAX / w)) : 1, kk = start ? Math.max(k, .8) : k;
    v.x += (wish.x * c - v.x) * kk; v.z += (wish.z * c - v.z) * kk;
    if (start) { v.y = HOP_V; this.float = true; this.hopY = this.fallFrom; this.grounded = false; this.coyote = 0; this.buffer = 0; this.air = .001; this.hop = true; }
    if (!this.grounded) { if (this.float && p.y < this.hopY - .3) this.float = false; v.y = Math.max(-14, v.y - (this.float ? HOP_G : GRAV) * dt); }
    p.x += v.x * dt; p.z += v.z * dt; if (!this.grounded) p.y += v.y * dt;
    // capsule against walls: the lowest STEP metres are left to the ground probe
    for (let it = 0; it < 4; it++) {
      let moved = false; const y0 = p.y + this.stp + R, y1 = p.y + H - R;
      this.col.query(p.x - R, p.y + this.stp, p.z - R, p.x + R, p.y + H, p.z + R, list);
      for (const t of list) for (let s = 0; s < 3; s++) {
        const cy = y0 + (y1 - y0) * s * .5; closest(p.x, cy, p.z, t, q);
        const dx = p.x - q.x, dy = cy - q.y, dz = p.z - q.z, d = Math.hypot(dx, dy, dz); if (d >= R || d < 1e-6) continue;
        const e = R - d, nx = dx / d, ny = dy / d, nz = dz / d;
        if (this.grounded && ny > .2 && Math.abs(t.ny) > .6) continue;                 // floor or ramp ahead: the probe lifts us over it
        if (this.grounded) { const h = Math.hypot(nx, nz); if (h > .15) { p.x += nx / h * e; p.z += nz / h * e; } } else { p.x += nx * e; p.y += ny * e; p.z += nz * e; if (ny < -.5 && v.y > 0) v.y = 0; }
        const vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= nx * vn; v.z -= nz * vn; } moved = true;
      }
      if (!moved) break;
    }
    const was = this.grounded, g = v.y <= .01 || was ? this.probe(was ? .22 : .02) : null;
    if (g && g.y > p.y - (was ? .22 : .02) && Math.abs(g.n.ny) > .72) {
      if (!was) { this.landed = -v.y; this.air = 0; }
      const lift = g.y - p.y; p.y = was && lift > 0 ? p.y + lift * Math.min(1, dt * 22) + Math.max(0, lift - this.stp) : was ? p.y + lift * Math.min(1, dt * 28) : g.y;
      v.y = 0; this.grounded = true; if ((g.n.mv || null) !== this.mv) { this.mv = g.n.mv || null; if (this.mv) this.mvAt.copy(this.mv.off); } this.float = false; this.coyote = GRACE; this.fallFrom = p.y; this.gn.set(g.n.nx, g.n.ny, g.n.nz); if (this.gn.y < 0) this.gn.negate();
    } else { if (was) { this.grounded = false; this.fallFrom = p.y; } this.air += dt; this.fallFrom = Math.max(this.fallFrom, p.y - .05); }
  }
}
