// Full-screen cut-ins: a few seconds of the hero alone on a stage of his own, shown instead of the fight (CFG.counter.cutin).
//
// The stage is a second small scene with its own camera and post chain, rendered through the same renderer. While a cut-in is live the frame
// loop runs nothing else, so the fight stands still underneath and nothing can happen in it. The hero is a twin of the player's figure
// (rig.twin()): the same model, blade, coat and lights, with a skeleton of its own, so the figure in the fight is never disturbed.
//
// A cut-in is a list of shots (see ONE_RING). In each the hero holds or plays a stretch of one clip while the shot moves and turns the
// whole figure. Every shot has its own clock s = clock(t): the pose, the turn, the coat and the blade's trail all follow it, so a clock that
// stops is a held frame with everything hanging in the air. The coat and the path of the blade are worked out once, while loading, and played
// back: the pictures are the same every time and at every frame rate.
import * as THREE from 'three';
import { pass, uniform, vec2, vec3, vec4, float, mix, smoothstep, saturate, length, abs, sin, cos, fract, floor, atan, step, fwidth, exp, max, min, dot, screenUV, screenSize, positionLocal, uv } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { noise } from '../env/noise.js';
import { createScreenFx } from '../vfx/screen.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), HZ = 120;
const clamp01 = (x) => Math.min(1, Math.max(0, x)), ramp = (t, a, b) => clamp01((t - a) / (b - a)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k), out3 = (k) => 1 - (1 - k) ** 3, in3 = (k) => k * k * k, out2 = (k) => 1 - (1 - k) ** 2, in2 = (k) => k * k;
const fade = (t, len) => (t < 0 ? 0 : Math.exp(-t / len));      // a blow at 0 that dies away
const ALOFT = 40;                                                   // the stage stands this high: the coat's simulation has a floor at height 0

// ---------------------------------------------------------------------------------------------------------------- the shots
// Seconds on the script's own clock; CFG.counter.length stretches the whole of it. Places are metres about the middle of the stage, x to the
// right and z towards the camera. A shot:
//   at, to     when it is on
//   clock(t)   seconds into the shot -> its own clock s;  span: how far s runs
//   clip, pose(s)   the clip, and the second of it shown at s
//   hips(s), turn(s)   where his hips are, and how the figure is turned about them: degrees [x, y, z], turned about x first, then y, then z
//   wind, settle   the air on the coat (metres a second squared, about), and how long it has blown before the shot opens
//   trail, haze   seconds of s the light behind the blade lasts, and how solid it is (1);  camera(t) -> { pos, look, fov, roll }
//   ring       where the ring behind him has its middle, its radius, and how the plane it lies in is tilted: { pos, size, tilt: [x, y] }
// He, the ring and the last slash all turn one way, anticlockwise on the screen, from the first frame to the cut (Patrick, 2026-12-26). Keep it so.
const ONE_RING = {
  length: 2.2,
  shots: [
    { // he is off the floor already: a backflip seen from low down, the ring tumbling round him
      at: 0, to: 0.5, span: 0.5, clock: (t) => t,
      clip: 'backflip_standing', pose: (s) => lerp(0.60, 0.93, (s / 0.5) ** 0.9),
      hips: (s) => [lerp(0.05, 0.6, s / 0.5), lerp(-0.75, 0.4, out2(s / 0.5)), 0], turn: (s) => [lerp(4, -70, in2(s / 0.5)), 128, 0],
      wind: [0, -9, -5], settle: 0.5, trail: 0.11, haze: 0.5,
      camera: (t) => ({ pos: [0.35, -1.45 + 0.5 * t, 2.7], look: [-0.25 + 0.7 * t, -0.3 + 1.5 * t, 0], fov: 50, roll: lerp(-9, 4, t / 0.5) }),
      ring: { pos: [1.5, 10.5, -27], size: 16, tilt: [24, -14] },
    },
    { // everything stops: the ring has dropped flat behind him
      at: 0.5, to: 1.4, span: 0.185, clock: (t) => (t < 0.07 ? 0.17 * out2(t / 0.07) : 0.17 + 0.015 * (t - 0.07) / 0.83),
      clip: 'aerial_evade', pose: (s) => lerp(1.04, 1.21, clamp01(s / 0.2)),
      hips: (s) => [-0.12, 0.12 + 0.35 * s, 0], turn: (s) => [0, -50 + 60 * (s - 0.17), lerp(-40, 150, clamp01(s / 0.17)) + 200 * (s - 0.17)],
      wind: [6, 5, -2], settle: 0.6, trail: 0.165,
      camera: (t) => { const k = t / 0.9; return { pos: [0, -0.15, lerp(3.85, 3.3, smooth(k))], look: [0, 0.02, 0], fov: 44, roll: lerp(1, -7, k) }; },
      ring: { pos: [0, 0.4, -27], size: 12.6, tilt: [0, 0] },
    },
    { // the colours are back: he drops out of the air at the lens, still turning
      at: 1.4, to: 1.69, span: 0.29, clock: (t) => t,
      clip: 'great_sword_jump_attack', pose: (s) => lerp(0.93, 1.03, s / 0.29),
      hips: (s) => { const k = s / 0.29; return [lerp(-0.62, 0.1, k), lerp(0.72, -0.3, k ** 1.3), lerp(1.55, 2.35, k * k)]; }, turn: (s) => [85, lerp(34, 50, s / 0.29), lerp(-74, -8, s / 0.29)],
      wind: [0, 14, -10], settle: 0.4, trail: 0.12,
      camera: (t) => ({ pos: [0.1, -0.55, 4.6], look: [0.05, 0.1, 0], fov: lerp(56, 52, t / 0.29), roll: lerp(8, 0, t / 0.29) }),
      ring: { pos: [0, 1.6, -27], size: 14.5, tilt: [0, 0] },
    },
    { // one cut, round from left to right, and the ring breaks along it
      at: 1.69, to: 2.2, span: 0.3, clock: (t) => (t < 0.05 ? 0.2 * (t / 0.05) : 0.2 + 0.1 * out2((t - 0.05) / 0.46)),
      clip: 'great_sword_slide_attack', pose: (s) => (s < 0.2 ? lerp(1.20, 1.415, s / 0.2) : lerp(1.415, 1.43, (s - 0.2) / 0.1)),
      hips: (s) => [-0.05, -0.62 - 0.12 * s, 1.35 + 0.35 * s], turn: (s) => [26, lerp(-14, 10, clamp01(s / 0.2)), 12],
      wind: [8, 9, -9], settle: 0.4, trail: 0.17, haze: 0.12,
      camera: () => ({ pos: [0.1, -0.75, 4.6], look: [0.05, 0.1, 0], fov: 50, roll: 0 }),
      ring: { pos: [0, 1.6, -27], size: 14.5, tilt: [0, 0] },
    },
  ],
  // the stroke across the frame, drawn from left to right. angle: degrees, up to the right; over: how far above the middle it passes (share of the frame's height); across: the same on the ring (of its radius)
  cut: { angle: 26, over: 0.13, across: 0.22 },
  /** Everything that is not the hero or the camera, at a time on the script. */
  look(t) {
    const held = t >= 0.5 && t < 1.4, after = t - 1.4, cut = t - 1.69, stopping = 1 - out3(clamp01((t - 0.5) / 0.07));      // stopping: 1 as the held shot begins, 0 when all of it stands still
    return {
      mono: held || (cut >= 0 && cut < 0.05) ? 1 : 0, dark: cut >= 0,
      // how far round the ring's bright head is, in turns: racing, stopped dead, let go again for the drop, and stopped for good by the cut
      spin: t < 0.5 ? 0.15 + 2.6 * t : held ? 0.05 - 0.55 * stopping + 0.012 * (t - 0.5) : 0.061 + 1.9 * in2(Math.min(t, 1.69) - 1.4) + 0.02 * Math.max(0, cut),
      // the ring itself: degrees it is tipped over (about x, about y), nearer and lower while it tumbles
      tip: t < 0.5 ? [130 + 760 * t, 34] : held ? [62 * 0.9 * stopping, 20 * stopping] : [0, 0], aside: t < 0.5 ? [-0.18, -0.22] : [0, 0], scale: t < 0.5 ? 0.86 : 1,
      // the sound round the ring. run: its own clock, which races, all but stops with the held picture, is let go for the drop and stops for good at the cut
      // loud: how high the bars stand. It jumps three times in the first shot, as everything stops, as he drops and at the cut, and dies away after each
      run: Math.min(t, 0.5) + (t > 0.5 ? 0.045 * (1 - stopping) + 0.05 * (Math.min(t, 1.4) - 0.5) : 0) + (after > 0 ? 0.4 * Math.min(after, 0.29) + 1.2 * in2(Math.min(after, 0.29)) : 0) + 0.03 * out3(clamp01(cut / 0.4)),
      loud: Math.min(1.25, 0.15 + (t < 0.5 ? Math.max(...[0, 0.167, 0.333].map((at) => fade(t - at, 0.12))) : t < 1.4 ? 0.9 * fade(t - 0.5, 0.9) : 0) + fade(after, 0.3) + 1.1 * fade(cut, 0.3)),
      // how far the splinters have flown: up past him, not at all, then outwards at him
      flow: t < 0.5 ? 9 * t : held ? 4.5 + 0.02 * (t - 0.5) : 4.52 + (cut < 0 ? 6 * after : 6 * 0.29 + 1.2 * out3(clamp01(cut / 0.5))),
      stretch: t < 0.5 ? 1 : held ? 0 : cut < 0 ? 0.8 : 0.1,
      eyes: held ? 0.6 + 2.4 * Math.exp(-((t - 0.72) ** 2) / 0.012) + 0.8 * ramp(t, 0.72, 0.9) : 1,
      lines: t < 0.5 ? 0.22 : held ? 0 : cut < 0 ? 0.6 : 0,
      stroke: cut < 0 ? 0 : 1, head: ramp(cut, 0, 0.055), fade: ramp(cut, 0.07, 0.4),
      split: cut < 0.05 ? 0 : 0.02 + 0.98 * ramp(cut, 0.05, 0.46) ** 1.6, shake: cut >= 0 ? Math.exp(-cut * 9) : held ? Math.exp(-(t - 0.5) * 22) * 0.6 : 0.1,
      white: ramp(t, 2.09, 2.18) ** 2,
    };
  },
};

// ---------------------------------------------------------------------------------------------------------------- the stage
export function createCutin({ renderer, scene: fight, rig: source, bus = null }) {
  if (!source || !source.twin) return null;
  const scene = new THREE.Scene(), stage = new THREE.Group(), camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 200); stage.position.y = ALOFT; scene.add(stage); scene.background = new THREE.Color(0x010204);
  const U = { mono: uniform(0), spin: uniform(0), run: uniform(0), loud: uniform(0), split: uniform(0), cutA: uniform(0), cutAt: uniform(0), haze: uniform(1), time: uniform(0), stroke: uniform(0), head: uniform(0), fade: uniform(0), white: uniform(0), over: uniform(0) };
  const CYAN = vec3(0.10, 0.75, 1.0), WHITE = vec3(1.0, 1.0, 1.0), PAPER = vec3(0.86, 0.89, 0.92);

  // ---- the hero
  const rig = source.twin(), figure = new THREE.Group(); figure.add(rig.root); stage.add(figure);
  const hips = rig.model.getObjectByName('mixamorigHips') || rig.model.getObjectByName('Hips'), cloth = rig.cloth, bones = cloth ? cloth.chains.flatMap((c) => c.joints.map((j) => j.bone)) : [];
  const lights = []; rig.model.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; if (/^light_/.test(o.material.name) && !lights.some((l) => l.m === o.material)) lights.push({ m: o.material, name: o.material.name, full: o.material.emissiveIntensity }); });
  const mask = rig.model.getObjectByName('mask_light'), flare = mask && mask.morphTargetDictionary ? mask.morphTargetDictionary.flare : null;

  const euler = new THREE.Euler(0, 0, 0, 'ZYX'), P = V(), Q = V();
  // The figure as shot `sh` has it at its clock s: the clip's pose, with the hips at the given place and the whole body turned about them.
  const strike = (sh, s) => {
    rig.pose(sh.clip, sh.pose(s)); rig.model.rotation.x = 0; rig.root.position.set(0, 0, 0); figure.position.set(0, 0, 0); figure.rotation.set(0, 0, 0); figure.updateWorldMatrix(true, true);
    hips.getWorldPosition(P); figure.worldToLocal(P); rig.root.position.copy(P).negate();
    const h = sh.hips(s), t = sh.turn(s); figure.position.set(h[0], h[1], h[2]); figure.quaternion.setFromEuler(euler.set(t[0] * RAD, t[1] * RAD, t[2] * RAD)); figure.updateWorldMatrix(false, true);
  };
  // Worked out once per shot at 120 steps a second: the coat's bones, the grip and the tip of the blade.
  const bake = (sh) => {
    const n = Math.ceil(sh.span * HZ) + 1, coat = new Float32Array(n * bones.length * 4), edge = new Float32Array(n * 6); strike(sh, 0);
    if (cloth) { cloth.wind.set(...sh.wind); cloth.gravity = 0; cloth.reset(); for (let i = 0; i < sh.settle * HZ; i++) cloth.update(1 / HZ + 1e-6, i / HZ); }
    for (let i = 0; i < n; i++) {
      strike(sh, Math.min(sh.span, i / HZ)); if (cloth) { cloth.update(1 / HZ + 1e-6, sh.settle + i / HZ); bones.forEach((b, k) => b.quaternion.toArray(coat, (i * bones.length + k) * 4)); }
      rig.tip.getWorldPosition(P); rig.blade.getWorldPosition(Q); stage.worldToLocal(P); stage.worldToLocal(Q); P.toArray(edge, i * 6); Q.toArray(edge, i * 6 + 3);
    }
    return { n, coat, edge };
  };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const drape = (b, s) => { const f = Math.min(b.n - 1.001, s * HZ), i = Math.floor(f), k = f - i, w = bones.length; bones.forEach((bone, j) => { qa.fromArray(b.coat, (i * w + j) * 4); qb.fromArray(b.coat, ((i + 1) * w + j) * 4); bone.quaternion.copy(qa.slerp(qb, k)); }); };

  // ---- the light: a hard cold rim from behind him on one side, a paler one on the other, and only a little from the front
  const lamp = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y + ALOFT, z); l.target = stage; scene.add(l); return l; };
  const rim = lamp(0xbfe6ff, 9, -5, 5, -5), rim2 = lamp(0x9fd8ff, 7, 6, 1, -5), key = lamp(0xdcecff, 1.5, -3, 4, 6), fill = new THREE.HemisphereLight(0x9cc4ff, 0x40240c, 0.55); scene.add(fill);

  // ---- behind him: one great ring of light in a dark sky, and round it sound made visible. All of it is flat pictures on two planes, drawn in radii of the ring, and both part along the cut:
  // the halves slide along it and away from each other, and there is light between them
  const behind = new THREE.Group(); stage.add(behind);
  const plane = (size, name, order) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, depthWrite: false }); m.name = 'cutin-' + name; const o = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), m); o.renderOrder = order; behind.add(o); return o; };
  const parted = () => {
    const p0 = positionLocal.xy, n = vec2(sin(U.cutA).negate(), cos(U.cutA)), d = vec2(cos(U.cutA), sin(U.cutA)), side = step(0, dot(p0, n).sub(U.cutAt)).mul(2).sub(1), along = dot(p0, d);
    const p = p0.sub(d.mul(side).mul(U.split.mul(0.30))).sub(n.mul(side).mul(U.split.mul(0.30).mul(exp(along.mul(along).mul(-0.22))))), off = dot(p, n).sub(U.cutAt), inside = step(0, off.mul(side)), on = smoothstep(0, 0.01, U.split);
    const q = vec2(p.x.negate(), p.y), r = length(q).max(1e-3); return { off, inside, gap: inside.oneMinus().mul(on), r, lr: r.log(), ang: atan(q.x, q.y).div(TAU) };      // ang: turns from the top, anticlockwise
  };
  // The sound: bars of small blocks round the ring, outward in the sky and, shorter, inward from the edge of the disc, and fine wavy lines. Nothing of it comes near the middle, where he is.
  // It turns anticlockwise like the ring. BARS equal parts may turn at no more than 15 / BARS turns a second, or at 60 frames a second they seem to stand still or to go backwards
  const BARS = 126, chance = (x) => fract(sin(x.mul(12.9898).add(78.233)).mul(43758.5453)), total = (list) => list.reduce((a, b) => a.add(b));
  const sound = (g) => {
    const fw = fwidth(length(positionLocal.xy)).max(1e-5), line = (x, half) => { const w = max(half, fw.mul(0.75)); return smoothstep(w.add(fw.mul(0.8)), w.sub(fw.mul(0.8)).max(0), abs(x)); }, band = (x, a, b) => smoothstep(float(a).sub(fw), float(a).add(fw), x).mul(smoothstep(float(b).add(fw), float(b).sub(fw), x));
    // how high bar `id` stands, 0 to 1: slow hills that wander round the ring, and a jump of its own 11 times in a second of the clock
    const height = (id, at) => { const f = id.mul(TAU / BARS), beat = U.run.mul(11).add(at), i = floor(beat), jump = mix(chance(id.add(i.mul(17))), chance(id.add(i.add(1).mul(17))), smoothstep(0, 1, fract(beat))), hill = sin(f.mul(3).add(at).add(U.run.mul(5))).mul(0.5).add(0.5).mul(sin(f.mul(5).sub(U.run.mul(3))).mul(0.35).add(0.65)); return hill.mul(0.75).add(0.15).mul(jump.mul(0.75).add(0.25)); };
    return { line,
      // from: where they begin; way: 1 outward, -1 inward; tall: the highest; block: the height of one block; least: what every bar has (below 0: some have none). on: the blocks, tip: the last one of each bar, up: how far up its bar, 0 to 1
      bars(from, way, tall, block, least) { const x = fract(g.ang.sub(U.run.mul(0.11))).mul(BARS), h = height(floor(x), from * 9).mul(tall).mul(U.loud.mul(0.75).add(0.35)).add(least), y = g.r.sub(from).mul(way), n = floor(y.div(block)), top = floor(h.div(block)), on = step(0, y).mul(step(n, top.sub(0.5))).mul(band(fract(y.div(block)).mul(block), block * 0.16, block * 0.84)).mul(smoothstep(0.34, 0.28, abs(fract(x).sub(0.5)))); return { on, tip: step(top.sub(1.5), n).mul(on), up: saturate(y.div(tall)) }; },
      // wavy line k: flat in places, high where its swell is, and higher the louder it is
      wave(at, k, high) { const a = g.ang.sub(U.run.mul(0.10 + 0.012 * k)).mul(TAU), swell = sin(a.mul(2).add(k * 0.55)).mul(0.5).add(0.5).pow(2).mul(U.loud.mul(0.8).add(0.3)); return line(g.r.sub(sin(a.mul(23).add(k * 1.3)).mul(0.6).add(sin(a.mul(41).sub(k * 2.1)).mul(0.4)).mul(swell).mul(high).add(at)), float(0.0024)); },
    };
  };
  // The sky: a slow whirl of dark cloud, the outward bars, and nine wavy lines beyond them. Held: ink, with all of that in white
  { const g = parted(), whirl = g.ang.sub(g.lr.mul(0.16)).sub(U.time.mul(0.01)), cloud = noise(vec2(whirl.mul(2), g.lr.mul(0.55).sub(U.time.mul(0.03)))).b, fine = noise(vec2(whirl.mul(5), g.lr.mul(1.1))).g, k = saturate(cloud.mul(1.25).add(fine.mul(0.5)).sub(0.55));
    const sky = vec3(0.002, 0.005, 0.011).add(vec3(0.010, 0.046, 0.080).mul(k.mul(k)).mul(exp(g.r.mul(-0.62)).mul(1.9).add(0.22))).add(CYAN.mul(exp(abs(g.r.sub(1)).mul(-3.2))).mul(0.05));
    const s = sound(g), b = s.bars(1.075, 1, 0.52, 0.026, 0.026), waves = total(Array.from({ length: 9 }, (_, k) => s.wave(1.62 + 0.062 * k, k, 0.055).mul(1 - k * 0.07))), foot = s.line(g.r.sub(1.062), float(0.0022));
    const lit = sky.add(mix(CYAN.mul(0.42), CYAN, b.up).mul(b.on)).add(WHITE.mul(b.tip).mul(0.85)).add(CYAN.mul(waves).mul(0.42)).add(CYAN.mul(foot).mul(0.5)).add(CYAN.mul(exp(abs(g.r.sub(1)).mul(-5))).mul(U.loud).mul(0.07)), ink = saturate(b.on.add(waves).add(foot));
    const lip = exp(abs(g.off).mul(-30)).mul(smoothstep(0, 0.02, U.split)).mul(3.2);      // the edges of the cut burn
    plane(9, 'sky', -10).material.colorNode = mix(lit, PAPER.mul(ink), U.mono).add(mix(CYAN, WHITE, 0.45).mul(lip)).mul(g.inside).add(vec3(0.94, 0.98, 1).mul(g.gap).mul(float(1.5).add(U.split.mul(1.8)))); }
  // The ring: thick and white at its head, thinner and bluer all the way round behind it. In its disc the inward bars and one wavy line. Held: a white disc inside a white ring, the sound in ink on it, and he hangs in front of it
  const ring = plane(1.3, 'ring', -5);
  { const m = ring.material, g = parted(), s = sound(g), bars = s.bars(0.886, -1, 0.21, 0.017, -0.022).on, wave = s.wave(0.70, 4, 0.03), fw = fwidth(length(positionLocal.xy)).max(1e-5), tail = fract(U.spin.sub(g.ang)).oneMinus(), line = (at, half) => { const w = max(half, fw.mul(0.8)); return smoothstep(w.add(fw), w.sub(fw).max(0), abs(g.r.sub(at))); };
    const body = line(1.0, tail.mul(tail).mul(0.034).add(0.006)), thin = line(0.925, float(0.0025)), disc = smoothstep(fw, fw.negate(), g.r.sub(0.90)), halo = exp(abs(g.r.sub(1)).mul(-22)).mul(tail).mul(0.5), paper = saturate(disc.add(body)), ink = saturate(bars.add(wave.mul(0.9))).mul(step(g.r, 0.9));
    const lit = mix(CYAN, WHITE, tail.pow(3).mul(0.75)).mul(body).mul(tail.mul(2.6).add(0.9)).add(CYAN.mul(thin).mul(0.8)).add(CYAN.mul(halo)).add(CYAN.mul(disc).mul(0.035)).add(CYAN.mul(bars).mul(0.5)).add(CYAN.mul(wave).mul(0.28));
    m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.side = THREE.DoubleSide;
    m.colorNode = mix(lit, PAPER.mul(paper.mul(ink.oneMinus())), U.mono).mul(g.inside); m.opacityNode = saturate(mix(body.add(thin).add(halo.mul(0.4)).add(disc.mul(0.25)).add(bars.mul(0.4)), paper, U.mono)).mul(g.inside); }

  // ---- splinters in the air
  const N = 170, splinterGeo = new THREE.OctahedronGeometry(1, 0); splinterGeo.scale(0.30, 1, 0.16);
  const glass = new THREE.MeshStandardNodeMaterial({ color: 0x8fa6b8, metalness: 0.55, roughness: 0.28, flatShading: true }); glass.name = 'cutin-splinter'; glass.emissiveNode = vec3(1.0, 0.60, 0.20).mul(U.mono.oneMinus()).mul(0.05);
  const splinters = new THREE.InstancedMesh(splinterGeo, glass, N); splinters.frustumCulled = false; stage.add(splinters);
  let seed = 20251225; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const bits = Array.from({ length: N }, () => { const z = lerp(-20, 2.6, rnd() ** 0.8), near = z > -3, wide = (5.2 - z) * 0.95; let x = (rnd() * 2 - 1) * wide; if (near) x = Math.sign(x || 1) * lerp(1.7, Math.max(2.2, wide), rnd()); return { x, y: rnd(), z, h: (5.2 - z) * 1.5 + 2, size: lerp(0.035, 0.14, rnd() ** 2) * (1 + -z * 0.09), v: lerp(0.6, 1.5, rnd()) * (near ? 1.6 : 1), ax: rnd() * TAU, ay: rnd() * TAU, spin: (rnd() - 0.5) * 5 }; });
  const M = new THREE.Matrix4(), S = V(), E2 = new THREE.Euler(), q2 = new THREE.Quaternion(), up = new THREE.Quaternion();
  const placeSplinters = (flow, stretch) => { bits.forEach((b, i) => { const y = ((b.y + flow * b.v / b.h) % 1 + 1) % 1; q2.setFromEuler(E2.set(b.ax + flow * b.spin * 0.12, b.ay + flow * b.spin * 0.2, b.ax * 0.7)).slerp(up, stretch * 0.92); M.compose(P.set(b.x, (y - 0.5) * b.h, b.z), q2, S.set(b.size * (1 - stretch * 0.45), b.size * (1 + stretch * 4.5 * b.v), b.size)); splinters.setMatrixAt(i, M); }); splinters.instanceMatrix.needsUpdate = true; };

  // ---- the light the blade leaves behind it
  const SEG = 48, tg = new THREE.BufferGeometry(), tp = new Float32Array((SEG + 1) * 6), ta = new Float32Array((SEG + 1) * 4), ti = [];
  for (let i = 0; i <= SEG; i++) { ta.set([i / SEG, 0, i / SEG, 1], i * 4); if (i < SEG) ti.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(ta, 2)); tg.setIndex(ti);
  const trailMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, fog: false }); trailMat.blendSrc = THREE.OneFactor; trailMat.blendDst = THREE.OneMinusSrcAlphaFactor; trailMat.name = 'cutin-trail';
  { const age = uv().x, acr = uv().y, life = age.oneMinus(), thin = U.mono.mul(0.75).oneMinus().mul(U.haze), streak = noise(vec2(acr.mul(1.7), age.mul(0.12))).g, body = life.mul(life).mul(smoothstep(0, 0.35, acr)).mul(smoothstep(0.15, 0.75, streak.add(life.mul(0.45)))).mul(thin), rimT = smoothstep(0.90, 0.985, acr).mul(life);
    trailMat.colorNode = CYAN.mul(body.mul(1.5).add(rimT.mul(3.2))).add(vec3(1).mul(rimT.mul(life)).mul(1.6)); trailMat.opacityNode = saturate(body.mul(0.55).add(rimT)); }
  const trail = new THREE.Mesh(tg, trailMat); trail.frustumCulled = false; trail.renderOrder = 5; stage.add(trail);
  const placeTrail = (b, s, len) => {      // the path between two samples follows their neighbours (Catmull-Rom), or the trail would have corners
    const at = (x, o, out) => { const f = Math.min(b.n - 1.001, Math.max(0, x) * HZ), i = Math.floor(f), k = f - i, a = i * 6 + o; const E = b.edge, z = Math.max(0, i - 1) * 6 + o, d = Math.min(b.n - 1, i + 2) * 6 + o, c = (n) => { const p0 = E[z + n], p1 = E[a + n], p2 = E[a + 6 + n], p3 = E[d + n]; return p1 + 0.5 * k * (p2 - p0 + k * (2 * p0 - 5 * p1 + 4 * p2 - p3 + k * (3 * (p1 - p2) + p3 - p0))); }; return out.set(c(0), c(1), c(2)); };
    for (let i = 0; i <= SEG; i++) { const x = s - len * i / SEG; at(x, 0, P); at(x, 3, Q); Q.lerp(P, 0.25); Q.toArray(tp, i * 6); P.toArray(tp, i * 6 + 3); } tg.attributes.position.needsUpdate = true;
  };

  // ---- the picture: two tones that keep the cyan, speed lines, the stroke, bloom
  const screen = createScreenFx(U.time), pipeline = new THREE.RenderPipeline(renderer), shot = pass(scene, camera);
  { let c = shot.getTextureNode('output').rgb;
    const luma = dot(c, vec3(0.2126, 0.7152, 0.0722)), tone = smoothstep(0.30, 0.46, luma), cyan = smoothstep(0.35, 1.1, min(c.g, c.b).sub(c.r.mul(1.35)));
    c = mix(c, mix(mix(vec3(0.004, 0.005, 0.009), vec3(0.88, 0.91, 0.94), tone), CYAN.mul(2.6).add(vec3(0.12)), cyan), U.mono); c = screen.apply(c);
    // one stroke of light right across the frame: white, thin at both ends, torn along its trailing edge
    const asp = screenSize.x.div(screenSize.y), q = screenUV.sub(0.5).mul(vec2(asp, -1)), al = q.x.mul(cos(U.cutA)).add(q.y.mul(sin(U.cutA))), ac = q.y.mul(cos(U.cutA)).sub(q.x.mul(sin(U.cutA))).add(al.mul(al).mul(0.10)).sub(U.over), L = asp.mul(0.72);
    const u = al.div(L).mul(0.5).add(0.5), taper = saturate(u.mul(u.oneMinus()).mul(4)).pow(0.8), torn = noise(vec2(u.mul(0.35), ac.mul(3.1))).g, drawn = smoothstep(0.0, 0.05, U.head.mul(1.15).sub(u)), w = taper.mul(0.040).mul(U.fade.oneMinus().pow(1.6)).add(taper.mul(0.0016).mul(U.fade.oneMinus()));
    const core = smoothstep(w, w.mul(0.45), abs(ac)), tail = smoothstep(w.mul(5.5), 0, ac.negate()).mul(step(ac, 0)).mul(smoothstep(0.35, 0.8, torn.add(0.12))).mul(U.fade.oneMinus()), on = drawn.mul(U.stroke);
    c = mix(c, vec3(1.7, 1.8, 1.9), core.mul(on)).add(CYAN.mul(tail).mul(on).mul(U.mono.mul(-0.5).add(0.9))).add(CYAN.mul(exp(abs(ac).mul(-30))).mul(taper).mul(on).mul(U.fade.oneMinus()).mul(0.35));
    const lit = c.add(bloom(c, 0.35, 0.45, 1.0).rgb), vig = smoothstep(0.5, 1.3, length(screenUV.sub(0.5).mul(vec2(1.1, 1.0))).mul(1.5)).mul(0.55).oneMinus();
    pipeline.outputNode = vec4(mix(lit.mul(mix(vig, float(1), U.mono)), vec3(10), U.white), 1); }

  // ---- playing it
  let script = null, T = 0, rate = 1, done = null, env = null; const baked = new Map();
  const prepare = (sc) => { if (!baked.has(sc)) baked.set(sc, sc.shots.map(bake)); return baked.get(sc); };
  const flick = (t, k) => Math.sin(t * 61 + k * 1.7) * 0.6 + Math.sin(t * 97 + k * 4.1) * 0.4;
  const apply = (sc, t) => {
    const all = prepare(sc), i = Math.max(0, sc.shots.findIndex((x) => t < x.to)), sh = sc.shots[t >= sc.length ? sc.shots.length - 1 : i], b = all[sc.shots.indexOf(sh)], u = Math.min(sh.to, t) - sh.at, s = Math.min(sh.span, sh.clock(u)), k = sc.look(t);
    strike(sh, s); drape(b, s); placeTrail(b, s, Math.min(sh.trail, Math.max(0.0001, s)));
    U.haze.value = sh.haze ?? 1; const c = sh.camera(u), j = 0.05 * k.shake; camera.fov = c.fov; camera.position.set(c.pos[0] + j * flick(t, 1), c.pos[1] + ALOFT + j * flick(t, 2), c.pos[2]); camera.up.set(0, 1, 0); camera.lookAt(c.look[0] + j * flick(t, 3), c.look[1] + ALOFT, c.look[2]); camera.rotateZ(c.roll * RAD); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const r = sh.ring; behind.position.set(...r.pos); behind.scale.setScalar(r.size); behind.rotation.set(r.tilt[0] * RAD, r.tilt[1] * RAD, 0); ring.position.set(...k.aside, 0.02); ring.scale.setScalar(k.scale); ring.rotation.set(-k.tip[0] * RAD, -k.tip[1] * RAD, 0);
    U.mono.value = k.mono; U.spin.value = k.spin; U.run.value = k.run; U.loud.value = k.loud; U.time.value = 3 + t; U.split.value = k.split; U.stroke.value = k.stroke; U.head.value = k.head; U.fade.value = k.fade; U.white.value = k.white; U.cutA.value = sc.cut.angle * RAD; U.over.value = sc.cut.over; U.cutAt.value = sc.cut.across;
    screen.uniforms.lines.value = k.lines; screen.uniforms.linesClear.value = 0.42; screen.uniforms.linesDensity.value = 1; screen.uniforms.linesColor.value.set(0.75, 0.9, 1);
    rim.color.set(k.mono ? 0xffffff : 0xbfe6ff); rim2.color.set(k.mono ? 0xffffff : 0x9fd8ff); rim.intensity = k.mono ? 16 : k.dark ? 5 : 9; rim2.intensity = k.mono ? 9 : k.dark ? 4 : 7; key.intensity = k.mono ? 1.1 : k.dark ? 0.35 : 2.4; key.position.set(k.mono ? 6 : -3, (k.mono ? 3 : 4) + ALOFT, k.mono ? 2.2 : 6); fill.intensity = k.mono ? 0.1 : 0.55; scene.environmentIntensity = k.mono ? 0.05 : 0.35;
    for (const l of lights) l.m.emissiveIntensity = l.full * (l.name === 'light_mask_line' ? k.eyes : l.name === 'light_blade_edge' ? 1.3 : 1); if (flare != null) mask.morphTargetInfluences[flare] = clamp01(k.eyes - 0.6);
    placeSplinters(k.flow, k.stretch);
  };

  const cutin = {
    scene, camera, rig, pipeline, uniforms: U, get live() { return !!script; }, get time() { return T; }, script: ONE_RING,
    /** Cut to it now. seconds: how long it lasts; onEnd runs on the frame that is back in the fight. */
    play({ seconds, onEnd = null, script: sc = ONE_RING } = {}) { script = sc; T = 0; rate = sc.length / (seconds || sc.length); done = onEnd; if (fight.environment !== env) scene.environment = env = fight.environment; apply(sc, 0); if (bus) bus.emit('cutin:start', {}); },
    /** Real seconds. Returns false on the frame it is over. */
    update(dt) { if (!script) return false; T += dt * rate; if (T >= script.length) { cutin.stop(true); return false; } apply(script, T); return true; },
    stop(finished = false) { if (!script) return; const f = done; script = done = null; if (bus) bus.emit('cutin:end', {}); if (finished && f) f(); },
    /** For looking at one moment of it: stays until stop(). */
    seek(t, sc = ONE_RING) { if (!script) cutin.play({ script: sc }); T = t; rate = 0; apply(sc, t); },
    /** After changing a script at run time (tuning): work out its coat and blade path again. */
    forget() { baked.clear(); },
    resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); },
    render() { pipeline.render(); },
    /** Behind the loading cover: works out the coat and draws the stage at moments all through it, so that nothing is built at the first counter. */
    warmAt(k) { if (fight.environment !== env) scene.environment = env = fight.environment; apply(ONE_RING, ONE_RING.length * k); pipeline.render(); },
  };
  return cutin;
}
