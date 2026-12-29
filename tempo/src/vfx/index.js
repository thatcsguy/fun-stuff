// Tempo VFX library.
//
//   const vfx = createVfx(renderer, scene, camera);
//   each frame:  vfx.update(dt);            // before rendering
//   vfx.slash({...}); vfx.impact({...}); const beam = vfx.laser({...}); beam.set(from, to); beam.stop();
//
// Two hooks for the post chain (see post.js for both in use):
//   col = vfx.screenFx(col)            speed lines, impact frames and the dimmer, applied to the scene colour before bloom
//   vfx.setSceneDepth(depthTexture)    lets the distortion layer hide behind solid things
//
// Everything is added under one Group in `scene` (vfx.root), except the
// distortion layer, which lives in its own scene (vfx.distortScene) and must be
// rendered into a texture by the post stack: see post.js.
// Units: metres, seconds, Y up, floor at y = 0. Colours are linear HDR.
import * as THREE from 'three';
import { uniform } from 'three/tsl';
import { ParticlePool, NullPool, Stream } from './particles.js';
import { Ribbon } from './ribbon.js';
import { buildMaterials } from './materials.js';
import { makeRng, hdr, perp } from './tsl-util.js';
import { installEffects, bakePose } from './effects.js';
import { installEffects2, GRADES } from './effects2.js';
import { createScreenFx } from './screen.js';
import { Swarm, NullSwarm, shardGeometry } from './swarm.js';

export function createVfx(renderer, scene, camera, opts = {}) {
  const uTime = uniform(0);
  const M = buildMaterials(uTime);
  const screen = createScreenFx(uTime);
  const rng = makeRng(opts.seed ?? 90210);
  const root = new THREE.Group(); root.name = 'vfx'; scene.add(root);
  const distortScene = new THREE.Scene(); distortScene.name = 'vfx-distortion';
  const q = opts.quality ?? 1; // scales pool sizes
  const cap = (n) => Math.max(1024, Math.round(n * q));

  // ---- particle pools -------------------------------------------------------
  // GPU compute needs the WebGPU backend. On the WebGL2 fallback the pools become no-ops: mesh effects still play.
  const gpu = renderer.backend && renderer.backend.isWebGPUBackend === true;
  const pools = !gpu ? { smoke: new NullPool(), debris: new NullPool(), glow: new NullPool(), sparks: new NullPool() } : {
    smoke: new ParticlePool(renderer, { name: 'smoke', capacity: cap(16384), kind: 'billboard', look: 'smoke', blend: 'premult', minPixels: 0, soft: 0.9, spin: 0.35, fadeIn: 0.12, fadeOut: 1.3, colorCurve: 0.3, turbFreq: 0.25, turbSpeed: 0.3 }),
    debris: new ParticlePool(renderer, { name: 'debris', capacity: cap(2048), kind: 'mesh', collide: true }),
    glow: new ParticlePool(renderer, { name: 'glow', capacity: cap(131072), ambient: 8192, kind: 'billboard', look: 'glow', fadeIn: 0.06, fadeOut: 1.4, turbFreq: 0.45, turbSpeed: 0.6 }),
    sparks: new ParticlePool(renderer, { name: 'sparks', capacity: cap(131072), ambient: 1024, kind: 'stretch', look: 'spark', collide: true, stretch: 0.03, maxStretch: 2.6, fadeIn: 0.02, fadeOut: 1.2 }),
  };
  pools.smoke.mesh.renderOrder = 10; pools.glow.mesh.renderOrder = 30; pools.sparks.mesh.renderOrder = 31;
  for (const k in pools) root.add(pools[k].mesh);

  // ---- pooled transient meshes (shared materials, per-mesh uniforms in userData) ----
  const quad = new THREE.PlaneGeometry(1, 1);
  const TYPES = {
    ring: { mat: M.ring, geo: quad, order: 22 }, flare: { mat: M.flare, geo: quad, order: 40 },
    crescent: { mat: M.crescent, geo: new THREE.PlaneGeometry(1, 1, 56, 6), order: 24 },
    beam: { mat: M.beam, geo: new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), order: 26 },
    shell: { mat: M.shell, geo: new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), order: 25 },
    telegraph: { mat: M.telegraph, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), order: 3 },
    crack: { mat: M.crack, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), order: 1 },
    glowDecal: { mat: M.glowDecal, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), order: 4 },
    ghost: { mat: M.ghost, geo: new THREE.CapsuleGeometry(0.34, 1.12, 6, 16).translate(0, 0.9, 0), order: 23 },
    scorch: { mat: M.scorch, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), order: 2 },
    dome: { mat: M.dome, geo: new THREE.SphereGeometry(1, 64, 40), order: 21 },
    sigil: { mat: M.sigil, geo: quad, order: 5 }, sigilUp: { mat: M.sigilUp, geo: quad, order: 20 },
    distRing: { mat: M.distRing, geo: quad, dist: true }, distPuff: { mat: M.distPuff, geo: quad, dist: true },
    distBeam: { mat: M.distBeam, geo: new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), dist: true },
  };
  const free = {}, active = [];
  let time = 0;

  /** Take a mesh of `type` from the pool. Finite `dur`: it returns itself after that long. Otherwise call release(). */
  function fx(type, dur = Infinity) {
    const T = TYPES[type]; let m = (free[type] || (free[type] = [])).pop();
    if (!m) {
      m = new THREE.Mesh(T.geo, T.mat); m.frustumCulled = false; m.renderOrder = T.order || 0; m.name = 'vfx:' + type;
      m.userData = { fxType: type, uA: new THREE.Vector4(), uB: new THREE.Vector4(), uC: new THREE.Vector3(1, 1, 1), uD: new THREE.Vector4(), uP0: new THREE.Vector3(), uP1: new THREE.Vector3(0, 1, 0) };
      (T.dist ? distortScene : root).add(m);
    }
    m.visible = true; m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    const u = m.userData; u.uA.set(time, isFinite(dur) ? dur : 0, 1, 0); u.uB.set(0, 0, 0, 0); u.uC.set(1, 1, 1); u.uD.set(0, 0, 0, 0); u.live = true;
    if (isFinite(dur)) active.push({ m, end: time + dur });
    return m;
  }
  function release(m) { if (!m || !m.userData.live) return; m.userData.live = false; m.visible = false; free[m.userData.fxType].push(m); }

  // ---- ribbons --------------------------------------------------------------
  const RIB = { bladeTrail: { mat: M.bladeTrail, n: 96, order: 24 }, streak: { mat: M.streak, n: 48, order: 23 }, sear: { mat: M.sear, n: 400, order: 2 }, cut: { mat: M.cut, n: 400, order: 6 } };
  const ribFree = {}, ribActive = [];
  /** Take a ribbon. It is recycled once its newest point is older than `life`. */
  function ribbon(type, life) {
    const T = RIB[type]; let r = (ribFree[type] || (ribFree[type] = [])).pop();
    if (!r) { r = new Ribbon(T.mat, T.n); r.type = type; r.mesh.renderOrder = T.order; r.mesh.name = 'vfx:ribbon:' + type; r.mesh.userData = { uA: new THREE.Vector4(), uB: new THREE.Vector4(), uC: new THREE.Vector3(1, 1, 1), uD: new THREE.Vector4() }; root.add(r.mesh); }
    r.live = true; r.clear(); r.life = life; r.hold = false; r.lastBirth = time; r.mesh.userData.uA.set(life, 1, 0, rng() * 10);
    ribActive.push(r); return r;
  }

  // ---- lights ---------------------------------------------------------------
  const lights = [];
  const nLights = opts.lights ?? 6;
  for (let i = 0; i < nLights; i++) { const l = new THREE.PointLight(0xffffff, 0, opts.lightDistance ?? 40, 2); l.castShadow = false; l.name = 'vfx:light' + i; root.add(l); lights.push({ l, t0: 0, dur: 0, peak: 0, held: false }); }
  function takeLight() { let best = null; for (const s of lights) { if (s.held) continue; if (!best || s.l.intensity < best.l.intensity) best = s; } return best; }
  /** A short light pulse. */
  function flash(position, color, intensity, dur = 0.2) {
    const s = takeLight(); if (!s) return;
    s.l.position.copy(position); s.l.color.setRGB(color.x, color.y, color.z); const mx = Math.max(color.x, color.y, color.z, 1e-3); s.l.color.multiplyScalar(1 / mx);
    s.peak = intensity * 0.3; s.l.intensity = s.peak; s.t0 = time; s.dur = dur;
  }
  /** A light the caller drives until it calls .release(). */
  function holdLight() { const s = takeLight(); if (!s) return null; s.held = true; s.dur = 0; s.l.intensity = 0; s.release = () => { s.held = false; s.l.intensity = 0; }; return s; }

  // ---- scheduling -----------------------------------------------------------
  const tasks = [], streams = [], updaters = [], swarms = []; let pendingDepth = null;
  /** fn(k, dt) every frame for `dur` seconds, k = 0..1 (always called once with k = 1). */
  function run(dur, fn, delay = 0) { tasks.push({ t0: time + delay, dur, fn }); }
  function after(delay, fn) { tasks.push({ t0: time + delay, dur: 0, fn }); }
  function stream(pool, o) { const s = new Stream(pools[pool], o); streams.push(s); s.stop = () => { s.on = false; const i = streams.indexOf(s); if (i >= 0) streams.splice(i, 1); }; return s; }

  const ctx = {
    renderer, scene, camera, root, distortScene, pools, M, rng, fx, release, ribbon, flash, holdLight, run, after, stream, updaters, hdr, perp, screen,
    get time() { return time; },
  };

  function update(dt) {
    if (!(dt > 0)) return;
    time += dt; uTime.value = time;
    for (let i = tasks.length - 1; i >= 0; i--) {
      const t = tasks[i]; if (time < t.t0) continue;
      const k = t.dur > 0 ? Math.min(1, (time - t.t0) / t.dur) : 1;
      t.fn(k, dt); if (k >= 1) tasks.splice(tasks.indexOf(t), 1);
    }
    for (let i = updaters.length - 1; i >= 0; i--) if (updaters[i](dt) === false) updaters.splice(i, 1);
    for (let i = streams.length - 1; i >= 0; i--) streams[i].update(dt);
    for (const k in pools) pools[k].update(dt, time);
    for (const s of swarms) s.update(dt, time);
    // The depth texture is only wired in once its pass has drawn a frame: until then three does not know whether it is multisampled.
    if (pendingDepth && pendingDepth.renderTarget) { M.setSceneDepth(pendingDepth); pendingDepth = null; }
    for (let i = active.length - 1; i >= 0; i--) if (time >= active[i].end) { release(active[i].m); active.splice(i, 1); }
    for (let i = ribActive.length - 1; i >= 0; i--) { const r = ribActive[i]; if (!r.hold && time - r.lastBirth > r.life) { r.live = false; r.mesh.visible = false; ribFree[r.type].push(r); ribActive.splice(i, 1); } }
    for (const s of lights) if (!s.held && s.dur > 0) { const k = (time - s.t0) / s.dur; s.l.intensity = k >= 1 ? 0 : s.peak * (1 - k) * (1 - k); if (k >= 1) s.dur = 0; }
  }

  const api = {
    update, root, distortScene, pools, materials: M, ctx, flash, gpuParticles: gpu,
    get time() { return time; },
    /** Estimated live particles, pool capacity and live effect meshes. */
    stats() { let p = 0, c = 0; for (const k in pools) { p += pools[k].alive(); c += pools[k].capacity; } return { particles: p, capacity: c, meshes: active.length + ribActive.length, streams: streams.length }; },
    /** Show one of every mesh type at zero intensity so all pipelines compile before the fight. Render a frame or two afterwards. */
    prime() {
      for (const type in TYPES) { const m = fx(type, 0.05); m.userData.uA.z = 0; m.scale.setScalar(0.01); m.position.set(0, -50, 0); }
      for (const type in RIB) { const r = ribbon(type, 0.05); const a = new THREE.Vector3(0, -50, 0), b = new THREE.Vector3(0.01, -50, 0); r.push(a, b, time); r.push(b, a, time); r.mesh.userData.uA.y = 0; }
      const far = new THREE.Vector3(0, -50, 0); for (const k in pools) pools[k].emit({ count: 1, position: far, life: [0.05, 0.05], size: [0.001, 0.001] });
    },
    /** Post hook: returns the scene colour node with speed lines, impact frames and the dimmer applied. Use before bloom. */
    screenFx: (colorNode) => screen.apply(colorNode), screen,
    /** Post hook: the scene pass's depth texture (scenePass.getTexture('depth')), so distortion fades out behind solid things. */
    setSceneDepth: (depthTexture) => { pendingDepth = depthTexture || null; if (!pendingDepth) M.setSceneDepth(null); },
    /**
     * An instanced flock of lit metal shards that morphs between point clouds: see swarm.js.
     * vfx.swarm({ count, size, color, glow, ... }) -> Swarm with morph(cloud, opts), explode(center, force, hold), setColors(), dispose().
     * It is updated by vfx.update and drawn under vfx.root. Cloud makers: Swarm.fromObject / sphere / ring / cloud.
     */
    swarm(o = {}) { const s = gpu ? new Swarm(renderer, o) : new NullSwarm(o); swarms.push(s); root.add(s.mesh); const d = s.dispose.bind(s); s.dispose = () => { const i = swarms.indexOf(s); if (i >= 0) swarms.splice(i, 1); d(); }; return s; },
    Swarm, GRADES, bakePose,
    dispose() { scene.remove(root); for (const k in pools) pools[k].dispose(); for (const s of swarms.slice()) s.dispose(); for (const k in M) if (M[k] && M[k].dispose) M[k].dispose(); },
  };
  installEffects(api, ctx);
  installEffects2(api, ctx);
  return api;
}

export { ParticlePool, Stream, Ribbon, Swarm, shardGeometry, GRADES, bakePose };
