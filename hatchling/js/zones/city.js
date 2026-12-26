// Zone 2, the drowned city. The two travel together; the whale feeds twice and grows; the beacon wakes a whole avenue.
import * as THREE from 'three';
import { greyCity } from '../greybox.js';
import { STAGE } from '../hatchling.js';
import { V, stageShot, glance, nibble, whaleLight, outdoors, mount, chase, smooth, grow, vista, look, act, compose, aimed, release, bars } from './common.js';
// The trail of lamps after the first one: each group comes on ahead of the robot, and only when it can be seen coming on. One that has been walked right up to unseen comes on anyway
function trail(z, dt) {
  if ((z.trailT = (z.trailT || 0) - dt) > 0) return false; z.trailT = .12; const g = z.game, p = g.player.p, cam = g.stage.camera, e = cam.position, q = V(); cam.updateMatrixWorld();
  for (const k of z.chainGroups('keylamp_01')) { const L = z.chains[k]; if (L.on) continue; let near = 99, seen = 0; for (const c of L) { near = Math.min(near, c.p.distanceTo(p)); q.copy(c.p).project(cam); if (q.z > 0 && /* depth is reversed: behind the camera it is below 0 */ q.z < 1 && Math.abs(q.x) < .92 && Math.abs(q.y) < .92 && !g.cam.shot) { q.subVectors(c.p, e); const l = q.length(); q.divideScalar(l); if (!z.col.ray(e.x, e.y, e.z, q.x, q.y, q.z, l - .6)) seen++; } }
    if (near < 5 || (near < 19 && seen >= Math.ceil(L.length / 2))) z.chain(k, .32 * L.length); return false; } // in their order, one group at a time
  return true;
}

// over the bridge: the robot looks to the great lamp hall, then down to the lamp that opens the way there, and the whale swims ahead to it. The view stays the player's
function* plaza(z) {
  const g = z.game, A = z.light.keylamp_02, H = z.light.biglamp_01; look(z, H.p.clone().add(V(0, 9, 0)), 1.8); if (/follow|orbit/.test(g.pet.mode)) { if (g.pet.mode === 'orbit') g.pet.set('follow'); g.pet.call(A.p); }
  yield 2; look(z, A.p, 3); if (g.robot.speed < .5) act(z, 'beckon', 2);
}
const bones = (z) => { if (z.boneAt) return z.boneAt; const b = new THREE.Box3(); for (const n in z.named) if (/^bones_/.test(n)) b.expandByObject(z.named[n]); return (z.boneAt = b.isEmpty() ? null : b.getCenter(V())); };
const stage = (z) => (z.light.biglamp_01 && z.light.biglamp_01.lit ? STAGE.second : STAGE.first) - .06;

export default {
  id: 'city', glb: 'assets/zone2/city.glb', grey: greyCity, level: .85, growth: STAGE.hatched, camMeshes: false, aware: 0, // nothing here burns before the robot has lit it
  music: ['city_hold_a', 'city_reveal_1', 'city_hold_b', 'city_bones', 'city_reveal_2', 'ride', 'call', 'call_2', 'call_3', 'song_hatchling', 'song_hatchling_2', 'song_hatchling_3'],
  path: ['keylamp_01', 'keylamp_02', 'biglamp_01', 'keylamp_03', 'biglamp_02', 'trigger_exit'],
  required: ['spawn_player', 'keylamp_01', 'keylamp_02', 'keylamp_03', 'biglamp_01', 'biglamp_02', 'gate_01', 'gate_02', 'gate_03', 'gate_04', 'shadowplay_01', 'shadowplay_02', 'cam_reveal', 'trigger_exit'],
  // used only where the glb forgot the property
  gates: { gate_01: { key: 'keylamp_01', time: 4 }, gate_02: { key: 'keylamp_02' }, gate_03: { key: 'biglamp_01' }, gate_04: { key: 'keylamp_03' }, gate_05: { key: 'biglamp_02' } },
  sun: { dir: [-.45, .8, .35], size: 34, color: 0x8fb2e0, power: .55 },
  haze: [.0014, .012, 0, 1],
  eatsFirst: ['keylamp_01', 'keylamp_03'], // their shadow-plays take the view and her with it
  hold: (z, n) => n === 'trigger_exit' && !(z.light.biglamp_02 && z.light.biglamp_02.lit && !z.busy),

  *enter(z) {
    const g = z.game; g.beat = 'arrival'; g.fades.main = 1; g.fades.end = 0; g.pet.put(g.player.p.clone().add(V(-.9, 1.3, -.4)), z.spawnYaw); g.pet.set('follow'); g.cam.pull = .6; g.cue('city_hold_a');
    // the first sight of the city, all of it, and then down to the two of them walking in
    const S = z.shot('cam_arrival'), P = g.player.p, far = z.light.keylamp_01 ? z.light.keylamp_01.p.clone().add(V(0, 5, 0)) : null; if (S) { g.control = false; g.cam.cut({ ...S, push: .22 }); look(z, far || S.pos, 6); act(z, 'awe', 4); } else g.control = true;
    yield* z.tween(2.2, (k) => { g.fades.end = smooth(0, 1, k); }); g.audio.chirp('curious', 0, g.pet.len); if (S) { yield 1.9; release(z, { T: 2.4, yaw: z.spawnYaw }); void P; }
    // where to? A look over the roofs at the great lamp hall, then down to the first lamp on the way to it, while the whale swims ahead a little and looks back
    const A = z.light.keylamp_01, H = z.light.biglamp_01; if (!A || !H) return; yield 2.6; if (!g.control || g.cam.focus || A.lit) return; const over = H.p.clone().add(V(0, 9, 0)), at = V().copy(over); look(z, over, 2.6); if (g.pet.mode === 'follow') { g.pet.point = A.p.clone(); g.pet.forceLook = 3; }
    z.run((function* () { yield 2.1; act(z, 'beckon', 2); look(z, A.p, 2.6); yield* z.tween(1.1, (k) => at.lerpVectors(over, A.p, smooth(0, 1, k))); })()); yield* glance(z, () => at, 4.6, false, g.idle > 4);
  },
  on: {
    'lit:snack': (z, L) => nibble(z, L, stage(z), z.light.biglamp_01 && z.light.biglamp_01.lit ? .0373 : .022), // seven small lamps before the first great light and three after it: all of them together make her .68 m, and then 2.3 m
    'lit:keylamp': function* (z, L) {
      const g = z.game; g.beat = L.id; g.pet.excite = 1; const play = Object.values(z.plays).find((p) => p.key === L.id), B = bones(z);
      if (L.id === 'keylamp_03') yield* z.eaten(L.id); /* the music belongs to the scene, so it waits with it */ if (L.id === 'keylamp_03') g.cue('city_bones', { then: 'city_hold_b' }); void play; void B;
      // the way that has just opened
      const G = Object.values(z.gates).filter((q) => q.key === L.id && q.slide)[0]; if (G) { yield () => G.open; if (L.id === 'keylamp_01') { if (z.chainGroups('keylamp_01').length) z.flags.trail = true; else z.chain('keylamp_01', 8); } /* small lamps show the way on, over the bridge and up to the gardens, each stretch as the robot comes to it (update) */ const p = G.p.clone(); look(z, p, 3); yield .2; if (g.control) yield* glance(z, p, 2.4); }
    },
    'lit:biglamp': function* (z, L) {
      const g = z.game; g.beat = L.id; z.busy = true;
      if (L.id === 'biglamp_01') { // the lanterns in the arches, all round the hall, one bar of them; then the whale drinks
        g.cue('city_reveal_1', { then: 'city_hold_b' }); z.chain(L.id, 6); g.control = false; look(z, L.p, 4); act(z, 'awe', 2.4); yield .45; const S = z.shot('cam_cluster'); if (S) { g.cam.cut({ ...S, push: .35 }); yield 3; }
        const P = g.player.p.clone(), d = V().subVectors(L.p, P).setY(0).normalize(), s = V(-d.z, 0, d.x), at = [[1.9, .5], [-1.9, .5], [2.2, -.2], [-2.2, -.2], [1.6, 1.4], [-1.6, 1.4]].map(([k, f]) => P.clone().addScaledVector(s, k).addScaledVector(d, f).add(V(0, 1.75, 0))), eyes = []; for (const [b, k, h] of [[3.1, -.4, .5], [3.1, .4, .5], [3.1, -1.2, .55], [3.1, 1.2, .55], [2.6, 0, .6], [3.6, -.6, .9], [3.6, .6, .9], [4.2, 0, 1.2], [2.4, -1.8, .8], [2.4, 1.8, .8]]) eyes.push(P.clone().addScaledVector(d, -b).addScaledVector(s, k).add(V(0, h, 0)));
        yield* grow(z, L, STAGE.first, { at, eyes, extra: [[L.p, 2.4, 1]], lead: .5, toward: z.gates.gate_03 ? z.gates.gate_03.p : L.p }); z.busy = false; return; }
      // the beacon: lamps come on one after another, all the way back down the avenue
      g.cue('city_reveal_2', { then: 'city_hold_b' }); g.control = false; yield .8; const S = z.shot('cam_reveal', null, 52); if (S) g.cam.cut({ ...S, push: .12 }); const T = z.chain('biglamp_02', 8.5) || 1; yield Math.min(T, 8.5) + .3;
      { // it grows over the water with the whole lit avenue behind it
        const P = g.player.p.clone(), back = z.light.biglamp_01 ? z.light.biglamp_01.p : P.clone().add(V(0, 0, 50)), d = V().subVectors(back, P).setY(0).normalize(), s = V(-d.z, 0, d.x), at = P.clone().addScaledVector(d, 6.2).addScaledVector(s, 3).add(V(0, 3.6, 0)), eyes = []; for (const m of [1, -1]) for (const [b, k, h] of [[4.4, -1.6, 1], [4.4, -1.6, 1.8], [3.6, -.6, 1.4], [5.2, 0, 2], [3, -2.4, 1.6], [6, -1, 2.6]]) eyes.push(P.clone().addScaledVector(d, -b).addScaledVector(s, k * m).add(V(0, h, 0)));
        g.face(at); yield* grow(z, L, STAGE.second, { at, eyes, lead: .9, toward: z.triggers.trigger_exit.getCenter(V()) }); } z.busy = false; g.beat = 'pier'; g.prefetch('tower');
    },
    trigger_exit: (z) => ride(z),
    // the views the city was built around: the robot looks, once, as it walks in
    trigger_causeway: (z) => vista(z, 'causeway', z.light.keylamp_01.p.clone().add(V(0, 5, 0)), 2.4),
    trigger_overlook: (z) => vista(z, 'overlook', z.light.biglamp_01.p.clone().add(V(0, 2, 0)), 3.2),
    trigger_hall: (z) => vista(z, 'hall', z.light.biglamp_01.p.clone().add(V(0, 1.4, 0)), 3),
    trigger_avenue: (z) => vista(z, 'avenue', z.light.biglamp_02.p.clone(), 3),
    trigger_pier: (z) => vista(z, 'pier', z.light.biglamp_02.p.clone(), 2.6),
  },
  // the bones in the lamplight first, then the picture on the wall
  reelShot,
  prelude: { *keylamp_03(z) {
    // cam_bones looks down on the whole skeleton while the lamps under it come on one stretch after another
    const g = z.game, pet = g.pet, S = z.shot('cam_bones'), B = bones(z), Q = z.named.cam_bones, T = Q && Q.userData.target; if (S) {
      // the whale goes down to them, very small, and stays over the ribs while they light up under it
      g.control = false; if (T) { const f = V(0, 0, -1).applyQuaternion(S.quat).setY(0).normalize(), p = V(T[0], (z.waterY ?? 0) + 1.3, T[2]); pet.set('hover', { p: p.clone().addScaledVector(f, 1.5), yaw: Math.atan2(-f.x, -f.z), k: 1.6, v: 10 }); pet.gazeAt = p.clone().addScaledVector(f, -6).setY(p.y - 5); look(z, p, 6); }
      yield .5; g.cam.cut({ ...S, push: .3 }); yield .9; z.chain('keylamp_03', 3.4); yield 5.4; pet.gazeAt = null; const P = Object.values(z.plays).find((p) => p.key === 'keylamp_03'); if (!(P && P.fx && P.mesh)) release(z, { T: 0 }); else { yield 0; } return; }
    z.chain('keylamp_03', 4); if (B) { yield .6; yield* glance(z, B, 3.4); } } },
  update(z, dt) { const g = z.game; bars(z); if (z.flags.trail && trail(z, dt)) z.flags.trail = false;
    // the first plaza, over the footbridge: the way on is behind a tree and to the right, so the whale points it out once
    if (!z.flags.plaza && z.light.keylamp_01.lit && !z.light.keylamp_02.lit && g.control && !g.cam.focus && !g.cam.shot && z.gates.gate_01 && g.player.p.x > z.gates.gate_01.box.max.x + 15) { z.flags.plaza = true; z.run(plaza(z)); } outdoors(z, dt, { amb: g.realEnv ? 1.2 : 1.1, exposure: 1.25, wind: .45 }); whaleLight(z); void dt; },
  completed(z, id) { const p = z.game.pet; if (id === 'biglamp_01') p.setGrowth(STAGE.first); if (id === 'biglamp_02') p.setGrowth(STAGE.second); },
  beats: [
    { id: 'arrival', at: 'spawn_player' }, { id: 'gatehouse', at: 'keylamp_01', upto: 'keylamp_01' }, { id: 'gardens', at: 'keylamp_02', upto: 'keylamp_02' }, { id: 'lamphall', at: 'biglamp_01', upto: 'biglamp_01', far: 1.7 }, { id: 'feed1', at: 'biglamp_01', go: (z) => z.lit(z.light.biglamp_01) },
    { id: 'avenue', at: 'keylamp_03', upto: 'keylamp_03' }, { id: 'beacon', at: 'biglamp_02', upto: 'biglamp_02', far: 1.8 }, { id: 'reveal', at: 'biglamp_02', go: (z) => z.lit(z.light.biglamp_02) }, { id: 'pier', at: 'trigger_exit', upto: 'trigger_exit', far: 3.4 },
  ],
};

// The picture on the wall, with the two of them in front of it, watching.
function reelShot(z, P, c, n, s) {
  const g = z.game, R = g.player.p.clone(), d = V().subVectors(c, R).setY(0).normalize(), k = V(-d.z, 0, d.x), w = Math.hypot(s.x, s.z) / 2, side = V(-n.z, 0, n.x), art = z.shot('cam_' + P.id), pet = g.pet, eyes = [];
  const seat = R.clone().addScaledVector(k, .75 + pet.len * .45).addScaledVector(d, .2).add(V(0, .9 + pet.len * .12, 0)); pet.wait = false; pet.set('hover', { p: seat, look: c.clone(), k: 2.4 }); pet.gazeAt = c.clone(); look(z, c, 40); g.face(c);
  z.run((function* () { yield () => P.played; yield () => !g.cam.shot; pet.gazeAt = null; if (pet.mode === 'hover') pet.set('follow'); })());
  if (art) eyes.push(art.pos); for (const b of [3.4, 4.4, 2.6, 5.6]) for (const m of [-1.5, 1.5, 0]) for (const h of [1.5, 2.1, 2.9]) eyes.push(R.clone().addScaledVector(d, -b).addScaledVector(k, m).add(V(0, h, 0)));
  // the lamp that shows it must not stand in the picture
  const L = z.light[P.key], avoid = (e) => { if (!L) return 0; const u = V().subVectors(c, e), v = V().subVectors(L.p, e).add(V(0, .35, 0)), D = Math.hypot(u.x, u.z), f = D / Math.max(.2, Math.hypot(v.x, v.z)), y = e.y + v.y * f - (c.y - s.y / 2), a = Math.atan2(u.x, u.z) - Math.atan2(v.x, v.z); return Math.abs(Math.sin(a)) * D < w + .3 ? 2.4 * Math.max(0, Math.min(1, y / (s.y * .5))) : 0; };
  const pts = [[c, .5, 3]]; for (const x of [-1, 1]) for (const y of [-.5, .5]) pts.push([c.clone().addScaledVector(side, w * x).add(V(0, s.y * y, 0)), .1, 1]); pts.push([R.clone().add(V(0, .6, 0)), .55, 2.5], [seat, .3 * pet.len, 1]);
  const S = compose(z, pts, eyes, { min: 34, max: 58, pad: 1.04, avoid }); return S && { ...S, push: .05 };
}

// The robot climbs onto the whale at the end of the pier and they go.
function* ride(z) {
  const g = z.game, pet = g.pet, out = z.triggers.trigger_exit.getCenter(V()), P = g.player.p; g.beat = 'ride'; g.control = false; g.cue('ride'); if (pet.growth < .7) pet.setGrowth(STAGE.second);
  const tower = g.sky.tower.clone(), d = V().subVectors(tower, P).setY(0).normalize(), yaw = Math.atan2(d.x, d.z), side = V(-d.z, 0, d.x), berth = P.clone().addScaledVector(side, 1.85 + pet.len * .1).addScaledVector(d, -.6).setY(P.y + .98 + pet.len * .15); /* belly clear of the rail, one flipper hanging over it to be patted */ void out;
  { /* from the pier: the robot in front, her face beside it, the lit city behind them */ const h = (f, s, u) => P.clone().addScaledVector(d, f).addScaledVector(side, s).add(V(0, u, 0)), S = compose(z, [[P.clone().add(V(0, .55, 0)), .65, 3], [berth.clone().addScaledVector(d, pet.len * .3), .75, 2], [berth, 1.1, 1]], [h(3.6, -1.2, 1.5), h(4, -.4, 1.8), h(3.2, -2, 1.7), h(4.4, .5, 2.1), h(3, -.2, 2), h(-3.6, -1.7, 1.6), h(-4.4, -.6, 1.9)], { min: 34, max: 60, pad: 1.1, push: .12, rails: true }) || stageShot(z, berth.clone().lerp(P, .3).add(V(0, .4, 0)), pet.len * .55, { see: [[P.clone().add(V(0, .6, 0)), 2.5]], push: .1 }); if (S) { g.cam.cut(S); } else g.cam.focus = () => pet.p; } g.aim = pet.p; pet.set('hover', { p: berth, yaw, k: 3, v: 12 }); const t0 = z.t; yield () => pet.p.distanceTo(berth) < .6 || z.t - t0 > 6; yield .3; look(z, () => pet.p, 3); if (act(z, 'pat', 2.8)) yield 2.6; /* a hand on its side, and then up */ yield* mount(z); g.audio.chirp('joy', 0, pet.len); yield .5; g.cam.focus = null;
  // away from the pier, low over the water, toward the storm: she keeps well under the cloud
  const a = pet.p.clone(), X = z.shot('cam_exit'); if (X) { g.cam.cut({ ...X, push: .2 }); z.run((function* () { yield 4.2; g.cam.shot = null; g.cam.track = chase(g, { back: 1.25, side: .8, up: .2, k: 6 }); g.stage.cut(); })()); } else { g.cam.cut(null); g.cam.track = chase(g, { k: 3.6 }); } pet.set('path', { T: 11, ease: (k) => k * k * (1.6 - .6 * k), pts: [a, a.clone().addScaledVector(d, 14).add(V(0, .7, 0)), a.clone().addScaledVector(d, 50).addScaledVector(side, 8).add(V(0, 1.6, 0)), a.clone().addScaledVector(d, 120).add(V(0, 2.2, 0))] });
  yield 8.2; g.audio.end(); yield* z.tween(2.4, (k) => { g.fades.end = 1 - smooth(0, 1, k); }); yield .2; g.goto('tower');
}
