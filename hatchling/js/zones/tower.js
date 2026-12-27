// Zone 3, the storm tower: the climb, the lamp that cannot be relit, the robot's last light, the flight, the sun and the answer.
import { grieve, roost } from '../companion.js';
import { vigil } from './vigil.js';
import * as THREE from 'three';
import { G, clamp, damp, lerp } from '../glsl.js';
import { greyTower } from '../greybox.js';
import { STAGE } from '../hatchling.js';
import { LENS } from '../lens-glass.js';
import { groundMap } from '../tower-solid.js';
import { run } from '../slice.js';
import { V, autoShot, aimed, forwardOf, glance, nibble, whaleLight, outdoors, mount, dismount, chase, bridge, settled, smooth, look, act, compose, sees, release, vista, bars, hold } from './common.js';

const AXIS = V(0, 0, 0), RI = 9.6; void mount; void AXIS;
const rest = (z) => { if (z.restAt) return z.restAt; const p = z.pos('robot_rest') || z.pos('greatlamp') || z.game.player.p.clone(), q = z.col.ground(p.x, p.y + 1, p.z, 4, (t) => t.g === 1); if (q) p.y = q.y; const o = V(p.x, 0, p.z); return (z.restAt = { p, out: o.lengthSq() > 1 ? o.normalize() : V(0, 0, 1) }); };

export default {
  id: 'tower', glb: 'assets/zone3/tower.glb', grey: greyTower, level: .56, growth: STAGE.second, camMeshes: false, aware: 0, // nothing in here burns before the robot has lit it
  music: ['tower_hold', 'tower_lift', 'tower_dead', 'tower_give', 'flight', 'above', 'relight', 'answer', 'call', 'call_2', 'call_3', 'song_hatchling_3', 'song_grown', 'song_grown_2', 'song_pod', 'song_pod_2'],
  path: ['keylamp_01', 'whale_bridge_01', 'keylamp_02', 'lift_01', 'greatlamp', 'whale'],
  required: ['spawn_player', 'keylamp_01', 'gate_01', 'whale_bridge_01', 'keylamp_02', 'lift_01', 'trigger_lift_01', 'greatlamp', 'robot_rest', 'flight_start'],
  gates: { gate_01: { key: 'keylamp_01' }, lift_01: { key: 'keylamp_02', slide: [0, 25, 0], time: 14 } },
  kinds: { whale: { time: 10, reach: 13, drain: 0, color: 0xffb066, power: .01, range: 1, halo: 5, keep: true } },
  sun: { dir: [.4, .8, .45], size: 26, color: 0x86a4d0, power: .42, flash: 1.05 }, storm: [0, 160, -60], haze: [.0032, .010, 0, 1], water: { rain: 1, chop: 3 },
  // below the gallery, everything within the wall is indoors
  region: () => { G.uDome.value.set(0, 33, 0, RI - 1.4); },

  // She comes in low over the water, under the cloud: it is as near to the storm as she will go of her own will. A bolt goes into the sea right ahead of them, she shies and drops, and sets the robot down at the first
  // stone there is. From here it is on foot, and the job is inside: the great lamp is fed from below.
  *enter(z) {
    const g = z.game, pet = g.pet, p = g.player.p.clone(), f = V(Math.sin(z.spawnYaw), 0, Math.cos(z.spawnYaw)), s = V(-f.z, 0, f.x), /* she does not land: she lies alongside the quay like a boat, outside the rail, her back level with the top of it, and the robot leaps ashore */ land = p.clone().addScaledVector(s, 6.4).addScaledVector(f, 3).setY(p.y + 1.1), to = p.clone().addScaledVector(s, 2.2).addScaledVector(f, 2.4), wy = z.waterY ?? 0, low = wy + 1.9 + pet.len * .12; g.beat = 'arrival'; g.fades.main = 1; g.fades.end = 0; g.riding = true; g.robot.sit = 1;
    const at = (b, k, y) => land.clone().addScaledVector(f, -b).addScaledVector(s, k).setY(y); pet.put(at(100, 7, low + 1.5), z.spawnYaw); pet.carry(g.robot); g.cam.track = chase(g, { back: 1.35, side: .55, up: .3, k: 5 }); pet.set('path', { T: 8, ease: (k) => k < .5 ? 1.18 * k : 1 - .41 * Math.pow((1 - k) / .5, 1.44), pts: [pet.p.clone(), at(74, 4, low + .5), at(50, 1, low + .3), at(26, -.5, low + .2), at(9, 0, Math.max(low, land.y - .2)), land] }); g.cue('tower_hold');
    yield* z.tween(1.6, (k) => { g.fades.end = smooth(0, 1, k); }); g.audio.chirp('curious', 0, pet.len); yield 1.15;
    nearBolt(z, pet.p.clone().addScaledVector(f, 30).addScaledVector(s, 5).setY(wy)); look(z, pet.p.clone().addScaledVector(f, 30).setY(wy + 9), 1.2); yield .08; pet.fright(2, { floor: wy + 1.2, side: -1 }); yield 2.6;
    { /* from the water: the whole height of it, and how small they are */ const S = z.shot('cam_arrive'); if (S) { g.cam.track = null; g.cam.cut({ ...aimed(S.pos, V(4, 27, 0), 70), push: .25 }); } } yield () => pet.pt >= .985 || pet.mode !== 'path'; pet.set('hover', { p: land, yaw: z.spawnYaw, k: 2.4 }); yield .35;
    g.cam.track = null; g.cam.cut(null); g.cam.snap(to, z.spawnYaw); g.cam.focus = null; yield* dismount(z, to, 1.2, 1.2); g.robot.yaw = z.spawnYaw; g.control = true;
    // the player has the controls again. The robot looks up at the top of the tower and what is over it, then at her; she goes no nearer
    const back = p.clone().addScaledVector(f, 7.2).addScaledVector(s, 5.6).setY(p.y + 1.5); /* she glides on to the open water ahead, outside the rail, side-on to the view, and turns only her head up: tilted back, her tail would be in the quay */ pet.set('hover', { p: back, yaw: Math.atan2(f.x * .6 - s.x * .8, f.z * .6 - s.z * .8), k: 1.3 }); pet.gazeAt = V(0, 52, 0); look(z, V(0, 58, 0), 2.6); act(z, 'awe', 2.4); yield 1.5; g.sky.strike(g.stage.camera.position, 1.3); yield .1; if (pet.mode === 'hover') pet.fright(.8, { floor: p.y + .8 }); yield 1.2; look(z, () => pet.p, 2.6); pet.gazeAt = g.player.p; g.audio.chirp('sigh', 0, pet.len); yield 2.6; pet.gazeAt = null; if (pet.mode === 'hover') pet.set('follow');
  },
  on: {
    'lit:snack': (z, L) => nibble(z, L, STAGE.second + .06),
    'lit:keylamp': function* (z, L) {
      const g = z.game; g.beat = L.id; g.pet.excite = 1; z.run(feeds(z, L)); if (L.id === 'keylamp_01') z.run(across(z, z.conduits.conduit_keylamp_01 || {})); const G = Object.values(z.gates).filter((q) => q.key === L.id)[0]; if (G && !G.lift) { look(z, G.p, 3); return; } if (G) look(z, G.p, 3);
      yield .5; yield* upWell(z, L.id, 2.4); // the second pipe runs on up to the lamp room
    },
    // the lens room, in one flash. The view stays the player's
    trigger_lens: function* (z) { const g = z.game; look(z, V(0, 39, 0), 4); g.sky.strike(g.stage.camera.position, 1.5); act(z, 'startle', 1.2); yield 1.5; act(z, 'awe', 2.6); g.sky.strike(g.stage.camera.position, .9); },
    trigger_landing: (z) => { const c = z.pos('greatlamp_core'); if (c) vista(z, 'landing', c, 3.4); },
    call: (z) => { const b = z.bridges.whale_bridge_01, g = z.game; if (b && !b.crossed && !b.busy && z.next() === b.id && g.player.p.distanceTo(b.p) < 16) { g.beat = 'bridge'; z.run(bridge(z, b)); look(z, () => g.pet.p, 5); act(z, 'peer', 1.8); return true; } return false; },
    crossed: (z) => { z.game.beat = 'crossed'; z.game.pet.set('orbit', orbit); },
    'lift:start': function* (z) { const g = z.game; g.beat = 'lift'; g.cue('tower_lift', { then: 'tower_hold' }); g.pet.set('orbit', { ...orbit, r: 15.5, up: 1.4 }); yield* rises(z); yield () => !z.riding && z.gates.lift_01.done; },
    'lit:greatlamp': (z, L) => dies(z, L),
    'lit:whale': (z) => gives(z),
  },
  update(z, dt) {
    bars(z);
    const g = z.game, p = g.player.p, pet = g.pet, ind = z.dusk = damp(z.dusk ?? 0, Math.hypot(p.x, p.z) < RI && p.y < 59 && p.y > 5 ? 1 : 0, 2, dt);
    if (!z.dawn && !g.takeover) { outdoors(z, dt, { amb: g.realEnv ? 1.1 : 1, ambIn: .42, exposure: lerp(1.2, 1.35, ind), wind: lerp(.95, .35, ind) * (z.hush ?? 1), lean: (1 - ind) * .85 * (z.hush ?? 1) }); g.audio.rain(lerp(1, .3, ind) * (z.hush ?? 1)); { const f = G.uFlash.value.w * ind, b = .075 * ind; G.uHallFill.value.setRGB(.46 * f + b * .55, .60 * f + b * .78, .92 * f + b * 1.2); } /* lightning through the windows lights the rooms */ } whaleLight(z);
    passing(z); door(z);
    // outside the wall the whale keeps pace with the climb
    if (g.control && /follow|orbit/.test(pet.mode)) { const up = (p.y > 7.5 || p.y > 5 && Math.hypot(p.x, p.z) < 11 /* through the door: it cannot follow. It looks in, and then keeps pace outside, up to the gallery */) && !z.bridges.whale_bridge_01?.busy; if (up && pet.mode === 'follow') pet.set('orbit', orbit); if (!up && pet.mode === 'orbit') pet.set('follow'); }
    { const K = z.light.keylamp_02, u = LENS.uniforms; u.uLensA.value.set(p.x, p.y + .5, p.z, 1.1 * (g.robot.level || 0)); if (K) u.uLensB.value.set(K.p.x, K.p.y, K.p.z, K.lit ? 1.6 : 0); } // the great lens answers whatever light comes near it
    const b = z.bridges.whale_bridge_01; if (b && g.control && !b.busy && !b.crossed && z.next() === b.id && p.distanceTo(b.p) < 9) { z.beg = (z.beg || 1.5) - dt; if (z.beg < 0) { z.beg = 7; pet.point = b.p; pet.forceLook = 4; g.audio.chirp('curious', 0, pet.len); if (g.robot.speed < .4 && !g.robot.clipT) { look(z, () => pet.p, 2.6); act(z, 'beckon', 2.2); } } }
    const W = z.light.whale; if (W && !W.off && !W.lit) { W.p.copy(pet.p); const k = W.charge; if (k > 0) { if (!z.giving) { z.giving = true; g.beat = 'give'; g.cue('tower_give'); }
      // while it pours, the picture is the two of them from the side; letting go gives it back
      if (g.pourOn && !z.twoUp && g.control) { /* it turns to the robot to drink, so the lens has it in profile */ if (pet.mode === 'hover' && pet.arg && pet.arg.yaw !== undefined) pet.arg.yaw = Math.atan2(g.player.p.x - pet.arg.p.x, g.player.p.z - pet.arg.p.z) - .25; const S = twoShot(z); if (S) { z.twoUp = true; g.cam.ease(S, 2.2); } } z.letGo = g.pourOn ? 0 : (z.letGo || 0) + dt; if (z.twoUp && z.letGo > .7 && g.control) { z.twoUp = false; release(z, { T: 1.2, toward: pet.p }); }
       g.robot.levelT = Math.min(g.robot.levelT, lerp(z.level0, .02, k)); { const q = clamp((k - .5) / .5); pet.heat = Math.max(pet.heat, q * q * (3 - 2 * q) * .8); } /* it fills with light first, and only then begins to glow through */ pet.glowT = 1 + k * 1.6; } }
  },
  async setup(z) { z.floorMap = await run(groundMap(z)); const p = z.pos('greatlamp') || V(); z.addLight('whale', 'whale', p.clone()).off = true; climbLight(z); try { z.weather = (await import('../towerfx.js')).dressTower(z); } catch (e) { console.warn('[tower fx]', e); } },
  completed(z, id) { const g = z.game; if (id === 'whale_bridge_01' || id === 'keylamp_02') g.pet.set('orbit', orbit); if (id === 'greatlamp') { z.light.greatlamp.mul = .02; } },
  beats: [
    { id: 'arrival', at: 'spawn_player' }, { id: 'base', at: 'keylamp_01', upto: 'keylamp_01' }, { id: 'spiral', at: 'gate_01', upto: 'whale_bridge_01', far: 2 }, { id: 'gap', at: 'trigger_gap', upto: 'whale_bridge_01', far: .6 }, { id: 'lens', at: 'keylamp_02', upto: 'keylamp_02' }, { id: 'lift', at: 'lift_01', upto: 'lift_01', far: .6 },
    { id: 'gallery', at: 'greatlamp', upto: 'greatlamp' }, { id: 'dead', at: 'greatlamp', go: (z) => z.lit(z.light.greatlamp) }, { id: 'give', at: 'robot_rest', upto: 'whale', far: .4, go: (z) => z.run(offer(z)) }, { id: 'dark', at: 'robot_rest', far: .4, go: (z) => { z.level0 = .45; z.lit(z.light.whale); } },
    { id: 'flight', at: 'robot_rest', far: .4, go: (z) => { const g = z.game; g.robot.goDark(true); g.pet.show(rest(z).p.clone()); g.pet.setGrowth(1); g.control = false; z.run(ending(z)); } }, { id: 'sun', at: 'robot_rest', far: .4, go: (z) => { const g = z.game; g.robot.goDark(true); g.pet.show(rest(z).p.clone()); g.pet.setGrowth(1); g.control = false; z.run(sun(z)); } },
  ],
};
// What a keylamp gives runs up its conduit, always a little way above the robot, and wakes each lamp of its chain as it comes to it: dark overhead, warm behind.
// The conduit says how high it has got at each part of its length (climbs: part, height, ...), the lamps where along it they hang (at).
const FEED = { keylamp_01: 7.5, keylamp_02: 9.5 };
function* feeds(z, L) {
  const g = z.game, C = z.conduits['conduit_' + L.id], S = z.chains[L.id], P = g.player.p; if (!C || C.on) { if (!C) z.chain(L.id, 6); return; } const D = C.node.userData, M = D.climbs || [0, -99], wait = S ? S.filter((c) => !c.lit) : []; C.on = true; if (S) S.on = true; g.audio.conduit(); let f = 0, v = 0, n = 0, inside = !D.door;
  while (f < 1) { inside = inside || Math.hypot(P.x, P.z) < 8.3; const top = P.y + (FEED[L.id] || 8); let to = inside ? 1 : D.door; if (inside) for (let i = 0; i < M.length; i += 2) if (M[i + 1] > top) { to = M[i]; break; } v = damp(v, to > f + .001 ? 11 / (D.length || 60) : 0, 3, z.dt); f = Math.max(f, Math.min(to, f + v * z.dt)); C.u.uFront.value = f; for (const c of wait) if (!c.lit && f >= (c.node.userData.at || 0)) { c.lit = true; c.flick = 1; g.audio.tick(n++); } yield 0; }
  yield* z.tween(.5, (k) => { C.u.uFront.value = 1 + k * .1; }); for (const c of wait) c.lit = true;
}
const orbit = { c: V(0, 0, 0), r: 16.5, up: .8, lead: .16 };


// A bolt into the sea at a place, close by: the storm's own flash and thunder, with a bolt of its own drawn to that place
function nearBolt(z, p) {
  const g = z.game, S = g.sky, T = S.tower.clone(), eye = g.stage.camera.position, d = V().subVectors(p, eye).setY(0).normalize(), s = V(-d.z, 0, d.x), pos = [], idx = [], rnd = () => Math.random() - .5; S.tower.copy(p); S.strike(eye, 1.19); S.tower.copy(T);
  const run = (a, b, w, jag, dep) => { let P = [a, b]; for (let n = 0, j = jag; n < 6 - dep; n++, j *= .55) P = P.reduce((o, q, i, all) => { o.push(q); if (i < all.length - 1) o.push(q.clone().lerp(all[i + 1], .5 + rnd() * .2).addScaledVector(s, rnd() * j).add(V(0, rnd() * j * .3, 0))); return o; }, []); for (let i = 0; i < P.length - 1; i++) { const t = i / P.length, u = w * (dep ? 1 - t : .45 + .55 * t), o = pos.length / 3; for (const q of [P[i], P[i + 1]]) for (const k of [-u, u]) pos.push(q.x + s.x * k, q.y, q.z + s.z * k); idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); if (dep < 2 && t < .85 && Math.random() < (dep ? .06 : .16)) { const L = (dep ? 7 : 16) * (.5 + Math.random()); run(P[i], P[i].clone().addScaledVector(s, Math.sign(rnd()) * L * .7).add(V(0, -L, 0)), w * .42, L * .3, dep + 1); } } };
  run(p.clone().addScaledVector(s, 9).add(V(0, 82, 0)), p, .09, 34, 0); { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); S.bolt.geometry.dispose(); S.bolt.geometry = q; S.boltLife = .55; }
  g.cam.trauma = Math.max(g.cam.trauma, .55); if (z.wet && z.wet.splash) for (let i = 0; i < 5; i++) z.wet.splash(V(p.x + Math.cos(i * 1.3) * i * .5, z.waterY ?? 0, p.z + Math.sin(i * 1.3) * i * .5), 1.2); }
// The door was made for keepers. The robot stops being two there: it looks back at her over its shoulder, and she puts her head down to the opening (js/companion.js) and stays outside.
// A little further in, once, the light from the lamp by the door overtakes it and goes up the well
function door(z) {
  const g = z.game, p = g.player.p, F = z.flags, G = z.gates.gate_01, C = z.conduits.conduit_keylamp_01; if (F.well || !G || !G.open || !g.control || p.y > 8 || p.y < 5) return; const r = Math.hypot(p.x, p.z);
  if (!F.door && r < 9.5) { F.door = true; look(z, () => g.pet.p, 3.4); g.audio.chirp('sigh', .4, g.pet.len); z.run((function* () { yield .5; if (g.robot.speed < .4) act(z, 'wave', 2); })()); }
  if (F.door && r < 6.9) { F.well = true; if (C) z.run(upWell(z, 'keylamp_01', 2.7)); }
}
// Where a conduit runs: a point for any part of its length, from the numbers its mesh carries
function lineOf(C) { if (C.line) return C.line; const N = 80, S = Array.from({ length: N + 1 }, () => [V(), 0]), v = V(); C.node.updateWorldMatrix(true, true); C.node.traverse((o) => { const A = o.isMesh && o.geometry.attributes.aPath, P = A && o.geometry.attributes.position; if (A) for (let i = 0; i < P.count; i += 3) { const q = S[Math.round(clamp(A.getX(i)) * N)]; q[0].add(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); q[1]++; } }); const L = S.filter((q) => q[1]).map((q) => q[0].divideScalar(q[1])); return (C.line = L.length > 4 ? (k, o = V()) => { const t = clamp(k) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(t)); return o.lerpVectors(L[i], L[i + 1], t - i); } : null); }
// From across the well: the place that sees most of the first turn, with the robot small at its foot. Looked for a little at a time while the robot walks up to the door
function* across(z, C) {
  const at = C.node && lineOf(C); if (!at) return; const c = V(.8, 6.9, 6.2), pts = [.06, .085, .11, .135, .16, .19, .22].map((k) => at(k, V())), n = V(), u = V(), s = V(), d = V(); let best = null;
  for (let a = 0; a < 24; a++) { yield 0; for (const [r, h] of [[5, 3], [4.4, 4.2], [4.8, 5.6], [4.4, 7], [4.8, 8.5]]) { const e = V(Math.sin(a / 24 * Math.PI * 2) * r, 6.15 + h, Math.cos(a / 24 * Math.PI * 2) * r); if (e.distanceTo(c) < 3 || (z.game.cam.open && z.game.cam.boxes && !z.game.cam.open(e.x, e.y, e.z)) || !sees(z, e, c, .3, true)) continue; const S = pts.filter((q) => q.distanceTo(e) > 3 && sees(z, e, q, .7)); if (S.length < 2) continue; const m = c.clone(); for (const q of S) m.add(q); m.divideScalar(S.length + 1); n.subVectors(m, e).normalize(); s.set(-n.z, 0, n.x).normalize(); u.crossVectors(s, n); let k = 0; for (const q of [c, ...S]) { d.subVectors(q, e); const w = d.dot(n); if (w > 0 && Math.abs(d.dot(s) / w) < 1.05 && Math.abs(d.dot(u) / w) < .58) k += q === c ? 2.5 : 1; } if (!best || k > best.k) best = { k, e, m }; } }
  z.well = best;
}
// One look, held, after the light as it runs away up the wall: where it goes is where the way goes
function* upWell(z, id, T) { // the robot stops, the keys rest for about three seconds, and then the view is handed back exactly as the player had it
  const C = z.game.cam, y = C.yaw, q = C.pitch, c = C.cur, h = C.hand, was = z.flags['up_' + id]; yield* wellShot(z, id, T); if (z.flags['up_' + id] === was || C.shot || C.track) return; C.snap(z.game.player.p, y, !!C.from); C.pitch = q; C.cur = c; C.hand = h; C.fresh = false; C.idle = 0;
}
function* wellShot(z, id, T) {
  const g = z.game, C = z.conduits['conduit_' + id], p = g.player.p, at = C && lineOf(C); if (!at || !g.control || g.cam.shot || z.flags['up_' + id]) return; z.flags['up_' + id] = true; const k0 = C.u.uFront.value, o = V(), front = () => at(C.u.uFront.value + .012, o), c = p.clone().add(V(0, .7, 0)), a = front().clone().sub(p).setY(0); if (a.length() < .1) a.set(0, 0, 1); a.normalize(); void k0; const s = V(-a.z, 0, a.x), eyes = [];
  for (const [b, k, h] of [[1.9, .6, 1.15], [1.9, -.6, 1.15], [1.5, .9, 1.1], [1.5, -.9, 1.1], [1.3, 0, 1.4], [.9, 1.2, 1.2], [.9, -1.2, 1.2]]) eyes.push(p.clone().addScaledVector(a, -b).addScaledVector(s, k).add(V(0, h, 0)));
  const W = id === 'keylamp_01' && z.well; if (W && W.k >= 4) { look(z, front, T + .8); act(z, 'awe', T); yield* hold(z, { ...aimed(W.e, W.m, 64), push: .02 }, T + .6, { ease: 0, T: 0, yaw: g.cam.yaw }); return; }
  let best = null; for (const e of eyes) { const k = (sees(z, e, c, .3, true) ? 2 : 0) + (sees(z, e, front(), .6) ? 1 : 0) + (sees(z, e, at(C.u.uFront.value + .12, V()), .6) ? 1 : 0) + (g.cam.open && g.cam.boxes && !g.cam.open(e.x, e.y, e.z) ? -3 : 0); if (!best || k > best.k + .01) best = { k, e }; } if (best.k < 1) return;
  const last = front().clone(), d0 = V().subVectors(last, best.e).setY(0).normalize(); look(z, front, T + .8); act(z, 'awe', T); yield* hold(z, { ...aimed(best.e, front().clone().lerp(c, .2), 60), look: () => { if (V().subVectors(front(), best.e).setY(0).normalize().dot(d0) > .5) last.copy(o).lerp(c, .14); /* and lets it go when it has run round behind */ return last; }, lookK: 2.6 }, T, { ease: .7, T: .6, yaw: g.cam.yaw });
}
// the ones who kept the stair: the robot looks at each as it goes by. Its head only
function passing(z) {
  const g = z.game, p = g.player.p, F = z.flags; if (!g.control || Math.hypot(p.x, p.z) > 8.8 || p.y < 5 || p.y > 31 || g.robot.speed < .6) return;
  for (const n in z.named) if (/^keeper_\d/.test(n) && !F['met_' + n]) { const o = z.named[n], q = z.kAt || (z.kAt = V()); o.getWorldPosition(q); if (Math.abs(q.y - p.y) < 1.5 && q.distanceTo(p) < 3) { F['met_' + n] = true; look(z, q.clone().add(V(0, .7, 0)), 2); if (g.audio.say) g.audio.say('curious', { at: .2 }); } }
}
// Light that lies on the stone of the climb (the lamplight belongs to the chains): storm light through the openings with every flash, the coloured window brighter still when the whale swims behind it.
function climbLight(z) {
  const S = [], W = [], R = [], seen = new Set(), at = V(); z.hallK = 1; let win = null; const box = new THREE.Box3();
  z.root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (seen.has(m)) continue; seen.add(m); if (/^sky(wall|floor)_add_glow/.test(m.name)) S.push([m, m.userData.base]); else if (/^rosefall_add_glow/.test(m.name)) R.push([m, m.userData.base]); else if (/^(pane|fall)_/.test(m.name)) { R.push([m, m.emissiveIntensity]); m.userData.rose = true; if (/^pane/.test(m.name)) box.expandByObject(o); } else if (/^rose_window/.test(m.name)) { R.push([m, m.emissiveIntensity]); m.userData.rose = true; win = o; } else if (/^trickle/.test(m.name)) for (const t of new Set([m.map, m.emissiveMap])) if (t) W.push(t); } });
  if (win) box.setFromObject(win); if (!box.isEmpty()) { win = true; box.getCenter(at); z.roseAt = at.clone(); } let near = 0;
  // bolts, chips, moss and lit stone: no shadows of their own, and only drawn from the part of the tower they belong to
  const H = [], near3 = (c, r) => Math.hypot(c.x, c.z) < r, WHERE = [[/^kit_fine_tower|^light_(sky|moss)|^climb_trickle/, (c) => c.y < 34 && near3(c, 20)], [/^kit_fine_site/, (c) => c.y < 30], [/^kit_fine_top/, (c) => c.y > 40], [/^kit_fine_lensroom/, (c) => c.y > 28 && c.y < 62 && near3(c, 20)], [/^light_/, (c) => c.y < 44]];
  z.root.traverse((o) => { if (!o.isMesh) return; const w = WHERE.find(([r]) => r.test(o.name)); if (w) { H.push([o, w[1]]); o.castShadow = false; o.onBeforeRender = () => {}; /* keeps it out of mergeStatic */ } });
  z.live.push({ update(dt, t) { { const c = z.game.stage.camera.position; for (const [o, show] of H) if (!o.userData.ghost) o.visible = show(c); } const f = Math.min(1.5, G.uFlash.value.w), d = win && z.game.pet ? z.game.pet.p.distanceTo(at) : 99; near = damp(near, clamp((9 - d) / 6), 2, dt); for (const [m, b] of S) m.userData.base = b * (1.2 + 1.7 * f); for (const [m, b] of R) { const v = b * (.8 + .9 * f + .55 * near); if (m.userData.rose) m.emissiveIntensity = v; else m.userData.base = v; } for (const q of W) q.offset.y = (t * .55) % 1; }, dispose() {} });
}
// The ride up through the middle of the tower: round the robot once, from under the platform's edge to above its hat, while the walls go by.
function* rises(z) {
  const g = z.game, C = g.cam, P = g.player.p, G = z.gates.lift_01, T = G.time || 14, o = V(), e = V(), y0 = C.yaw; let t = 0; g.control = false; const pet = g.pet; look(z, () => V(P.x + Math.sin(g.robot.yaw) * 2, P.y + 4, P.z + Math.cos(g.robot.yaw) * 2), T * .5);
  yield .2; g.stage.cut(); C.track = (cam, dt) => { t += dt; const k = Math.min(1, t / (T * .62)), a = y0 + Math.PI * .75 - k * 2.6, h = lerp(.62, 2.1, smooth(.1, .9, k)), r = lerp(1.7, 3.4, smooth(.12, .8, k)); o.set(P.x, P.y + .85, P.z); e.set(Math.sin(a), 0, Math.cos(a)); const d = Math.max(1.2, C.cast(o, e.x, 0, e.z, r + .3) - .3); cam.position.set(o.x + e.x * Math.min(r, d), P.y + h, o.z + e.z * Math.min(r, d)); cam.up.set(0, 1, 0); cam.lookAt(P.x, P.y + lerp(1.35, .9, k), P.z); cam.fov = lerp(62, 56, k); };
  yield T * .3; act(z, 'awe', 3.6); yield T * .32; release(z, { T: 1.6 }); yield .2; const c = z.pos('greatlamp_core'); if (c) look(z, c, T * .3);
}
// Robot and whale from the side, both faces to the light between them.
function twoShot(z) {
  const g = z.game, p = g.player.p, w = g.pet, A = w.mode === 'hover' && w.arg && w.arg.yaw !== undefined ? w.arg : null, wp = A ? A.p : w.p, wy = A ? A.yaw : w.yaw /* where it will be lying, not where it happens to be */, m = V().subVectors(wp, p).setY(0).normalize(), s = V(-m.z, 0, m.x), f = V(Math.sin(wy), 0, Math.cos(wy)), head = wp.clone().addScaledVector(f, w.len * .3), eyes = []; for (const [b, k, h] of [[-.4, 3, .9], [.2, 3.2, .8], [-1, 2.8, 1.1], [-.4, 3.8, 1.2], [.5, 2.5, .8], [-1.6, 2.4, 1.3]]) for (const q of f.dot(s) > 0 ? [1, -1] : [-1, 1]) eyes.push(p.clone().addScaledVector(m, b).addScaledVector(s, k * q).add(V(0, h, 0)));
  return compose(z, [[p.clone().add(V(0, .6, 0)), .6, 2.5], [head, w.len * .17, 2], [wp.clone().addScaledVector(f, -w.len * .08), w.len * .15, 1]], eyes, { min: 40, max: 62, pad: 1.12, push: .03, rails: true });
}

// The great lamp takes the light, tries, and goes out for good.
function* dies(z, L) {
  const g = z.game; g.beat = 'dead'; g.control = false; const top = L.p.clone().add(V(0, 2, 0)); g.cam.focus = () => top; look(z, z.pos('greatlamp_core') || top, 9); act(z, 'awe', 3.8); const core = z.pos('greatlamp_core'); if (core) { /* the whole lamp, the robot small at its foot, and the whale beside it, never in front */ const S = z.shot('cam_greatlamp'), e = V(L.p.x, 0, L.p.z).normalize().applyAxisAngle(V(0, 1, 0), .45).multiplyScalar(10.8).setY(L.p.y + .3), by = z.perches.map((q) => q.p).filter((q) => q.y > core.y - 5 && Math.hypot(q.x, q.z) < 13)[0]; if (by) { g.pet.set('hover', { p: by, look: core, k: 1.6 }); g.pet.p.copy(by).add(V(0, -.7, 0)); } g.cam.cut(S ? { ...S, push: .1 } : { ...aimed(e, V(0, lerp(L.p.y, core.y, .62), 0), 62), push: .1 }); g.stage.cut(); } g.audio.sputter(); g.cam.trauma = .25; g.sky.strike(g.stage.camera.position, 1.2);
  L.mul = 1; for (const n in z.conduits) z.conduits[n].u.uPulse.value = 1; /* everything the two lamps below can give is going into it */ yield 1.1; g.cue('tower_dead') || g.music.silence(1.5); for (const [m, t] of [[.4, .12], [1.1, .3], [.15, .2], [.8, .4], [.08, .35], [.5, .16], [.05, .7], [.22, .12]]) { L.mul = m; yield t; } yield* z.tween(1.6, (k) => { L.mul = .2 * (1 - k); }); L.mul = 0; for (const n in z.conduits) z.conduits[n].u.uPulse.value = 0; g.audio.denied(); look(z, () => V(g.player.p.x * .8, g.player.p.y - .4, g.player.p.z * .8), 3); act(z, 'tired_stop', 3); yield 1.9; g.cam.focus = null; if (core) { const R = rest(z), q = V(L.p.x, 0, L.p.z).normalize().multiplyScalar(6.4).setY(g.player.p.y), y = Math.atan2(R.p.x - q.x, R.p.z - q.z); g.player.place(q); g.robot.yaw = y; g.cam.cut(null); g.cam.snap(q, y); } /* a step back from the lamp, with room behind for the camera, facing where it will rest */ g.control = true; yield* offer(z);
}
const RAIL = 2.6; // from the resting place out to the gallery rail
// The whale comes in to the rail beside the resting place and waits. The only light left is the robot's own.
function* offer(z) {
  const g = z.game, pet = g.pet, R = rest(z); z.level0 = g.robot.levelT; g.beat = 'offer'; vigil(z, R); const at = roost(R.p, R.out, RAIL, pet.len, { k: 1.6, up: .75 }); /* outside the rail, along it, its eye beside the robot */ pet.set('hover', at); pet.gazeAt = V(R.p.x, R.p.y + .7, R.p.z); pet.show(at.p); const W = z.light.whale; W.off = false; W.p.copy(pet.p); yield 1.2; g.audio.chirp('sigh', 0, pet.len); yield* glance(z, () => pet.p, 2.6);
}
// Everything it has left.
function* gives(z) {
  const g = z.game, pet = g.pet, R = rest(z), rb = g.robot; g.beat = 'dark'; const VG = vigil(z, R); g.control = false; g.music.silence(.04); g.audio.pour(false); rb.levelT = 0; pet.heat = 1; const face = R.out;
  { const s = V(-face.z, 0, face.x), c = R.p.clone().addScaledVector(face, 1.4).add(V(0, 1.5, 0)), eye = R.p.clone().addScaledVector(face, -3.6).addScaledVector(s, 2.9).add(V(0, 1.5, 0)), h = z.col.ray(c.x, c.y, c.z, ...V().subVectors(eye, c).normalize().toArray(), eye.distanceTo(c)); if (h) eye.lerpVectors(c, eye, Math.max(.3, (h.d - .3) / eye.distanceTo(c))); g.player.place(R.p); rb.yaw = Math.atan2(face.x, face.z); g.cam.cut(aimed(eye, c, 58, .02)); }
  z.hush = .04; g.audio.calm = .12; /* after the music is cut off the storm holds its breath too */ yield .5; pet.swell(STAGE.full, 5.5); g.audio.growth(); { const at = roost(R.p, R.out, RAIL, 12, { k: 1.4, up: 1.0, slip: -1 }); pet.set('hover', at); pet.yaw = pet.lastWy = at.yaw; } pet.gazeAt = V(R.p.x, R.p.y + .6, R.p.z); yield 1.4; rb.goDark(); yield 4.6;
  yield* grieve(z, { p: R.p.clone(), out: R.out, rail: RAIL, tap: (i, k) => VG.limp.tap(i, k) }); // it nudges the robot, and sings, and nothing answers (js/companion.js)
  yield* ending(z);
}
function* ending(z) {
  const g = z.game, pet = g.pet, R = rest(z), at = z.pos('flight_start') || R.p.clone().addScaledVector(R.out, 9).setY(R.p.y + 2); g.beat = 'flight'; z.hush = 1; g.audio.calm = 1; g.control = false; g.player.place(R.p); g.cam.focus = null; pet.clipT = null; pet.point = null; const f = z.named.flight_start ? forwardOf(z.named.flight_start) : R.out.clone(); g.cue('flight'); pet.set('hover', { p: at, yaw: Math.atan2(f.x, f.z), k: 1.6, v: 9 }); yield 1.4; g.sky.strike(g.stage.camera.position, 1.4); yield .8;
  g.cam.shot = null; g.stage.cut(); g.takeover = true; yield settled(g.fly({ start: at.clone(), dir: f, robot: R.p.clone(), base: 260, top: 420 }), 300, z); yield* sun(z);
}
// The sun comes down through the hole, and the sky answers.
// The last picture: from low behind the robot, up the whole length of the beam, to the hole in the storm and the whale at its edge.
// A slow tilt from the robot alone (k 0) to all of it at once (k 1). The whale is almost straight overhead, so it takes a very wide lens.
const lastShot = (z, S) => {
  const g = z.game, R = rest(z), s = V(-R.out.z, 0, R.out.x), eye = R.p.clone().addScaledVector(R.out, -1.25).addScaledVector(s, .55).add(V(0, .24, 0)), at = V(); S.k = 0;
  return (cam, dt) => { S.k = Math.min(1, S.k + dt * S.v); const k = smooth(0, 1, S.k), pet = g.pet.p, el = lerp(.36, .83, k), far = V(R.p.x, eye.y, R.p.z).lerp(V(pet.x, eye.y, pet.z), .25 * k).sub(eye).normalize(); S.t = (S.t || 0) + dt; cam.position.copy(eye).addScaledVector(R.out, -.05 * S.t * .3); cam.up.set(0, 1, 0); at.copy(cam.position).addScaledVector(far, Math.cos(el)).setY(cam.position.y + Math.sin(el)); cam.lookAt(at); cam.fov = lerp(62, 92, k); };
};
function* sun(z) {
  const g = z.game, pet = g.pet, R = rest(z), rb = g.robot; g.beat = 'sun'; z.dawn = true; g.audio.rain(0); g.audio.outside(.12); g.player.place(R.p); rb.yaw = Math.atan2(R.out.x, R.out.z); g.cam.focus = g.cam.track = null;
  if (pet.mode !== 'free') pet.set('free'); const head = V(R.p.x, R.p.y + .55, R.p.z); g.takeover = true; g.cue('relight'); const cueT = z.t; yield settled(g.beam(R.p.clone()), 40, z); g.takeover = false; if (g.flight) g.flight.thin = .55; g.cam.cut({ ...autoShot(z, head, { d: 2.7, up: .5, fov: 42 }), push: .05 }); g.stage.cut(); yield .9; yield () => z.t - cueT > 15; /* the music fills with the lamp at 15.4 s */ g.audio.bell(62, .05); rb.relight(1); if (z.vigil) z.vigil.limp.wake(); yield* z.tween(4, (k) => { g.stage.bloom = 1 + .6 * Math.sin(k * Math.PI); }); yield 1.2;
  // one input left: the Call. If the player waits, the robot does it by itself.
  const up = V(R.p.x + R.out.x * 2, R.p.y + 60, R.p.z + R.out.z * 2); g.aim = up; { const D = rb.m.D; /* so the storm, drawn later, does not paint over the light in the glass */ if (D) D.group.traverse((o) => { if (o.isMesh && o.material.name === 'lamp_glow') o.material.depthWrite = true; }); } rb.yaw += .5; const S = { v: 0 }; if (g.flight) g.flight.thin = 0; g.cam.cut(null); g.cam.track = lastShot(z, S); g.stage.cut(); yield 1.6; g.beat = 'last_call'; g.lastCall = true; const t0 = z.t; yield () => !g.lastCall || z.t - t0 > 14; g.lastCall = false;
  g.beat = 'answer'; S.v = 1 / 4.2; rb.hum = 1; rb.mood = 1; g.cue('call') || g.audio.hum(); yield 2.9; if (g.flight && g.flight.answer) g.flight.answer(); const sung = g.cue('answer'), pod = g.cue('song_pod'); if (!pod) for (const [d, p] of [[0, -.6], [.35, .5], [.8, 0]]) { yield d; g.audio.chirp('joy', p, 1.9); } if (!sung) g.audio.hatch();
  // what the robot sees, what the whale sees, and then both of them
  if (sung) {
    const real = pet.p.y > R.p.y + 60; yield 8; if (real) { pet.clipT = 'joy'; /* the camera stands inside the foot of the beam here: its outer sheath would cut across the picture */ const F = g.flight, H = F && F.fx && F.fx.beam && F.fx.beam.halo, m = H && H.layers.mask; if (F) F.thin = .72; if (H) H.layers.mask = 0; const e = R.p.clone().addScaledVector(R.out, -.6).add(V(0, 1.1, 0)), t1 = z.t; g.cam.track = (cam) => { cam.position.copy(e); cam.up.copy(R.out).negate(); cam.lookAt(pet.p); cam.up.set(0, 1, 0); cam.fov = lerp(9, 5, smooth(0, 7, z.t - t1)); }; g.stage.cut(); yield 7.5; if (H) H.layers.mask = m; if (F) F.thin = 0; }
    { const s = V(-R.out.z, 0, R.out.x), e = R.p.clone().addScaledVector(R.out, 3.1).addScaledVector(s, 1.7).add(V(0, 2.5, 0)), l = R.p.clone().add(V(0, .72, 0)); g.cam.track = null; if (g.flight) g.flight.thin = 1; g.cam.cut({ ...aimed(e, l, 33), push: .1 }); g.stage.cut(); yield 1.4; act(z, 'wave', 2.4); yield 5.6; }
    S.k = 1; S.t = 0; if (g.flight) g.flight.thin = 0; g.cam.cut(null); g.cam.track = lastShot(z, S); S.k = 1; g.stage.cut(); yield 11.5;
  } else yield 13; if (!sung) g.audio.end(); act(z, 'wave', 2.4, true); g.beat = 'end'; g.toTitle(); void clamp; // no fade: this picture stays, live, behind the closing title (js/closing.js), and the music plays out to its last note
}
