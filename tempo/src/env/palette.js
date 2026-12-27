// The three moods of the arena and the machinery that blends between them.
//
// Two kinds of value:
//   wave values   (sky, haze, floor inlay, strip lights): each has an "old" and a "new" uniform and the shaders mix them
//                 per pixel behind a moving front, so a phase change pours down the sky from the zenith and spreads
//                 across the floor from the centre, with a bright edge where the two meet.
//   global values (lights, sun direction, fog density, grade): one uniform, eased on the CPU.
// All colours are linear. 1.0 is display white before tone mapping (ACES, exposure 1).
import * as THREE from 'three';
import { uniform, mix, smoothstep, float } from 'three/tsl';

const c = (r, g, b, k = 1) => new THREE.Vector3(r * k, g * k, b * k);
const dir = (azimuthDeg, elevationDeg) => { // azimuth 0 = -Z (behind the boss as the fight starts), turning towards +X
  const a = azimuthDeg * Math.PI / 180, e = elevationDeg * Math.PI / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

export const PHASES = [
  { // 1: amber on teal. A low amber sun breaks through under a teal storm.
    name: 'amber on teal',
    wave: {
      skyZenith: c(0.004, 0.016, 0.026), skyMid: c(0.018, 0.070, 0.090), haze: c(0.042, 0.125, 0.145),
      cloudDark: c(0.004, 0.012, 0.018), cloudLit: c(0.030, 0.078, 0.092),
      inlay: c(1.0, 0.56, 0.17), trace: c(0.10, 0.55, 0.66), strip: c(0.22, 0.86, 1.0), lamp: c(1.0, 0.58, 0.22), eye: c(1.0, 0.60, 0.20),
    },
    global: {
      sunDir: dir(-17, 15), sunColor: c(1.0, 0.54, 0.19), sunGlow: 0.85,
      keyColor: c(1.0, 0.66, 0.36), keyIntensity: 3.4,
      hemiSky: c(0.47, 0.57, 0.60), hemiGround: c(0.10, 0.075, 0.05), hemiIntensity: 0.65,
      rimColor: c(0.62, 0.72, 1.0), rimIntensity: 2.0,
      fogDensity: 1.0, cloudCover: 0.52, oculus: 0.22, oculusColor: c(0.06, 0.24, 0.29), swirl: 1.0,
      shaft: c(1.0, 0.55, 0.22, 0.16), lightning: c(0.55, 0.9, 1.0),
      weather: c(1, 0, 0), weatherColor: c(0.55, 0.75, 0.80, 0.20), inlayGain: 1.0,
      stageColor: c(0.58, 0.83, 0.96), stageIntensity: 1, tint: c(1.0, 0.985, 0.95), shadowTint: c(0.0, 0.008, 0.012), saturation: 1.04, contrast: 1.05, exposure: 1.0, vignette: 0.45,
    },
  },
  { // 2: crimson on violet. The sun has swung round and sunk to an ember; the storm closes in.
    name: 'crimson on violet',
    wave: {
      skyZenith: c(0.006, 0.003, 0.020), skyMid: c(0.030, 0.011, 0.075), haze: c(0.085, 0.028, 0.125),
      cloudDark: c(0.007, 0.003, 0.016), cloudLit: c(0.050, 0.018, 0.075),
      inlay: c(1.0, 0.11, 0.07), trace: c(0.30, 0.12, 0.90), strip: c(0.95, 0.10, 0.16), lamp: c(1.0, 0.16, 0.10), eye: c(1.0, 0.105, 0.075),
    },
    global: {
      sunDir: dir(34, 9), sunColor: c(1.0, 0.135, 0.065), sunGlow: 1.05,
      keyColor: c(1.0, 0.34, 0.26), keyIntensity: 3.4,
      hemiSky: c(0.46, 0.28, 0.85), hemiGround: c(0.11, 0.04, 0.07), hemiIntensity: 0.65,
      rimColor: c(0.55, 0.34, 1.0), rimIntensity: 2.4,
      fogDensity: 1.15, cloudCover: 0.60, oculus: 0.11, oculusColor: c(0.20, 0.05, 0.34), swirl: 1.9,
      shaft: c(1.0, 0.16, 0.10, 0.17), lightning: c(0.85, 0.5, 1.0),
      weather: c(0, 1, 0), weatherColor: c(1.0, 0.32, 0.10, 2.4), inlayGain: 1.1,
      stageColor: c(0.78, 0.60, 1.0), stageIntensity: 1.1, tint: c(1.0, 0.96, 0.99), shadowTint: c(0.006, 0.0, 0.012), saturation: 1.0, contrast: 1.05, exposure: 1.0, vignette: 0.55,
    },
  },
  { // 3: cold white-violet. The storm has torn open: hard white light falls from straight above, where the Eye hangs.
    name: 'white-violet',
    wave: {
      skyZenith: c(0.022, 0.020, 0.060), skyMid: c(0.045, 0.045, 0.110), haze: c(0.150, 0.150, 0.262),
      cloudDark: c(0.008, 0.008, 0.022), cloudLit: c(0.130, 0.130, 0.215),
      inlay: c(0.72, 0.74, 1.0), trace: c(0.34, 0.30, 0.95), strip: c(0.75, 0.86, 1.0), lamp: c(0.62, 0.62, 1.0), eye: c(0.74, 0.74, 1.0),
    },
    global: {
      sunDir: dir(200, 66), sunColor: c(0.86, 0.88, 1.0), sunGlow: 0.32,
      keyColor: c(0.88, 0.90, 1.0), keyIntensity: 3.3,
      hemiSky: c(0.55, 0.55, 1.0), hemiGround: c(0.08, 0.08, 0.16), hemiIntensity: 0.65,
      rimColor: c(0.74, 0.68, 1.0), rimIntensity: 2.2,
      fogDensity: 0.9, cloudCover: 0.54, oculus: 0.50, oculusColor: c(0.42, 0.42, 0.62), swirl: 0.7,
      shaft: c(0.80, 0.82, 1.0, 0.55), lightning: c(0.9, 0.9, 1.0),
      weather: c(0, 0, 1), weatherColor: c(0.85, 0.88, 1.0, 1.5), inlayGain: 0.9,
      stageColor: c(0.84, 0.87, 1.0), stageIntensity: 0.25, tint: c(0.98, 0.98, 1.03), shadowTint: c(0.003, 0.002, 0.012), saturation: 0.90, contrast: 1.05, exposure: 1.0, vignette: 0.45,
    },
  },
];

const W = 0.09; // half width of the front, in wave coordinate

export function createPalette(startPhase = 1) {
  const P0 = PHASES[startPhase - 1];
  const wave = {}, U = {}, now = {}, from = {}, to = {};
  for (const k in P0.wave) wave[k] = { a: uniform(P0.wave[k].clone()), b: uniform(P0.wave[k].clone()) };
  for (const k in P0.global) {
    const v = P0.global[k];
    now[k] = typeof v === 'number' ? v : v.clone(); from[k] = typeof v === 'number' ? v : v.clone(); to[k] = v;
    U[k] = uniform(typeof v === 'number' ? v : v.clone());
  }
  const uFront = uniform(1 + W), uSurge = uniform(0);
  const pal = { wave, U, now, uFront, uSurge, phase: startPhase, target: startPhase, t: 1, duration: 0, busy: false, surge: 0 };

  // 0 behind the front (old look) to 1 ahead of it. coord: 0 = where the change starts (zenith, floor centre), 1 = where it ends (the horizon).
  pal.k = (coord) => smoothstep(float(coord).sub(W), float(coord).add(W), uFront);
  pal.mix = (name, coord) => mix(wave[name].a, wave[name].b, pal.k(coord));
  // a thin band on the front itself, 1 at the front
  pal.edge = (coord, width = 0.03) => { const d = float(coord).sub(uFront).div(width); return d.mul(d).negate().exp().mul(uSurge.min(1)); };

  const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();
  function apply(e) {
    for (const k in now) {
      if (typeof now[k] === 'number') { now[k] = from[k] + (to[k] - from[k]) * e; U[k].value = now[k]; continue; }
      if (k === 'sunDir') { // swing round the sky on an arc instead of cutting through the ground
        const a0 = Math.atan2(from[k].x, -from[k].z), a1 = Math.atan2(to[k].x, -to[k].z), e0 = Math.asin(from[k].y), e1 = Math.asin(to[k].y);
        let da = a1 - a0; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
        const a = a0 + da * e, el = e0 + (e1 - e0) * e;
        now[k].set(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el));
      } else now[k].lerpVectors(from[k], to[k], e);
      U[k].value.copy(now[k]);
    }
  }

  pal.setPhase = (n, seconds = 0) => {
    n = Math.max(1, Math.min(3, n | 0)); const T = PHASES[n - 1];
    // whatever the wave shaders are showing becomes the "old" look. (An interrupted transition snaps its wave part to its target first.)
    for (const k in wave) { wave[k].a.value.copy(wave[k].b.value); wave[k].b.value.copy(T.wave[k]); }
    for (const k in now) { if (typeof now[k] === 'number') from[k] = now[k]; else from[k].copy(now[k]); to[k] = T.global[k]; }
    pal.target = n; pal.duration = Math.max(0, seconds); pal.t = seconds > 0 ? 0 : 1; pal.busy = seconds > 0;
    if (!pal.busy) { pal.phase = n; uFront.value = 1 + W; uSurge.value = 0; pal.surge = 0; apply(1); for (const k in wave) wave[k].a.value.copy(wave[k].b.value); }
    else uFront.value = -W;
  };

  // returns true while a transition is running
  pal.update = (dt) => {
    if (!pal.busy) return false;
    pal.t = Math.min(1, pal.t + dt / pal.duration);
    const t = pal.t, e = t * t * (3 - 2 * t);
    uFront.value = -W + (1 + 2 * W) * (t * (0.6 + 0.4 * t));   // slow start, quicker finish
    pal.surge = Math.sin(Math.PI * t) ** 1.5; uSurge.value = pal.surge * 1.6;
    apply(e);
    if (t >= 1) { pal.busy = false; pal.phase = pal.target; uFront.value = 1 + W; uSurge.value = 0; pal.surge = 0; for (const k in wave) wave[k].a.value.copy(wave[k].b.value); }
    return true;
  };

  // freeze a transition at progress t (0..1): for screenshots of the half-way look
  pal.scrub = (t) => { if (!pal.busy) return; pal.t = Math.max(0, Math.min(0.9999, t)); pal.update(0); };

  return pal;
}

// The same coordinate for the sky and for the haze laid over distant things, so a silhouette changes with the sky behind it.
export const skyCoord = (dirY) => float(1).sub(dirY.max(0).min(1).pow(0.7));
// World things: the front moves out from the axis of the arena.
export const worldCoord = (radius) => radius.div(radius.add(60));
