// Tempo's arena.
//
// The fight happens on the top wheel of a colossal dead machine: a 40 m disc of wet black stone with brass bands,
// on a drum of gears above a dead machine city, ringed by twelve hovering hour stones and twelve blades the height of
// towers joined by broken pointed arches, under a storm that turns round an opening straight overhead. Beyond them a colossal shut eye watches.
//
//   import { createArena } from './src/env/index.js';
//   const arena = createArena(renderer, scene, camera, { quality: 1 });
//   each frame, before rendering:   arena.update(dt);
//   arena.setPhase(2, 5);           // 1 | 2 | 3, blend seconds (0 = cut)
//   arena.setBeat(n);               // on every beat of the fight's clock: a soft wave runs out through the brass, the gears knock on a tooth
//   arena.pulse(1);                 // a bare flash of the inlay
//   arena.setEye(1, 6);             // the eye beyond the ribs: 0 shut (as it starts) .. 1 wide open, over so many seconds. arena.eyeOpen reads it
//
// What it adds to the scene: arena.root (everything), three lights (arena.lights), scene.fogNode (unless sceneFog: false).
// Docs, costs and the wiring list: tempo/docs/notes/arena.md
import * as THREE from 'three';
import { uniform, vec3, float, mix, smoothstep, dot, max, length, normalize, positionWorld, screenUV, vec2 } from 'three/tsl';
import { createPalette, PHASES } from './palette.js';
import { createFog } from './fog.js';
import { createClouds } from './clouds.js';
import { createSky } from './sky.js';
import { createFloor, RADIUS } from './floor.js';
import { createStructures, NO_MIRROR_LAYER } from './structures.js';
import { createAtmos } from './atmos.js';
import { createMist } from './mist.js';
import { createCull } from './cull.js';

export { PHASES, NO_MIRROR_LAYER, RADIUS };

const STAGE = { angle: 15.5, from: new THREE.Vector3(-22, 78, -46), power: 3.1 };      // half its width in degrees, where it hangs from the spot it is aimed at (m), and its strength at `light: 1`
const QUALITY = { low: 0, medium: 0.5, high: 1 };

export function createArena(renderer, scene, camera, opts = {}) {
  const quality = typeof opts.quality === 'string' ? (QUALITY[opts.quality] ?? 1) : (opts.quality ?? 1);
  const uTime = uniform(0);
  const pal = createPalette(opts.phase ?? 1);
  const fog = createFog(pal);
  const clouds = createClouds(renderer, pal, quality >= 1 ? {} : quality >= 0.5 ? { size: 1536, steps: 32 } : { size: 1024, steps: 24 });
  const sky = createSky(pal, fog, clouds, uTime);
  const floor = createFloor(renderer, pal, fog, sky, uTime, { quality, reflectionScale: opts.reflectionScale, reflectionSamples: opts.reflectionSamples });
  const structures = createStructures(pal, fog, sky, uTime, floor.U.beat, { quality });
  const atmos = createAtmos(pal, fog, uTime, { quality });
  const mist = createMist(pal, fog, uTime, { quality });

  const root = new THREE.Group(); root.name = 'arena';
  root.add(sky.mesh, floor.mesh, structures.root, mist.root, atmos.root);
  if (floor.mirror) root.add(floor.mirror.target);

  // ---- lights --------------------------------------------------------------------------------------------------
  const key = new THREE.DirectionalLight(0xffffff, 1); key.name = 'arena-key';
  key.castShadow = opts.shadows !== false;
  const S = quality >= 1 ? 4096 : quality >= 0.5 ? 2048 : 1024; key.shadow.mapSize.set(S, S);
  const sc = key.shadow.camera; sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 40; sc.far = 760; sc.updateProjectionMatrix();
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.06; key.shadow.radius = 2.5;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1); hemi.name = 'arena-hemi';
  const rim = new THREE.DirectionalLight(0xffffff, 1); rim.name = 'arena-rim';
  // The fight's own light (setStage): seen from above the low sun hardly grazes the floor and there is only black sky to mirror, so in the fight's view a wide, soft pool of storm light comes down through the
  // opening, from behind the boss so that the wet stone answers towards the camera, and falls off to the rim. It throws no shadow. Always in the scene: a light that comes or goes has every material built again.
  const stage = new THREE.SpotLight(0xffffff, 0, 0, STAGE.angle * Math.PI / 180, 1, 0); stage.name = 'arena-stage';
  root.add(key, key.target, hemi, rim, rim.target, stage, stage.target);
  const lights = { key, hemi, rim, stage }, lit = { k: 0, x: 0, z: 0, shade: 1, opt: { light: 1, water: 1, shadows: 1 } };

  scene.add(root);
  if (opts.sceneFog !== false) { scene.fog = null; scene.fogNode = fog.sceneFog(); }
  if (opts.background !== false) scene.background = new THREE.Color(0x000000);

  // things that must not appear in the floor's mirror live on their own layer; the mirror's camera does not see it
  // what is beyond the platform is left out when it cannot be seen (cull.js)
  const beyond = [sky.mesh, mist.root, ...structures.root.children.filter((o) => o.name !== 'env-rim')], cull = createCull(beyond, [...mist.root.children, ...['env-city', 'env-city-spikes'].map((n) => root.getObjectByName(n))], sc);
  const useCamera = (cam) => {
    const mirrored = floor.mirror && floor.mirror.reflector.getVirtualCamera(cam); cam.layers.enable(NO_MIRROR_LAYER);
    if (mirrored) mirrored.layers.disable(NO_MIRROR_LAYER); cull.see(cam, mirrored);
  };
  useCamera(camera);

  // ---- environment map -----------------------------------------------------------------------------------------
  // The storm, the ribs and a dark floor, seen from the middle of the arena, prefiltered for PBR materials: this is
  // what the boss's and the hero's metal reflects. Rebaked when the phase changes (a few times on the way), not per frame.
  let envTarget = null, envAge = 1e9; const useEnv = opts.environment !== false && quality >= 0.5;
  const pmrem = useEnv ? new THREE.PMREMGenerator(renderer) : null, envScene = new THREE.Scene();
  if (useEnv) {
    // Half the saturation of the visible sky: a fully teal environment turns gold and bronze green.
    const envSky = sky.material.clone(); envSky.name = 'env-bake-sky'; { const c = vec3(sky.material.colorNode); envSky.colorNode = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, opts.environmentSaturation ?? 0.45); }
    const m1 = new THREE.Mesh(sky.mesh.geometry, envSky); m1.frustumCulled = false; m1.renderOrder = 900;
    const ribs = root.getObjectByName('env-ribs'), m2 = new THREE.Mesh(ribs.geometry, ribs.material), lights2 = root.getObjectByName('env-rib-lights'), m3 = new THREE.Mesh(lights2.geometry, lights2.material);
    const fm = new THREE.MeshBasicNodeMaterial({ fog: false }); fm.name = 'env-bake-floor'; fm.colorNode = fog.hazeColor(normalize(positionWorld)).mul(0.22);
    envScene.add(m1, m2, m3, new THREE.Mesh(new THREE.CircleGeometry(46, 48).rotateX(-Math.PI / 2), fm));
  }
  const bakeEnvironment = () => {
    if (!useEnv) return; const over = sky.U.over.value; sky.U.over.value = 0;      // what metal reflects is the storm as it is
    envTarget = pmrem.fromScene(envScene, 0, 0.5, 1500, { size: 128, position: new THREE.Vector3(0, 5, 0), renderTarget: envTarget }); envAge = 0; sky.U.over.value = over;
    scene.environment = envTarget.texture; scene.environmentIntensity = opts.environmentIntensity ?? 1;
  };

  // ---- grade: values for the post stack ------------------------------------------------------------------------
  const grade = { tint: pal.U.tint, shadowTint: pal.U.shadowTint, saturation: pal.U.saturation, contrast: pal.U.contrast, exposure: pal.U.exposure, vignette: pal.U.vignette, flash: uniform(0) };
  // col: linear HDR scene colour (after bloom, before tone mapping). Returns the graded colour.
  const applyGrade = (col) => {
    let c = vec3(col).mul(grade.exposure);
    const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, grade.saturation);
    c = c.sub(0.18).mul(grade.contrast).add(0.18).max(0);
    c = c.mul(grade.tint).add(grade.shadowTint.mul(smoothstep(0.35, 0.0, l)));
    const v = smoothstep(0.45, 1.25, length(screenUV.sub(0.5).mul(vec2(1.15, 1.0))).mul(1.5)).mul(grade.vignette).oneMinus();
    return c.mul(v).mul(pal.U.lightning.mul(grade.flash).add(1));
  };

  // ---- beat ----------------------------------------------------------------------------------------------------
  const beat = { n: 0, at: 0, interval: 0.6, auto: opts.bpm ? 60 / opts.bpm : 0, acc: 0, pulse: 0 };
  let clock = 0, wasBusy = false;
  const pulse = (strength = 1) => { beat.pulse = Math.max(beat.pulse, strength); };
  const setBeat = (n) => {
    if (n === beat.n) return;
    const dt = clock - beat.at; if (dt > 0.05 && dt < 4) beat.interval = dt;
    beat.n = n; beat.at = clock; pulse(1);
  };

  // ---- lightning -----------------------------------------------------------------------------------------------
  const bolt = { t: 9, next: 4, dir: new THREE.Vector3(0, 0.3, -1).normalize(), level: 0, forced: [] };
  const rnd = (() => { let s = 0x2545f491 >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const strike = (azimuth = rnd() * Math.PI * 2, elevation = 0.14 + rnd() * 0.5) => { bolt.t = 0; bolt.dir.set(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation)); };
  const envelope = (t) => { let v = 0; for (const [t0, a, tau] of [[0, 1, 0.05], [0.11, 0.55, 0.04], [0.21, 0.85, 0.11]]) if (t >= t0) v += a * Math.exp(-(t - t0) / tau); return v; };

  // ---- per frame -----------------------------------------------------------------------------------------------
  const _c = new THREE.Vector3();
  const applyLights = (flash) => {
    const n = pal.now, dip = 1 - 0.45 * pal.surge;                    // the key gutters in the middle of a phase change
    key.position.copy(n.sunDir).multiplyScalar(400); key.target.position.set(0, 0, 0);
    key.color.setRGB(n.keyColor.x, n.keyColor.y, n.keyColor.z); key.intensity = n.keyIntensity * dip;
    hemi.color.setRGB(n.hemiSky.x, n.hemiSky.y, n.hemiSky.z); hemi.groundColor.setRGB(n.hemiGround.x, n.hemiGround.y, n.hemiGround.z); hemi.intensity = n.hemiIntensity * (1 + 0.8 * flash);
    _c.set(-n.sunDir.x, 0, -n.sunDir.z).normalize().multiplyScalar(0.92).setY(0.38);
    rim.position.copy(_c).multiplyScalar(200); rim.target.position.set(0, 0, 0);
    stage.color.setRGB(n.stageColor.x, n.stageColor.y, n.stageColor.z); stage.intensity = STAGE.power * n.stageIntensity * lit.opt.light * lit.k; stage.target.position.set(lit.x, 0, lit.z); stage.position.copy(STAGE.from).add(stage.target.position);
    sky.U.over.value = lit.opt.water * lit.k * n.stageIntensity; key.shadow.intensity = lit.shade * (1 + (lit.opt.shadows - 1) * lit.k);
    rim.color.setRGB(n.rimColor.x, n.rimColor.y, n.rimColor.z); rim.intensity = n.rimIntensity * (1 + 0.5 * flash);
  };

  let turn = 0;
  const update = (dt) => {
    { const n = arena.shadowEvery || 1, s = key.shadow; s.autoUpdate = n < 2; if (n > 1 && turn++ % n === 0) s.needsUpdate = true; }      // a slow machine draws the shadows every other frame (core/quality.js)
    dt = Math.max(0, Math.min(dt, 0.1)); clock += dt; uTime.value = clock;
    const busy = pal.update(dt);
    // beat
    if (beat.auto > 0) { beat.acc += dt; if (beat.acc >= beat.auto) { beat.acc -= beat.auto; setBeat(beat.n + 1); } }
    floor.U.beat.value = (beat.n % 60 + 60) % 60 + Math.min(0.999, (clock - beat.at) / Math.max(0.05, beat.interval));
    beat.pulse *= Math.exp(-dt * 5.5); floor.U.pulse.value = beat.pulse;
    // lightning: now and then, and three times through a phase change
    bolt.t += dt; bolt.next -= dt;
    if (busy) { for (const at of [0.22, 0.47, 0.6]) if (pal.t >= at && !bolt.forced.includes(at)) { bolt.forced.push(at); strike(); } } else bolt.forced.length = 0;
    if (bolt.next <= 0 && opts.lightning !== false) { strike(); bolt.next = (pal.phase === 2 ? 3.5 : 7) + rnd() * (pal.phase === 2 ? 6 : 11); }
    bolt.level = envelope(bolt.t) * (busy ? 1.2 : 0.8);
    sky.U.bolt.value.set(bolt.dir.x, bolt.dir.y, bolt.dir.z, bolt.level);
    grade.flash.value = busy ? Math.max(0, envelope(bolt.t) - 0.25) * 0.8 : 0;
    applyLights(Math.min(1.5, bolt.level));
    clouds.update(dt, busy);
    envAge += dt; if (envAge > 1e8 || (busy && envAge > 0.4) || (wasBusy && !busy)) bakeEnvironment(); wasBusy = busy;
    structures.update(dt, beat.n, camera, arena.eyeFollows);
  };

  /** Once a frame, after the camera: how much of the picture is the fight's own view (1; 0 in an authored shot, which keeps its own light), where the middle of what matters is, and CFG.arena.stage. */
  const setStage = (k, x, z, opt) => { lit.k = k; lit.x = x; lit.z = z; if (opt) lit.opt = opt; applyLights(Math.min(1.5, bolt.level)); cull.update(camera); };
  /** How dark the key light's shadows are, 0 to 1. */
  const setShade = (k) => { lit.shade = k; };

  const setPhase = (n, seconds = 4) => { pal.setPhase(n, seconds); if (seconds <= 0) { applyLights(0); clouds.refresh(); envAge = 1e9; } };
  applyLights(0);

  const arena = {
    root, radius: RADIUS, quality,
    floor: floor.mesh, mirror: floor.mirror, sky: sky.mesh, clouds, structures, atmos,
    cull, shadowEvery: 1, lights, palette: pal, fog, fogNode: scene.fogNode,
    grade, applyGrade,
    uniforms: { time: uTime, floor: floor.U, fog: fog.U, sky: sky.U, atmos: atmos.U },
    eyeFollows: opts.eyeFollows !== false,                 // the great eye glides round to stay behind the boss as the camera sees it
    mist, bakeEnvironment, get environment() { return envTarget && envTarget.texture; }, update, setPhase, setStage, setShade, setBeat, setEye: (open, seconds = 0) => structures.eye.setOpen(open, seconds), get eyeOpen() { return structures.eye.open; }, pulse, strike, useCamera,
    get phase() { return pal.busy ? pal.target : pal.phase; },
    get transition() { return pal.busy ? pal.t : 1; },
    get busy() { return pal.busy; },
    scrub: (t) => { pal.scrub(t); applyLights(0); clouds.refresh(); },      // freeze a running transition at t (0..1); for stills
    set bpm(v) { beat.auto = v > 0 ? 60 / v : 0; }, get bpm() { return beat.auto > 0 ? 60 / beat.auto : 0; },
    skyColor: sky.color,                                   // TSL: colour of the sky along a direction node (for the boss's reflections, say)
    dispose() {
      scene.remove(root); if (scene.fogNode === arena.fogNode) scene.fogNode = null; if (envTarget) { if (scene.environment === envTarget.texture) scene.environment = null; envTarget.dispose(); pmrem.dispose(); }
      root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      if (floor.mirror) floor.mirror.dispose(); key.shadow.dispose?.();
    },
  };
  return arena;
}
