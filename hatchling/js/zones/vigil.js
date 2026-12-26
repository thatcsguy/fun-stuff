// The last scene on the tower, as two bodies feel it.
//   Limp    the robot with nothing left in it: a dead weight that rocks where it stands. Its feet stay; hips, chest, head, arms and handle swing after one another and hang where they stop.
//   vigil   the whale at the rail. Her own skin is held against the coping, the floor and the robot's hat every frame: she lies just above them, and her near fin rests on the stone.
import * as THREE from 'three';
import { clamp, damp } from '../glsl.js';

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
// w: how quickly it swings (rad/s), z: how soon it settles, c: how much the movement of the body under it throws it the other way, lim: how far it goes
const PARTS = { hips: { w: 5.0, z: .15, c: 0, lim: .24 }, torso: { w: 6.2, z: .20, c: .40, lim: .22 }, head: { w: 4.1, z: .17, c: .85, lim: .46 }, shoulder_L: { w: 5.6, z: .09, c: 1.5, lim: .75 }, shoulder_R: { w: 5.1, z: .09, c: 1.5, lim: .75 }, bail: { w: 8.5, z: .07, c: 2.2, lim: .8 } };
// Three nudges, no two alike. push: where the body goes (x back is minus, z to a side, y round), rest: how the head and chest are left hanging
const TAPS = [
  { push: [-.150, .060, .05], head: [.10, .15, .10], torso: [.02, .02, .03] },
  { push: [-.070, -.150, -.10], head: [.20, -.20, -.12], torso: [.05, -.05, -.04] },
  { push: [-.120, .120, .08], head: [.17, .24, .16], torso: [.06, .04, .05] },
];
export class Limp {
  constructor(rb) {
    this.on = false; this.f = null; this.k = 1; this.P = []; const N = {}; rb.g.traverse((o) => { if (o.name in PARTS && !N[o.name]) N[o.name] = o; });
    for (const n in PARTS) if (N[n]) this.P.push({ n, o: N[n], ...PARTS[n], a: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], set: new THREE.Quaternion(), was: new THREE.Quaternion(), at: new THREE.Vector3(), put: new THREE.Vector3(), used: false });
  }
  /** i: which nudge, k: how hard. It is a push with a beginning and an end, not a knock */
  tap(i, k = 1) { const T = TAPS[i % TAPS.length]; this.on = true; this.f = { t: 0, T: .42, k, push: T.push }; for (const p of this.P) if (T[p.n]) p.r = T[p.n].slice(); this.k = 1; }
  /** the light is back: whatever hung comes up again */
  wake() { for (const p of this.P) p.r = [0, 0, 0]; this.k = 5; }
  update(dt) {
    if (!this.on) return; const h = Math.min(dt, .04) / 2, F = this.f; let live = 0;
    for (let s = 0; s < 2; s++) {
      if (F) F.t += h; const body = [0, 0, 0], on = F && F.t < F.T ? Math.sin(Math.PI * F.t / F.T) * F.k : 0;
      for (const p of this.P) for (let i = 0; i < 3; i++) { let a = -p.w * p.w * (p.a[i] - p.r[i]) - 2 * Math.min(1, p.z * this.k) * p.w * p.v[i]; if (p.n === 'hips') { a += on * F.push[i] * 31; body[i] = a; } else a -= p.c * body[i]; p.v[i] += a * h; p.a[i] += p.v[i] * h; if (Math.abs(p.a[i]) > p.lim) { p.a[i] = Math.sign(p.a[i]) * p.lim; p.v[i] *= -.2; } }
    }
    for (const p of this.P) { const o = p.o; if (p.used && o.quaternion.equals(p.set)) { o.quaternion.copy(p.was); if (p.n === 'hips' && o.position.equals(p.put)) o.position.copy(p.at); } // nothing else has written it since: take the last turn off first
      p.was.copy(o.quaternion); _q.setFromEuler(_e.set(p.a[0], p.a[2], p.a[1])); if (p.n === 'hips') { p.at.copy(o.position); o.position.applyQuaternion(_q); /* about the ground between its feet */ p.put.copy(o.position); } o.quaternion.premultiply(_q); p.set.copy(o.quaternion); p.used = true; for (let i = 0; i < 3; i++) live = Math.max(live, Math.abs(p.a[i]), Math.abs(p.v[i])); }
    if (this.k > 1 && live < .002) this.clear();
  }
  clear() { for (const p of this.P) { if (p.used && p.o.quaternion.equals(p.set)) { p.o.quaternion.copy(p.was); if (p.n === 'hips') p.o.position.copy(p.at); } p.a.fill(0); p.v.fill(0); p.r.fill(0); p.used = false; } this.on = false; this.k = 1; }
}

const TOP = 65.06, FLOOR = 64.03, OUT = 12.72, IN = 11.75; // the coping's top, the flags, the outer lip and the inner face of the rail (radii of tower.glb)
/** how high she has to be at a place. The last metre outside slopes, so that a head coming in over the rail is already up */
const CROWN = .20; // from the head's joint to the top of the hat
const bar = (r) => (r > 13.7 ? -1e9 : r > OUT ? TOP - (r - OUT) * .9 : r > IN ? TOP : FLOOR);
/** Runs from the moment she comes to the rail until she leaves it. R: the robot's resting place { p, out } */
export function vigil(z, R) {
  const g = z.game, pet = g.pet, rb = g.robot; if (z.vigil) return z.vigil; const limp = new Limp(rb), body = [], fin = []; let mesh = null, side = null, arg = null, base = 0, Y = -1e9, lift = 0;
  const pick = () => { pet.g.traverse((o) => { if (!mesh && o.isSkinnedMesh && o.name === 'glass') mesh = o; }); if (!mesh) return; const B = mesh.skeleton.bones, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, n = si.count; side = pet.w.node && pet.w.node.pec_L1 ? 'L' : null;
    for (let i = 0; i < n; i++) { let b = 0, m = -1; for (let k = 0; k < 4; k++) { const q = sw.getComponent(i, k); if (q > m) { m = q; b = si.getComponent(i, k); } } const nm = B[b].name; if (/^banner|^pec_R/.test(nm)) continue; if (/^pec_L/.test(nm)) { if (i % 3 === 0) fin.push(i); } else if (i % (/head|jaw/.test(nm) ? 5 : 14) === 0) body.push(i); } };
  const hd = limp.P.find((p) => p.n === 'head'), H = new THREE.Vector3(); // the crown of the robot's hat, wherever it has rocked to
  const need = (L, tip) => { let m = -9; for (const i of L) { mesh.getVertexPosition(i, _v).applyMatrix4(mesh.matrixWorld); let b = bar(Math.hypot(_v.x, _v.z)); const d = Math.hypot(_v.x - H.x, _v.z - H.z); if (d < .45) b = Math.max(b, H.y - Math.max(0, d - .1) * .55); if (b < 0) continue; let n = b - _v.y; if (tip) n /= Math.max(.8, Math.hypot(_v.x - _p.x, _v.z - _p.z)); if (n > m) { m = n; V.stat[tip ? "fin" : "who"] = i; V.stat[tip ? "finR" : "whoR"] = Math.hypot(_v.x, _v.z); } } return m; };
  const V = { limp, stop() { g.hooks.delete(run); pet.g.updateMatrixWorld(true); z.vigil = null; }, leave() { V.gone = true; }, stat: { up: 0, lift: 0 } };
  const run = (dt) => {
    limp.update(dt); if (z !== g.zone) return V.stop(); if (V.gone || g.takeover || !dt || pet.mode !== 'hover') return; if (!mesh) pick(); if (!mesh) return;
    if (pet.arg !== arg) { arg = pet.arg; base = arg.p.y; } pet.g.updateMatrixWorld(true); if (hd) { hd.o.updateWorldMatrix(true, false); H.setFromMatrixPosition(hd.o.matrixWorld); _w.set(0, 1, 0).transformDirection(hd.o.matrixWorld); H.addScaledVector(_w, CROWN); } else H.set(R.p.x, R.p.y + 1.2, R.p.z);
    // her body: how high it must be is a height, not a push, so it does not chase its own tail
    const n = need(body, false), low = n > -8 ? pet.p.y + n + (arg.lean ? .02 : .07) : -1e9; Y = low > Y ? low : Y > -1e8 ? damp(Y, Math.max(low, base - .3), arg.lean ? 3 : .8, dt) : low; arg.p.y = Math.max(base, Y + (arg.lean ? .02 : .10)); const s = low - pet.p.y; if (s > 0) { const q = s * (1 - Math.exp(-dt * 7)) + Math.max(0, s - .07) * .5; pet.p.y += q; pet.g.position.y += q; if (pet.v.y < 0) pet.v.y *= Math.exp(-dt * 9); pet.g.updateMatrixWorld(true); }
    // her near fin: raised from the shoulder until it lies on the stone
    const b = side && pet.w.node.pec_L1; if (b) { _w.set(Math.sin(pet.yaw), 0, Math.cos(pet.yaw)).transformDirection(_m.copy(b.parent.matrixWorld).invert()); b.getWorldPosition(_p); const hand = pet.clip === 'reach' ? (V.held = (V.held || 0) + dt) > 1.5 && V.held < 5.2 : (V.held = 0); /* reaching: down until it lies on the hat */ lift = hand ? Math.max(-.7, lift - dt * .55) : lift < 0 ? damp(lift, 0, 2, dt) : Math.max(0, damp(lift, 0, 1.1, dt)); const q0 = b.quaternion.clone(), set = () => { b.quaternion.copy(q0).premultiply(_q.setFromAxisAngle(_w, lift)); b.updateMatrixWorld(true); }; set(); for (let k = 0; k < 3; k++) { const n = need(fin, true) + (hand ? .015 : .05); if (n < .004) break; lift = clamp(lift + n * 1.05, -.7, 1.3); set(); } }
    V.stat.up = arg.p.y - base; V.stat.lift = lift;
  };
  g.hooks.add(run); z.vigil = V; return V;
}
