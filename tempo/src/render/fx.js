// Game effects: the one place that turns a game moment ("the player's slash lands", "a tower hits the floor") into pictures.
// With the VFX library (src/vfx, see docs/notes/vfx.md) each moment calls that. Without it (the library failed to load, or
// ?vfx=0) the plain pooled meshes in fxBasic.js stand in, so the game always reads. Game code never calls the library itself.
//
// Positions are plain numbers (x, y, z in metres, y = 0 on the floor); yaw 0 faces +Z.
import { CFG } from '../core/config.js';
import * as THREE from 'three';
import { createBasicFx } from './fxBasic.js';
import { PILLAR } from '../boss/pillar.js';

// Palette. The library is calibrated for ACES at exposure 1 with bloom threshold 1 (see its notes): these are sRGB hex.
export const COL = {
  blade: 0x4db8ff, bladeBig: 0x8fd8ff, hit: 0xffb45c, crit: 0xffe2a0, hurt: 0xff3a2a, dash: 0x7fe0ff,
  warn: 0xff3a1e, counter: 0x2f8cff, pulse: 0xb4e2ff, hot: 0xff9440, ember: 0xffa050, stun: 0xb47cff, check: 0xa56bff, finisher: 0xffe9b0,
};
const UP = new THREE.Vector3(0, 1, 0), MIDDLE = { x: 0, z: 0 };
// What stops the beam: the curb round the floor (env/structures.js: its face at 40 m, 0.3 m high, then the deck at 0.42), and how high on it the beam ends. CUT: half the height of what it burns into a tower, m
const WALL = { r: 40, at: 0.22 }, CUT = 0.8;
const hdrColor = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

export function createFx(world, vfx = null) {
  const basic = createBasicFx(world.scene);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const dirOf = (yaw, out = n) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
  let embers = null;
  // Where the two-tone impact frame splits ink from paper, in scene brightness. The library's 0.12 leaves this arena all paper, with the
  // boss lost in it; at 0.06 the lit figures and the horizon turn to ink. Depends on how bright the arena is: check it again with a new one.
  const INK = 0.06, flashFrame = (o) => vfx.impactFrame({ threshold: INK, ...o });

  // Tower and slam dust is built to fill the screen, and in a fight the next warning on the floor has to be seen through it. So in play
  // smoke is thinner and shorter-lived and no debris chunk is bigger than 0.5 m. The Last Light cinematic gets nearly all of it.
  const FIGHT = { count: 0.4, life: 0.55, chunk: 0.5, chunks: 0.6 }, CINE = { count: 0.8, life: 0.65, chunk: 1, chunks: 1 }; let dust = FIGHT;
  if (vfx) {
    vfx.markLife = CFG.fight.marks;
    const smoke = vfx.pools.smoke, debris = vfx.pools.debris, e0 = smoke.emit.bind(smoke), d0 = debris.emit.bind(debris), two = (v) => (Array.isArray(v) ? v : [v, v]);
    smoke.emit = (o) => e0(o.life ? { ...o, count: Math.max(1, (o.count ?? 1) * dust.count), life: two(o.life).map((x) => x * dust.life) } : o);
    debris.emit = (o) => d0(o.size ? { ...o, count: Math.max(1, (o.count ?? 1) * dust.chunks), size: two(o.size).map((x) => Math.min(x, dust.chunk)) } : o);
  }

  // ---- the rehearsal. It plays the real functions below at a spot 700 m outside the arena. The library's own prime() is not enough: its meshes
  // live 0.05 s, which is also the longest step a frame may take, so the first frame after loading releases them before it draws them.
  let show = null; const FAR = 700, at = (x = 0, y = 0) => ({ x, y, z: -FAR });
  const held = [];
  const ACTS = [
    () => { const from = new THREE.Vector3(0, 0, -FAR), to = new THREE.Vector3(6, 0, -FAR); if (show.source) fx.dashTrail({ from, to, source: show.source }); },
    // again, several times over each other: every ghost that is in the air at once has buffers of its own (vfx/effects.js, ghostPoser), made here
    ...Array.from({ length: 5 }, () => () => { if (show.source) fx.dashTrail({ from: new THREE.Vector3(0, 0, -FAR), to: new THREE.Vector3(6, 0, -FAR), source: show.source }); }),
    () => { for (const big of [false, true]) fx.slash({ ...at(), yaw: 0, tilt: 0.3, big }); },
    () => { fx.hit({ ...at(0, 2), fromX: 0, fromZ: -FAR - 3 }); fx.hit({ ...at(0, 2), fromX: 0, fromZ: -FAR - 3, big: true, crit: true }); fx.hurt(at()); },
    () => { for (const shape of ['circle', 'cone', 'rect', 'ring']) fx.telegraph({ shape, ...at(), radius: 5, inner: 4, angle: 1, length: 8, width: 3, warn: 0.4, counter: shape === 'rect' }); },
    () => { fx.skyStrike({ ...at(), radius: 4, delay: 0.3 }); },
    () => { fx.circleFire({ ...at(), radius: 4 }); fx.ringLaunch({ ...at(), radius: 3 }); fx.ringFront({ ...at(), r0: 3, r1: 4, speed: 10 }); },
    () => { fx.towerLand({ ...at(), radius: 2 }); },
    () => { const l = fx.laser({ from: new THREE.Vector3(0, 2, -FAR), to: new THREE.Vector3(9, 0, -FAR), width: 1.2, charge: 0.2, z: -FAR, middle: { x: 0, z: -FAR } }); if (l) held.push({ until: show.step + 12, tick: (k) => l.set(new THREE.Vector3(0, 2, -FAR), new THREE.Vector3(9, 0, -FAR + k * 0.1), k % 8 < 4 ? null : show.pillar), stop: () => l.stop() }); },      // on the wall, and on a tower
    () => { for (const yaw of [null, 0]) { const s = fx.sigil({ ...at(0, yaw == null ? 0 : 5), yaw, layers: 2, duration: 0.4 }); if (!s) return; } },
    () => { const u = fx.aura({ target: new THREE.Vector3(0, 0, -FAR) }); if (u) held.push({ until: show.step + 8, stop: () => u.stop() }); },
    () => fx.counter({ px: 0, py: 2, pz: -FAR, x: 0, z: -FAR + 3 }),
    () => { fx.counter({ px: 0, py: 2, pz: -FAR, x: 0, z: -FAR + 3, moment: true, ink: 0.15, speed: 0.3 }); fx.counterOver(); },
    () => { fx.groundBurst(at()); fx.coneFire({ ...at(), yaw: 0, range: 12, angle: 2 }); },
    () => { fx.rectFire({ ...at(), yaw: 0, length: 9 }); fx.bossStun({ ...at(), why: 'stagger' }); },
    () => { fx.burst({ ...at(), radius: 40 }); fx.roomPulse({ ...at(), radius: 40 }); fx.dim(0.5, 0.1); },
    () => { fx.crossSlash({ ...at(0, 5), count: 5 }); },
    () => { fx.bigImpact(at()); fx.dim(0, 0.05); },
  ];
  function rehearse() {
    if (show.done) return;
    if (show.step % 2 === 0 && show.step / 2 < ACTS.length) ACTS[show.step / 2]();
    for (let i = held.length - 1; i >= 0; i--) { const h = held[i]; if (show.step >= h.until) { h.stop(); held.splice(i, 1); } else if (h.tick) h.tick(show.step); }
    show.step++;
    const acting = show.step < ACTS.length * 2 + 14;
    vfx.update(acting ? 0.034 : 0.2);           // then run the clock forward until everything has faded
    if (!acting && (vfx.stats().meshes === 0 || ++show.tail > 150)) { show.left = vfx.stats().meshes; vfx.clear(); show.done = true; }      // the clear of a new round is rehearsed as well
  }

  // One long white stroke across the picture through p, slanting: full width at once, then thinning to nothing. life: effect seconds.
  function cutStroke(p, dir, life, k) {
    const c = vfx.ctx, m = c.fx('beam', life), d = m.userData, right = new THREE.Vector3().setFromMatrixColumn(world.camera.matrixWorld, 0), w = right.multiplyScalar(0.9).addScaledVector(UP, 0.42).normalize(), t0 = c.time;
    d.uP0.copy(p).addScaledVector(w, -11); d.uP1.copy(p).addScaledVector(w, 11); d.uC.set(4, 5, 6); d.uB.set(0.3, 0, 0, 1);
    c.updaters.push(() => { const u = (c.time - t0) / life; if (u >= 1) return false; const q = (1 - u) ** 2; d.uA.set(t0, 0.05 * k * q + 0.003, 0.6 + 1.6 * q, 240); });
  }

  let quiet = false, waiting = null;   // a counter's slow motion keeps the wave of the stun back: it would fill the picture

  const fx = {
    vfx, basic, real: !!vfx,
    /** dt: effect time (slows with the world, stops in hit-stop). realDt drives the plain fallback meshes. */
    update(dt, realDt) { basic.update(realDt); if (show) rehearse(); else if (vfx) vfx.update(dt); },
    get count() { return basic.count + (vfx ? vfx.stats().meshes : 0); },
    particles() { return vfx ? vfx.stats().particles : 0; },
    /**
     * The rehearsal: warm(true, source) plays every effect once behind the loading cover, one or two a frame, so that no shader is
     * built and no pool is filled for the first time in the fight. source: the player's Object3D (the after-images are made for it here).
     * fx.warmed turns true when the last one has died away; then call warm(false).
     */
    warm(on, source = null) { basic.warm(on); if (on && vfx) show = { step: 0, source, tail: 0, pillar: { x: 12, z: -FAR, r: 2 } }; else show = null; },
    get warmed() { return !show || show.done === true; },
    /** A new round: nothing of the last one is left. Only once nobody holds an effect of it any more (a cast, a hazard, the player). */
    clear() { waiting = null; quiet = false; dust = FIGHT; basic.clear(); if (vfx && !show) vfx.clear(); },
    /** true while the Last Light cinematic owns the screen: more smoke and bigger debris. */
    cinematic(on) { dust = on ? CINE : FIGHT; },
    /** Ambient embers drifting over the arena, for good. */
    ambience() { if (vfx && !embers) embers = vfx.embers({ radius: 38, height: 16, rate: 120, color: COL.ember }); },

    // ------------------------------------------------------------------ the player
    /** A blade arc. tilt: roll of the cut plane about the facing (0 flat, pi/2 vertical). dir: +1 sweeps left to right. */
    slash({ x, y, z, yaw, tilt = 0, dir = 1, big = false, color }) {
      if (!vfx) return basic.slash({ x, y: y + 1.15, z, yaw, tilt, dir: -dir, radius: big ? 3.6 : 2.9, life: big ? 0.26 : 0.2 });
      dirOf(yaw);
      vfx.slash({ position: a.set(x, y + 1.15, z).addScaledVector(n, 0.25), forward: n, roll: tilt, radius: big ? 3.7 : 3.0, arc: big ? 3.0 : 2.7, dir, duration: big ? 0.19 : 0.14, color: color ?? (big ? COL.bladeBig : COL.blade), scale: big ? 1.5 : 1 });
    },
    /** A hit landing on the boss at (x, y, z), struck from (fromX, fromZ). */
    hit({ x, y, z, fromX, fromZ, big = false, crit = false }) {
      if (!vfx) return basic.impact({ x, y, z, size: big ? 2.2 : 1.1, streaks: big ? 9 : 5 });
      vfx.impact({ position: a.set(x, y, z), normal: n.set(fromX - x, 0.2, fromZ - z).normalize(), color: crit ? COL.crit : COL.hit, scale: big ? 0.8 : crit ? 0.55 : 0.4 });
    },
    /** The player takes a hit. */
    hurt({ x, y, z }) {
      if (!vfx) return basic.impact({ x, y: y + 1.1, z, size: 1.2, color: hdrColor(COL.hurt, 3), streaks: 6 });
      vfx.impact({ position: a.set(x, y + 1.1, z), normal: n.set(0, 1, 0), color: COL.hurt, scale: 0.55, core: 0.22 });      // sparks and rings, but little of the white in the middle: it would cover him
    },
    /** One after-image of the character in the pose it has now. source: the rig's root object. */
    ghost({ source, x, y, z, yaw = 0, lean = 0.6, life = 0.3, color = COL.dash, intensity = 1 }) {
      if (!vfx) return basic.ghost({ x, y, z, yaw, lean, life });
      vfx.afterImage({ source, color, duration: life, intensity });
    },
    /** The streak of a dodge or a lunge, from and to at the feet. */
    dashTrail({ from, to, source, color = COL.dash }) {
      if (!vfx) return basic.ring({ x: from.x, z: from.z, from: 0.4, to: 2.6, life: 0.3, color: hdrColor(color, 2), opacity: 0.5 });
      vfx.dashTrail({ from, to, source, color });
    },
    /**
     * A parry lands: point is the clash, (x, z) is the player, dir his way to the boss. With `moment` (CFG.counter): for `ink` real seconds, with
     * effects running at `speed`, two flat tones, first the one way round and then the other, with speed lines and one long stroke through
     * the clash; then the blow goes off and the colours are back. The wave of the boss's stun waits for counterOver().
     */
    counter({ px, py, pz, x, z, dir = n.set(px - x, 0, pz - z).normalize(), moment = false, ink = 0, speed = 1, strength = 1 }) {
      if (!vfx) { basic.impact({ x: px, y: py, z: pz, size: 3, color: new THREE.Color(0.8, 2.2, 6), streaks: 10 }); return basic.pillar({ x, z, radius: 1.2, height: 14, color: new THREE.Color(0.5, 1.6, 5), life: 0.5 }); }
      const P = new THREE.Vector3(px, py, pz), F = dir.clone(), blow = () => {
        vfx.impact({ position: P, normal: n.set(x - px, 0.2, z - pz).normalize(), color: 0x6ab8ff, scale: moment ? 0.9 : 2 });      // the camera is close: a bigger one would white out the picture
        vfx.shockwave({ position: P, radius: 9, duration: 0.4, strength: moment ? 0.5 : 1.1, orient: 'camera', color: 0x9fd0ff });
      };
      if (!moment) { blow(); return flashFrame({ duration: 0.06 }); }
      const off = ink * speed, turn = off * 0.35, c = vfx.ctx; quiet = true;   // off: when the colours come back, in the effects' own seconds
      // a light on the floor under the clash, so that he and the limb stand dark against it: without it the two tones have nothing to split
      c.flash(a.set(px, 0.7, pz).addScaledVector(F, 0.8), new THREE.Vector3(1, 1, 1), CFG.counter.light, off * 2);
      flashFrame({ duration: turn, invert: false, threshold: CFG.counter.tone }); c.after(turn, () => flashFrame({ duration: off - turn, invert: true, threshold: CFG.counter.tone }));
      vfx.speedLines({ duration: off + 0.08, fade: 0.02, strength, clear: 0.3, density: 1.15, speed: 2 });
      cutStroke(P, F, off + 0.16, strength); c.after(off, blow);
    },
    /** The slow motion of a counter is over: what was held back for it. */
    counterOver() { if (waiting) waiting(); waiting = null; quiet = false; },
    /** A heavy blade strike into the floor. */
    groundBurst({ x, z }) {
      if (!vfx) return basic.ring({ x, z, from: 1, to: 9, life: 0.45, color: new THREE.Color(0.6, 1.8, 3) });
      vfx.towerImpact({ position: a.set(x, 0, z), radius: 0.55, color: COL.blade });
      vfx.shockwave({ position: a, radius: 9, duration: 0.5, strength: 0.8, color: COL.bladeBig, scorch: false });
    },

    // ------------------------------------------------------------------ the boss
    bossStun({ x, z, why }) {
      if (!vfx) return basic.ring({ x, z, from: 3, to: 16, life: 0.6, color: new THREE.Color(1.6, 0.8, 3.5) });
      const wave = () => vfx.shockwave({ position: a.set(x, 0, z), radius: 17, duration: 0.6, strength: 1.3, color: COL.stun, scorch: false });
      if (why === 'counter' && quiet) waiting = wave; else wave();
      if (why === 'stagger') flashFrame({ duration: 0.05 });
    },
    /**
     * A floor warning. shape 'circle' | 'cone' | 'rect' | 'ring'. Returns a handle with cancel(), or null when the
     * library is missing: the caller then draws its own plain telegraph.
     */
    telegraph({ shape, x, z, yaw = 0, radius, inner, angle, length, width, warn, counter = false, color, intensity = 1 }) {
      if (!vfx) return null;
      return vfx.telegraph({ shape: shape === 'rect' ? 'line' : shape, position: a.set(x, 0, z), direction: dirOf(yaw), radius, inner, angle, length, width, warn, flash: 0.3, color: color ?? (counter ? COL.counter : COL.warn), intensity });
    },
    /** A strike from the sky on a circle: a targeting line for `delay` seconds, then a column of light. Returns { cancel() } or null. */
    skyStrike({ x, z, radius, delay }) {
      if (!vfx) return null;
      return vfx.beamRain({ positions: [a.set(x, 0, z)], delay, stagger: 0, radius: radius * 0.68, color: COL.hot, marker: false });
    },
    circleFire({ x, z, radius, sky }) {
      if (!vfx) { basic.pillar({ x, z, radius: radius * 0.55, height: 22, life: 0.4 }); return basic.ring({ x, z, from: radius * 0.6, to: radius * 1.5, life: 0.35 }); }
      if (!sky) vfx.shockwave({ position: a.set(x, 0, z), radius: radius * 1.2, duration: 0.45, strength: 0.9, color: COL.hot });
    },
    /** The arena-wide blast of a failed stagger check. */
    burst({ x, z, radius }) {
      if (!vfx) { basic.pillar({ x, z, radius: 6, height: 40, life: 0.6 }); return basic.ring({ x, z, from: 3, to: radius, life: 0.7 }); }
      vfx.shockwave({ position: a.set(x, 0, z), radius, duration: 0.8, strength: 2, color: COL.check });
      vfx.towerImpact({ position: a, radius: 2.2, color: COL.check });
      flashFrame({ duration: 0.07 });
    },
    /** The blow of a counter that was missed: blue-white, from the boss over the whole floor. */
    roomPulse({ x, z, radius }) {
      if (!vfx) { basic.pillar({ x, z, radius: 6, height: 40, color: new THREE.Color(1.2, 2.6, 4.5), life: 0.6 }); return basic.ring({ x, z, from: 3, to: radius, color: new THREE.Color(1.2, 2.6, 4.5), life: 0.7 }); }
      vfx.shockwave({ position: a.set(x, 0, z), radius, duration: 0.75, strength: 2, color: COL.pulse }); vfx.shockwave({ position: a, radius: radius * 0.6, duration: 0.5, strength: 1.6, color: COL.pulse, debris: false });
      vfx.towerImpact({ position: a, radius: 2.4, color: COL.pulse });
      flashFrame({ duration: 0.07 });
    },
    coneFire({ x, z, yaw, range, angle }) {
      dirOf(yaw);
      if (!vfx) return basic.ring({ x: x + n.x * range * 0.4, z: z + n.z * range * 0.4, from: 2, to: 11, life: 0.4 });
      vfx.slash({ position: a.set(x, 2.4, z).addScaledVector(n, 2), forward: n, roll: 0.05, radius: range * 0.92, arc: angle * 0.95, dir: 1, duration: 0.2, color: COL.hot, scale: 0.42 });
      vfx.coneBlast({ position: a.set(x, 0, z), direction: n, range, angle, color: COL.hot });      // the torn floor is the warning's own shape
    },
    rectFire({ x, z, yaw, length, width = 6 }) {
      dirOf(yaw);
      if (!vfx) return basic.ring({ x: x + n.x * length * 0.5, z: z + n.z * length * 0.5, from: 2, to: 11, life: 0.4 });
      vfx.groundMark({ shape: 'rect', position: a.set(x, 0, z), direction: n, length, width, color: COL.hot });
      vfx.shockwave({ position: a.addScaledVector(n, length * 0.4), radius: length * 0.7, duration: 0.6, strength: 1.3, color: COL.hot, scorch: false });
    },
    /** radius: of its warning, where the blow itself hurts; 0 for a ring without one. */
    ringLaunch({ x, z, radius = 0 }) {
      if (!vfx) return;
      vfx.shockwave({ position: a.set(x, 0, z), radius: 13, duration: 0.6, strength: 1.2, color: COL.hot, debris: false, scorch: false });
      if (radius) vfx.groundMark({ shape: 'circle', position: a, radius, color: COL.hot });
    },
    /** Sparks and dust thrown off the front of a rolling ring as it grows from r0 to r1 this frame. */
    ringFront({ x, z, r0, r1, speed }) {
      if (!vfx || !(r1 > r0)) return;
      const base = { shape: 'ring', position: a.set(x, 0.06, z), axis: UP, radius: [r0, r1] }, seg = (r1 - r0) * (r1 + 1) * 0.5;
      vfx.pools.sparks.emit({ ...base, count: seg * 9, radial: [speed * 0.15, speed * 0.6], axial: [0.5, 5], life: [0.25, 0.7], size: [0.02, 0.04], color: [9, 3.6, 1.0], colorEnd: [1.6, 0.4, 0.08], drag: 2.4, gravity: 0.7 });
      vfx.pools.glow.emit({ ...base, count: seg * 2, height: 0.3, radial: [0, speed * 0.1], axial: [0.3, 2], life: [0.6, 1.6], size: [0.03, 0.08], sizeEnd: 0.3, color: [4, 1.6, 0.5], colorEnd: [0.8, 0.2, 0.05], drag: 1.5, turbulence: 4 });
    },
    towerLand({ x, z, radius }) {
      if (!vfx) { basic.ring({ x, z, from: radius, to: radius * 4, life: 0.5 }); return basic.pillar({ x, z, radius: radius * 1.6, height: 18, life: 0.4 }); }
      vfx.towerImpact({ position: a.set(x, 0, z), radius: radius * 0.6, color: COL.ember });      // 0.6: the dust of a wide pillar would hide the next warning
    },
    /**
     * The boss's beam, turning about (x, z). from / to are Vector3s. Returns { set(from, to, tower), stop() } or null.
     * The game ends it on the floor just inside the rim, or at the round foot of a tower. The picture goes on to what is really there: the low wall round the floor, or, on the same line down
     * from his arm, the face of the six-sided tower (tower: { x, z, r }, or null), and is given the place, so that it can burn a cut into that.
     */
    laser({ from, to, width, charge, x = 0, z = 0, middle = MIDDLE }) {
      if (!vfx) return null;
      const end = new THREE.Vector3(), pair = () => [new THREE.Vector3(), new THREE.Vector3()], face = [pair()], wall = [pair(), pair()], bend = [pair()], touch = { key: null, normal: new THREE.Vector3(), strips: wall, corner: null }; let last = -1;
      const reach = (f, t, tower) => {
        const yaw = Math.atan2(t.x - x, t.z - z), sn = Math.sin(yaw), cs = Math.cos(yaw), ox = x - middle.x, oz = z - middle.z, b = ox * sn + oz * cs, far = Math.sqrt(Math.max(0, b * b - ox * ox - oz * oz + WALL.r * WALL.r)) - b, d0 = Math.hypot(f.x - x, f.z - z);
        const high = (d) => f.y + (WALL.at - f.y) * (d - d0) / Math.max(1, far - d0); touch.corner = null;
        if (!tower) {
          end.set(x + sn * far, WALL.at, z + cs * far); const px = (end.x - middle.x) / WALL.r, pz = (end.z - middle.z) / WALL.r, on = (v, r, y) => v.set(middle.x + px * r, y, middle.z + pz * r); touch.key = 'wall'; touch.normal.set(-px, 0, -pz); touch.strips = wall; last = -1;
          on(wall[0][0], WALL.r - 0.04, 0.02); on(wall[0][1], WALL.r - 0.02, 0.32); on(wall[1][0], WALL.r + 0.12, 0.43); on(wall[1][1], WALL.r + 1.0, 0.45); return;
        }
        // into the face of a six-sided tower. The game's tower is round, its corners on that circle: a beam that would pass just beside a corner is taken to that corner
        const ap = tower.r * Math.cos(Math.PI / 6), u = (x - tower.x) * cs - (z - tower.z) * sn; let wide = 0; for (let i = 0; i < 6; i++) { const a = PILLAR.PHI + (i + 0.5) * Math.PI / 3; wide = Math.max(wide, Math.abs(Math.cos(a) * cs - Math.sin(a) * sn) * tower.r); }
        const move = Math.max(-wide + 0.02, Math.min(wide - 0.02, u)) - u, x0 = x + cs * move, z0 = z - sn * move; let d = -1e9, k = 0;
        for (let i = 0; i < 6; i++) { const a = PILLAR.PHI + i * Math.PI / 3, nx = Math.cos(a), nz = Math.sin(a), v = sn * nx + cs * nz, h = (ap - (x0 - tower.x) * nx - (z0 - tower.z) * nz) / v; if (v < -1e-6 && h > d) { d = h; k = i; } }
        const y = high(d), a = PILLAR.PHI + k * Math.PI / 3, off = 0.1; end.set(x0 + sn * d, y, z0 + cs * d);
        const strip = (p, px, pz, nx, nz) => { p[0].set(px + nx * off, y - CUT, pz + nz * off); p[1].set(px + nx * off, y + CUT, pz + nz * off); };
        touch.normal.set(Math.cos(a), 0, Math.sin(a)); strip(face[0], end.x, end.z, Math.cos(a), Math.sin(a)); touch.strips = face;
        if (touch.key === tower && last >= 0 && last !== k && ((last - k + 7) % 6 === 0 || (last - k + 5) % 6 === 0)) { const c = PILLAR.PHI + ((last - k + 7) % 6 === 0 ? k - 0.5 : k + 0.5) * Math.PI / 3; strip(bend[0], tower.x + Math.cos(c) * tower.r, tower.z + Math.sin(c) * tower.r, Math.cos(c), Math.sin(c)); touch.corner = bend; }
        touch.key = tower; last = k;
      };
      reach(from, to, null); const beam = vfx.laser({ from, to: end, color: COL.hot, width, charge }); beam.about(x, z);
      return { set(f, t, tower = null) { reach(f, t, tower); beam.set(f, end, touch); }, stop: () => beam.stop() };
    },
    /** A rune circle: flat on the floor, or upright facing `yaw` when one is given. Returns { stop(), set(Vector3) } or null. */
    sigil({ x, y = 0, z, yaw = null, radius = 6, color = COL.ember, duration = Infinity, layers = 1, intensity = 1 }) {
      if (!vfx) return null;
      return vfx.sigil({ position: a.set(x, y, z), radius, color, layers, duration, intensity, normal: yaw == null ? undefined : dirOf(yaw, b) });
    },
    /** Energy rising round a point or an object. Returns { stop(), intensity } or null. */
    aura({ target, color = COL.blade, radius = 1.1, height = 2.6 }) { return vfx ? vfx.aura({ target, color, radius, height }) : null; },

    // ------------------------------------------------------------------ the limit break kit (all no-ops without the library)
    dim(amount, seconds) { if (vfx) vfx.dim(amount, seconds); },
    speedLines(o) { return vfx ? vfx.speedLines(o) : null; },
    impactFrame(o) { if (vfx) flashFrame(o); },
    /** A flurry of giant cuts through (x, y, z), then a detonation. Returns { detonateAt } (seconds from now) or null. */
    crossSlash({ x, y, z, count = 9, scale = 1, onDetonate }) { return vfx ? vfx.crossSlash({ position: a.set(x, y, z), count, scale, color: COL.blade, finisher: COL.finisher, onDetonate }) : null; },
    shockwave({ x, y = 0, z, radius, duration = 0.6, strength = 1, color = COL.bladeBig, orient = 'floor' }) { if (vfx) vfx.shockwave({ position: a.set(x, y, z), radius, duration, strength, color, orient }); },
    bigImpact({ x, z, radius = 3, color = COL.bladeBig }) { if (vfx) vfx.towerImpact({ position: a.set(x, 0, z), radius, color }); },

    // plain shapes, for the fallback paths in game code
    ring: (o) => basic.ring(o), pillar: (o) => basic.pillar(o), line: (o) => basic.line(o), impact: (o) => basic.impact(o),
  };
  return fx;
}
