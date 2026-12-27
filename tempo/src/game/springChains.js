// Coat tails and sash: spring bones, on the CPU. Copied from lab/hero.js (2026-12-25), where it was tuned; if that file is
// tuned again, copy it again and keep the one change made here: pose() holds the bend limit too. new SpringChains(model) once on the freshly loaded model, then update(dt, time) after the mixer.
import * as THREE from 'three';

// ---- cloth -----------------------------------------------------------------------------------------------------------
// Chains and colliders as measured on the model; docs/notes/hero-b-duelist.md explains the numbers.
export const CHAINS = [
  { name: 'tail_L_a', bones: 5, stiff: 0.9, drag: 7 }, { name: 'tail_L_b', bones: 5, stiff: 1.3, drag: 7 }, { name: 'tail_L_c', bones: 5, stiff: 6.0, drag: 7 },
  { name: 'tail_R_a', bones: 5, stiff: 0.9, drag: 7 }, { name: 'tail_R_b', bones: 5, stiff: 1.3, drag: 7 }, { name: 'tail_R_c', bones: 5, stiff: 6.0, drag: 7 },
  { name: 'sash_a', bones: 4, stiff: 0.6, drag: 5 }, { name: 'sash_b', bones: 4, stiff: 0.6, drag: 5 },
];
export const CAPSULES = [ // from bone, to bone, radius (metres)
  ['LeftUpLeg', 'LeftLeg', 0.092, 0.070], ['LeftLeg', 'LeftFoot', 0.074, 0.058], ['RightUpLeg', 'RightLeg', 0.092, 0.070], ['RightLeg', 'RightFoot', 0.074, 0.058], ['Hips', 'Spine', 0.120, 0.115],
];
// follow: share of the character's own travel the cloth is carried along with (1 = no drag from moving, 0 = all of it).
// bend: how far a joint may leave its rest direction, in degrees: the top joint, the ones below it.
export const CLOTH = { follow: 0.8, bend: [60, 12], gravity: 9.8 };
export class SpringChains {
  constructor(model, chains = CHAINS, capsules = CAPSULES, opts = CLOTH) {
    Object.assign(this, CLOTH, opts); this.root = model.getObjectByName('Hips') || model.getObjectByName('mixamorigHips'); this.rootWas = new THREE.Vector3();
    const get = (n) => model.getObjectByName(n) || model.getObjectByName('mixamorig' + n);
    this.chains = chains.map((c) => ({ ...c, joints: Array.from({ length: c.bones }, (_, i) => { const bone = get(`${c.name}_${i}`); return { bone, rest: bone.quaternion.clone(), len: 0, tip: new THREE.Vector3(), prev: new THREE.Vector3() }; }) }));
    this.caps = capsules.map(([a, b, r0, r1]) => ({ a: get(a), b: get(b), r0, r1, p: new THREE.Vector3(), q: new THREE.Vector3() }));
    // a bone's length is the distance to the next joint; the last one repeats the one before it
    model.updateMatrixWorld(true);
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const c of this.chains) { c.joints.forEach((j, i) => { const n = c.joints[i + 1]; j.len = n ? j.bone.getWorldPosition(p).distanceTo(n.bone.getWorldPosition(q)) : c.joints[i - 1].len; }); }
    // the three chains of a tail are one sheet: neighbouring joints keep their distance (0.8 to 1.08 of the rest distance)
    this.links = []; for (const [a, b] of [['tail_L_a', 'tail_L_b'], ['tail_L_b', 'tail_L_c'], ['tail_R_a', 'tail_R_b'], ['tail_R_b', 'tail_R_c']]) { const A = this.chains.find((c) => c.name === a), B = this.chains.find((c) => c.name === b); if (A && B) A.joints.forEach((j, i) => this.links.push({ a: j, b: B.joints[i], d: 0 })); }
    this.wind = new THREE.Vector3(); this.acc = 0; this.reset();
  }
  reset() { this.root.getWorldPosition(this.rootWas); for (const c of this.chains) for (const j of c.joints) { j.bone.quaternion.copy(j.rest); j.bone.updateWorldMatrix(true, false); j.tip.set(0, 1, 0).transformDirection(j.bone.matrixWorld).multiplyScalar(j.len).add(j.bone.getWorldPosition(new THREE.Vector3())); j.prev.copy(j.tip); } for (const l of this.links) l.d = l.a.tip.distanceTo(l.b.tip); }
  // Call after the mixer has updated and the model's world matrices are current.
  update(dt, time = 0) {
    const go = this.root.getWorldPosition(new THREE.Vector3()).sub(this.rootWas), far = go.length() > 2.5; this.rootWas.add(go);   // a jump that long is a teleport: the cloth goes along whole
    go.multiplyScalar(far ? 1 : this.follow); for (const c of this.chains) for (const j of c.joints) { j.tip.add(go); j.prev.add(go); }
    this.acc = Math.min(this.acc + dt, 0.1); const h = 1 / 120; let n = Math.floor(this.acc / h); if (!n) { this.pose(); return; } this.acc -= n * h;
    for (const c of this.caps) { c.a.getWorldPosition(c.p); c.b.getWorldPosition(c.q); }
    while (n--) this.step(h, time - n * h);
  }
  step(h, time) {
    for (const l of this.links) { const d = V[9].subVectors(l.b.tip, l.a.tip), n = d.length(), want = THREE.MathUtils.clamp(n, l.d * 0.8, l.d * 1.08); if (n > 1e-5 && n !== want) { d.multiplyScalar(0.5 * 0.6 * (n - want) / n); l.a.tip.add(d); l.b.tip.sub(d); } }
    const head = V[0], dir = V[1], tip = V[2], v = V[3], b = new THREE.Vector3(), pq = Q4[0];
    for (const c of this.chains) c.joints.forEach((j, i) => {
      const par = j.bone.parent; par.updateWorldMatrix(false, false); head.copy(j.bone.position).applyMatrix4(par.matrixWorld);
      par.matrixWorld.decompose(V[4], pq, V[5]);
      dir.set(0, 1, 0).applyQuaternion(j.rest).applyQuaternion(pq);                                       // where the bone would point if it were rigid
      v.subVectors(j.tip, j.prev).multiplyScalar(Math.max(0, 1 - c.drag * h)); tip.copy(j.tip).add(v);     // momentum
      j.prev.copy(j.tip);
      const k = (i + 1) / c.bones, gust = 1 + 0.35 * Math.sin(time * 9 + i * 1.1 + c.name.length + c.name.charCodeAt(5)) + 0.2 * Math.sin(time * 23 + i * 2.0);
      tip.y -= this.gravity * h * h; tip.addScaledVector(dir, c.stiff * j.len * 40 * h * h * (1.6 - k)); tip.addScaledVector(this.wind, 2.2 * k * gust * h * h);
      v.copy(tip); for (const cap of this.caps) push(tip, cap, 0.008); tip.y = Math.max(tip.y, 0.02);
      const out = b.subVectors(tip, v), depth = out.length();
      if (depth > 1e-6) { out.divideScalar(depth); v.sub(j.prev); const vn = v.dot(out); if (vn < 0) v.addScaledVector(out, -vn); j.prev.copy(tip).addScaledVector(v, -0.94); }    // a push stops the speed into the leg and adds none
      const rest = b.copy(dir), max = THREE.MathUtils.degToRad(this.bend[i ? 1 : 0]); dir.subVectors(tip, head).normalize();
      const ang = dir.angleTo(rest); if (ang > max) { v.crossVectors(rest, dir); if (v.lengthSq() > 1e-9) dir.copy(rest).applyAxisAngle(v.normalize(), max); }
      j.tip.copy(head).addScaledVector(dir, j.len); if (ang > max) j.prev.lerp(j.tip, 0.35);                  // at its limit the joint loses speed instead of bouncing
      this.aim(j, dir, pq, par);
    });
  }
  aim(j, dir, pq) { // turn the bone from its rest direction to `dir`, no twist added
    const b = V[6].set(0, 1, 0).applyQuaternion(j.rest), d = V[7].copy(dir).applyQuaternion(Q4[1].copy(pq).invert());
    j.bone.quaternion.setFromUnitVectors(b, d).multiply(j.rest); j.bone.updateMatrix(); j.bone.matrixWorld.multiplyMatrices(j.bone.parent.matrixWorld, j.bone.matrix);
  }
  // A frame shorter than a step: the tips stay, the bones follow the body, within the same limit as in step().
  pose() { for (const c of this.chains) for (const [i, j] of c.joints.entries()) { const par = j.bone.parent; par.matrixWorld.decompose(V[4], Q4[0], V[5]); V[0].copy(j.bone.position).applyMatrix4(par.matrixWorld); const dir = V[1].subVectors(j.tip, V[0]).normalize(), rest = V[2].set(0, 1, 0).applyQuaternion(j.rest).applyQuaternion(Q4[0]), max = THREE.MathUtils.degToRad(this.bend[i ? 1 : 0]);
    if (dir.angleTo(rest) > max) { V[3].crossVectors(rest, dir); if (V[3].lengthSq() > 1e-9) dir.copy(rest).applyAxisAngle(V[3].normalize(), max); }
    this.aim(j, dir, Q4[0]); } }
}
const V = Array.from({ length: 10 }, () => new THREE.Vector3()), Q4 = [new THREE.Quaternion(), new THREE.Quaternion()];
function push(p, c, extra) { // out of a capsule whose radius changes along its length
  const ab = V[8].subVectors(c.q, c.p), t = THREE.MathUtils.clamp(V[9].subVectors(p, c.p).dot(ab) / ab.lengthSq(), 0, 1), r = c.r0 + (c.r1 - c.r0) * t + extra;
  V[9].copy(c.p).addScaledVector(ab, t); const d = p.distanceTo(V[9]); if (d < r && d > 1e-5) p.sub(V[9]).multiplyScalar(r / d).add(V[9]);
}
