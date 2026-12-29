// QUORUM's first form, the Conductor (src/boss, docs/notes/boss-renderer.md), behind the boss-view interface described in bossView.js.
//   const makeView = await loadQuorum(world);  createBoss(world, makeView)
// The rules stay in game/boss.js. This file only decides which of the Conductor's movements goes with which attack, and times each
// one so that it lands when the hazard on the floor fires:
//   seeker     three lances, one into each circle            shockwave  a downbeat in front of its feet for each ring
//   cleave     the claw rakes the floor in front             charge     src/boss/charge.js: coils at a tower, all of it light blue, pours there, takes it up as a maul and brings it down
//   towers     raise: the pillars are its own towers         sweep      both arms out along the two beams, the core charging
//   overload   the core charges in violet, then it scatters and reforms
// The Conductor is drawn at CFG.boss.scale. Inside Q everything stays in its own metres (14.4 m tall); this file is where the two meet:
// what goes into Q is divided by S, what comes out is multiplied by it.
import * as THREE from 'three';
import { CFG } from '../core/config.js';
import { createQuorum } from '../boss/index.js';
import { createShafts } from '../boss/shafts.js';

const VIOLET = { core: [0.62, 0.34, 1], voice: [0.5, 0.16, 1] };
const MOVES = { seeker: 'lance', cleave: 'rake', shockwave: 'downbeat', towers: 'raise' };

export async function loadQuorum(world) {
  const webgpu = !!(world.renderer.backend && world.renderer.backend.isWebGPUBackend);
  const Q = await createQuorum(world.renderer, world.scene, world.camera, { quality: 'low', bpm: CFG.beat.bpm, autoTurn: false, scale: CFG.boss.scale }); Q.towerRadius = CFG.tower.radius;      // game metres, for every tower raised from here on
  Q.prime();
  return () => createView(world, Q, webgpu);
}

function createView(world, Q, webgpu) {
  Q.lights = world.arena.lights || null; const S = Q.scale;
  const form = Q.data.forms.conductor, tmp = new THREE.Vector3(), ab = new THREE.Vector3(), near = new THREE.Vector3(), away = new THREE.Vector3();
  const queue = [];                    // hits still to come: { name, at (seconds into the cast), target, towers, length }
  const pool = [];                     // the capsules handed to the targeting, in the arena's metres
  let aimed = 0;                       // 0 to 1: the cursor is on it, and its edge lights up
  let now = 0, tint = null, frames = 0, flowing = false;
  let reel = false;                    // thrown back, not yet slumped
  let roar = -1;                       // s since the second boss was whole: it opens its jaws
  let burst = null;                    // while the charge breaks the towers: where the pieces fly away from
  const own = (p) => ({ x: p.x / S, z: p.z / S });      // a place of the arena in Q's metres
  // the steps of the charge (docs/notes/charge-hooks.md). While Q.charging is true Q moves itself, and what this file writes to its place and yaw is ignored
  const CHARGE = {
    'charge:turn': (d) => Q.chargeWind({ tower: own(d.tower), seconds: d.window, turn: d.turn }), 'charge:start': (d) => Q.chargeRush({ tower: own(d.tower), to: own(d.to), seconds: d.duration }),
    'charge:arrive': (d) => Q.takeTower({ tower: own(d.tower), seconds: d.duration }), 'charge:wind': (d) => Q.hammerSlam({ target: own(d.impact), seconds: d.duration, still: d.still, recover: d.recover, shatter: false }),
    'charge:slam': (d) => { burst = own(d.impact); }, 'charge:countered': (d) => { burst = own(d.boss); }, 'charge:shatter': () => { burst = null; },
    'charge:return': (d) => Q.chargeReturn({ to: own(d.to), seconds: d.duration, yaw: d.yaw }), 'charge:cancel': () => stop(),
    // the enrage's giant tower: it is Q's own from here on, until Q.reset()
    enrage: (d) => { burst = own(d.boss); }, 'enrage:raise': (d) => Q.doomRaise?.({ seconds: d.seconds }), 'enrage:finish': (d) => Q.doomFinish?.(d), 'enrage:end': () => Q.doomEnd?.(),
  };
  const knock = { t: 9, x: 0, z: 0 };  // thrown back by a counter: seconds since, and which way

  // The Conductor keeps its own beat clock so that its arm can move between beats; the fight's beat keeps the two in step.
  world.bus.on('beat', () => { if (Q._beatT > 30 / Q.bpm) Q.beat(); else Q._beatT = 0; });

  const stop = () => { queue.length = 0; Q.cancelAttack(); Q.setPose(null); Q.setCharge(0); flowing = false; };
  const setTint = (p) => { if (p !== tint) { tint = p; Q.setPalette(p); } };

  // The part of the body a blow from p would meet: returns the distance to its surface, and leaves the surface point in `near`. All in Q's metres.
  // The player always strikes towards the boss's middle, so a limb off to the side counts as further away than it is.
  function nearest(p) {
    let best = Infinity, dist = Infinity; const fx = Q.position.x - p.x, fz = Q.position.z - p.z, fl = Math.hypot(fx, fz) || 1;
    for (const v of Q.getHitVolumes()) {
      if (v.weak && !v.exposed) continue;
      ab.copy(v.b).sub(v.a); const l2 = ab.lengthSq(), k = l2 > 1e-6 ? Math.min(1, Math.max(0, tmp.copy(p).sub(v.a).dot(ab) / l2)) : 0;
      tmp.copy(v.a).addScaledVector(ab, k); away.copy(p).sub(tmp); const d = away.length();
      const flat = Math.hypot(away.x, away.z), front = flat > 0.3 ? -(away.x * fx + away.z * fz) / (flat * fl) : 1, score = d - v.radius + 5 * (1 - front);
      if (score < best) { best = score; dist = d - v.radius; near.copy(tmp).addScaledVector(away, d > 1e-4 ? Math.min(1, (v.radius * 0.9) / d) : 0); }
    }
    return dist;
  }

  const q = new THREE.Vector3();
  const view = {
    root: Q.root, quorum: Q, name: 'Vortex-9' /* the name on the HUD in this phase. Patrick 2026-12-26 (was Quorum) */, height: (form.meta.headTop || 14) * S, bodyRadius: 4.6 * S, ownHalo: true,
    towers: webgpu ? { radius: CFG.tower.radius, height: 11.5 * S, max: Q.towers.conductor.length } : null,   // the pillars are drawn here, so hazards.js draws none
    /** While the game warms up: what is first seen in the middle of the fight (the giant tower's shadow, the patches under the towers) is drawn once, invisibly. */
    warm(on) { if (Q.contact) Q.contact.warm = on; const s = Q.doomShadow; if (s && !Q._doom) { s.k.value = 0; s.mesh.visible = on; } },
    /** The giant tower of the enrage: { radius, height } in metres, and its middle, as it is now, in `out`. Null while there is none. */
    doom(out) { const D = Q.doom; if (!D) return null; const p = Q.getPoint('doom', out); if (!p) return null; if (p !== out) out.copy(p); return D; },
    /** The entrance: he puts himself together out of nothing, whole after `seconds`. Returns { seek(t), finish() } (src/boss/assemble.js), or null where he simply stands. */
    assemble: (o) => Q.assemble(o),
    /** After his death: the pile gets up as the second boss, whole after `seconds`. Returns the morph (its t runs 0 to 1, `done` as it is whole), or null where that cannot be drawn. */
    next(o) { if (!webgpu) return null; stop(); setTint(null); Q.setTowers('loose'); Q.collapse(false); Q.wyrm.jaw = 0; roar = -1; const m = Q.morphTo('wyrm', { style: 'curtain', split: [0.01, 0.12], order: [0.12, 0, -0.88, 0], orderBias: 0.88, seconds: o.seconds, onDone: () => { roar = 0; Q._flash = 1; } }); Q.setTowers('loose'); return m; },
    createShafts: webgpu ? (tex) => createShafts(Q, tex, world.camera).node : null,

    event(name, data) {
      if (name === 'cast') { stop(); now = 0; if (data.def.shape.type === 'beam') Q.setPose('barDraw'); if (data.def.check) Q.setPose('raiseUp'); }
      else if (CHARGE[name]) CHARGE[name](data);
      else if (name === 'hazard') {                 // a hazard was put on the floor: { id, def, hazard, at }
        const h = data.hazard, s = h.shape, move = MOVES[data.id]; if (!move) return;
        const o = { name: move, at: data.at, target: new THREE.Vector3(h.x / S, 0, h.z / S) }, sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
        if (s.type === 'towers') { if (h.nth && !h.late) return; const own = h.late ? [h.plan[h.nth]] : data.def.lastDelay && h.plan.length > 2 ? h.plan.slice(0, -1) : h.plan; o.towers = own.map((q) => ({ x: q.x / S, z: q.z / S })); o.stagger = data.def.interval; }   // one movement for the whole cast, with a beat for each tower; the late third is a movement of its own
        else if (s.type === 'rect') o.target.set(h.x / S + sn * s.length * 0.55, 0, h.z / S + cs * s.length * 0.55);   // where its arms reach, so nearer on the floor when it is smaller
        else if (s.type === 'cone') o.target.set(h.x / S + sn * 9, 0, h.z / S + cs * 9);
        // a ring's own middle is where the hammer has to land: hazards.js has put it in front of the boss
        if (move === 'lance') o.length = Math.max(6, Math.hypot(h.x / S - Q.position.x, h.z / S - Q.position.z) + 7);   // from the elbow, 7 m up, into the floor
        queue.push(o);
      } else if (name === 'fire') {
        if (data.def.shape.type === 'beam') { Q.setPose('barOut'); flowing = true; }
        if (data.def.check) { Q.setPose(null); Q.setCharge(0); Q.scatter({ seconds: 2.0 }); }
      } else if (name === 'cancel') stop();
      else if (name === 'hit') {
        const p = world.player.pos; nearest(q.set(p.x, p.y + 1.6, p.z).divideScalar(S));
        if (data.tempoBreak) Q.hit(Q.coreWorld, 5); if (data.tempoBreak) Q.hit(near, 3); else if (data.big) Q.hit(near, 1.4);
        else { Q.sim.hit(near, 1.3, 7, 0.3, 0.3); Q._flash = Math.max(Q._flash, 0.35); }   // small hits come three a second, right over the hero as the camera sees it: a puff, not a cloud
      } else if (name === 'stun') {
        stop(); reel = world.player.moment; Q.setPose(reel ? 'beatUp' : 'slump'); Q.hit(Q.coreWorld, 3);   // in a counter's slow motion its arms are thrown up, clear of him and the camera; it slumps as the fight comes back to speed
        if (data.why === 'counter') { const p = world.player.pos, l = Math.hypot(p.x - Q.position.x * S, p.z - Q.position.z * S) || 1; knock.t = 0; knock.x = (Q.position.x * S - p.x) / l; knock.z = (Q.position.z * S - p.z) / l; Q.hit(Q.getPoint('claw', tmp), 3); Q.hit(Q.getPoint('hand', tmp), 2.2); }   // the limbs it struck with burst
      }
      else if (name === 'recover') Q.setPose(null);
      else if (name === 'dead') { stop(); Q.collapse(true); }
      else if (name === 'wake') { Q.setPose('raiseUp'); Q.hit(Q.coreWorld, 3); }      // it stirs: the arms come up and scales burst from the core
      else if (name === 'woken') Q.setPose(null);
      else if (name === 'reset') { stop(); burst = null; reel = false; roar = -1; Q.wyrm.jaw = 0; knock.t = 9; const b = world.boss; Q.reset(b ? own(b.pos) : { x: 0, z: 0 }, b ? b.yaw : 0); }
      else if (name === 'sink') { let b = null, bd = 1; for (const t of Q.getTowers()) { const d = Math.hypot(t.x * S - data.x, t.z * S - data.z); if (d < bd) { bd = d; b = t; } } if (b) { if (burst) Q.shatterTower(b.index, { from: burst }); else Q.breakTower(b.index); } }
    },

    update(dt, boss, viewDt = dt) {
      if (++frames === 6 && webgpu) Q.quality = 'high';                          // the first frames, behind the loading cover, draw the far mesh so that both are built
      Q.position.copy(boss.pos).divideScalar(S); knock.t += viewDt; if (reel && !world.player.moment) { reel = false; if (boss.state === 'stunned') Q.setPose('slump'); }
      if (knock.t < 1.4) { const far = CFG.counter.recoil * CFG.counter.strength / S * Math.min(1, knock.t / 0.13) * (1 - Math.max(0, (knock.t - 0.35) / 1.05)) ** 2; Q.position.x += knock.x * far; Q.position.z += knock.z * far; }
      Q.yaw = boss.yaw; aimed += ((boss.targeted ? 1 : 0) - aimed) * (1 - Math.exp(-14 * viewDt)); Q.L.rimInt.value = 1 + 11 * aimed * (1 - Q.counterGlow);   // never while it flashes blue: that light means one thing
      const p = world.player.pos; Q.target.set(p.x, p.y + 1.2, p.z).divideScalar(S);
      const c = boss.cast; if (c) now = c.t;
      if (queue.length && c && !(Q.attack && Q.attack.phase === 'wind')) {
        const o = queue.shift(), wind = Math.max(0.2, o.at - now), more = queue.length > 0;
        Q.play(o.name, { target: o.towers ? undefined : o.target, towers: o.towers, stagger: o.stagger, length: o.length, wind, recover: more ? 0.6 : undefined });
      }
      const warned = world.hazards.live.some((h) => !h.fired); Q.setCalm(boss.counterable ? 0 : warned ? (boss.check ? 0.2 : 0.6) : 0);
      setTint(boss.check ? VIOLET : null);
      const beaming = !!c && c.def.shape.type === 'beam'; if (beaming) Q.setCharge(c.fired ? 0.55 : Math.min(1, c.t / c.telegraphEnd)); else if (boss.check && c) Q.setCharge(Math.min(1, c.t / c.telegraphEnd)); else Q.setCharge(0);
      if (flowing && !beaming) { flowing = false; Q.setPose(null); }
      Q.setIntegrity(0.3 + 0.7 * (boss.hp / boss.maxHp));                        // it thins out as it is worn down, but keeps a shape that can be read and hit
      if (roar >= 0) { roar += viewDt; Q.wyrm.jaw = Math.min(1, roar / 0.18) * Math.max(0, 1 - Math.max(0, roar - 0.9) / 1.3); if (roar > 2.4) roar = -1; }
      Q.update(viewDt);
    },

    hitPoint(from, out, y) { return nearest(q.set(from.x, y, from.z).divideScalar(S)) < Infinity ? out.copy(near).multiplyScalar(S) : null; },
    volumes(out) {
      let i = 0; for (const v of Q.getHitVolumes()) { const c = pool[i] || (pool[i] = { a: new THREE.Vector3(), b: new THREE.Vector3(), radius: 0 }); i++; c.a.copy(v.a).multiplyScalar(S); c.b.copy(v.b).multiplyScalar(S); c.radius = v.radius * S; out.push(c); }
      return out;
    },
    /** The parts of the body lower than `height`, as circles on the floor { x, z, r }: an arm that comes down in reach can be hit. */
    lowLimbs(out, height) {
      height /= S;
      for (const v of Q.getHitVolumes()) {
        if (v.weak && !v.exposed) continue; const low = v.a.y < v.b.y ? v.a : v.b, high = low === v.a ? v.b : v.a; if (low.y - v.radius > height) continue;
        const k = high.y - low.y > 0.01 ? Math.min(1, Math.max(0, (height - low.y) / (high.y - low.y))) : 1;       // walk up it as far as a blade gets
        for (let i = 0; i <= 3; i++) out.push({ x: (low.x + (high.x - low.x) * k * i / 3) * S, z: (low.z + (high.z - low.z) * k * i / 3) * S, r: v.radius * S });
      }
      return out;
    },
  };
  return view;
}
