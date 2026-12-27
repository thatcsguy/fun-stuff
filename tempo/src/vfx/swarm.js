// Swarm: an instanced flock of small lit metal shards that flies between
// target point clouds. Simulation and drawing are entirely on the GPU; the CPU
// only uploads a new target cloud when you call morph().
//
//   const sw = vfx.swarm({ count: 65536, size: 0.14 });
//   sw.morph(Swarm.fromObject(bossMesh, sw.count), { order: 'y', delay: [0, 1.2] });
//   sw.explode(centre, 18, 0.8);     // blow apart, hang for 0.8 s, then fly back to the current targets
//
// Each shard is a spring towards its own target with heavy damping, pushed
// about by the flow-noise field while it is far away. `delay` holds each shard
// back for its own time, which is what makes a body form in a wave instead of
// all at once.
import * as THREE from 'three';
import { Fn, If, uniform, instancedArray, instanceIndex, vec3, vec4, float, sin, mix, exp, normalize, cross, length, max, min, smoothstep, pow, positionGeometry, dot, fract, saturate, select, vertexStage, normalView, normalWorld, positionViewDirection } from 'three/tsl';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { flowNoise, rotateAxis, hdr } from './tsl-util.js';

/** A thin, slightly bent sliver about 1 unit long: 6 triangles. */
export function shardGeometry() {
  const p = [[0, 0.62, 0], [0.2, 0.05, 0.05], [-0.17, -0.02, 0.04], [0.03, -0.5, 0], [0.02, 0.04, -0.07]];
  const f = [[0, 2, 1], [1, 2, 3], [0, 1, 4], [0, 4, 2], [3, 4, 1], [3, 2, 4]];
  const pos = []; for (const t of f) for (const i of t) pos.push(...p[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

export class Swarm {
  /**
   * @param {WebGPURenderer} renderer
   * @param {object} o  count (default 65536), size metres (default 0.14; morph() re-fits it to clouds that know their area), sizeVar 0..1 (default 0.5), color (metal tint, default 0x8f97a8),
   *                    env 0..1: built-in sky-and-rim sheen so the metal reads without an environment map (default 1; lower it if the scene has one),
   *                    glow (colour shards take on while moving fast and along the "veins", default 0xff7a30), veins 0..1: share of shards that always glow (default 0.06),
   *                    stiffness (default 26), damping (default 7), turbulence m/s^2 (default 26), spread: radius of the starting cloud (default 20), center Vector3
   */
  constructor(renderer, o = {}) {
    this.renderer = renderer;
    const N = this.count = Math.max(1, Math.floor(o.count ?? 65536));
    const pos = this.pos = instancedArray(N, 'vec4');   // xyz, seed
    const vel = this.vel = instancedArray(N, 'vec4');   // xyz, -
    const tgt = this.tgt = instancedArray(N, 'vec4');   // xyz, delay seconds
    const nrm = this.nrm = instancedArray(N, 'vec4');   // rest normal xyz, size multiplier
    const U = this.U = {
      dt: uniform(1 / 60), time: uniform(0), t0: uniform(0), stiffness: uniform(o.stiffness ?? 26), damping: uniform(o.damping ?? 7), turbulence: uniform(o.turbulence ?? 26),
      free: uniform(0), kick: uniform(0), kickPos: uniform(new THREE.Vector3()), kickForce: uniform(0), gravity: uniform(0),
      size: uniform(o.size ?? 0.14), glowAmt: uniform(1), veins: uniform(o.veins ?? 0.06), env: uniform(o.env ?? 1),
    };
    this.time = 0; this.freeUntil = -1; this.sizeGoal = U.size.value;

    // start: a loose ball around the centre, at rest
    const C = o.center || new THREE.Vector3(0, 6, 0), R = o.spread ?? 20, sv = o.sizeVar ?? 0.5;
    const pa = pos.value.array, ta = tgt.value.array, na = nrm.value.array;
    let s = 0x9e3779b9; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < N; i++) {
      const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z), d = R * Math.cbrt(rnd()), k = i * 4;
      pa[k] = ta[k] = C.x + r * Math.cos(a) * d; pa[k + 1] = ta[k + 1] = Math.max(0.2, C.y + z * d); pa[k + 2] = ta[k + 2] = C.z + r * Math.sin(a) * d; pa[k + 3] = rnd(); ta[k + 3] = 0;
      na[k] = r * Math.cos(a); na[k + 1] = z; na[k + 2] = r * Math.sin(a); na[k + 3] = 1 - sv + sv * 2 * rnd() * rnd();
    }
    this.sizeMean = (1 - sv) ** 2 + (1 - sv) * sv + sv * sv * 4 / 9;      // mean of the squared size multiplier: (1-sv + 2 sv ab)^2 over uniform a, b

    this.updateNode = Fn(() => {
      const P = pos.element(instanceIndex), V = vel.element(instanceIndex), T = tgt.element(instanceIndex);
      const dt = U.dt, seed = P.w, p = vec3(P.xyz).toVar(), v = vec3(V.xyz).toVar();
      If(U.kick.greaterThan(0.5), () => {             // one-frame radial impulse
        const d = p.sub(U.kickPos), l = max(length(d), 0.05);
        const rndDir = normalize(vec3(fract(seed.mul(17.13)), fract(seed.mul(71.7)), fract(seed.mul(39.31))).sub(0.5).add(vec3(0.001, 0, 0)));
        v.addAssign(d.div(l).add(rndDir.mul(0.6)).mul(U.kickForce).mul(seed.mul(0.9).add(0.35)));
      });
      const tt = U.time.sub(U.t0).sub(T.w);
      If(U.free.greaterThan(0.5), () => {             // thrown: drag, a little gravity, turbulence
        v.addAssign(flowNoise(p.mul(0.22).add(seed.mul(3)), U.time.mul(0.5)).mul(U.turbulence.mul(0.25)).mul(dt));
        v.y.subAssign(U.gravity.mul(dt));
        v.mulAssign(exp(float(-1.6).mul(dt)));
      }).ElseIf(tt.greaterThan(0), () => {            // on its way to (or resting at) its target
        const d = T.xyz.sub(p), dist = length(d), ramp = saturate(tt.div(0.35));
        const far = smoothstep(0.08, 3.5, dist);
        const turb = flowNoise(p.mul(0.3).add(seed.mul(5)), U.time.mul(0.6)).mul(U.turbulence).mul(far);
        v.addAssign(d.mul(U.stiffness.mul(ramp).mul(seed.mul(0.6).add(0.7))).add(turb).mul(dt));
        v.mulAssign(exp(U.damping.negate().mul(mix(1.0, 0.45, far)).mul(dt)));
      }).Else(() => { v.mulAssign(exp(float(-6).mul(dt))); });       // waiting for its turn: hold still
      p.addAssign(v.mul(dt));
      If(p.y.lessThan(0.04), () => { p.y.assign(0.04); v.y.assign(abs0(v.y).mul(0.3)); });
      pos.element(instanceIndex).assign(vec4(p, seed));
      vel.element(instanceIndex).assign(vec4(v, 0));
    })().compute(N);

    // ---- drawing ----
    const P = pos.toAttribute(), Vv = vel.toAttribute(), T = tgt.toAttribute(), Nn = nrm.toAttribute();
    const mat = this.material = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: o.roughness ?? 0.38, metalness: o.metalness ?? 0.7, flatShading: true });
    const speed = length(Vv.xyz), settled = smoothstep(1.6, 0.03, length(T.xyz.sub(P.xyz)));
    mat.positionNode = Fn(() => {
      const seed = P.w, n = normalize(Nn.xyz.add(vec3(0, 1e-4, 0)));
      const local = positionGeometry.mul(U.size.mul(Nn.w)).toVar();
      // roll about its own long axis by seed, then tumble while flying
      const axis = normalize(vec3(fract(seed.mul(17.13)), fract(seed.mul(71.7)), fract(seed.mul(39.31))).sub(0.5).add(vec3(0.001, 0, 0)));
      const ang = settled.oneMinus().mul(seed.mul(40).add(U.time.mul(seed.mul(7).add(3))));
      local.assign(rotateAxis(rotateAxis(local, vec3(0, 1, 0), seed.mul(6.2832)), axis, ang));
      // lay it on the surface: rotate +Z (the sliver's flat side) onto the rest normal
      const c = n.z, a = vec3(n.y.negate(), n.x, 0);        // cross(+Z, n)
      const laid = local.mul(c).add(cross(a, local)).add(a.mul(dot(a, local)).div(max(c.add(1), 1e-3)));
      const oriented = mix(local, select(c.greaterThan(-0.999), laid, local.mul(vec3(1, 1, -1))), settled);
      const hover = n.mul(sin(U.time.mul(1.3).add(seed.mul(40))).mul(0.012).mul(settled));
      return P.xyz.add(oriented).add(hover);
    })();
    const tint = hdr(o.color ?? 0x8f97a8), glow = hdr(o.glow ?? 0xff7a30);
    const vSeed = vertexStage(P.w), vHot = vertexStage(smoothstep(2.5, 22, speed).add(smoothstep(U.veins.oneMinus(), U.veins.oneMinus().add(0.01), fract(P.w.mul(91.7))).mul(sin(U.time.mul(2.2).add(P.w.mul(60))).mul(0.3).add(0.7))));
    this.uTint = uniform(tint); this.uGlow = uniform(glow);
    mat.colorNode = this.uTint.mul(mix(0.55, 1.15, fract(vSeed.mul(13.7))));
    // a stand-in for an environment: a cool sky on up-facing faces, a warm floor bounce below, and a rim at grazing angles
    const sheen = Fn(() => {
      const ndv = saturate(dot(normalView, positionViewDirection).abs()), up = normalWorld.y.mul(0.5).add(0.5);
      const sky = mix(vec3(0.05, 0.035, 0.03), vec3(0.16, 0.2, 0.3), smoothstep(0.2, 0.9, up));
      return this.uTint.mul(sky.add(vec3(0.5, 0.6, 0.8).mul(pow(ndv.oneMinus(), 3).mul(0.55)))).mul(U.env);
    })();
    mat.emissiveNode = this.uGlow.mul(vHot).mul(U.glowAmt).mul(2.2).add(sheen);
    this.mesh = new THREE.Mesh(o.geometry || shardGeometry(), mat);
    this.mesh.count = N; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.name = 'vfx:swarm';
    this.mesh.castShadow = false; this.mesh.receiveShadow = false;
  }

  /**
   * Fly to a new cloud. cloud = { positions: Float32Array (xyz per point), normals?: Float32Array }.
   * If the cloud has fewer points than shards the points are reused; if it has more, the extra are dropped.
   * o.delay [min, max] seconds each shard waits (default [0, 0.6])
   * o.order 'random' | 'y' (bottom first) | '-y' (top first) | 'radial' (from o.center outward) | 'index'   (default 'random')
   * o.jitter 0..1 how much randomness is mixed into the order (default 0.25)
   * o.stiffness, o.damping, o.turbulence: change the feel from now on
   * o.cover: how many times over the shards should tile the cloud's surface, when the cloud has an `area` (default 1.5; 0 keeps the current size)
   * Returns the seconds until the last shard starts moving.
   */
  morph(cloud, o = {}) {
    const N = this.count, src = cloud.positions, M = Math.floor(src.length / 3), sn = cloud.normals, ta = this.tgt.value.array, na = this.nrm.value.array;
    const d = o.delay ?? [0, 0.6], order = o.order ?? 'random', jit = o.jitter ?? 0.25, C = o.center || _zero;
    let s = (this._seed = ((this._seed || 12345) * 1664525 + 1013904223) >>> 0) || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    let lo = Infinity, hi = -Infinity; const key = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const j = (i < M ? i : Math.floor(rnd() * M)) * 3, x = src[j], y = src[j + 1], z = src[j + 2], k = i * 4;
      ta[k] = x; ta[k + 1] = y; ta[k + 2] = z;
      if (sn) { na[k] = sn[j]; na[k + 1] = sn[j + 1]; na[k + 2] = sn[j + 2]; }
      const v = order === 'y' ? y : order === '-y' ? -y : order === 'radial' ? Math.hypot(x - C.x, y - C.y, z - C.z) : order === 'index' ? i : rnd();
      key[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    const span = hi - lo || 1;
    for (let i = 0; i < N; i++) { const k = (key[i] - lo) / span; ta[i * 4 + 3] = d[0] + (d[1] - d[0]) * Math.min(1, Math.max(0, k * (1 - jit) + rnd() * jit)); }
    this.tgt.value.needsUpdate = true; if (sn) this.nrm.value.needsUpdate = true;
    if (o.stiffness != null) this.U.stiffness.value = o.stiffness; if (o.damping != null) this.U.damping.value = o.damping; if (o.turbulence != null) this.U.turbulence.value = o.turbulence;
    const cover = o.cover ?? 1.5; if (cloud.area && cover > 0) this.sizeGoal = Math.sqrt(cover * cloud.area / (N * SHARD_AREA * this.sizeMean));
    this.U.t0.value = Math.max(this.time, this.freeUntil);
    return d[1];
  }

  /** Blow the flock apart from `center` at about `force` m/s. It drifts for `hold` seconds, then flies back to its targets. */
  explode(center, force = 16, hold = 0.8, gravity = 0) {
    this.U.kickPos.value.copy(center); this.U.kickForce.value = force; this._kick = true; this.U.gravity.value = gravity;
    this.freeUntil = this.time + hold; this.U.t0.value = this.freeUntil;
  }

  setColors(tint, glow) { if (tint != null) hdr(tint, 1, this.uTint.value); if (glow != null) hdr(glow, 1, this.uGlow.value); }

  update(dt, time) {
    this.time = time; const U = this.U; U.dt.value = Math.min(dt, 1 / 20); U.time.value = time;
    U.size.value += (this.sizeGoal - U.size.value) * Math.min(1, dt * 2.5);
    U.free.value = time < this.freeUntil ? 1 : 0; U.kick.value = this._kick ? 1 : 0; this._kick = false;
    this.renderer.compute(this.updateNode);
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); this.updateNode.dispose(); }

  // ---- point cloud makers: each returns { positions, normals } with n points ----

  /** Points spread over the surfaces of every mesh under `object`, in world space, shared out by area. */
  static fromObject(object, n) {
    object.updateWorldMatrix(true, true);
    const list = []; let total = 0;
    object.traverse((m) => { if (!m.isMesh || !m.geometry || !m.geometry.attributes.position || m.userData.noSwarm) return; const sp = new MeshSurfaceSampler(m).build(), sc = new THREE.Vector3().setFromMatrixScale(m.matrixWorld); const w = sp.distribution[sp.distribution.length - 1] * (sc.x * sc.y + sc.y * sc.z + sc.x * sc.z) / 3; list.push({ m, sp, w }); total += w; });
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), p = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3();
    let i = 0;
    list.forEach((e, li) => {
      const cnt = li === list.length - 1 ? n - i : Math.min(n - i, Math.round(n * e.w / total)); nm.getNormalMatrix(e.m.matrixWorld);
      for (let k = 0; k < cnt; k++, i++) { e.sp.sample(p, nn); p.applyMatrix4(e.m.matrixWorld); nn.applyMatrix3(nm).normalize(); positions.set([p.x, p.y, p.z], i * 3); normals.set([nn.x, nn.y, nn.z], i * 3); }
    });
    return { positions, normals, area: total };
  }

  static sphere(n, center, radius, shell = 0.08) {
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const z = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - z * z), a = i * 2.39996323, d = radius * (1 - shell * Math.random()); const x = r * Math.cos(a), y = r * Math.sin(a); positions.set([center.x + x * d, center.y + z * d, center.z + y * d], i * 3); normals.set([x, z, y], i * 3); }
    return { positions, normals, area: 4 * Math.PI * radius * radius };
  }

  /** A flat ring (or several concentric ones) facing `normal`. */
  static ring(n, center, radius, width = 1, normal = new THREE.Vector3(0, 0, 1), rings = 1) {
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize()), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const ring = i % rings, a = Math.random() * 6.2832, r = radius * (1 - ring * 0.28) + (Math.random() - 0.5) * width; v.set(Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 0.15).applyQuaternion(q).add(center); positions.set([v.x, v.y, v.z], i * 3); normals.set([normal.x, normal.y, normal.z], i * 3); }
    return { positions, normals };
  }

  /** A loose ball of drifting shards. */
  static cloud(n, center, radius) {
    const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const z = Math.random() * 2 - 1, a = Math.random() * 6.2832, r = Math.sqrt(1 - z * z), d = radius * Math.cbrt(Math.random()); positions.set([center.x + r * Math.cos(a) * d, Math.max(0.2, center.y + z * d), center.z + r * Math.sin(a) * d], i * 3); normals.set([r * Math.cos(a), z, r * Math.sin(a)], i * 3); }
    return { positions, normals };
  }
}
const _zero = new THREE.Vector3();
const SHARD_AREA = 0.2;      // one face of shardGeometry() at size 1, in m^2
const abs0 = (x) => max(x, x.negate());

/** Stand-in when there is no WebGPU compute: same methods, draws nothing. */
export class NullSwarm {
  constructor(o = {}) { this.count = o.count ?? 0; this.mesh = new THREE.Object3D(); }
  morph() { return 0; } explode() {} setColors() {} update() {} dispose() {}
}
