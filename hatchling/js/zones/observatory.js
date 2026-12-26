// Zone 1, the Observatory. The robot wakes, learns to pour, calls to nobody, wakes the stars, and the stars wake an egg.
import * as THREE from 'three';
import { G, patch, clamp, damp, lerp, smooth, mulberry } from '../glsl.js';
import { V, autoShot, aimed, glance, nibble, whaleLight, look, act, sees, compose, release, hold, bars } from './common.js';
import { Grey, B } from '../greybox.js';
import { blend } from '../warm.js';

const heart = (z) => z.light.projector_heart, all = (z, k) => Object.values(z.light).filter((l) => l.kind === k);

export default {
  id: 'observatory', dome: true, aware: 0 /* nothing burns before the robot has lit it */, haze: [.00017, .0009, -157, 1], level: 1, growth: 0, music: ['obs_room', 'obs_stars', 'obs_hatch', 'obs_dome', 'call', 'call_2', 'call_3', 'song_hatchling'],
  glb: 'assets/zone1/observatory.glb',
  // the way forward, in order; gates open by their own keys
  path: ['keylamp_01', 'gate_02', 'feeder_01', 'feeder_02', 'feeder_03', 'projector_heart', 'egg', 'trigger_exit'],
  required: ['spawn_player', 'egg', 'projector_heart', 'projector_origin', 'dome_center', 'cam_hatch', 'cam_reveal', 'trigger_exit', 'snack_01', 'feeder_01', 'feeder_02', 'feeder_03', 'conduit_01', 'conduit_02', 'conduit_03'],
  // time: seconds of pouring. power/range: the real light. idle: glow while dead. needs: must all be lit first.
  kinds: {
    keylamp: { drain: .01 },
    egg: { match: /^egg$/, needs: /^projector_heart$/, ready: (z) => z.flags.egg, hush: true, reach: 4.6, drain: .09, time: 3.4, color: 0xffae5e, idleColor: 0x66b4ff, idle: .30, gain: .30, power: 2.2, range: 8, halo: 2.6, haloK: .8, lift: .42, idleGain: 1.7, idlePower: 22, idleHalo: 5 },
    feeder: { match: /^feeder_\d+$/, rise: 1.8, reach: 5, drain: .01, time: 2.0, color: 0xffa24a, power: 3.2, range: 10, halo: 3.4 },
    heart: { match: /^projector_heart$/, drain: .02, time: 2.6, color: 0xffc27a, power: 3, range: 10, halo: 3.6, needs: /^feeder_\d+$/, reach: 5 },
  },
  conduitTime: 2.8,
  // the wake niche is 2 m square and 1.6 m high: too small for the shoulder camera
  nook: { at: 'spawn_player', back: .76, side: .52, height: 1.46, turn: .26, tilt: -.36, r0: .9, r1: 2.35 },
  prepare: standIns, setup: pilots,
  enter: wake,
  hold: (z, n) => n === 'trigger_exit' && !z.flags.open,
  // the one place in this zone that needs a hop
  hops: (z) => [z.gapAt || (z.gapAt = pol(11, -62, 3.39))],
  exitGuide: (z) => { if (!z.flags.open) return null; const p = z.game.player.p, o = V().subVectors(p, z.center).dot(z.out), e = z.triggers && z.triggers.trigger_exit; if (o < z.domeR) return z.center.clone().addScaledVector(z.out, z.domeR + 2.5).setY(p.y + 1); return e ? e.getCenter(V()) : null; },

  on: {
    'lit:snack': (z, L) => { if (z.game.pet.g.visible) nibble(z, L, 0); },
    'lit:keylamp': (z) => { z.game.beat = 'corridor'; const G = z.gates.gate_01; if (G) look(z, G.p, 3.2); },
    call: (z) => { nobody(z); return false; },
    'gate:gate_02': (z) => { z.game.beat = 'hall'; },
    'lit:feeder': function* (z, L) {
      z.game.audio.conduit(); z.conduit(L); z.game.beat = L.id; look(z, z.proj, 2.6);
      // the third one raises the piece of floor that is missing: show it coming up
      if (L.id === 'feeder_03' && z.gates.gate_05) z.run((function* () { yield 1.1; const p = z.gates.gate_05.p.clone(); look(z, p, 3); yield* glance(z, p, 2.8); })());
      yield 2.2; if (all(z, 'feeder').every((f) => f.lit) && !z.flags.heart) { z.flags.heart = true; const h = heart(z); if (h) { h.idle = .20; h.flick = 1; } z.game.audio.bell(50, .10); z.game.audio.bell(57, .08, .12); }
    },
    'lit:egg': (z) => hatch(z),
    'lit:heart': (z) => projector(z),
    'locked': function* (z, L) { z.game.audio.denied(); L.flick = .3; yield .1; },
    trigger_exit: function* (z) { const g = z.game; g.beat = 'leaving'; g.control = false; g.auto = true; g.music.silence(2.5); g.audio.end(); yield* z.tween(2.4, (k) => { g.fades.end = 1 - smooth(0, 1, k); }); g.auto = false; yield .3; g.goto('city'); },
  },

  update(z, dt, pl) {
    const g = z.game, f = z.flags, q = pl.p, dx = q.x - z.center.x, dy = Math.max(0, q.y - z.center.y), dz = q.z - z.center.z, h = Math.hypot(dx, dz), o = dx * z.out.x + dz * z.out.z;
    const cam = g.stage.camera.position, co = (cam.x - z.center.x) * z.out.x + (cam.z - z.center.z) * z.out.z, ch = Math.hypot(cam.x - z.center.x, cam.z - z.center.z);
    const outside = f.open ? smooth(z.domeR - 1.5, z.domeR + 2, co) : 0, hall = 1 - smooth(z.domeR - .5, z.domeR + 1.5, ch); z.outside = outside; z.sunK = damp(z.sunK, f.sun || 0, .9, dt); const on = z.projK || 0;
    bars(z); if (z.pilot) z.pilot(dt, q); { const H = heart(z), on = H && Math.hypot(q.x - H.p.x, q.z - H.p.z) < 3 && q.y > H.p.y - 2; g.cam.dist = damp(g.cam.dist, on ? 1.75 : 2.45, 2, dt); } // on the little platform the camera stays inside the rail
    // the first step into the hall: the robot looks up at the dark projector, then finds the lamp that feeds it. The view stays the player's
    if (g.beat === 'hall' && !f.hall && h < z.domeR - .6 && g.control) { f.hall = true; const F1 = z.light.feeder_01; act(z, 'awe', 2.6); z.run((function* () { look(z, z.proj, 2.6); yield 2.8; if (F1 && !F1.lit) look(z, F1.p, 2.2); })()); }
    { const k = z.keepers[0]; if (k && !f.keeper && g.control && k.node.getWorldPosition(V()).distanceTo(q) < 2.7) { f.keeper = true; const p = k.node.getWorldPosition(V()).add(V(0, .75, 0)); look(z, p, 3.4); act(z, 'peer', 2.6); } }
    // mood
    if (z.rooms && (on > .02 || z.flags.started)) { blend(z, on, z.sunK); if (!g.realEnv) { g.realEnv = true; g.stage.scene.environment = z.rooms.out.texture; } }
    if (g.realEnv) G.uAmb.value.set(.3, .85, 1.25); else G.uAmb.value.set(.12, .40, .42); const fl = G.uFlash.value.w; G.uHallFill.value.setRGB(.0045 * (1 - on) + .007 * on + .006 * z.sunK + fl * .02 * z.sunK, .0055 * (1 - on) + .021 * on + .011 * z.sunK + fl * .026 * z.sunK, .0075 * (1 - on) + .060 * on + .020 * z.sunK + fl * .045 * z.sunK);
    G.uProjOn.value.set(smooth(.05, .8, on) * 1.35 * (1 - .3 * z.sunK), smooth(.4, 1, on) * 1.5 * (1 - .5 * z.sunK), smooth(0, .5, on) * (.75 + .5 * Math.exp(-Math.max(0, z.projT || 0) * .25)) * (1 - .72 * z.sunK));
    z.pl.intensity = on * (2.4 - .9 * z.sunK); z.sun.intensity = z.sunK * .62 + fl * 1.1 * z.sunK; z.sun.color.setHex(0x9fc0ee); g.stage.exposure = damp(g.stage.exposure, lerp(lerp(1.3, 1.12, hall), 1.12, outside), 1.6, dt);
    if (on > 0) { z.projT = (z.projT || 0) + dt; const n = { low: 90, med: 6 }[g.stage.q.name] || 4, A = z.plAt || (z.plAt = V(1e9)), still = A.distanceToSquared(q) < .002 && (!g.pet.g.visible || g.pet.v.lengthSq() < .04); z.fr = (z.fr || 0) + 1; if (z.fr >= (still ? n * 3 : n)) { z.fr = 0; A.copy(q); z.pl.shadow.needsUpdate = true; } /* six faces: the dearest thing in the frame */ } if (z.sunK > .003) z.sun.shadow.needsUpdate = true;
    const v = g.stage.vol; v.uAir.value.set(.00050, .00062, .00076).multiplyScalar(1 - .6 * on); v.uSunMap.value = z.sun.shadow.map ? z.sun.shadow.map.depthTexture : null; v.uSunMat.value.copy(z.sun.shadow.matrix); v.uSunDir.value.copy(z.sunDir); v.uSunCol.value.set(.42, .60, .95).multiplyScalar(z.sunK * .055 + fl * z.sunK * .16);
    g.projection.on = on; g.sky.active = !!f.open; g.audio.outside(outside * .9 + (f.open ? .10 : 0)); g.sky.m.visible = !!f.sun || !!f.open;
    const p = g.pet; whaleLight(z); if (z.beam) z.beam.update(dt);
    // until the stars wake it, the egg is one dark globe among many
    const E = z.light.egg; if (E && !E.lit && !f.egg) { E.idle = 0; }
    if (f.open && outside > .4 && p.mode === 'follow' && !f.awe) { f.awe = true; const T = z.center.clone().addScaledVector(z.out, z.domeR + 4.2); const gr = z.col.ground(T.x, q.y + 1.5, T.z, 5); T.y = (gr ? gr.y : q.y) + 1.5; p.set('awe', { p: T, look: g.sky.tower.clone() }); g.audio.chirp('joy', 0, p.len); vista(z); z.run((function* () { yield 9; if (p.mode === 'awe') p.set('follow'); })()); }
    if (z.shell) z.shell.update(dt); else if (z.eggU && !z.light.egg.lit) z.eggU.uWarm.value = z.light.egg.charge * .55;
  },

  // Debug jumps. Each entry applies everything before it, then places the robot.
  completed(z, id) { if (id === 'projector_heart') eggWakes(z); },
  beats: [
    { id: 'wake', at: 'spawn_player' },
    { id: 'corridor', at: 'snack_01', upto: 'gate_02' },
    { id: 'call', at: 'gate_02', upto: 'gate_02' },
    { id: 'hall', at: 'feeder_01', far: 4, upto: 'feeder_01' },
    { id: 'feeder1', at: 'feeder_01', upto: 'feeder_01' },
    { id: 'feeder2', at: 'feeder_02', upto: 'feeder_02' },
    { id: 'feeder3', at: 'feeder_03', upto: 'feeder_03' },
    { id: 'heart', at: 'projector_heart', upto: 'projector_heart', set: (z) => { z.flags.heart = true; if (heart(z)) heart(z).idle = .2; } },
    { id: 'projector', at: 'projector_heart', go: (z) => z.lit(heart(z)) },
    { id: 'stars', at: 'projector_heart', upto: 'egg', set: (z) => { z.projK = 1; z.projT = 30; z.play('projector_start', { end: true }); if (z.clip('projector_idle')) z.play('projector_idle', { loop: true, from: 'projector_start' }); z.hallK = 1; z.flags.started = true; eggWakes(z); } },
    { id: 'egg', at: 'egg' },
    { id: 'hatch', at: 'egg', go: (z) => z.lit(z.light.egg) },
    { id: 'hatched', at: 'egg', set: (z) => { z.complete('egg'); openEgg(z, true); z.game.pet.show(z.light.egg.p.clone().setY(z.light.egg.p.y + .8)); } },
    { id: 'reveal', at: 'projector_heart', go: (z) => z.run(openDome(z)) },
    { id: 'door', out: -2.6, set: (z) => { z.play('dome_open', { end: true }); z.openDoor(); z.flags.open = true; z.flags.sun = 1; z.sunK = 1; } },
    { id: 'balcony', out: 2.6 },
    { id: 'exit', at: 'trigger_exit', far: 2.2 },
  ],
  hatch, projector, openDome,
  // things that only appear later, drawn once while loading
  warm: (z) => { const m = shellMesh(z, 1); m.setMatrixAt(0, new THREE.Matrix4().setPosition(z.spawn)); return [m]; },
};

// ---- stand-ins for objects the glb does not have yet: each is skipped as soon as the real one exists ----
// corridor centre line and polar positions, from art/zone1/layout.py
const cor = (s, off = 0) => { let px, py, fx = 0, fy = 1; if (s >= 13) { px = 0; py = s - 26; } else { const th = (13 - Math.max(s, 0)) / 12; px = 12 - 12 * Math.cos(th); py = -13 - 12 * Math.sin(th); fx = -Math.sin(th); fy = Math.cos(th); if (s < 0) { px += fx * s; py += fy * s; } } return { x: px - fy * off, y: py + fx * off, yaw: Math.atan2(fy, fx) * 180 / Math.PI - 90, fx, fy }; };
const pol = (r, a, z = 0) => { const q = a * Math.PI / 180; return V(r * Math.cos(q), z, -r * Math.sin(q)); };
function standIns(gltf) {
  const R = gltf.scene, has = (n) => !!R.getObjectByName(n); if (gltf.test) return; const g = new Grey(); g.root = R; const F1 = R.getObjectByName('feeder_01');
  const lamp = (id, x, y, z) => { if (has(id)) return; if (!F1) { g.lamp(id, x, y, z, 1, 1.3); return; } const L = F1.clone(true); L.name = id; L.position.copy(B(x, y, z + .95)); R.add(L); g.both(id + '_post', new THREE.CylinderGeometry(.04, .13, .8, 14), g.m.trim, B(x, y, z + .4)); };
  { const c = cor(-.62, .68); lamp('keylamp_01', c.x, c.y, 0); } if (!has('gate_01')) { const c = cor(-.12); g.gate('gate_01', c.x, c.y, 0, 1.42, 1.56, 'keylamp_01', [-c.fy * 1.45, 0, -c.fx * 1.45], { yaw: c.yaw, wings: 0, th: .09, time: 1.8 }); }
  if (!has('gate_02')) { const c = cor(11.2); g.gate('gate_02', c.x, c.y, 0, 1.9, 2.05, 'call', [0, -2.1, 0], { yaw: c.yaw, wings: 0, th: .14 }); }
  [['gate_03', 53, .0, 'feeder_01'], ['gate_04', -37, 2.7, 'feeder_02'], ['gate_05', -203, 5, 'feeder_03']].forEach(([id, a, z, key]) => { if (has(id)) return; const p = pol(11, a, z); g.gate(id, p.x, -p.z, z, 2.3, 2.3, key, [0, -2.9, 0], { yaw: a, wings: 0, th: .12 }); });
  if (!has('keeper_01')) { const c = cor(7.4, .62), k = g.empty('keeper_01', B(c.x, c.y, 0), { pose: 'reach' }); k.rotation.y = Math.atan2(-c.fx, c.fy) + .5; }
  // the egg leaves its nest on the floor and takes its place in a ring of dark globes on the platform
  if (!has('globe_01')) {
    const e = R.getObjectByName('egg'), glass = new THREE.MeshPhysicalMaterial({ color: 0x1c2a33, roughness: .16, clearcoat: 1 }), at = (a, r, z, i) => { const p = pol(r, a, z); g.both('globe_base_' + i, new THREE.CylinderGeometry(.13, .2, .3, 14), g.m.trim, p.clone().setY(z + .15)); return p.setY(z + .5); };
    [40, 74, 108, 126, 141].forEach((a, i) => { const p = at(a, 3.25, 6, i); if (a === 74) return; g.add('globe_0' + (i + 1), new THREE.SphereGeometry(.21, 24, 18), glass, p).scale.y = 1.12; }); if (e) { const p = pol(3.25, 57, 6.5); at(57, 3.25, 6, 9); e.position.copy(p); }
  }
}

// The small flames nobody has to light by hand. None burns by itself: the one on the first lamp comes with that lamp; the studs in the floor of the hall wake one after another, just ahead of the robot,
// once its Call has slid the door away, and lead to the lamp by the ramp; the posts at the gap come with the second feeder; the rest with the projector. The city over the water is dark: it is not lit yet.
function pilots(z) {
  if (z.light.egg) z.beam = new Starbeam(z, z.light.egg.p); // made now, so that its shader is built while loading and not in the middle of the scene
  const M = {}, mat = (k) => M[k] || (M[k] = new THREE.MeshBasicMaterial({ color: 0, toneMapped: false })), hot = new THREE.Color(1, .29, .06), K = { way: 0, gap: 0, room: 0 }; let run = null, spill = null; const old = new Set();
  z.root.traverse((o) => { if (!o.isMesh) return; const m = [].concat(o.material)[0]; if (/^vista_city_(light|glints)$/.test(m.name)) { m.emissiveIntensity = 0; m.color.setScalar(0); if (m.userData) m.userData.base = 0; o.layers.mask = 0; return; } if (m.name === 'spill_marks') { spill = m; spill.k = m.emissiveIntensity; m.emissiveIntensity = 0; return; } if (m.name !== 'pilot') return; old.add(m); o.onBeforeRender = () => {}; /* keeps it out of mergeStatic */
    if (o.name !== 'room_pilot') { o.material = mat(/way/.test(o.name) ? 'way' : 'room'); return; }
    // the studs, in the order they lie in, and then the posts
    const g = o.geometry, P = g.attributes.position, v = V(), S = [], T = [], G2 = []; o.updateWorldMatrix(true, false); const n = g.index ? g.index.count : P.count, at = (i) => (g.index ? g.index.getX(i) : i); for (let i = 0; i < n; i += 3) { const a = at(i); v.fromBufferAttribute(P, a).applyMatrix4(o.matrixWorld); const t = [a, at(i + 1), at(i + 2)]; if (v.y > .3) { G2.push(...t); continue; } let s = S.find((q) => q.p.distanceTo(v) < .3); if (!s) S.push(s = { p: v.clone(), n: 0, t: [] }); s.t.push(...t); void T; }
    S.sort((a, b) => b.p.z - a.p.z); const idx = S.flatMap((s) => s.t), h = g.clone(); g.setIndex(idx); g.setDrawRange(0, 0); o.material = mat('run'); M.run.color.copy(hot).multiplyScalar(16); run = { g, S, k: 0, wait: .8 }; h.setIndex(G2); const q = new THREE.Mesh(h, mat('gap')); q.name = 'gap_pilot'; q.onBeforeRender = () => {}; q.castShadow = o.castShadow = false; o.add(q); });
  z.pilot = (dt, p) => {
    const F2 = z.light.feeder_02, L1 = z.light.keylamp_01, want = { way: L1 && L1.lit ? 1 : 0, gap: F2 && F2.lit ? 1 : 0, room: smooth(.1, .9, z.projK || 0) }; for (const k in K) if (Math.abs(K[k] - want[k]) > .002) { K[k] = damp(K[k], want[k], 3, dt); if (M[k]) M[k].color.copy(hot).multiplyScalar(18 * K[k]); } if (spill) spill.emissiveIntensity = spill.k * K.gap;
    if (run && run.k < run.S.length && z.gates.gate_02 && z.gates.gate_02.done && (run.wait -= dt) < 0) { const s = run.S[run.k]; if (s.p.distanceTo(p) < 13) { run.k++; run.wait = .16; let n = 0; for (let i = 0; i < run.k; i++) n += run.S[i].t.length; run.g.setDrawRange(0, n); if (run.k % 2) z.game.audio.tick(run.k); } } };
}

// First sight of the storm and the tower. The robot looks; the view turns to it only if the player is standing still.
function vista(z) { const g = z.game, T = g.sky.tower.clone(); T.y = lerp(g.player.p.y, T.y, .62); act(z, 'awe', 3); look(z, T, 4.2); z.run(glance(z, T, 3.6, false, true)); }

// waking up in the niche
function* wake(z) {
  const g = z.game, R = g.robot; g.beat = 'wake'; R.wake = 0; R.lamp = 0; if (R.m.D) { R.m.D.play('dark', 0); R.clip = 'dark'; } { const F = g.faceShot(), f = V(0, 0, -1).applyQuaternion(F.quat); g.cam.cut({ ...F, push: 0, to: { ...aimed(F.pos.clone().addScaledVector(f, -.12).add(V(0, .16, 0)), F.pos.clone().addScaledVector(f, 1.8).add(V(0, .02, 0)), F.fov + 3) }, T: 8 }); } g.fades.end = 1; g.cue('obs_room');
  yield 1.0; for (const [k, t] of [[.25, .07], [0, .22], [.5, .09], [.08, .3], [.8, .1], [.4, .12]]) { R.lamp = k; if (k > .2) g.audio.burst(2400, 9, .001, .012, .08); g.fades.main = 1; yield t; } g.audio.bell(62, .05);
  yield* z.tween(1.4, (k) => { R.lamp = lerp(.4, 1, smooth(0, 1, k)); }); yield* z.tween(1.5, (k) => { R.wake = k; }); yield 1.9; { const L = z.light.keylamp_01; if (L) look(z, L.p, 3.4); } yield 1.3; g.cam.cut(null); g.cam.snap(g.player.p, R.yaw); g.control = true;
}

// the starlight falls on one globe, and something inside taps
function eggWakes(z) {
  const E = z.light.egg; if (!E || z.flags.egg) return; z.flags.egg = true; (z.beam ||= new Starbeam(z, E.p)).on = true; const g = z.game, n = E.node, r0 = n.rotation.clone();
  z.run(z.tween(2.5, (k) => { E.idle = lerp(.1, .85, k); })); z.run((function* () { yield 2.4; while (!E.lit) { if (E.charge < .05 && g.player.p.distanceTo(E.p) < 22) { g.audio.crack(.28); E.flick = .5; yield* z.tween(.4, (k) => { n.rotation.z = r0.z + Math.sin(k * 25) * .07 * (1 - k); }); if (z.eggU) z.eggU.uCrack.value = Math.min(.16, z.eggU.uCrack.value + .03); } yield 2.2 + Math.random() * 2; } })());
}
class Starbeam {
  constructor(z, to) { const d = V().subVectors(to, z.proj), L = d.length(); this.z = z; this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, uTime: G.uTime }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k, uTime; void main(){ float s = .7 + .3 * sin(v.x * 44. + uTime * .7) * sin(v.x * 71. - uTime * .4); gl_FragColor = vec4(vec3(.5, .75, 1.) * k * s * .16 * smoothstep(0., .1, v.y) * smoothstep(1., .75, v.y), 1.); }' }); const o = this.o = z.own(new THREE.Mesh(new THREE.CylinderGeometry(.05, .24, L, 28, 1, true), this.m)); o.position.copy(z.proj).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, -1, 0), d.normalize()); }
  update(dt) { if (!this.on) { this.o.visible = false; return; } const E = this.z.light.egg, u = this.m.uniforms.k; u.value = damp(u.value, E.lit ? 0 : 1 - E.charge * .5, 1.4, dt); this.o.visible = u.value > .01; }
}

function openEgg(z, instant) { if (z.eggU) { z.eggU.uOpen.value = 1; z.eggU.uCrack.value = 1; z.eggU.uWarm.value = instant ? .12 : z.eggU.uWarm.value; } z.light.egg.mul = .06; z.shell = new Shell(z, instant); }

function* hatch(z) {
  const g = z.game, E = z.light.egg, pet = g.pet, c = E.p.clone(), S = hatchShot(z, c), node = E.node, U = z.eggU || { uCrack: {}, uWarm: {}, uOpen: {} }, r0 = node.rotation.clone();
  g.beat = 'hatch'; g.control = false; g.aim = c; g.music.silence(1.2); yield .35;
  if (S) { // keep the robot out of the shot's sight line, and beside the egg rather than behind it
    const a = V().subVectors(c, S.pos).setY(0), L = a.length(); a.normalize(); const b = V().subVectors(g.player.p, S.pos).setY(0), along = b.dot(a), side = b.clone().addScaledVector(a, -along), dE = V().subVectors(g.player.p, c).setY(0).length();
    if ((side.length() < .75 && along < L + .2) || dE < .75) { const s = V(-a.z, 0, a.x); if (side.dot(s) < 0) s.negate(); for (const k of [1, -1]) { const p = c.clone().addScaledVector(s, k * 1.15).addScaledVector(a, .35), gr = z.col.ground(p.x, g.player.p.y + 1, p.z, 2); if (gr && Math.abs(gr.y - g.player.p.y) < .5) { g.player.place(p.setY(gr.y)); break; } } }
    g.face(c); g.cam.cut({ ...S, push: .035 });
  }
  yield .7; const wob = (amp, T) => z.tween(T, (k) => { const e = amp * Math.sin(k * Math.PI) * (1 - k * .4); node.rotation.set(r0.x + Math.sin(k * 31) * e * .6, r0.y, r0.z + Math.sin(k * 26 + 1) * e); });
  for (const [cr, w, pause] of [[.30, .10, .55], [.62, .15, .45], [1, .22, .15]]) { g.audio.crack(.6 + cr * .5); U.uCrack.value = cr; U.uWarm.value = cr * .6; E.flick = .5; yield* wob(w, .55); yield pause; }
  g.audio.pour(true, 1); yield* z.tween(.9, (k) => { U.uWarm.value = .6 + k * k * 1.8; g.stage.bloom = 1 + k * k * 2.2; node.rotation.z = r0.z + Math.sin(k * 70) * .03; E.mul = 1 + k * 1.2; }); g.audio.pour(false); node.rotation.copy(r0);
  g.cue('obs_hatch'); g.audio.hatch(); g.cam.trauma = .32; openEgg(z, false); const eye = S ? S.pos : g.stage.camera.position.clone(); const rise = V(c.x, c.y + .10, c.z), hold = V(c.x, c.y + .46, c.z).lerp(V(eye.x, c.y + .46, eye.z), .30);
  const turned = eye.clone().sub(hold).applyAxisAngle(V(0, 1, 0), .72).add(hold); /* its eyes are on the sides of its head: three-quarters on, one of them looks at us */ pet.appear(rise, Math.atan2(turned.x - c.x, turned.z - c.z)); pet.glow = 3.2; pet.set('pose', { p: hold, look: turned, k: 2.2 }); g.audio.chirp('first');
  yield* z.tween(1.5, (k) => { g.stage.bloom = lerp(3.2, 1, smooth(0, 1, k)); U.uWarm.value = lerp(2.4, .12, smooth(0, .8, k)); });
  yield 1.0; pet.set('pose', { p: hold.clone().lerp(g.player.p.clone().setY(hold.y), .34), look: g.player.p.clone().setY(g.player.p.y + .85), k: 2.4 }); yield 1.0; g.robot.hum = 1; g.robot.mood = 1; g.cue('call') || g.audio.hum(); yield 1.7; pet.excite = 1; g.cue('song_hatchling') || g.audio.chirp('answer'); pet.spin = 1; yield 2.4;
  g.robot.mood = .3; pet.set('follow'); g.aim = null; look(z, () => pet.p, 2.4); yield 2.2; /* the same picture stays: behind the robot here is only the rail and the drop */
  // the first thing it ever saw were whales made of stars: it goes up and sings to them. The tune the robot taught it, and still no answer
  const up = c.clone().addScaledVector(z.out, -.4).add(V(.3, 1.7, 0)); pet.set('pose', { p: up, look: up.clone().add(V(3, 3.4, 1.5)), k: 1.7, clip: 'sing' }); look(z, () => pet.p, 4.5); g.cam.pull = 0;
  { // the two of them in one picture: the robot below, looking up, the hatchling singing above it, no rail and none of the machine across them
    const P = g.player.p, r = P.clone().add(V(0, .5, 0)), m = r.clone().lerp(up, .5), eyes = [], b0 = Math.atan2(up.x - P.x, up.z - P.z); for (const q of [2.1, 2.6, 1.7, 3.1]) for (const h of [.15, .5, -.25]) for (const t of [2.2, -2.2, 1.7, -1.7, 2.7, -2.7, 1.2, -1.2, .7, -.7, 0]) eyes.push(V(m.x + Math.sin(b0 + t) * q, Math.max(P.y + .25, m.y + h), m.z + Math.cos(b0 + t) * q));
    const S = compose(z, [[r, .5, 2], [up, .34, 2]], eyes, { min: 40, max: 62, pad: 1.18, push: .04, rails: true, avoid: (e) => { const d = Math.hypot(e.x - z.proj.x, e.z - z.proj.z), G = g.cam; return (d < 1.5 ? 2 : 0) + (G.open && G.boxes && !G.open(e.x, e.y, e.z) ? 2 : 0); } }); if (S && S.k > 3) { g.control = false; g.face(up); g.cam.cut(S); } else { release(z, { T: 1.2, toward: up }); z.run(glance(z, () => pet.p, 3.4)); } }
  yield 1.5; g.cue('song_hatchling') || g.audio.chirp('answer'); yield 3; pet.set('follow'); yield .6; yield* openDome(z);
}
// the zone's own camera if it still looks at the egg, otherwise the clearest view there is
const hatchShot = (z, c) => { const n = z.node('cam_hatch'), p = z.pos('cam_hatch'); if (n && p.distanceTo(c) < 4.5) { const T = n.userData.target, s = !T || V().fromArray(T).distanceTo(c) < 1.2 ? z.shot('cam_hatch', c, 34) : aimed(p, c, 36); if (s) return s; } return autoShot(z, c, { d: 1.9, up: .42, fov: 40, keep: z.game.player.p }); };

// the first Call of the game: the door slides away, and there is nobody behind it
function nobody(z) {
  const g = z.game, G = z.gates.gate_02; if (!G || G.open || z.flags.nobody || !g.control || G.box.distanceToPoint(g.player.p) >= 7) return; z.flags.nobody = true;
  z.run((function* () {
    const p = g.player.p, n = V(G.slide.z, 0, -G.slide.x).normalize(), c = G.p.clone(), s = V(-n.z, 0, n.x), r = p.clone().add(V(0, .55, 0)); if (V().subVectors(c, p).dot(n) < 0) { n.negate(); s.negate(); }
    yield .55; const eyes = []; for (const [b, k, h] of [[2.3, .5, .95], [2.3, -.5, .95], [1.9, .3, 1.05], [1.9, -.3, 1.05], [1.6, .55, 1.15], [1.6, -.55, 1.15], [1.4, 0, 1.3]]) eyes.push(p.clone().addScaledVector(n, -b).addScaledVector(s, k).add(V(0, h, 0)));
    const S = compose(z, [[r, .5], [c, .85]], eyes, { pad: 1.05, min: 40, max: 62, push: .10 }); if (!S) return; look(z, V(c.x, c.y + .1, c.z), 7); g.control = false; g.cam.ease(S, 1.1); yield () => G.done; yield 1.3; act(z, 'peer', 2); yield .9; release(z, { T: 1.2, toward: c.clone().addScaledVector(n, 5) });
  })());
}

// The stars. The cue swells for two bars, then throws its question across the dome: that is the moment to leave the robot and see all of it.
function* projector(z) {
  const g = z.game, a = g.audio; if (z.flags.started) return; z.flags.started = true; g.beat = 'stars'; const H = heart(z), P = g.player.p; H.flick = 1; g.cam.trauma = .45; a.projector(!g.cue('obs_stars')); z.play('projector_start'); g.cam.pull = .35;
  z.run(z.tween(8, (k) => { z.projK = smooth(0, 1, k); z.hallK = smooth(0, .4, k); }));
  z.run((function* () { yield (z.clip('projector_start') || { duration: 0 }).duration; if (z.clip('projector_idle')) z.play('projector_idle', { loop: true, from: 'projector_start' }); })());
  yield .9; g.control = false; look(z, () => V(z.proj.x, z.proj.y + 2 + Math.min(5, (z.projT || 0) * .8), z.proj.z), 12);
  { // low, looking up past the robot and the lamp it has just lit
    const r = P.clone().add(V(0, .5, 0)), d = V().subVectors(H.p, P).setY(0).normalize(), eyes = []; for (const [t, b] of [[.6, 3.5], [-.6, 3.5], [.45, 2.6], [-.45, 2.6], [.8, 2.4], [-.8, 2.4], [1.2, 2.2], [-1.2, 2.2], [1.9, 2], [-1.9, 2], [2.6, 2]]) eyes.push(P.clone().addScaledVector(d.clone().applyAxisAngle(V(0, 1, 0), t), b).add(V(0, .36, 0)));
    const S = compose(z, [[r, .45], [H.p, .3]], eyes, { min: 62, max: 66, sy: -.62, rails: true }); act(z, 'awe', 5); if (S) { const S2 = { ...S, fov: 70 }; S2.quat = S.quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .16)); g.cam.cut({ ...S, to: S2, T: 5.8 }); } else g.cam.rise = .42; }
  yield 5.75; { // the whole dome at once, from the far side of the gallery
    const d = z.out.clone().applyAxisAngle(V(0, 1, 0), .91), e = z.center.clone().addScaledVector(d, z.domeR * .79).add(V(0, .9, 0)); g.cam.rise = null; g.cam.cut({ ...aimed(e, z.center.clone().addScaledVector(d, -3).add(V(0, 4.6, 0)), 74), push: .13 }); }
  yield 5.6; eggWakes(z); a.settle(); g.beat = 'egg'; const E = z.light.egg; if (E) { // the starlight finds the egg
    const d = V().subVectors(E.p, z.proj).setY(0).normalize(), eyes = []; for (const [t, b, h] of [[-.62, 1.55, .6], [.62, 1.55, .6], [-.2, 1.6, .7], [.2, 1.6, .7], [-1.1, 1.6, .55], [1.1, 1.6, .55], [0, 1.4, .9]]) { const e = E.p.clone().addScaledVector(d.clone().applyAxisAngle(V(0, 1, 0), t), b).add(V(0, h, 0)); if (V().subVectors(e, P).setY(0).length() > .75) eyes.push(e); }
    const S = compose(z, [[E.p, .38, 2], [z.proj, .5], [P.clone().add(V(0, .6, 0)), .45]], eyes, { min: 46, max: 68, push: .05 }); look(z, E.p, 6); act(z, 'startle', 1.4); if (S) { g.cam.cut(S); yield 4.2; } release(z, { T: S ? 1.3 : 0, toward: E.p }); yield .1; }
  else release(z, { T: 0 });
}

function* openDome(z) {
  const g = z.game, a = g.audio, pet = g.pet; if (z.flags.opening) return; z.flags.opening = true; g.beat = 'dome'; g.cue('obs_dome'); const R = g.player.p, s = V(-z.out.z, 0, z.out.x), far = z.center.clone().addScaledVector(z.out, z.domeR).setY(z.center.y + 4);
  // it goes to the wall the sound comes from, and waits there for whatever is behind it
  const perch = () => R.clone().addScaledVector(z.out, 1.05).addScaledVector(s, -.42).add(V(0, 1.22, 0)); pet.set('hover', { p: perch(), look: far.clone().addScaledVector(s, 7) }); a.boom(); a.dome(true); g.cam.trauma = .5; z.flags.sun = .001; const T = Math.max(1, z.play('dome_open')); const S = z.shot('cam_reveal', null, 50);
  act(z, 'startle', 1.2); let shaking = true; z.run((function* () { while (shaking) { g.cam.trauma = Math.max(g.cam.trauma, .30); yield 0; } })()); z.run(z.tween(T, (k) => { z.flags.sun = .02 + .98 * smooth(.1, .95, k); }));
  const lead = Math.min(T * .3, 1.6); g.control = false; look(z, far, lead + 1.5); yield lead;
  g.face(far); g.aim = far; { // from behind the two of them. If a rail would cut through the robot, it has taken a few steps while the picture changed
    const from = (r) => { const eyes = []; for (const [b, k, h] of [[2.3, -.8, 1.35], [2.3, .8, 1.35], [2.3, -.8, 2], [2.3, .8, 2], [1.7, -.7, 1.7], [1.7, .7, 1.7], [3.2, 0, 1.9], [2, -.7, 1.2], [2, .7, 1.2], [3.6, -1.6, 1.9], [3.6, 1.6, 1.9], [1.7, 0, 1.3]]) eyes.push(r.clone().addScaledVector(z.out, -b).addScaledVector(s, k).add(V(0, h, 0)));
      return compose(z, [[r.clone().add(V(0, .6, 0)), .5, 2], [r.clone().addScaledVector(z.out, 1.05).addScaledVector(s, -.42).add(V(0, 1.22, 0)), .3], [far.clone().add(V(0, .8, 0)), 3.4, 1.5]], eyes, { min: 52, max: 68, pad: 1.02, push: .07, rails: true }); };
    const W = g.player, was = R.clone(), H = heart(z), spots = [was.clone()]; if (H && Math.hypot(was.x - H.p.x, was.z - H.p.z) < 5) for (let i = 0; i < 28; i++) { const a = i % 14 / 14 * 6.283, b = i < 14 ? 1.3 : 2, q = V(H.p.x + Math.cos(a) * b, was.y, H.p.z + Math.sin(a) * b), gr = z.col.ground(q.x, was.y + .5, q.z, 1); if (gr && Math.abs(gr.y - was.y) < .06 && gr.n.ny > .95 && !Array.from({ length: 10 }, (_, k) => z.col.ray(q.x, gr.y + (k & 1 ? .3 : .7), q.z, Math.cos(k * .628), 0, Math.sin(k * .628), .42)).some(Boolean)) { W.p.copy(q.setY(gr.y)); if (W.clear()) spots.push(q); W.p.copy(was); } }
    let Q = null, at = was; for (const q of spots) { const X = from(q); if (X && (!Q || X.k > Q.k + .4)) { Q = X; at = q; if (X.k > 4.4) break; } } if (at !== was) { W.place(at); g.face(far); g.cam.piv.set(at.x, at.y + 1.14, at.z); pet.p.copy(perch()); } Q = Q || (S && { ...S, push: .09 }); if (Q) g.cam.cut(Q); pet.set('hover', { p: perch(), look: far.clone().addScaledVector(s, 7) }); }
  yield Math.max(.1, T - lead); shaking = false; a.dome(false); a.boom(); g.cam.trauma = .4; z.openDoor(); z.flags.open = true; act(z, 'awe', 3); if (S) g.cam.cut({ ...S, push: .05 }); /* the doors stand open: the whole view, clear of the rails, as the lightning lights it */ g.sky.strike(g.stage.camera.position, 1.5); pet.excite = 1; yield 1.5; g.sky.strike(g.stage.camera.position, 1); yield 1.9;
  g.aim = null; { const e = z.def.exitGuide(z); g.cam.pull = 0; release(z, { T: 1.6, toward: e || far }); } g.pet.set('follow'); g.pet.excite = 1; g.audio.chirp('curious', 0, .6); g.beat = 'open'; g.prefetch('city');
}

function shellMesh(z, n, g = new THREE.SphereGeometry(.05, 5, 4)) { const src = z.eggMats && z.eggMats[0], m = patch(new THREE.MeshStandardMaterial({ color: src ? src.color.clone().multiplyScalar(.6) : 0x9fb4c0, roughness: .24, side: THREE.DoubleSide }), { ambSelf: .03 }), o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; }
// Bits of eggshell that jump out and settle.
class Shell {
  constructor(z, instant) {
    const E = z.light.egg, b = z.eggBox || { c: E.p, s: V(.36, .5, .36) }, R = b.s.x * .5, H = b.s.y * .5, rnd = mulberry(3), n = 34; this.z = z; this.floor = b.c.y - H; const src = z.eggMats && z.eggMats[0];
    const g = new THREE.SphereGeometry(1, 5, 4, 0, .62, 1.2, .55); g.computeBoundingBox(); const c = g.boundingBox.getCenter(V()); g.translate(-c.x, -c.y, -c.z); g.scale(R, H * .9, R); const p = g.attributes.position, ph = mulberry(8); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (.75 + ph() * .5), p.getY(i) * (.7 + ph() * .6), p.getZ(i)); g.computeVertexNormals();
    this.m = shellMesh(z, n, g); z.scene.add(this.m);
    this.s = Array.from({ length: n }, () => { const a = rnd() * 6.283, u = .1 + rnd() * .9, d = V(Math.cos(a) * Math.sqrt(1 - u * u), u, Math.sin(a) * Math.sqrt(1 - u * u)); return { p: V(b.c.x + d.x * R, b.c.y + d.y * H, b.c.z + d.z * R), v: V(d.x, 0, d.z).multiplyScalar(.5 + rnd() * 1.3).setY(1.1 + rnd() * 2.1), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)), w: V(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), sp: 4 + rnd() * 9, k: .28 + rnd() * .42, rest: false }; });
    this.M = new THREE.Matrix4(); this.dq = new THREE.Quaternion(); this.sc = V(); if (instant) for (let i = 0; i < 240; i++) this.update(1 / 60, true); this.update(0);
  }
  update(dt, sim) {
    let live = false; this.s.forEach((s, i) => { if (!s.rest) { live = true; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); this.dq.setFromAxisAngle(s.w, s.sp * dt); s.q.premultiply(this.dq); if (s.fl === undefined || Math.abs(s.p.x - s.fx) + Math.abs(s.p.z - s.fz) > .15) { const h = this.z.col.ground(s.p.x, s.p.y + .6, s.p.z, 3); s.fl = Math.max(h ? h.y : this.floor, this.floor - .5); if (s.fl > this.floor + .12) s.fl = this.floor + .04 + .05 * s.k; s.fx = s.p.x; s.fz = s.p.z; } if (s.p.y < s.fl + .012) { s.p.y = s.fl + .012; s.v.y *= -.28; s.v.x *= .5; s.v.z *= .5; s.sp *= .4; if (Math.abs(s.v.y) < .25) s.rest = true; } }
      this.M.compose(s.p, s.q, this.sc.setScalar(s.k)); this.m.setMatrixAt(i, this.M); }); if (live || !dt) this.m.instanceMatrix.needsUpdate = true;
  }
}
