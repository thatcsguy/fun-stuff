// Over-the-shoulder camera with soft collision, plus fixed and moving shots.
//
//   cut(shot)            go to a shot at once; cut(null) goes back to the player
//   ease(shot, T)        the same without a cut: glide there in T seconds. If a wall is in the way it becomes a cut
//   focus = () => point  turn toward something; the player's own look input takes over again at once
//   track = (cam, dt)    somebody else places the camera
//
// shot: { pos, quat, fov, push }   push: metres a second forward
//       { ..., to: shot, T }       a slow move from one frame to another
//       { ..., look: () => point } keep looking at something that moves
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, angDelta } from './glsl.js';
import { now } from './slice.js';

// distance from a point to a triangle
const near = (px, py, pz, T) => {
  const seg = (ax, ay, az, bx, by, bz) => { const x = bx - ax, y = by - ay, z = bz - az, t = clamp(((px - ax) * x + (py - ay) * y + (pz - az) * z) / (x * x + y * y + z * z || 1)); return Math.hypot(px - ax - x * t, py - ay - y * t, pz - az - z * t); };
  const h = (px - T.ax) * T.nx + (py - T.ay) * T.ny + (pz - T.az) * T.nz, x = px - T.nx * h, y = py - T.ny * h, z = pz - T.nz * h, e = (ax, ay, az, bx, by, bz) => ((by - ay) * (z - az) - (bz - az) * (y - ay)) * T.nx + ((bz - az) * (x - ax) - (bx - ax) * (z - az)) * T.ny + ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) * T.nz;
  if (e(T.ax, T.ay, T.az, T.bx, T.by, T.bz) >= 0 && e(T.bx, T.by, T.bz, T.cx, T.cy, T.cz) >= 0 && e(T.cx, T.cy, T.cz, T.ax, T.ay, T.az) >= 0) return Math.abs(h); return Math.min(seg(T.ax, T.ay, T.az, T.bx, T.by, T.bz), seg(T.bx, T.by, T.bz, T.cx, T.cy, T.cz), seg(T.cx, T.cy, T.cz, T.ax, T.ay, T.az));
};
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

export class CameraRig {
  constructor(stage, cols) {
    this.s = stage; this.cols = cols; this.yaw = 0; this.pitch = -.08; this.dist = 2.45; this.cur = 2.45; this.side = .5; this.pour = 0; this.piv = new THREE.Vector3(); this.fov = 56; this.pull = 0; this.shot = null; this.idle = 0; this.f = new THREE.Vector3(); this.want = new THREE.Vector3(); this.trauma = 0; this.t = 0; this.nudge = null; this.sideCur = .42; this.focus = null; this.track = null; this.fovT = 0;
    this.from = null; this.fovCur = 56; this.hand = 1; this.handT = 0; this.walk = null; this.shove = 0; this.ramp = 0; this.was = null; 
  }
  // A cramped spot with its own framing: a high corner of the room, easing into the shoulder view as the robot walks out.
  setNook(at, yaw, o) { const s = Math.sin(yaw), c = Math.cos(yaw); this.nook = { ...o, at: at.clone(), p: new THREE.Vector3(at.x - s * o.back - c * o.side, at.y + o.height, at.z - c * o.back + s * o.side) }; }
  // behind the robot, now. soft: leave the picture alone, because the camera is about to glide here
  snap(p, yaw, soft) { this.nw = null; this.fresh = true; this.yaw = yaw; this.pitch = -.12; this.piv.set(p.x, p.y + 1.14, p.z); this.cur = soft ? this.dist : 1.4; this.fovCur = this.fov; this.hand = 1; if (!soft) { this.from = null; this.s.cut(); } }
  // turn toward something without a cut. focus: a function returning a point, or null
  steer(dt, k = 2.2) { const T = this.focus(), a = this.piv, d = this.want.set(T.x - a.x, T.y - a.y, T.z - a.z), y = Math.atan2(d.x, d.z), h = Math.hypot(d.x, d.z); this.ramp = Math.min(1, this.ramp + dt * 1.6); k *= this.ramp; this.yaw += angDelta(this.yaw, y) * (1 - Math.exp(-dt * k)); this.pitch = damp(this.pitch, clamp(Math.atan2(d.y, h) * .85, -.7, .8), k, dt); }
  look(dx, dy, dt) {
    if (this.focus) {
      // Leading the eye is an offer: a real push on the mouse or stick (idle is 0 when something else steers the view) and the player has it back.
      if (this.focus !== this.was) { this.was = this.focus; this.shove = this.ramp = 0; } const mv = Math.abs(dx) + Math.abs(dy); if (mv > .0004) this.shove += mv; else if (this.idle === 0) this.shove += .03;
      if (this.shove > .09) { this.focus = null; this.walk = null; } else { this.steer(dt); this.idle = 1; return; }
    }
    this.walk = null; if (Math.abs(dx) + Math.abs(dy) > .0004) this.idle = 0; else this.idle += dt; this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.05, 1.15);
  }
  forward(o) { return o.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  cut(shot) { this.shot = shot ? { ...shot, t: 0 } : null; this.from = null; this.s.cut(); }
  ease(shot, T = 1.3) { const c = this.s.camera; this.from = { pos: c.position.clone(), quat: c.quaternion.clone(), fov: c.fov, t: 0, T, ok: false }; this.shot = shot ? { ...shot, t: 0 } : null; }
  // the last step of a frame: part of the way from where the camera was when ease was called
  blend(cam, dt) {
    const F = this.from; if (!F) return; if (!F.ok) { F.ok = true; const d = _p.subVectors(cam.position, F.pos), L = d.length(); if (L > .3) { d.multiplyScalar(1 / L); if (L > 14 || this.cast(F.pos, d.x, d.y, d.z, L) < L - .15) { this.from = null; this.s.cut(); return; } } }
    F.t += dt; const k = smooth(0, 1, F.t / F.T); if (F.t >= F.T) { this.from = null; return; } cam.position.lerpVectors(F.pos, _p.copy(cam.position), k); _q.copy(cam.quaternion); cam.quaternion.copy(F.quat).slerp(_q, k); cam.fov = lerp(F.fov, cam.fov, k); cam.updateProjectionMatrix();
  }
  // Things the rays do not know: lamps, globes and closed gates as boxes, and (indoors, where the scenery is close) every small piece on the walls as a fine grid
  learn(z) { now(this.learnS(z)); }
  *learnS(z) { // js/main.js goes through it in small steps while loading
    this.zn = z; this.boxes = []; this.fine = null; if (!z || !z.root) return; const add = (o, pad, gate) => { const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return; if (b.max.x - b.min.x > 3.5 || b.max.z - b.min.z > 3.5) return; this.boxes.push({ b: b.expandByScalar(pad), gate }); };
    for (const k in z.light || {}) if (z.light[k].node) add(z.light[k].node, .13); for (const k in z.gates || {}) { const G = z.gates[k]; if (!G.lift && !G.open) for (const o of G.vis || []) add(o, .16, G); } z.root.traverse((o) => { if (/^globe_\d+$/.test(o.name)) add(o, .12); });
    if (z.def.id !== 'observatory') return; const F = this.fine = new Set(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], put = (x, y, w) => F.add(this.cell(x, y, w)); z.root.updateMatrixWorld(true); const all = []; z.root.traverse((o) => all.push(o));
    const grid = function* (o) { if (!o.isMesh || !/^(kit|way|room|art|props|snack)_/.test(o.name) || /_marks$/.test(o.name) || o.userData.vista) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { if (i % 1536 === 0) yield; for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); if (v[0].distanceToSquared(v[1]) > .16 || v[0].distanceToSquared(v[2]) > .16) continue; put((v[0].x + v[1].x + v[2].x) / 3, (v[0].y + v[1].y + v[2].y) / 3, (v[0].z + v[1].z + v[2].z) / 3); } }; for (const o of all) yield* grid(o);
  }
  cell(x, y, z) { return (Math.floor(x * 5) + 512) * 1048576 + (Math.floor(y * 5) + 512) * 1024 + (Math.floor(z * 5) + 512); }
  // Out of doors much of the stonework has no collision, because nobody can walk to it: gate piers, for one. There the zone's rough grid of everything visible is asked instead.
  // Only thick things count, half a metre or more along the line of sight: not rails, twigs or lanterns, nor the ground itself.
  thick(x, y, z, a, b, c) {
    const X = this.zn && this.zn.vox; if (!X) return false; const dx = a - x, dy = b - y, dz = c - z, L = Math.hypot(dx, dy, dz) || 1; let run = 0, at = 0; for (let t = .5; t <= L; t += .1) { const k = t / L; if (X.get(x + dx * k, y + dy * k, z + dz * k) && !this.known(x + dx * k, z + dz * k)) { if (!run) at = t; run += .1; } else run = 0; if (run > .5 || (run > .25 && t + .1 > L)) { const m = (at + t) / 2 / L, h = this.cols[0].ground(x + dx * m, y + dy * m + .3, z + dz * m, 1.1); if (!h || y + dy * m - h.y > .75) return true; run = 0; } } return false;
  }
  known(x, z) { for (const { b, gate } of this.boxes) if (!gate && x > b.min.x - .3 && x < b.max.x + .3 && z > b.min.z - .3 && z < b.max.z + .3) return true; return false; } // a lamp: its own box says it better
  // is the camera clear of everything here?
  open(x, y, z, r = .19) {
    for (const { b, gate, me } of this.boxes) if (!me && x > b.min.x && x < b.max.x && y > b.min.y && y < b.max.y && z > b.min.z && z < b.max.z && !(gate && gate.open)) return false; const L = this.list || (this.list = []); this.cols[0].query(x - r, y - r, z - r, x + r, y + r, z + r, L); for (const t of L) if (!t.air && near(x, y, z, t) < r) return false;
    if (this.fine && r > .1) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) if (i * i + j * j + k * k < 2 && this.fine.has(this.cell(x + i * .14, y + j * .14, z + k * .14))) return false; return true;
  }
  cast(p, dx, dy, dz, len) { let d = len; for (const c of this.cols) { const h = c.ray(p.x, p.y, p.z, dx, dy, dz, d, (t) => t.g === 1); if (h) d = Math.min(d, h.d); } return d; }
  // How far back the camera can stand if it looks along this heading. Walls, and rails with room on the robot's side of them, set the distance; a lamp or a post in the way is looked over
  // instead (this.up: how much higher that takes), unless the place is too low or narrow for that.
  reach(yaw, pit, side, D, p) {
    const c = Math.cos(pit), fx = Math.sin(yaw) * c, fy = Math.sin(pit), fz = Math.cos(yaw) * c, rx = -Math.cos(yaw), rz = Math.sin(yaw), a = this.piv, ox = a.x + rx * side, oy = a.y, oz = a.z + rz * side, C0 = this.cols[0], q = this._o || (this._o = {}), wall = (t) => t.g === 1; let d = D; this.up = 0;
    { let a = 9, b = 9, mid = 9; for (const k of [0, .16, -.16]) { q.x = ox + rx * k; q.y = oy; q.z = oz + rz * k; const h = this.cast(q, -fx, -fy, -fz, D + .12) - .12; if (!k) mid = h; if (h < a) { b = a; a = h; } else if (h < b) b = h; } d = Math.min(d, a < .7 && mid > a ? Math.min(b, .7) : a); } // one corner beside the line is not a wall across it
    { const rail = (t) => t.g !== 1, by = p.y + .55, vx = ox - fx * d - a.x, vy = oy - fy * d - by, vz = oz - fz * d - a.z, L = Math.hypot(vx, vy, vz) || 1, u = C0.ray(ox, oy, oz, -fx, -fy, -fz, d, rail), b = C0.ray(a.x, by, a.z, vx / L, vy / L, vz / L, L, rail), h = Math.min(u ? u.d : 9, b ? b.d / L * d : 9); if (h < d && h - .24 > 1.15) d = h - .24; }
    if (!this.boxes) return d; const up = (this.lift || 0) * (this.tight || 0), free = (e, u = 0, eye = .62, r = .19) => { const x = ox - fx * e, y = Math.max(oy - fy * e, Math.min(p.y + .3, oy)) + up + u, z = oz - fz * e, X = x - a.x, Y = y - p.y - eye, Z = z - a.z, L = Math.hypot(X, Y, Z) || 1; return this.open(x, y, z, r) && !C0.ray(a.x, p.y + eye, a.z, X / L, Y / L, Z / L, L, wall) && (e < .95 || !this.thick(a.x, p.y + 1, a.z, x, y, z)); };
    if (d < 1.5 && fy < .25 && !(this.nar > .5)) for (const u of [.4, .7, 1.1]) { if (C0.ray(ox, oy, oz, 0, 1, 0, u + .2, wall)) break; let e = D; for (const k of [0, .16, -.16]) { q.x = ox + rx * k; q.y = oy + u; q.z = oz + rz * k; e = Math.min(e, this.cast(q, -fx, -fy, -fz, D + .12) - .12); } if (e < 1.7) continue; while (e > 1.6 && !free(e, u, .95)) e -= .2; if (e > 1.6) { this.up = u; return e; } } // not a wall but a post or a lamp: its top is lower than that
    if (d < 1.5 && !(this.nar > .5)) { let e = D; for (const k of [.45, -.45]) { q.x = ox + rx * k; q.y = oy; q.z = oz + rz * k; e = Math.min(e, this.cast(q, -fx, -fy, -fz, D + .12) - .12); } while (e > 1.6 && !this.open(ox - fx * e, Math.max(oy - fy * e, p.y + .3), oz - fz * e)) e -= .2; if (e > 1.6) return e; } // tall, but thin: it goes by in front of the lens, which is better than a lurch
    const e0 = Math.min(d, Math.max(this.cur, 1.1)); if (free(e0) && (d - e0 < .2 || free(d))) return d;
    if (fy < .25 && d > .9) for (const u of [.3, .55, .8, 1.1]) { const h = C0.ray(ox - fx * e0, oy - fy * e0, oz - fz * e0, 0, 1, 0, u + .2, wall); if (h) break; if (free(e0, u)) { this.up = u; return d; } }
    for (let e = d; e > .45; e -= e > .9 ? .15 : .08) if (free(e)) return e;
    for (let e = Math.min(d, .95); e > .3; e -= .08) if (free(e, 0, .62, .07)) return e; /* rubble, a cable, somebody's elbow: brushing past it is better than ending up inside the robot */ for (let e = Math.min(d, .45); e > .2; e -= .08) if (free(e)) return e; return clamp(d, .12, .42);
  }
  // One distance for the place, not one for every direction: the clearances all the way round the robot (a few of them measured again each frame) say how close the camera has to be to turn here
  // without moving. Between two walls it is simply that. Elsewhere it is the least of those near the present heading, those further round counting less and less. Returns [distance, how narrow 0..1, how much to rise]
  round(pit, side, D, p) {
    const N = 24, R = this.ring || (this.ring = new Float32Array(N)), U = this.ups || (this.ups = new Float32Array(N)), n = this.fresh ? N : 2; for (let i = 0; i < n; i++) { this.at = ((this.at || 0) + 5) % N; R[this.at] = this.reach(this.at / N * 6.28319, pit, side, D, p); U[this.at] = this.up; }
    let w = 9, m = 9, h = 0; for (let i = 0; i < N; i++) { if (i < N / 2) w = Math.min(w, Math.max(.35, R[i]) + Math.max(.35, R[i + N / 2])); const a = Math.abs(angDelta(this.yaw, i / N * 6.28319)); if (a < .4) h = Math.max(h, U[i]); if (a < 1.48) m = Math.min(m, Math.max(.55, R[i]) * (1 + .2 * Math.pow(a / .5236, 2.6))); }
    const S = this.sorted || (this.sorted = new Float32Array(N)); S.set(R); S.sort(); const tight = 1 - smooth(2.1, 3, w); return [Math.min(m, lerp(D, Math.max(.7, S[3]) * 1.22, tight)), tight, h];
  }
  // which shoulder has the better view: open ground beside the robot, and an open way ahead on that side. Rails and posts count.
  room(s) { const c = this.cols[0], a = this.piv, y = a.y - .4, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz * s, rz = fx * s, D = (x, z, L) => { const h = c.ray(a.x, y, a.z, x, 0, z, L); return (h ? h.d : L) / L; }; return D(rx, rz, 1.5) + D(fx * .82 + rx * .57, fz * .82 + rz * .57, 3.4) + .5 * D(rx * .85 - fx * .53, rz * .85 - fz * .53, 2.6); }
  update(dt, p, sp) {
    const cam = this.s.camera; this.t += dt; this.trauma = Math.max(0, this.trauma - dt * .55);
    const j = this.trauma * this.trauma, sh = (a, b) => (Math.sin(this.t * a) + Math.sin(this.t * a * 1.71 + b) * .6) * j;
    if (this.track) { this.from = null; this.track(cam, dt, this); cam.rotateX(sh(31, 1) * .006); cam.rotateY(sh(27, 3) * .006); cam.updateProjectionMatrix(); return; }
    if (this.shot) {
      const S = this.shot; S.t += dt; cam.position.copy(S.pos); cam.quaternion.copy(S.quat); cam.fov = S.fov || 45; cam.up.copy(UP);
      if (S.to) { const k = smooth(0, 1, S.t / (S.T || 4)); cam.position.lerp(S.to.pos, k); cam.quaternion.slerp(S.to.quat, k); cam.fov = lerp(cam.fov, S.to.fov || cam.fov, k); }
      if (S.push) cam.translateZ(-S.push * S.t);
      if (S.look) { const l = S.look(); S.at = S.at || l.clone(); S.at.lerp(l, 1 - Math.exp(-dt * (S.lookK || 3))); cam.quaternion.setFromRotationMatrix(_m.lookAt(cam.position, S.at, UP)); }
      this.blend(cam, dt); cam.rotateX(sh(31, 1) * .006); cam.rotateY(sh(27, 3) * .006); cam.updateProjectionMatrix(); return;
    }
    const k = 1 - Math.exp(-dt * 11), kv = 1 - Math.exp(-dt * 8);
    this.piv.x += (p.x - this.piv.x) * k; this.piv.z += (p.z - this.piv.z) * k; { // under a low door the view ducks with the robot, and a step early
      const q = this._d || (this._d = {}), sx = Math.sin(this.yaw), cz = Math.cos(this.yaw); let h = 9; for (const d of [.9, .55, .2, -.15, -.5, -.85]) { if (d < 0 && -d > this.cur) break; q.x = p.x + sx * d; q.y = p.y + .45; q.z = p.z + cz * d; h = Math.min(h, .45 + this.cast(q, 0, 1, 0, 1.2)); } this.duck = damp(this.duck || 0, h < 1.48 ? Math.min(.36, 1.52 - h) : 0, h < 1.48 ? 7 : 2.5, dt); }
    this.piv.y += (p.y + 1.14 - (this.duck || 0) - this.piv.y) * (this.duck > .02 ? k : kv);
    const f = this.forward(this.f), pit = this.pitch;
    // the clearer shoulder, changed seldom and slowly
    this.handT -= dt; if (this.handT <= 0 && this.pour < .1 && !(this.nar > .5)) { this.handT = .14; const d = this.room(this.hand) - this.room(-this.hand); this.bad = d < -.45 ? (this.bad || 0) + 1 : 0; if (this.bad >= 3) { this.hand = -this.hand; this.handT = 1.4; this.bad = 0; } }
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), H = this.hand, sideWant = H * (1 - .8 * (this.pinch || 0)) * Math.min(lerp(this.side, .3, this.nar || 0) + this.pull * .1 + this.pour * .22, Math.max(0, this.cast(this.piv, rx * H, 0, rz * H, 1.1) - .22)); this.sideCur = damp(this.sideCur, sideWant, Math.sign(this.sideCur) !== H && Math.abs(this.sideCur) > .02 ? 3 : this.sideCur * H > sideWant * H ? 9 : 4, dt);
    const o = this.want.set(this.piv.x + rx * this.sideCur, this.piv.y, this.piv.z + rz * this.sideCur);
    const D = (this.dist + this.pull * 1.9) * lerp(1, .72, smooth(.2, 1.1, pit));
    const C0 = this.cols[0], Z = globalThis.game; if (Z && Z.zone !== this.zn) { this.learn(Z.zone); this.fresh = true; } for (const q of this.boxes || []) q.me = p.x > q.b.min.x && p.x < q.b.max.x && p.z > q.b.min.z && p.z < q.b.max.z; /* the box of a gate set at an angle is wider than the gate, and the robot may be standing in it */ let railUp = 0;
    { // in fast, out slowly, and never while the player is turning the view
      const now = this.reach(this.yaw, pit, this.sideCur, D, p), up = this.up, [w, nar, near] = this.round(pit, Math.abs(this.sideCur) * H, D, p); this.nar = this.fresh ? nar : damp(this.nar || 0, nar, 4, dt); let to = Math.max(.2, w), c = this.cur; railUp = this.high = Math.max(up, near); const turn = angDelta(this.yaw0 ?? this.yaw, this.yaw) / Math.max(dt, .001), spin = Math.abs(turn); this.yaw0 = this.yaw; this.turning = damp(this.turning || 0, turn, 10, dt); const c0 = this.cur;
      // what the view is about to come up against, a quarter of a second from now, so that it can begin to come in before it must
      this.odd = !this.odd; let soon = now, t = 9, v0 = 9; /* one of the two in every frame */ if (Math.abs(this.turning) > .3 && this.odd) { t = this.reach(this.yaw + clamp(this.turning * .25, -.9, .9), pit, this.sideCur, D, p); this.up = up; }
      { const a = this.piv, vx = (a.x - (this.px ?? a.x)) / Math.max(dt, .001), vz = (a.z - (this.pz ?? a.z)) / Math.max(dt, .001), v = Math.hypot(vx, vz); this.px = a.x; this.pz = a.z; if (v > .5 && v < 6 && !this.odd) { a.x += vx * .25; a.z += vz * .25; const h = this.cols[0].ground(a.x, p.y + .6, a.z, 2); if (h) v0 = this.reach(this.yaw, pit, this.sideCur, D, { x: a.x, y: h.y, z: a.z }); a.x = this.px; a.z = this.pz; this.up = up; } }
      soon = Math.min(soon, t, v0, this.soon0 ?? 9); this.soon0 = Math.min(t, v0); if (this.fresh) this.len = null; this.calm = spin > .25 ? 0 : (this.calm || 0) + dt;
      if (this.fresh) c = to; else if (c > to) { c = Math.max(to, Math.max(damp(c, to, 7, dt), c - 3 * dt)); this.out = false; } else { if (to > c + .15) this.out = true; if (this.out) { const v = Math.max(this.calm > .5 ? 1.3 : lerp(.4, .15, this.nar), 1.6 * smooth(.75, .4, c)); /* squeezed right up to the robot it may always come away again */ c = Math.min(to, c + v * dt); if (c > to - .02) this.out = false; } }
      if (c > now) c = now; else if (c > soon) c = Math.max(soon, damp(c, soon, 9, dt)); if (this.fresh) c = Math.min(to, now); else c = Math.max(c, c0 - 3 * dt); /* never faster than a brisk walk, whatever is behind it */ this.pinch = damp(this.pinch || 0, now < .5 ? 1 : 0, now < .5 ? 8 : 1.2, dt); this.cur = Math.max(.12, c); this.fresh = false;
    }
    // a rail between the two of them, and no room on the robot's side of it: look over it
    { const rail = (t) => t.g !== 1, d = this.cur, by = p.y + .55, vx = o.x - f.x * d - this.piv.x, vy = o.y - f.y * d - by, vz = o.z - f.z * d - this.piv.z, L = Math.hypot(vx, vy, vz) || 1, a = C0.ray(o.x, o.y, o.z, -f.x, -f.y, -f.z, d, rail), b = C0.ray(this.piv.x, by, this.piv.z, vx / L, vy / L, vz / L, L, rail), h = Math.min(a ? a.d : 9, b ? b.d / L * d : 9); if (h < d - .1 && f.y < .3) { const t = (b || a).t, top = Math.max(t.ay, t.by, t.cy) + .1; railUp = Math.max(railUp, clamp(by + (top - by) * d / Math.max(.5, h) - (o.y - f.y * d), 0, 1.15) * smooth(.3, .02, f.y)); } }
    this.tight = damp(this.tight || 0, 1 - smooth(.95, 1.75, this.cur), 4, dt);
    cam.position.set(o.x - f.x * this.cur, Math.max(o.y - f.y * this.cur, Math.min(p.y + .30, o.y)), o.z - f.z * this.cur);
    { const e = cam.position, h = C0.ground(e.x, Math.max(e.y, o.y) + .1, e.z, 2.6, (t) => t.g === 1); if (h && e.y < h.y + .27) e.y = Math.min(h.y + .27, Math.max(e.y, o.y)); } // above the floor behind, which on a ramp may be higher than the robot's
    // pressed close, it looks down over the robot's shoulder instead of past its hat
    if (this.tight > .02) { const t = this.tight, e = cam.position, h = C0.ray(e.x, e.y, e.z, 0, 1, 0, .8); this.lift = damp(this.lift || 0, Math.min(.36, h ? Math.max(0, h.d - .25) : .36), 6, dt); e.y += this.lift * t * (1 - smooth(0, .36, this.duck || 0)); const q = clamp(pit - .36 * t * smooth(-.9, -.2, pit), -1.1, 1.15); f.set(Math.sin(this.yaw) * Math.cos(q), Math.sin(q), Math.cos(this.yaw) * Math.cos(q)); }
    { const e = cam.position; if (railUp > .05) { const h = C0.ray(e.x, e.y, e.z, 0, 1, 0, railUp + .3); if (h) railUp = Math.max(0, h.d - .3); if (this.boxes && !this.open(e.x, e.y + railUp, e.z)) railUp = 0; } this.over = damp(this.over || 0, railUp, this.high ? 9 : 3.2, dt); if (this.over > .01) { e.y += this.over; f.y -= Math.min(.5, this.over / Math.max(1.6, this.cur) * .8); f.normalize(); } }
    // rising over a rail and coming in at the same time add up: the whole of it stays under the same speed
    { const e = cam.position, a = this.piv, L = e.distanceTo(a), l = this.len == null ? L : clamp(L, this.len - 3 * dt, this.len + 3 * dt); if (Math.abs(l - L) > 1e-4 && L > .05) e.sub(a).multiplyScalar(l / L).add(a); this.len = l; }
    const N = this.nook; let w = 0, ty = 0, tp = 0; if (N) { const t = 1 - smooth(N.r0, N.r1, Math.hypot(p.x - N.at.x, p.z - N.at.z)); w = this.nw = this.nw == null ? t : damp(this.nw, t, 6, dt); }
    if (w > .001) {
      cam.position.lerp(N.p, w); const a = this.piv, b = cam.position, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz), h = this.cols[0].ray(a.x, a.y, a.z, dx / L, dy / L, dz / L, L + .1); if (h) b.set(a.x + dx / L * Math.max(.2, h.d - .1), a.y + dy / L * Math.max(.2, h.d - .1), a.z + dz / L * Math.max(.2, h.d - .1));
      ty = N.turn * w; tp = N.tilt * w; f.set(Math.sin(this.yaw + ty) * Math.cos(pit + tp), Math.sin(pit + tp), Math.cos(this.yaw + ty) * Math.cos(pit + tp));
    }
    cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + f.x, cam.position.y + f.y, cam.position.z + f.z);
    const fov = this.fov + Math.max(this.tight * 12, w * 17) + smooth(2, 3.3, sp) * 3 + this.pull * 7; cam.fov = this.fovCur = damp(this.fovCur, fov, 3, dt); cam.updateProjectionMatrix(); this.blend(cam, dt);
    cam.rotateX(sh(31, 1) * .007); cam.rotateY(sh(27, 3) * .007); cam.rotateZ(sh(23, 5) * .005);
  }
}
