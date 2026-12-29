// The effects. Each is a function on the vfx API object; see the option lists
// in the comment above each one. All positions are world space Vector3s and are
// copied, never kept (except the laser handle's from / to, which you move with set()).
//
// Brightness is calibrated for ACES tone mapping with bloom threshold 1:
// 1 = full display white, sparks start around 8, beam cores sit near 5 to 8.
import * as THREE from 'three';
import { Fn, storage, instanceIndex, vec4 } from 'three/tsl';

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), ZP = new THREE.Vector3(0, 0, 1);
const _a = V(), _b = V(), _c = V(), _d = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const easeOut = (k) => 1 - (1 - k) ** 3;
const mul = (v, s) => [v.x * s, v.y * s, v.z * s];
const hotter = (v, s, w) => [v.x * s * 0.55 + w * 0.35, v.y * s * 0.55 + w * 0.35, v.z * s * 0.55 + w * 0.35];       // colour * s plus a white lift: the hot end of a spark
const cooled = (v, s = 1) => [v.x * 1.1 * s, v.y * 0.45 * s, v.z * 0.3 * s]; // what a spark of that colour fades to

// Bake the current pose of an object (skinned meshes included) into one static geometry, relative to the object's world position.
// CPU skinning: about 1 ms per 10k vertices. Returns null if there is nothing to bake.
const _bm = new THREE.Matrix4(), _bm2 = new THREE.Matrix4(), _nm = new THREE.Matrix3();
export function bakePose(src) {
  // updateMatrixWorld, not updateWorldMatrix: only the former refreshes a SkinnedMesh's bindMatrixInverse. Without it a character
  // that has moved since the last render is baked shifted by that move (a dash start is exactly that case).
  src.updateWorldMatrix(true, false); src.updateMatrixWorld(true);
  const origin = new THREE.Vector3().setFromMatrixPosition(src.matrixWorld), meshes = [];
  let nv = 0, ni = 0;
  src.traverse((o) => { if (o.isMesh && o.visible && !o.isInstancedMesh && !o.userData.noGhost && o.geometry && o.geometry.attributes.position) { meshes.push(o); const n = o.geometry.attributes.position.count; nv += n; ni += o.geometry.index ? o.geometry.index.count : n; } });
  if (!nv) return null;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni), v = new THREE.Vector3();
  let base = 0, io = 0, maxY = 0, haveNormals = true;
  const plain = (a) => a && a.isBufferAttribute && !a.isInterleavedBufferAttribute && a.array instanceof Float32Array;
  for (const o of meshes) {
    const g = o.geometry, A = g.attributes, n = A.position.count, W = o.matrixWorld;
    const morphing = o.morphTargetInfluences && o.morphTargetInfluences.some((x) => x !== 0);
    if (o.isSkinnedMesh && o.skeleton && plain(A.position) && plain(A.normal) && A.skinIndex && A.skinWeight && !A.skinIndex.isInterleavedBufferAttribute && !A.skinWeight.isInterleavedBufferAttribute && !morphing) {
      // fast path: skin on the CPU with flat arrays. One matrix per bone takes a bind-pose vertex straight to world space.
      const sk = o.skeleton; sk.update();
      const nb = sk.bones.length, BM = new Float32Array(nb * 12), m = _bm, pre = _bm2.multiplyMatrices(W, o.bindMatrixInverse);
      for (let b = 0; b < nb; b++) { m.fromArray(sk.boneMatrices, b * 16).premultiply(pre).multiply(o.bindMatrix); const e = m.elements, k = b * 12; BM[k] = e[0]; BM[k + 1] = e[1]; BM[k + 2] = e[2]; BM[k + 3] = e[4]; BM[k + 4] = e[5]; BM[k + 5] = e[6]; BM[k + 6] = e[8]; BM[k + 7] = e[9]; BM[k + 8] = e[10]; BM[k + 9] = e[12]; BM[k + 10] = e[13]; BM[k + 11] = e[14]; }
      const P = A.position.array, Nn = A.normal.array, SI = A.skinIndex.array, SW = A.skinWeight.array;
      const ws = A.skinWeight.normalized ? 1 / (SW instanceof Uint8Array ? 255 : 65535) : 1;
      for (let i = 0; i < n; i++) {
        let a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0, a6 = 0, a7 = 0, a8 = 0, a9 = 0, a10 = 0, a11 = 0;
        for (let j = 0; j < 4; j++) { const w = SW[i * 4 + j] * ws; if (w === 0) continue; const k = SI[i * 4 + j] * 12; a0 += BM[k] * w; a1 += BM[k + 1] * w; a2 += BM[k + 2] * w; a3 += BM[k + 3] * w; a4 += BM[k + 4] * w; a5 += BM[k + 5] * w; a6 += BM[k + 6] * w; a7 += BM[k + 7] * w; a8 += BM[k + 8] * w; a9 += BM[k + 9] * w; a10 += BM[k + 10] * w; a11 += BM[k + 11] * w; }
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = Nn[i * 3], ny = Nn[i * 3 + 1], nz = Nn[i * 3 + 2], q = (base + i) * 3;
        const wy = a1 * x + a4 * y + a7 * z + a10 - origin.y;
        pos[q] = a0 * x + a3 * y + a6 * z + a9 - origin.x; pos[q + 1] = wy; pos[q + 2] = a2 * x + a5 * y + a8 * z + a11 - origin.z; if (wy > maxY) maxY = wy;
        nor[q] = a0 * nx + a3 * ny + a6 * nz; nor[q + 1] = a1 * nx + a4 * ny + a7 * nz; nor[q + 2] = a2 * nx + a5 * ny + a8 * nz;     // not unit length: the shader normalises
      }
    } else {
      // any other mesh (rigid, morphed, packed attributes): three's own per-vertex path
      const nm = _nm.getNormalMatrix(W), hasN = !!A.normal && !o.isSkinnedMesh; if (!hasN) haveNormals = false;
      for (let i = 0; i < n; i++) {
        const q = (base + i) * 3; o.getVertexPosition(i, v).applyMatrix4(W).sub(origin); pos[q] = v.x; pos[q + 1] = v.y; pos[q + 2] = v.z; if (v.y > maxY) maxY = v.y;
        if (hasN) { v.fromBufferAttribute(A.normal, i).applyMatrix3(nm); nor[q] = v.x; nor[q + 1] = v.y; nor[q + 2] = v.z; }
      }
    }
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io++] = a[i] + base; } else for (let i = 0; i < n; i++) idx[io++] = base + i;
    base += n;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setIndex(new THREE.BufferAttribute(idx, 1));
  if (haveNormals) geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); else geometry.computeVertexNormals();
  return { geometry, height: Math.max(maxY, 0.1), origin, vertices: nv };
}

// The same on the graphics card, for a character that throws ghosts in the middle of a fight. The loop above over 60,000 vertices takes 2 to 30 ms, as the browser has it
// optimised or not, and its result has to be uploaded. Here everything that never changes is stored once, when the character is first seen, and a ghost is
// only a copy of the bones as they are now; a compute pass writes the vertices that bakePose would have, so the ghost's material needs to know nothing of it.
// Returns take() -> the same as bakePose, plus slot; or null for what it cannot do (another set of meshes than it was made for, morphs, no WebGPU).
function ghostPoser(renderer, src) {
  const parts = (out) => { out.length = 0; src.traverse((o) => { if (o.isMesh && o.visible && !o.isInstancedMesh && !o.userData.noGhost && o.geometry && o.geometry.attributes.position) out.push(o); }); return out; };
  const meshes = parts([]), blocks = [], now = []; let nv = 0, ni = 0, nb = 0;
  if (!meshes.length || meshes.some((o) => !o.geometry.attributes.normal || (o.morphTargetInfluences && o.morphTargetInfluences.length))) return null;
  // one block of matrices for each skeleton (its meshes share it if they are bound alike), and one matrix for each rigid mesh
  const blockOf = meshes.map((o) => {
    nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    let b = o.isSkinnedMesh && blocks.find((q) => q.skeleton === o.skeleton && q.mesh.bindMode === o.bindMode && o.bindMode === THREE.AttachedBindMode && q.mesh.bindMatrix.equals(o.bindMatrix));
    if (!b) { b = { mesh: o, skeleton: o.isSkinnedMesh ? o.skeleton : null, at: nb }; blocks.push(b); nb += b.skeleton ? b.skeleton.bones.length : 1; } return b;
  });
  const P = new Float32Array(nv * 4), N = new Float32Array(nv * 4), I = new Uint32Array(nv * 4), W = new Float32Array(nv * 4), index = new Uint32Array(ni), top = new Map(); let base = 0, io = 0;
  meshes.forEach((o, m) => {
    const g = o.geometry, A = g.attributes, n = A.position.count, at = blockOf[m].at;
    for (let i = 0; i < n; i++) {
      const q = (base + i) * 4; for (let j = 0; j < 3; j++) { P[q + j] = A.position.getComponent(i, j); N[q + j] = A.normal.getComponent(i, j); } let main = 0;
      if (o.isSkinnedMesh) for (let j = 0; j < 4; j++) { W[q + j] = A.skinWeight.getComponent(i, j); I[q + j] = at + A.skinIndex.getComponent(i, j); if (W[q + j] > W[q + main]) main = j; } else { W[q] = 1; I.fill(at, q, q + 4); }
      // the vertices furthest out on each bone: one of them is the highest, whatever the pose
      const b = I[q + main]; let t = top.get(b); if (!t) top.set(b, t = DIRS.map(() => [-Infinity, 0])); for (let k = 0; k < DIRS.length; k++) { const d = DIRS[k], x = P[q] * d[0] + P[q + 1] * d[1] + P[q + 2] * d[2]; if (x > t[k][0]) { t[k][0] = x; t[k][1] = base + i; } }
    }
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) index[io++] = a[i] + base; } else for (let i = 0; i < n; i++) index[io++] = base + i;
    base += n;
  });
  const outer = [...new Set([...top.values()].flatMap((t) => t.map((q) => q[1])))], fixed = (a, type) => storage(new THREE.StorageBufferAttribute(a, 4), type, nv).toReadOnly();
  const sP = fixed(P, 'vec4'), sN = fixed(N, 'vec4'), sI = fixed(I, 'uvec4'), sW = fixed(W, 'vec4'), indexAttribute = new THREE.BufferAttribute(index, 1), everywhere = new THREE.Sphere(new THREE.Vector3(), 1e4), slots = [];

  const makeSlot = () => {
    const bones = new THREE.StorageBufferAttribute(new Float32Array(nb * 16), 16), pos = new THREE.StorageBufferAttribute(nv, 4), nor = new THREE.StorageBufferAttribute(nv, 4), B = storage(bones, 'mat4', nb).toReadOnly(), oP = storage(pos, 'vec4', nv), oN = storage(nor, 'vec4', nv);
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', pos); geometry.setAttribute('normal', nor); geometry.setIndex(indexAttribute); geometry.boundingSphere = everywhere;
    const pass = Fn(() => {
      const i = instanceIndex, id = sI.element(i).toVar(), w = sW.element(i).toVar(), p = vec4(sP.element(i).xyz, 1).toVar(), n = vec4(sN.element(i).xyz, 0).toVar(), M = [B.element(id.x), B.element(id.y), B.element(id.z), B.element(id.w)], sum = (v) => M[0].mul(v).mul(w.x).add(M[1].mul(v).mul(w.y)).add(M[2].mul(v).mul(w.z)).add(M[3].mul(v).mul(w.w));
      oP.element(i).assign(vec4(sum(p).xyz, 1)); oN.element(i).assign(vec4(sum(n).xyz, 0));
    })().compute(nv);
    const s = { bones, geometry, pass, meshes: [], busy: false }; slots.push(s); return s;
  };
  const take = () => {
    parts(now); if (now.length !== meshes.length || now.some((o, i) => o !== meshes[i])) return null;
    src.updateWorldMatrix(true, false); src.updateMatrixWorld(true);      // see bakePose
    const s = slots.find((q) => !q.busy) || makeSlot(), origin = new THREE.Vector3().setFromMatrixPosition(src.matrixWorld), M = s.bones.array, m = _bm, pre = _bm2; let maxY = 0;
    for (const b of blocks) {
      const o = b.mesh; if (!b.skeleton) { m.copy(o.matrixWorld); m.elements[12] -= origin.x; m.elements[13] -= origin.y; m.elements[14] -= origin.z; m.toArray(M, b.at * 16); continue; }
      b.skeleton.update(); pre.multiplyMatrices(o.matrixWorld, o.bindMatrixInverse); pre.elements[12] -= origin.x; pre.elements[13] -= origin.y; pre.elements[14] -= origin.z;
      for (let i = 0; i < b.skeleton.bones.length; i++) m.fromArray(b.skeleton.boneMatrices, i * 16).premultiply(pre).multiply(o.bindMatrix).toArray(M, (b.at + i) * 16);
    }
    for (const i of outer) { const q = i * 4; let y = 0; for (let j = 0; j < 4; j++) { const w = W[q + j], k = I[q + j] * 16; if (w) y += w * (M[k + 1] * P[q] + M[k + 5] * P[q + 1] + M[k + 9] * P[q + 2] + M[k + 13]); } if (y > maxY) maxY = y; }
    s.busy = true; s.bones.needsUpdate = true; renderer.compute(s.pass);
    return { geometry: s.geometry, height: Math.max(maxY, 0.1), origin, vertices: nv, slot: s };
  };
  return { take, slots };
}
const DIRS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) DIRS.push([x, y, z]);

// api.clear(): everything an effect has put into the world is gone at once, for a new round: decals, trails, after-images, beams, what was still to come, the particles in the
// air, the flash and the dimmer of the screen. What is ambient (embers) begins afresh. Whoever holds a handle has to let go of it first: a handle kept from before the
// clear must not be used after it, its mesh may belong to another effect by then.
function installClear(api, ctx) {
  const { pools, updaters, renderer } = ctx, make = { fx: ctx.fx, ribbon: ctx.ribbon, stream: ctx.stream, holdLight: ctx.holdLight, run: ctx.run, after: ctx.after };
  const meshes = new Set(), ribbons = new Set(), flows = new Set(), lights = new Set(), refills = new Set(); let age = 0;      // meshes and ribbons are pooled, so these sets stay small
  ctx.fx = (type, dur) => { const m = make.fx(type, dur); m.userData.timed = isFinite(dur ?? Infinity); meshes.add(m); return m; };
  ctx.ribbon = (type, life) => { const r = make.ribbon(type, life); ribbons.add(r); return r; };
  ctx.stream = (pool, o) => { const s = make.stream(pool, o), stop = s.stop; flows.add(s); s.stop = () => { flows.delete(s); stop(); }; return s; };
  ctx.holdLight = () => { const l = make.holdLight(); if (l) lights.add(l); return l; };
  ctx.run = (dur, fn, delay) => { const mine = age; make.run(dur, (k, dt) => { if (mine === age) fn(k, dt); }, delay); };
  ctx.after = (delay, fn) => { const mine = age; make.after(delay, (k, dt) => { if (mine === age) fn(k, dt); }); };
  ctx.closing = new Set();                      // functions to call at a clear, for what is not from the pools
  ctx.ambient = { stream: (s) => flows.delete(s), updater: (f) => { f.ambient = true; updaters.push(f); }, refill: (f) => refills.add(f), drop: (f) => refills.delete(f) };
  const wipes = Object.values(pools).filter((p) => p.posAge).map((p) => Fn(() => { p.posAge.element(instanceIndex).assign(vec4(0, -100, 0, 1e9)); })().compute(p.slots));
  api.clear = () => {
    age++; for (const f of [...ctx.closing]) f(); ctx.closing.clear();
    for (let i = updaters.length - 1; i >= 0; i--) if (!updaters[i].ambient) updaters.splice(i, 1);
    for (const m of meshes) if (m.userData.live) { if (m.userData.timed) m.visible = false; else ctx.release(m); }      // one with a length goes back to its pool when that is over, and not before: the pool would take it from its next owner
    for (const r of ribbons) if (r.live) { r.hold = false; r.clear(); }
    for (const s of [...flows]) s.stop(); for (const l of lights) if (l.held) l.release(); lights.clear();
    const U = ctx.screen.uniforms; U.lines.value = U.impact.value = U.dim.value = 0;
    for (const w of wipes) renderer.compute(w); for (const k in pools) if (pools[k].posAge) pools[k].restart(); for (const f of refills) f();
  };
}

export function installEffects(api, ctx) {
  installClear(api, ctx);
  const { pools, fx, release, ribbon, flash, holdLight, run, after, stream, updaters, hdr, rng, camera, root, M } = ctx;
  const { sparks, glow, smoke, debris } = pools;
  // s that a mark on the floor (crack, scorch, scar, groundMark) stays, its fade included. The game sets api.markLife for all of them; without it each has its own. cools(s): how fast its glow dies, quicker on a short mark
  const stays = ctx.stays = (own) => api.markLife ?? own, cools = ctx.cools = (own) => Math.min(own, (api.markLife ?? 99) * 0.2);
  const faceFloor = (m) => m.quaternion.setFromUnitVectors(ZP, UP);
  const faceDir = (m, n) => m.quaternion.setFromUnitVectors(ZP, n);

  // =========================================================================
  // slash: a wide blade arc in front of `position`.
  //   position  Vector3  centre of the swing (about chest height)
  //   forward   Vector3  facing direction (default -Z)
  //   up        Vector3  default +Y
  //   roll      radians  tilt of the cut plane about forward: 0 = horizontal, PI/2 = vertical (default 0.2)
  //   radius    metres   reach of the arc (default 2.8)
  //   arc       radians  angular width (default 2.8)
  //   dir       +1 left-to-right, -1 right-to-left (default 1)
  //   duration  seconds  sweep time (default 0.16)
  //   color     hex / [r,g,b] / Color (default 0x4db8ff)
  //   scale     particle count and brightness multiplier (default 1)
  // =========================================================================
  api.slash = (o = {}) => {
    const P = (o.position || _a.set(0, 1.1, 0)).clone(), F = (o.forward || _b.set(0, 0, -1)).clone().normalize();
    const roll = o.roll ?? 0.2, R = o.radius ?? 2.8, arc = o.arc ?? 2.8, dir = o.dir ?? 1, dur = o.duration ?? 0.16, sc = o.scale ?? 1;
    const col = hdr(o.color ?? 0x4db8ff), seed = rng() * 10;
    const N = (o.up || UP).clone().addScaledVector(F, -F.dot(o.up || UP)).normalize().applyAxisAngle(F, roll);
    const Rr = V().crossVectors(F, N), negN = N.clone().negate();
    const quat = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(Rr, N, F.clone().negate()));
    const at = (ang, r, out) => out.copy(P).addScaledVector(Rr, Math.sin(ang) * r).addScaledVector(F, Math.cos(ang) * r);

    // arc meshes: the main flat crescent, two cone-shaped ones for thickness, a faint wide shock arc
    const cres = (rIn, rOut, intensity, cone, delay, colScale, linger) => {
      const m = fx('crescent', dur * (1 + linger) + delay); m.position.copy(P); m.quaternion.copy(quat); const u = m.userData;
      u.uA.set(ctx.time + delay, dur, intensity * sc, linger); u.uB.set(arc, rIn, rOut, dir); u.uC.copy(col).multiplyScalar(colScale); u.uD.set(cone, 0, 0, seed + rIn);
    };
    cres(R * 0.4, R, 1.0, 0, 0, 1.5, 1.5);
    cres(R * 0.6, R * 1.01, 0.5, 0.42, 0, 1.2, 1.2);
    cres(R * 0.6, R * 1.01, 0.4, -0.34, 0, 1.2, 1.2);
    cres(R * 0.96, R * 1.5, 0.3, 0.05, dur * 0.3, 0.8, 0.8);

    // trailing ribbon that follows the blade (hilt at 0.3 R, tip at R)
    const rib = ribbon('bladeTrail', 0.34); rib.hold = true; rib.mesh.userData.uC.copy(col).multiplyScalar(1.3); rib.mesh.userData.uA.set(0.34, 0.9 * sc, 0, seed);
    let kPrev = 0; const t0 = ctx.time;
    const angAt = (k) => (-arc / 2 + arc * easeOut(k)) * dir;
    run(dur, (k) => {
      for (let i = 1; i <= 5; i++) { const kk = kPrev + (k - kPrev) * i / 5, ang = angAt(kk); rib.push(at(ang, R * 0.3, _a), at(ang, R * 0.99, _b), t0 + kk * dur); }
      // sparks and motes thrown off the part of the arc the blade just crossed
      const a0 = angAt(kPrev), a1 = angAt(k), span = Math.abs(a1 - a0), frac = span / arc;
      if (frac > 0) {
        const base = { shape: 'ring', position: P, axis: negN, ref: F, arc: [Math.min(a0, a1), span] };
        sparks.emit({ ...base, count: 520 * sc * frac, radius: [R * 0.72, R * 1.0], tangent: dir > 0 ? [5, 24] : [-24, -5], radial: [0.5, 10], speed: [0, 3.5], life: [0.2, 0.8], size: [0.018, 0.045], color: hotter(col, 6, 1.2), colorEnd: mul(col, 1.2), gravity: 0.7, drag: 2.6, colorVar: 0.5 });
        glow.emit({ ...base, count: 280 * sc * frac, radius: [R * 0.5, R * 1.02], height: 0.15, tangent: dir > 0 ? [0.5, 6] : [-6, -0.5], radial: [0, 2.5], speed: [0, 1.2], life: [0.35, 1.1], size: [0.03, 0.09], sizeEnd: 0.3, color: mul(col, 3), colorEnd: mul(col, 1.2), drag: 2.2, turbulence: 7 });
        glow.emit({ ...base, count: 22 * sc * frac, radius: [R * 0.8, R * 0.98], life: [0.12, 0.2], size: [0.8, 1.3], sizeEnd: 1.6, color: mul(col, 0.1), colorVar: 0.2 }); // soft body of light along the cut
      }
      kPrev = k; if (k >= 1) rib.hold = false;
    });
    flash(at(0, R * 0.7, _c), col, 90 * sc, dur + 0.22);
  };

  // =========================================================================
  // impact: a hit landing on the boss.
  //   position Vector3   normal Vector3 (default: towards the camera)   color (default 0xffb45c)   scale (default 1)   core (default 1): how bright the flare in the middle is; below 1 the sparks also fly out from a ring round it, so that what is hit stays to be seen
  // =========================================================================
  api.impact = (o = {}) => {
    const P = (o.position || _a.set(0, 1.5, 0)).clone(), s = o.scale ?? 1, core = o.core ?? 1, col = hdr(o.color ?? 0xffb45c);
    const n = o.normal ? o.normal.clone().normalize() : camera.position.clone().sub(P).normalize();
    const from = core < 1 ? { shape: 'ring', axis: n, radius: [0.7, 0.9], radial: [3, 14] } : {}, few = core < 1 ? 0.5 : 1;
    let m = fx('flare', 0.22); m.position.copy(P).addScaledVector(n, 0.15); m.scale.setScalar(6 * s); m.userData.uC.copy(col); m.userData.uB.set(1.3, 1.0, 1.0, 0); m.userData.uA.z = 2.4 * core;
    m = fx('ring', 0.3); m.position.copy(P).addScaledVector(n, 0.1); faceDir(m, n); m.scale.setScalar(5 * s); m.userData.uC.copy(col).multiplyScalar(3 * core); m.userData.uB.set(0.14, 0.08, 0.7, 0);
    m = fx('ring', 0.42); m.position.copy(P).addScaledVector(n, 0.2); m.quaternion.copy(camera.quaternion); m.scale.setScalar(8 * s); m.userData.uC.copy(col).multiplyScalar(0.5); m.userData.uB.set(0.07, 0.15, 0.4, 0);
    m = fx('distRing', 0.3); m.position.copy(P); m.quaternion.copy(camera.quaternion); m.scale.setScalar(6 * s); m.userData.uA.z = 0.8; m.userData.uB.x = 0.16;
    glow.emit({ count: 3, position: P, radius: [0, 0.15], life: [0.14, 0.2], size: [2.2 * s, 3.0 * s], sizeEnd: 1.5, color: mul(col, 0.4 * core), colorVar: 0.1 });
    sparks.emit({ count: 420 * s * few, position: P, ...from, dir: n, spread: 1.2, speed: [2, 32], speedPow: 2.1, life: [0.25, 0.95], size: [0.018, 0.05], color: hotter(col, 7, 1.5), colorEnd: cooled(col), gravity: 1, drag: 1.9, colorVar: 0.5 });
    sparks.emit({ count: 80 * s * few, position: P, ...from, dir: n, spread: 1.0, speed: [2, 10], life: [0.9, 1.9], size: [0.03, 0.06], color: hotter(col, 6, 1), colorEnd: cooled(col, 1.5), gravity: 1, drag: 0.35, colorVar: 0.4 });
    sparks.emit({ count: 16 * s * few, position: P, ...from, dir: n, spread: 1.45, speed: [40, 85], life: [0.07, 0.15], size: [0.05, 0.1], color: hotter(col, 7, 3), drag: 5, colorVar: 0.3 }); // anime hit lines
    glow.emit({ count: 70 * s, position: P, radius: [0, 0.3], dir: n, spread: 1.3, speed: [0.5, 5], life: [0.5, 1.4], size: [0.03, 0.08], sizeEnd: 0.4, color: mul(col, 4), colorEnd: cooled(col), drag: 1.6, turbulence: 6, gravity: -0.05 });
    smoke.emit({ count: 5 * s, position: P, radius: [0, 0.25], dir: n, spread: 1.0, speed: [0.5, 2.5], life: [0.5, 1.0], size: [0.5 * s, 0.9 * s], sizeEnd: 2.2, color: mul(col, 0.8), colorEnd: [0.05, 0.05, 0.055], drag: 2.5, gravity: -0.05 });
    flash(_b.copy(P).addScaledVector(n, 0.6), col, 160 * s * core, 0.22);
  };

  // =========================================================================
  // afterImage: one ghost of a character, frozen in the pose it has right now. Call it a few times during a dash.
  //   source   Object3D  the character (skinned or not): its pose is taken on the graphics card (ghostPoser), or baked on the CPU where that cannot be.
  //                      Omit it for a 1.8 m capsule stand-in. Mark meshes to leave out with userData.noGhost = true.
  //   position Vector3   where the ghost stands (default: where the source is)   color (default 0x7fe0ff)
  //   duration seconds (default 0.4)   intensity (default 1)   height: capsule height when there is no source (default 1.8)
  //   pose     a result of an earlier afterImage().pose, to reuse one bake for several ghosts
  // Returns { pose } (null for the capsule).
  // =========================================================================
  const posers = new WeakMap(), poseOf = (src) => {
    if (!api.gpuParticles) return bakePose(src); if (!posers.has(src)) posers.set(src, ghostPoser(ctx.renderer, src));
    const p = posers.get(src); return (p && p.take()) || bakePose(src);
  };
  api.ghostSlots = (src) => { const p = posers.get(src); return p ? p.slots.length : 0; };
  api.afterImage = (o = {}) => {
    const col = hdr(o.color ?? 0x7fe0ff), dur = o.duration ?? 0.4, H = o.height ?? 1.8;
    const pose = o.pose || (o.source ? poseOf(o.source) : null);
    let m;
    if (pose) {
      const kept = pose.slot && pose.slot.meshes; m = kept && kept.find((q) => !q.visible);      // a pose's meshes stay with it: a new one costs a first draw
      if (!m) { m = new THREE.Mesh(pose.geometry, M.ghost); m.frustumCulled = false; m.renderOrder = 23; m.name = 'vfx:ghost-pose'; m.userData = { uA: new THREE.Vector4(), uB: new THREE.Vector4(), uC: new THREE.Vector3(), uD: new THREE.Vector4() }; root.add(m); if (kept) kept.push(m); }
      m.visible = true; m.userData.uA.set(ctx.time, dur, o.intensity ?? 1, rng() * 10); m.userData.uC.copy(col); m.userData.uD.set(pose.height, 0, 0, 0);
      m.position.copy(o.position || pose.origin);
      pose.users = (pose.users || 0) + 1;
      const over = () => { ctx.closing.delete(over); if (kept) m.visible = false; else root.remove(m); if (--pose.users <= 0) { if (kept) pose.slot.busy = false; else pose.geometry.dispose(); } }; ctx.closing.add(over); after(dur, over);
    } else {
      m = fx('ghost', dur); m.position.copy(o.position || _a.set(0, 0, 0)); m.scale.set(1, H / 1.8, 1);
      m.userData.uC.copy(col); m.userData.uA.z = o.intensity ?? 1; m.userData.uA.w = rng() * 10; m.userData.uD.x = 1.8;
    }
    return { pose };
  };

  // =========================================================================
  // dashTrail: the after-image streak of a dodge from `from` to `to` (both at the feet).
  //   from, to Vector3   color (default 0x7fe0ff)   height metres (default 1.8)
  //   source   Object3D  optional: the character. Its current pose is baked once and used for the three ghosts
  //                      (see afterImage). Without it the ghosts are capsules.
  // =========================================================================
  api.dashTrail = (o = {}) => {
    const A = (o.from || _a.set(0, 0, 0)).clone(), B = (o.to || _b.set(0, 0, -6)).clone(), H = o.height ?? 1.8, col = hdr(o.color ?? 0x7fe0ff);
    const D = B.clone().sub(A), L = D.length() || 1e-3, dir = D.clone().divideScalar(L), now = ctx.time, seed = rng() * 10;
    // streak ribbons: a tall soft one, a hot centre band and a floor skim; the tail is born first so it fades first
    const lay = (y0, y1, life, intensity, colScale) => {
      const r = ribbon('streak', life); r.mesh.userData.uC.copy(col).multiplyScalar(colScale); r.mesh.userData.uA.set(life, intensity, 0, seed + y0);
      const n = 16; for (let i = 0; i <= n; i++) { const f = i / n; _c.copy(A).addScaledVector(D, f); _d.copy(_c); _c.y += y0 + Math.sin(f * 9 + seed) * 0.03; _d.y += y1; r.push(_c, _d, now - (1 - f) * 0.11); }
    };
    lay(0.12, H * 0.98, 0.5, 0.65, 1.0); lay(H * 0.4, H * 0.7, 0.62, 1.2, 1.8); lay(0.02, 0.25, 0.4, 0.8, 1.2);
    // after-images: the character's own pose if we were given it
    let pose = null;
    for (const f of [0.1, 0.4, 0.7]) {
      const r = api.afterImage({ source: o.source, pose, position: _c.copy(A).addScaledVector(D, f), color: _d.copy(col).multiplyScalar(1.0 + f * 1.2), duration: 0.26 + f * 0.32, height: H });
      pose = r.pose;
    }
    const a1 = A.clone().setY(A.y + H * 0.5), b1 = B.clone().setY(B.y + H * 0.5);
    sparks.emit({ count: 170, shape: 'line', position: a1, position2: b1, radius: [0, 0.55], axial: [4, 20], speed: [0, 1.5], life: [0.12, 0.4], size: [0.02, 0.04], color: hotter(col, 5, 1.2), colorEnd: mul(col, 1.5), drag: 4.5 });
    glow.emit({ count: 320, shape: 'line', position: a1, position2: b1, radius: [0, 0.6], axial: [0, 4], speed: [0, 1], life: [0.35, 1.1], size: [0.03, 0.1], sizeEnd: 0.3, color: mul(col, 3), colorEnd: mul(col, 1), drag: 2.2, turbulence: 8 });
    glow.emit({ count: 12, shape: 'line', position: a1, position2: b1, radius: [0, 0.1], life: [0.16, 0.26], size: [1.4, 2.0], sizeEnd: 1.5, color: mul(col, 0.08), colorVar: 0.2 });
    // kick-off at the start, arrival pop at the end
    const back = dir.clone().negate();
    sparks.emit({ count: 90, shape: 'ring', position: _c.copy(A).setY(A.y + 0.05), radius: [0.1, 0.5], dir: _d.copy(back).setY(0.5).normalize(), spread: 0.9, speed: [2, 9], radial: [0, 3], life: [0.2, 0.6], size: [0.02, 0.04], color: hotter(col, 5, 1), colorEnd: mul(col, 1.5), gravity: 0.8, drag: 2 });
    smoke.emit({ count: 9, position: _c.copy(A).setY(A.y + 0.25), radius: [0, 0.4], dir: _d, spread: 0.9, speed: [1, 4], life: [0.5, 1.0], size: [0.6, 1.1], sizeEnd: 2, color: [0.06, 0.07, 0.085], colorEnd: [0.03, 0.035, 0.04], drag: 2.5 });
    let m = fx('flare', 0.22); m.position.copy(B).setY(B.y + H * 0.55); m.scale.setScalar(3.6); m.userData.uC.copy(col); m.userData.uB.set(1.5, 0.5, 0.8, 0); m.userData.uA.z = 1.3;
    m = fx('ring', 0.3); m.position.copy(A).setY(A.y + 0.04); faceFloor(m); m.scale.setScalar(4.5); m.userData.uC.copy(col).multiplyScalar(1.6); m.userData.uB.set(0.1, 0.1, 0.5, 0);
    m = fx('glowDecal', 0.45); m.position.copy(A).addScaledVector(D, 0.5).setY(A.y + 0.03); m.rotation.y = Math.atan2(dir.x, dir.z); m.scale.set(1.6, 1, L * 1.25); m.userData.uC.copy(col).multiplyScalar(0.5);
    const dm = fx('distBeam', 0.32); dm.userData.uP0.copy(a1); dm.userData.uP1.copy(b1); dm.userData.uB.set(1.0, 0, 0, seed); dm.userData.uA.w = 30;
    run(0.32, (k) => { dm.userData.uA.z = 1.2 * (1 - k); });
    flash(_c.copy(A).addScaledVector(D, 0.6).setY(A.y + 1), col, 60, 0.3);
  };

  // =========================================================================
  // laser: the boss's beam. Returns a handle:  set(from, to)  stop()  state ('charge' | 'fire' | 'fade' | 'done')
  //   from, to Vector3   color (default 0xff9440)   width metres: the beam body is about 2 x width across, its white core about 0.35 x (default 1.0)
  //   charge   seconds of gathering before it fires (default 1.2)
  //   scar     leave marks (default true): the floor it has swept over is seared from under `from` out to `to`, and what stops it is cut open where it is hit
  //   set(from, to, touch)   touch: what the beam ends on, or null for nothing. { key: anything, another thing has another; normal: Vector3; strips: [[a, b], ...], up to two strips on its
  //     surface, given across the way the beam moves; corner: the same at an edge that it has just gone round, or null }
  // =========================================================================
  api.laser = (o = {}) => {
    const from = (o.from || _a.set(0, 8, 0)).clone(), to = (o.to || _b.set(0, 0, 8)).clone(), prevTo = to.clone(), middle = from.clone(); let touch = null;
    const col = hdr(o.color ?? 0xff9440), W = o.width ?? 1.0, charge = o.charge ?? 1.2, wantScar = o.scar !== false, seed = rng() * 10;
    const t0 = ctx.time, vel = V(), axis = V(), sdir = V();
    const S = { state: 'charge', tFire: 0, tStop: 0, key: null };

    const aim = fx('beam'), beam = fx('beam'), shell = fx('shell'), shell2 = fx('shell'), flO = fx('flare'), flI = fx('flare'), pool = fx('glowDecal'), dB = fx('distBeam'), dP = fx('distPuff');
    const fireSet = [beam, shell, shell2, flI, pool, dB, dP];
    for (const m of fireSet) m.visible = false;
    aim.userData.uC.copy(col); aim.userData.uB.set(0.16, 0.6, 0, seed); aim.userData.uA.set(t0, 0.012, 0.1, 60);
    beam.userData.uC.copy(col); beam.userData.uB.set(W * 3.4, 0.08, 0, seed + 1); beam.userData.uA.set(t0, W * 0.34, 1, 70);
    shell.userData.uC.copy(col).multiplyScalar(1.3); shell2.userData.uC.copy(col).multiplyScalar(0.9);
    flO.userData.uC.copy(col); flO.userData.uB.set(0.7, 0.7, 0.8, 0.3); flI.userData.uC.copy(col); flI.userData.uB.set(1.2, 0.8, 0.5, 0.35);
    pool.userData.uC.copy(col); dB.userData.uB.set(W * 3.2, 0, 0, seed); dB.userData.uA.w = 60; dP.userData.uA.w = seed;
    const lO = holdLight(), lI = holdLight(), lc = new THREE.Color(col.x + 0.25, col.y + 0.25, col.z + 0.25);
    if (lO) lO.l.color.copy(lc); if (lI) lI.l.color.copy(lc);
    // the marks: one ribbon for the floor and one for each strip of a cut. Each cross-section is where the beam was then
    let sear = null, turned = 0, reach = 0; const cuts = [null, null], cutAt = [V(), V()], SPAN = 0.012;      // SPAN: radians between two cross-sections
    const mark = (type, slow) => { const r = ribbon(type, stays(4)); r.hold = true; r.mesh.userData.uA.set(stays(4), slow, 1, seed); r.mesh.userData.uC.copy(col); return r; };
    const across = (rad, ang, out) => out.set(middle.x + Math.sin(ang) * rad, 0.03, middle.z + Math.cos(ang) * rad);
    const burn = (now) => {
      const ang = Math.atan2(to.x - middle.x, to.z - middle.z), r = Math.hypot(to.x - middle.x, to.z - middle.z), r0 = Math.min(r - 0.1, Math.hypot(from.x - middle.x, from.z - middle.z)); let d = ang - turned; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
      if (!sear) { sear = mark('sear', cools(0.21)); sear.mesh.userData.uB.set(middle.x, middle.z, 3, 13); d = 9; } else if (Math.abs(r - reach) > 1) { sear.push(across(r0, ang, _a), across(reach, ang, _b), now); d = 9; }      // stopped by something, or free again: the edge of what is burnt is straight
      across(r0, ang, _a); across(r, ang, _b); if (d >= SPAN) { sear.push(_a, _b, now); turned = ang; } else sear.setHead(_a, _b, now); sear.lastBirth = now; reach = r;
      const other = touch && touch.key !== S.key; S.key = touch ? touch.key : null;
      cuts.forEach((c, i) => {
        const at = touch && touch.strips[i]; if (!at) { cutAt[i].y = -99; return; } if (!c) c = cuts[i] = mark('cut', cools(0.5));
        _c.addVectors(at[0], at[1]).multiplyScalar(0.5); if (c.count && (other || cutAt[i].y < -50)) { _d.fromArray(c.pos, c.count * 6 - 6); c.push(_d, _d, now - 9); c.push(_c, _c, now - 9); c.push(at[0], at[1], now); cutAt[i].copy(_c); }      // on another thing: a piece without any width leads there
        else if (touch.corner && touch.corner[i]) { c.push(touch.corner[i][0], touch.corner[i][1], now); c.push(at[0], at[1], now); cutAt[i].copy(_c); }
        else if (!c.count || _c.distanceTo(cutAt[i]) > 0.25) { c.push(at[0], at[1], now); cutAt[i].copy(_c); } else c.setHead(at[0], at[1], now); c.lastBirth = now;
      });
      if (other) for (const s of [iSpark, iEmber, iSmoke, iFire]) s.prev = null;
    };

    const cGlow = stream('glow', { rate: 0, position: from, radius: [2.6, 4.2], radial: [-8.6, -6.2], tangent: [1.5, 5], axis, life: [0.42, 0.5], size: [0.05, 0.14], sizeEnd: 0.3, color: mul(col, 3.5), colorEnd: hotter(col, 4, 1.5), turbulence: 3 });
    const cSpark = stream('sparks', { rate: 0, position: from, radius: [3.4, 6], radial: [-19, -12], tangent: [2, 7], axis, life: [0.24, 0.32], size: [0.025, 0.05], color: hotter(col, 3, 0.5), colorEnd: hotter(col, 6, 2) });
    const motes = stream('glow', { rate: 0, shape: 'line', position: from, position2: to, radius: [W * 0.3, W * 1.5], axial: [18, 60], radial: [0, 2.5], life: [0.15, 0.5], size: [0.04, 0.12], sizeEnd: 0.4, color: mul(col, 3.5), turbulence: 10 });
    const peel = stream('sparks', { rate: 0, shape: 'line', position: from, position2: to, radius: [W * 0.3, W * 0.6], axial: [12, 45], radial: [1, 7], life: [0.12, 0.38], size: [0.02, 0.045], color: hotter(col, 5, 1.2), colorEnd: mul(col, 1.5), drag: 1.5 });
    const iSpark = stream('sparks', { rate: 0, position: to, radius: [0, W * 0.4], dir: UP, spread: 0.95, speed: [3, 24], speedPow: 1.7, life: [0.35, 1.5], size: [0.02, 0.055], color: hotter(col, 7, 1.5), colorEnd: cooled(col, 1.6), gravity: 1, drag: 0.8, velocity: vel, colorVar: 0.5 });
    const iEmber = stream('glow', { rate: 0, position: to, radius: [0, W * 0.9], dir: UP, spread: 1.2, speed: [1, 8], life: [0.6, 2.0], size: [0.03, 0.1], sizeEnd: 0.3, color: mul(col, 4.5), colorEnd: cooled(col), gravity: -0.12, drag: 1.1, turbulence: 7, velocity: vel });
    const iSmoke = stream('smoke', { rate: 0, position: to, radius: [0, W * 0.7], dir: UP, spread: 0.7, speed: [1, 4.5], life: [1.3, 2.6], size: [0.9, 1.7], sizeEnd: 2.8, color: [0.09, 0.06, 0.05], colorEnd: [0.04, 0.04, 0.045], gravity: -0.13, drag: 1.2, turbulence: 2 });      // without a glow of its own: each lit puff the end leaves behind would be a round orange spot
    const iFire = stream('glow', { rate: 0, position: to, radius: [0, W * 0.6], dir: UP, spread: 0.8, speed: [0.5, 3], life: [0.12, 0.3], size: [0.7, 1.3], sizeEnd: 1.4, color: mul(col, 0.07), colorVar: 0.4 });
    const low = V(), low2 = V(), fEmber = stream('glow', { rate: 0, shape: 'line', position: low, position2: low2, radius: [0, W * 0.8], dir: UP, spread: 0.9, speed: [0.4, 2.6], life: [0.5, 1.5], size: [0.03, 0.075], sizeEnd: 0.3, color: mul(col, 3.2), colorEnd: cooled(col), gravity: -0.08, drag: 1.2, turbulence: 5 });
    const all = [cGlow, cSpark, motes, peel, iSpark, iEmber, iSmoke, iFire, fEmber];

    const place = () => {
      axis.copy(to).sub(from); const len = axis.length() || 1e-3; axis.divideScalar(len);
      for (const m of [aim, beam, dB]) { m.userData.uP0.copy(from); m.userData.uP1.copy(to); }
      _q.setFromUnitVectors(UP, axis);
      shell.position.copy(from); shell.quaternion.copy(_q); shell2.position.copy(from); shell2.quaternion.copy(_q);
      shell.userData.uB.set(len, 1.25, 0, seed); shell2.userData.uB.set(len, -0.7, 0, seed + 3);
      flO.position.copy(from); flI.position.copy(to).addScaledVector(axis, -0.25); dP.position.copy(to).addScaledVector(axis, -0.8);
      pool.position.set(to.x, 0.035, to.z);
      if (lO) lO.l.position.copy(from).addScaledVector(axis, 1.2); if (lI) lI.l.position.copy(to).addScaledVector(axis, -1.2);
      return len;
    };

    const tick = (dt) => {
      const now = ctx.time; vel.copy(to).sub(prevTo).divideScalar(Math.max(dt, 1e-4)); const sweep = vel.length(); vel.multiplyScalar(0.18);
      const len = place();
      if (S.state === 'charge') {
        const k = Math.min(1, (now - t0) / Math.max(charge, 1e-3)), k2 = k * k;
        cGlow.rate = 500 + 3200 * k2; cSpark.rate = 200 + 1500 * k2;
        flO.scale.setScalar(W * (3 + 7 * k2)); flO.userData.uA.z = 0.2 + 1.6 * k2;
        aim.userData.uA.z = 0.05 + 0.22 * k; aim.userData.uA.y = 0.01 + 0.014 * k;
        if (lO) lO.l.intensity = 60 * k2;
        if (k >= 1) { // fire
          S.state = 'fire'; S.tFire = now; cGlow.rate = cSpark.rate = 0; aim.visible = false;
          for (const m of fireSet) m.visible = true;
          let m = fx('flare', 0.35); m.position.copy(from); m.scale.setScalar(W * 22); m.userData.uC.copy(col); m.userData.uB.set(1.6, 1.2, 1, 0); m.userData.uA.z = 2.6;
          m = fx('distRing', 0.45); m.position.copy(from); m.quaternion.copy(camera.quaternion); m.scale.setScalar(W * 22); m.userData.uA.z = 1.3; m.userData.uB.x = 0.14;
          m = fx('ring', 0.4); m.position.copy(from); faceDir(m, axis); m.scale.setScalar(W * 12); m.userData.uC.copy(col).multiplyScalar(2.5); m.userData.uB.set(0.1, 0.1, 0.6, 0);
          sparks.emit({ count: 900, position: from, dir: axis, spread: 1.0, speed: [6, 40], speedPow: 1.8, life: [0.25, 0.9], size: [0.02, 0.05], color: hotter(col, 7, 1.5), colorEnd: cooled(col, 1.4), drag: 1.6, gravity: 0.6 });
        }
      }
      if (S.state === 'fire' || S.state === 'fade') {
        const tf = now - S.tFire, open = Math.min(1, tf / 0.09), over = 1 + 0.9 * Math.exp(-tf * 14) * Math.sin(Math.min(tf * 20, Math.PI));
        const out = S.state === 'fade' ? Math.max(0, 1 - (now - S.tStop) / 0.28) : 1, w = W * open * over * (0.15 + 0.85 * out), I = out * (0.4 + 0.6 * open);
        beam.userData.uA.y = w * 0.34; beam.userData.uB.x = Math.max(w * 3.4, 0.4); beam.userData.uA.z = I;
        shell.scale.set(w * 0.9, len, w * 0.9); shell2.scale.set(w * 1.45, len, w * 1.45); shell.userData.uA.set(t0, 0, 1.0 * I, 34); shell2.userData.uA.set(t0, 0, 0.8 * I, 22);
        flO.scale.setScalar(W * 8); flO.userData.uA.z = 1.2 * I; flI.scale.setScalar(W * 5); flI.userData.uA.z = 0.9 * I;
        pool.scale.set(W * 7, 1, W * 7); pool.userData.uA.z = 0.16 * I * (to.y < 0.6 ? 1 : 0);
        dB.userData.uA.z = 1.2 * I; dP.scale.setScalar(W * 9); dP.userData.uA.z = 1.4 * I;
        if (lO) lO.l.intensity = 110 * I; if (lI) lI.l.intensity = 230 * I;
        const on = S.state === 'fire' ? 1 : 0;
        motes.rate = 800 * on; peel.rate = 380 * on; iSpark.rate = (1300 + Math.min(1500, sweep * 90)) * on; iEmber.rate = 420 * on; iSmoke.rate = 44 * on; iFire.rate = touch ? 0 : 55 * on; fEmber.rate = 420 * on; low.copy(from).lerp(to, 0.3).setY(0.08); low2.copy(to).setY(0.08);
        if (touch) sdir.copy(touch.normal).multiplyScalar(1.3).add(UP).normalize(); else sdir.copy(axis).negate().setY(0).multiplyScalar(0.45).add(UP).normalize(); iSpark.opts.dir = iEmber.opts.dir = sdir;      // thrown back off what it hits
        if (wantScar && on) burn(now);
        if (S.state === 'fade' && out <= 0) {
          S.state = 'done'; for (const m of [aim, ...fireSet, flO]) release(m); for (const s of all) s.stop();
          if (lO) lO.release(); if (lI) lI.release(); for (const r of [sear, ...cuts]) if (r) r.hold = false;
          prevTo.copy(to); return false;
        }
      }
      prevTo.copy(to);
    };
    updaters.push(tick);

    return {
      /** Move the beam: call every frame while it sweeps. Either argument may be null to leave that end alone. */
      set(f, t, on = null) { if (f) from.copy(f); if (t) to.copy(t); touch = on; },
      /** What it turns about, if that is not where it began. */
      about(x, z) { middle.set(x, 0, z); },
      /** Shut the beam off (quick collapse). The scar and smoke stay and cool. */
      stop() { if (S.state === 'charge') { S.state = 'fade'; S.tFire = ctx.time; S.tStop = ctx.time - 1; } else if (S.state === 'fire') { S.state = 'fade'; S.tStop = ctx.time; } },
      get state() { return S.state; },
      from, to,
    };
  };

  // =========================================================================
  // towerImpact: something huge slams into the floor.
  //   position Vector3 (on the floor)   radius metres, the footprint (default 2.5)   color: the heat colour (default 0xffa050)
  //   Layers: a white flash, hot sparks, dark tumbling chunks with glowing edges that cool and bounce, a fast dust wall
  //   hugging the floor, a rising dust column, a glowing crack decal and a shockwave.
  // =========================================================================
  api.towerImpact = (o = {}) => {
    const P = (o.position || _a.set(0, 0, 0)).clone(), R = o.radius ?? 2.5, col = hdr(o.color ?? 0xffa050), k = R / 2.5;
    const at = (y) => _c.copy(P).setY(P.y + y);
    let m = fx('flare', 0.3); m.position.copy(at(1.2)); m.scale.setScalar(20 * k); m.userData.uC.copy(col); m.userData.uB.set(1.5, 0.6, 1, 0); m.userData.uA.z = 2.2;
    m = fx('flare', 0.1); m.position.copy(at(1.5)); m.scale.setScalar(34 * k); m.userData.uC.set(1.3, 1.25, 1.15); m.userData.uB.set(0.4, 0, 2.5, 0); m.userData.uA.z = 3;      // the white flash
    glow.emit({ count: 2, position: at(1.5), life: [0.07, 0.1], size: [26 * k, 34 * k], color: [0.5, 0.48, 0.44], colorVar: 0 });
    m = fx('glowDecal', 0.9); m.position.copy(at(0.04)); m.scale.set(20 * k, 1, 20 * k); m.userData.uC.copy(col).multiplyScalar(0.5);
    m = fx('ring', 0.5); m.position.copy(at(0.06)); faceFloor(m); m.scale.setScalar(30 * k); m.userData.uC.copy(col).multiplyScalar(2.2); m.userData.uB.set(0.03, 0.17, 0.5, 0);
    m = fx('ring', 0.85); m.position.copy(at(0.05)); faceFloor(m); m.scale.setScalar(46 * k); m.userData.uC.copy(col).multiplyScalar(0.4); m.userData.uB.set(0.04, 0.1, 0.8, 0); m.userData.uA.x += 0.06;
    m = fx('distRing', 0.8); m.position.copy(at(0.3)); faceFloor(m); m.scale.setScalar(50 * k); m.userData.uA.z = 1.5; m.userData.uB.x = 0.1;
    m = fx('distPuff', 0.6); m.position.copy(at(2)); m.scale.setScalar(16 * k); m.userData.uA.z = 1.8; m.userData.uA.w = rng() * 5;
    m = fx('crack', stays(14)); m.position.copy(at(0.012)); m.rotation.y = rng() * 6.28; m.scale.set(R * 7.5, 1, R * 7.5); m.userData.uC.copy(col); m.userData.uA.set(ctx.time, stays(14), cools(2.6), 1.0); m.userData.uB.set(rng() * 20, 9, 0, 0);
    // dust: a fast low ring, then a slower rising column, and a short fireball at the base
    const ring = { shape: 'ring', position: at(0.5).clone(), axis: UP };
    const dustA = [col.x * 0.11 + 0.075, col.y * 0.11 + 0.064, col.z * 0.11 + 0.055];   // three's ACES lifts mid greys: 0.05 linear already reads as mid-dark dust
    smoke.emit({ ...ring, count: 260 * k, radius: [R * 0.8, R * 1.2], height: 0.8, radial: [7, 24], speed: [0, 3.5], dir: UP, spread: 0.9, life: [1.6, 3.4], size: [1.6 * k, 3.2 * k], sizeEnd: 2.5, color: dustA, colorEnd: [0.042, 0.038, 0.035], drag: 2.3, gravity: -0.015, turbulence: 1.5, colorVar: 0.25 });
    smoke.emit({ ...ring, count: 120 * k, radius: [0, R * 1.05], axial: [2.5, 14], radial: [0, 3.5], life: [2.0, 3.8], size: [1.5 * k, 2.8 * k], sizeEnd: 2.7, color: dustA.map((x) => x * 1.3), colorEnd: [0.038, 0.034, 0.032], drag: 1.4, gravity: -0.02, turbulence: 2, colorVar: 0.25 });
    smoke.emit({ ...ring, count: 22 * k, radius: [0, R * 0.8], axial: [1, 6], life: [0.25, 0.6], size: [1.4 * k, 2.6 * k], sizeEnd: 1.8, color: mul(col, 1.5), colorEnd: mul(col, 0.25), drag: 2 });
    // dust wall: one dense front racing out along the floor
    smoke.emit({ ...ring, position: at(0.7).clone(), count: 230 * k, radius: [R * 1.0, R * 1.25], height: 0.5, radial: [15, 19], axial: [-0.3, 0.9], life: [1.3, 2.3], size: [2.0 * k, 3.4 * k], sizeEnd: 2.0, color: dustA.map((x) => x * 1.15), colorEnd: [0.04, 0.036, 0.033], drag: 1.7, gravity: 0.02, turbulence: 0.8, colorVar: 0.2 });
    // chunks: a few slabs, many stones, a cloud of gravel. The colour is how hot their edges glow.
    debris.emit({ ...ring, count: 26 * k, radius: [R * 0.5, R * 1.1], dir: UP, spread: 0.7, speed: [6, 17], radial: [1, 7], life: [3.5, 5.5], size: [0.55, 1.15], color: mul(col, 1.6), gravity: 1, drag: 0.05 });
    debris.emit({ ...ring, count: 150 * k, radius: [R * 0.55, R * 1.15], dir: UP, spread: 0.85, speed: [5, 25], speedPow: 1.5, radial: [1.5, 10], life: [2.8, 5], size: [0.16, 0.5], color: mul(col, 1.3), gravity: 1, drag: 0.08 });
    debris.emit({ ...ring, count: 320 * k, radius: [R * 0.6, R * 1.3], dir: UP, spread: 1.0, speed: [4, 30], speedPow: 1.4, radial: [2, 14], life: [2.0, 4], size: [0.05, 0.14], color: mul(col, 1.0), gravity: 1, drag: 0.14 });
    sparks.emit({ ...ring, count: 2600 * k, radius: [R * 0.7, R * 1.15], radial: [5, 36], axial: [0.5, 15], speed: [0, 4], life: [0.4, 1.7], size: [0.02, 0.05], color: hotter(col, 6, 1), colorEnd: cooled(col, 1.5), gravity: 1, drag: 1.1, colorVar: 0.6 });
    sparks.emit({ count: 1100 * k, position: at(0.6), radius: [0, R * 0.8], dir: UP, spread: 0.75, speed: [8, 34], speedPow: 1.6, life: [0.5, 1.9], size: [0.02, 0.05], color: hotter(col, 6, 1), colorEnd: cooled(col, 1.5), gravity: 1, drag: 0.7, colorVar: 0.6 });
    glow.emit({ ...ring, count: 700 * k, radius: [0, R * 3], height: 1, axial: [0.5, 5], speed: [0, 2], life: [1.5, 4.5], size: [0.03, 0.09], sizeEnd: 0.3, color: mul(col, 4.5), colorEnd: cooled(col), drag: 0.8, gravity: -0.1, turbulence: 5 });
    glow.emit({ count: 4, position: at(1), radius: [0, 0.5], life: [0.2, 0.32], size: [8 * k, 12 * k], sizeEnd: 1.5, color: mul(col, 0.3), colorVar: 0.1 });
    flash(at(2), col, 2600 * k, 0.7); flash(at(4), _d.set(1, 1, 1), 5000 * k, 0.12);
    const P2 = P.clone().setY(P.y + 0.1);
    after(0.1, () => { sparks.emit({ ...ring, position: P2, count: 700 * k, radius: [R * 1.5, R * 3.2], radial: [2, 12], axial: [1, 7], life: [0.3, 1.0], size: [0.02, 0.04], color: hotter(col, 5, 0.8), colorEnd: cooled(col), gravity: 1, drag: 1.5 }); });
  };

  // =========================================================================
  // telegraph: floor warning. Fills over `warn` seconds, then flashes. Returns a handle:  cancel()  done
  //   shape 'circle' | 'ring' | 'cone' | 'line'
  //   position  Vector3  centre (circle, ring), apex (cone) or start (line)
  //   direction Vector3  cone / line heading (default -Z)
  //   radius (circle, ring outer, cone reach; default 5)   inner (ring; default radius * 0.5)
  //   angle  full cone angle in radians (default PI / 3)   length, width (line; defaults 20, 3)
  //   warn seconds (default 1.5)   flash seconds (default 0.4)   color (default 0xff3a1e)   intensity (default 1)
  //   onFire  called once when the warn time is up
  // =========================================================================
  api.telegraph = (o = {}) => {
    const shape = { circle: 0, ring: 1, cone: 2, line: 3 }[o.shape || 'circle'] ?? 0, warn = o.warn ?? 1.5, fl = o.flash ?? 0.4, pad = 1.6;
    const P = (o.position || _a.set(0, 0, 0)).clone(), dir = (o.direction || _b.set(0, 0, -1)).clone().setY(0).normalize(), col = hdr(o.color ?? 0xff3a1e);
    const R = shape === 3 ? (o.length ?? 20) : (o.radius ?? 5), second = shape === 1 ? (o.inner ?? R * 0.5) : shape === 3 ? (o.width ?? 3) : 0, half = (o.angle ?? Math.PI / 3) / 2;
    const m = fx('telegraph', warn + fl), u = m.userData;
    m.rotation.y = Math.atan2(-dir.x, -dir.z); m.position.set(P.x, P.y + 0.03 + (o.lift ?? 0), P.z);
    let sx = R * 2 + pad, sz = R * 2 + pad, off = 0;
    if (shape === 3) { sx = second + pad; sz = R + pad; off = R / 2; m.position.addScaledVector(dir, R / 2); }
    m.scale.set(sx, 1, sz); u.uA.set(ctx.time, warn, shape, fl); u.uB.set(R, second, half, o.intensity ?? 1); u.uC.copy(col); u.uD.set(sx, sz, off, 0);
    const h = { done: false, cancel() { if (!h.done) { h.done = true; m.visible = false; } } };      // not released: it goes back to its pool when its time is up (see installClear)
    const lp = P.clone().addScaledVector(dir, shape >= 2 ? R * 0.5 : 0).setY(P.y + 1.5);
    after(warn, () => { if (h.done) return; if (o.onFire) o.onFire(); flash(lp, col, 140, fl); });
    after(warn + fl, () => { h.done = true; });
    return h;
  };

  // =========================================================================
  // embers: ambient drifting sparks in four depth layers: fine dust high up, the main drift, a few bright fast ones,
  // and a handful of big soft out-of-focus ones that float past close to the camera. Returns a handle:  stop()  rate
  //   center Vector3 (default origin)   radius (default 32)   height (default 14)   rate per second (default 140)
  //   color (default 0xffa050)   prewarm: fill the air at once (default true)   foreground: the close ones (default true)
  // =========================================================================
  api.embers = (o = {}) => {
    const C = (o.center || _a.set(0, 0, 0)).clone(), R = o.radius ?? 32, H = o.height ?? 14, rate = o.rate ?? 140, col = hdr(o.color ?? 0xffa050);
    const vol = { ambient: true, shape: 'ring', position: C.clone().setY(C.y + H * 0.45), axis: UP, radius: [0, R], height: H * 0.9 };
    const mid = { ...vol, axial: [0.15, 1.3], speed: [0, 0.6], life: [4, 9], size: [0.05, 0.13], sizeEnd: 0.4, color: mul(col, 5), colorEnd: cooled(col, 2.2), drag: 0.5, gravity: -0.015, turbulence: 2.6, colorVar: 0.6 };
    const fine = { ...vol, position: C.clone().setY(C.y + H * 0.8), radius: [0, R * 1.3], height: H * 1.4, axial: [0.05, 0.5], speed: [0, 0.3], life: [6, 12], size: [0.02, 0.05], sizeEnd: 0.6, color: mul(col, 2.2), colorEnd: cooled(col, 1.2), drag: 0.4, gravity: -0.006, turbulence: 1.2, colorVar: 0.8 };
    const mid2 = { ...mid, size: [0.14, 0.26], life: [5, 10], color: mul(col, 2.6), colorEnd: cooled(col, 1.3), turbulence: 1.8, axial: [0.1, 0.8], colorVar: 0.5 };
    const fast = { ...mid, size: [0.025, 0.045], axial: [0.5, 2.5], turbulence: 4, life: [2, 5], drag: 0.3, color: hotter(col, 7, 1) };
    // foreground: big, dim and slow, born in a shell around a point just ahead of the camera
    const fgPos = V(), fwd = V();
    const near = { ambient: true, position: fgPos, radius: [2.2, 6.5], speed: [0.05, 0.4], life: [5, 9], size: [0.35, 0.8], sizeEnd: 0.8, color: mul(col, 0.42), colorEnd: cooled(col, 0.2), drag: 0.3, gravity: -0.008, turbulence: 0.7, colorVar: 0.5 };
    const aimFg = () => { camera.getWorldDirection(fwd); fgPos.copy(camera.position).addScaledVector(fwd, 5.5); };
    aimFg();
    const fill = () => { glow.emit({ ...mid, count: rate * 5 }); glow.emit({ ...mid2, count: rate * 0.8 }); glow.emit({ ...fine, count: rate * 8 }); sparks.emit({ ...fast, count: rate * 1.2 }); if (o.foreground !== false) glow.emit({ ...near, count: 22, life: [2, 9] }); };
    if (o.prewarm !== false) { fill(); ctx.ambient.refill(fill); }
    const ss = [stream('glow', { ...mid, rate: rate * 0.85 }), stream('sparks', { ...fast, rate: rate * 0.25 }), stream('glow', { ...mid2, rate: rate * 0.11 }), stream('glow', { ...fine, rate: rate * 0.9 })], k = [0.85, 0.25, 0.11, 0.9];
    let fg = null, live = true;
    if (o.foreground !== false) { fg = stream('glow', { ...near, rate: 3.2 }); ctx.ambient.updater(() => { if (!live) return false; aimFg(); if (fg.prev) fg.prev.copy(fgPos); }); }
    for (const s of [...ss, fg]) ctx.ambient.stream(s);
    return { stop() { live = false; ctx.ambient.drop(fill); for (const s of ss) s.stop(); if (fg) fg.stop(); }, set rate(v) { ss.forEach((s, i) => { s.rate = v * k[i]; }); }, get rate() { return ss[0].rate / k[0]; } };
  };

  // =========================================================================
  // shockwave: a thick front that bends the picture as it expands. On the floor it kicks dust along with it, throws
  // flecks of debris, and leaves a scorched ring that glows for a moment and fades.
  //   position Vector3   radius metres (default 12)   duration (default 0.6)   strength (default 1)
  //   orient 'floor' | 'camera' | Vector3 normal (default 'floor')   color (default 0xbfe4ff)
  //   dust (default true on the floor)   scorch: leave the ring (default true on the floor)   debris (default true on the floor)
  // =========================================================================
  // (see groundMark and coneBlast below for marks of another shape than round)
  api.shockwave = (o = {}) => {
    const P = (o.position || _a.set(0, 0, 0)).clone(), R = o.radius ?? 12, dur = o.duration ?? 0.6, st = o.strength ?? 1, col = hdr(o.color ?? 0xbfe4ff), orient = o.orient ?? 'floor';
    const set = (m) => { if (orient === 'floor') { faceFloor(m); m.position.copy(P).setY(P.y + 0.08); } else if (orient === 'camera') { m.quaternion.copy(camera.quaternion); m.position.copy(P); } else { faceDir(m, _c.copy(orient).normalize()); m.position.copy(P); } };
    // the refractive front: a thick lens of bent air with a sharp leading edge
    let m = fx('distRing', dur); set(m); m.scale.setScalar(R * 2.09); m.userData.uA.z = 3.4 * st; m.userData.uB.x = 0.13;
    m = fx('distRing', dur * 0.95); set(m); m.scale.setScalar(R * 2.09); m.userData.uA.z = 1.8 * st; m.userData.uB.x = 0.04;
    m = fx('distPuff', dur * 0.5); m.position.copy(P).setY(P.y + 1); m.scale.setScalar(R * 0.7); m.userData.uA.z = 1.5 * st; m.userData.uA.w = rng() * 5;
    m = fx('ring', dur * 0.92); set(m); m.scale.setScalar(R * 2); m.userData.uC.copy(col).multiplyScalar(3.2 * st); m.userData.uB.set(0.03, 0.04, 0.4, 0);
    m = fx('ring', dur * 1.1); set(m); m.scale.setScalar(R * 2); m.userData.uC.copy(col).multiplyScalar(0.55 * st); m.userData.uB.set(0.2, 0.03, 0.9, 0);
    m = fx('ring', dur * 0.55); set(m); m.scale.setScalar(R * 0.9); m.userData.uC.copy(col).multiplyScalar(1.6 * st); m.userData.uB.set(0.35, 0.0, 0.6, 0);
    m = fx('flare', 0.2); m.position.copy(P).setY(P.y + 0.6); m.scale.setScalar(R * 0.9); m.userData.uC.copy(col); m.userData.uB.set(0.8, 0.3, 1.5, 0); m.userData.uA.z = 1.6 * st;
    flash(_c.copy(P).setY(P.y + 1.2), col, 260 * st, dur * 0.6);
    if (orient !== 'floor') return;
    const floorP = P.clone().setY(P.y + 0.05);
    if (o.scorch !== false) {
      m = fx('scorch', stays(7)); m.position.copy(P).setY(P.y + 0.015); m.rotation.y = rng() * 6.28; m.scale.set(R * 2.1, 1, R * 2.1);
      m.userData.uA.set(ctx.time + dur * 0.5, stays(7) - dur * 0.5, 1.3 * st, rng() * 20); m.userData.uB.set(0.9, 0.05, cools(1.6), 0); m.userData.uC.copy(col);
      m = fx('glowDecal', dur * 1.4); m.position.copy(P).setY(P.y + 0.03); m.scale.set(R * 1.4, 1, R * 1.4); m.userData.uC.copy(col).multiplyScalar(0.35 * st);
    }
    // dust, sparks and flecks are born on the front as it moves, so they travel with it
    const wantDust = o.dust !== false, wantDebris = o.debris !== false; let rPrev = 0, acc = 0;
    run(dur * 0.85, (k, dt) => {
      const rf = R * 0.96 * easeOut(Math.min(1, k * 0.85)), sp = (rf - rPrev) / Math.max(dt, 1e-4); if (rf <= rPrev) return;
      const base = { shape: 'ring', position: floorP, axis: UP, radius: [rPrev, rf] }, seg = (rf - rPrev) * (rf + 1) * 0.5;   // more for a longer front
      if (wantDust) {
        acc += seg * 2.4; const n = Math.floor(acc); acc -= n;
        if (n > 0) smoke.emit({ ...base, count: n, height: 0.4, radial: [sp * 0.12, sp * 0.3], axial: [0.3, 2.2], life: [0.9, 2.2], size: [0.9, 2.0], sizeEnd: 2.3, color: [0.13, 0.14, 0.16], colorEnd: [0.05, 0.053, 0.06], drag: 2.2, gravity: -0.01, turbulence: 1.2, colorVar: 0.3 });
        sparks.emit({ ...base, count: seg * 26, radial: [sp * 0.2, sp * 0.7], axial: [0.5, 6], life: [0.25, 0.8], size: [0.02, 0.04], color: hotter(col, 4, 1), colorEnd: mul(col, 0.8), drag: 2.4, gravity: 0.7 });
        glow.emit({ ...base, count: seg * 6, height: 0.3, radial: [0, sp * 0.1], axial: [0.3, 2.5], life: [0.8, 2.4], size: [0.03, 0.08], sizeEnd: 0.3, color: mul(col, 2.5), colorEnd: mul(col, 0.6), drag: 1.5, turbulence: 4, gravity: -0.05 });
      }
      if (wantDebris) debris.emit({ ...base, count: seg * 1.1, dir: UP, spread: 0.6, speed: [2.5, 8], radial: [sp * 0.1, sp * 0.35], life: [1.2, 2.4], size: [0.04, 0.13], color: mul(col, 0.5), gravity: 1, drag: 0.2 });
      rPrev = rf;
    });
  };

  // =========================================================================
  // groundMark: broken, glowing floor in exactly the shape of a warning, for `life` seconds. The cracks run out from `position`.
  //   shape 'circle' (radius) | 'cone' (range, angle, direction) | 'rect' (length, width, direction; it begins at position)
  //   life (default 9, or api.markLife)   color   glow (default 1)
  // The pattern is the crack decal's; the shape is cut out of it by the geometry, whose uv are those of the whole round decal.
  // =========================================================================
  const cuts = new Map(), marks = [];
  const cutOut = (key, half, reach) => {      // half(r): half the angle of the shape at the radius r (0 to 1); reach: how far it goes. All in units of its longest side
    if (cuts.has(key)) return cuts.get(key); const rows = 40, cols = 36, pos = [], nor = [], tex = [], idx = [], rag = (s) => { const x = Math.sin(s * 127.1) * 43758.5453; return (x - Math.floor(x) - 0.5) * 2; };
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols * 2 - 1, r0 = j / rows, h = half(r0) , a = u * h + (Math.abs(u) === 1 && h < 3 ? rag(j + u * 50) * 0.012 : 0), r = r0 * reach(a) * (j === rows ? 1 + rag(i + 7) * 0.006 : 1), x = Math.sin(a) * r, z = Math.cos(a) * r;
      pos.push(x, 0, z); nor.push(0, 1, 0); tex.push(0.5 + x * CUT / 2, 0.5 + z * CUT / 2);
      if (i < cols && j < rows) { const p = j * (cols + 1) + i, q = p + cols + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setIndex(idx); cuts.set(key, g); return g;
  };
  const CUT = 0.72;       // how much of the round decal is used: beyond this its cracks thin out
  api.groundMark = (o = {}) => {
    const dir = (o.direction || _b.set(0, 0, 1)), life = o.life ?? stays(9), col = hdr(o.color ?? 0xff7a30), size = o.shape === 'cone' ? o.range : o.shape === 'rect' ? o.length : o.radius; let geo;
    if (o.shape === 'cone') geo = cutOut('cone' + o.angle.toFixed(3), () => o.angle / 2, () => 1);
    else if (o.shape === 'rect') { const w = o.width / o.length / 2; geo = cutOut('rect' + w.toFixed(3), () => Math.PI / 2, (a) => Math.min(w / Math.max(1e-4, Math.abs(Math.sin(a))), 1 / Math.max(1e-4, Math.cos(a)))); }
    else geo = cutOut('circle', () => Math.PI, () => 1);
    let m = marks.find((q) => !q.visible && q.geometry === geo);
    if (!m) { m = new THREE.Mesh(geo, M.crack); m.name = 'vfx:mark'; m.renderOrder = 1; m.frustumCulled = false; m.userData = { uA: new THREE.Vector4(), uB: new THREE.Vector4(), uC: new THREE.Vector3(), uD: new THREE.Vector4() }; marks.push(m); root.add(m); }
    m.visible = true; m.position.copy(o.position).setY((o.position.y || 0) + 0.013); m.rotation.y = Math.atan2(dir.x, dir.z); m.scale.set(size, 1, size);
    const GROWN = 0.17;      // s the cracks take to run out to the end; here they are there with the blow
    m.userData.uA.set(ctx.time - GROWN, life + GROWN, cools(2.2), 0.8 * (o.glow ?? 1)); m.userData.uB.set(rng() * 20, Math.max(6, size / CUT / 1.1), 0, 0); m.userData.uC.copy(col);
    const over = () => { ctx.closing.delete(over); m.visible = false; }; ctx.closing.add(over); after(life, over); return m;
  };

  // =========================================================================
  // coneBlast: a blow that tears up a sector of the floor: dust, sparks and debris run outward inside it, and it leaves a groundMark of that shape.
  //   position, direction, angle, range (as the warning's)   duration (default 0.4)   color   life of the mark (default 9)
  // =========================================================================
  api.coneBlast = (o = {}) => {
    const P = o.position.clone().setY((o.position.y || 0) + 0.05), D = o.direction.clone().setY(0).normalize(), R = o.range, A = o.angle, dur = o.duration ?? 0.4, col = hdr(o.color ?? 0xff7a30), arc = [-A / 2, A]; let was = 0;
    api.groundMark({ shape: 'cone', position: o.position, direction: D, range: R, angle: A, color: o.color, life: o.life });
    for (const f of [0.35, 0.75]) flash(_c.copy(P).addScaledVector(D, R * f).setY(P.y + 1.5), col, 200, dur * 0.8);
    run(dur, (k, dt) => {
      const r = R * easeOut(k); if (r <= was) return; const sp = (r - was) / Math.max(dt, 1e-4), base = { shape: 'ring', position: P, axis: UP, ref: D, arc, radius: [was, r] }, seg = (r - was) * (r + was) * 0.5 * A / 6.28; was = r;
      smoke.emit({ ...base, count: seg * 1.6, height: 0.4, radial: [sp * 0.08, sp * 0.2], axial: [0.3, 2.4], life: [0.8, 1.9], size: [0.9, 1.9], sizeEnd: 2.2, color: [0.13, 0.12, 0.12], colorEnd: [0.05, 0.05, 0.055], drag: 3, gravity: -0.01, turbulence: 1.2, colorVar: 0.3 });
      sparks.emit({ ...base, count: seg * 26, radial: [sp * 0.1, sp * 0.4], axial: [1, 9], life: [0.25, 0.9], size: [0.02, 0.045], color: hotter(col, 5, 1), colorEnd: mul(col, 0.8), drag: 3, gravity: 0.8 });
      glow.emit({ ...base, count: seg * 6, height: 0.3, radial: [0, sp * 0.06], axial: [0.5, 3.5], life: [0.7, 2.2], size: [0.03, 0.09], sizeEnd: 0.3, color: mul(col, 3), colorEnd: mul(col, 0.6), drag: 1.5, turbulence: 4, gravity: -0.05 });
      debris.emit({ ...base, count: seg * 1.4, dir: UP, spread: 0.5, speed: [3, 9], radial: [sp * 0.05, sp * 0.15], life: [1.2, 2.4], size: [0.05, 0.16], color: mul(col, 0.8), gravity: 1, drag: 0.4 });
    });
  };
}
