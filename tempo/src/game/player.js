// The player controller: click-to-move, aiming at the cursor, the dodge, the ability state machine, taking hits, Last Light.
// It drives a PlayerRig (see playerRig.js) and never touches meshes itself; pictures go through world.fx.
import * as THREE from 'three';
import { CFG, DEBUG } from '../core/config.js';
import { bus } from '../core/bus.js';
import { ABILITIES, COMBO, SHIFT, rangeOf, TEMPO_BREAK as TB } from './abilities.js';
import { createStandInRig } from './playerRig.js';
import { wrapAngle } from '../render/camera.js';
import { COL } from '../render/fx.js';

const ABILITY_ACTIONS = ['basic', 'rend', 'skyline', 'crescendo', 'counter', 'shift', 'tempoBreak'];
const RAD = Math.PI / 180, clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => x * x * (3 - 2 * x);
const V = () => new THREE.Vector3();

export function createPlayer(world, makeRig = createStandInRig) {
  const P = CFG.player, D = CFG.dodge;
  const rig = makeRig(); world.scene.add(rig.root);
  const { input, cam, time, fx } = world;

  const player = {
    rig, pos: rig.root.position, vy: 0, grounded: true,
    yaw: Math.PI,            // where he wants to face: his course on the run, his aim in an ability. 0 faces +Z
    rigYaw: Math.PI,         // where the figure is drawn facing
    goal: null,              // the spot on the floor he is running to, or null
    cursor: V(),             // the floor under the cursor
    target: null,            // the enemy under the cursor, or null
    gap: Infinity,           // metres to the nearest part of it
    hp: P.hp, maxHp: P.hp,
    state: 'free',           // free | action | dodge | cine | dead
    action: null,            // { id, def, t, hit, ... }
    dodge: { readyAt: 0, t: 0, dir: V(), from: V(), trailed: false, iframeUntil: -1 },
    cds: { rend: 0, skyline: 0, crescendo: 0, counter: 0, shift: 0 },
    follow: 0,               // seconds left in which the shift key is Engage after a Recoil
    struck: null,            // whom that Recoil hit: the Engage after it goes back to him wherever the cursor is, for the flip has moved the picture from under it
    form: 'recoil',          // what the shift key would do now: 'recoil' | 'closeIn'
    potion: { charges: P.potion.charges, cd: 0 },
    combo: { step: 0, timer: 0 },
    hurtUntil: -1, parryActive: false, t: 0, moving: false, speed: 0,
    stats: { hitsDealt: 0, damageDealt: 0, hitsTaken: 0, damageTaken: 0, dodges: 0, counters: 0, abilities: {}, evades: 0, potions: 0, tempoBreaks: 0, deaths: 0 },
    cine: null,
    moment: false,           // true during the slow motion of a counter: nothing hurts him, and what is pressed waits for its end
    riposte: false,          // from there until he can act again: what was pressed still waits
  };
  let idleT = 0;             // seconds he has been running against something
  const boss = () => world.boss;
  const yawToBoss = () => boss().yawFrom(player.pos);
  const fwd = (yaw, out) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
  const tmpA = V(), tmpB = V(), tmpC = V(), goal = V(), step = V();
  const ghost = (life = 0.3, lean = 0.6) => fx.ghost({ source: rig.root, x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.rigYaw, lean, life });

  // ------------------------------------------------------------------ the cursor and what it means
  // Running and dodging use the floor under the cursor, always. A strike goes to the enemy under the cursor; the floor behind its body can
  // be ten metres away and off to one side. Without an enemy there only the abilities that need no target can be used, toward the cursor.
  const readCursor = (dt) => {
    const m = input.mouse, was = player.target; if (!m.moved) { fwd(player.yaw, player.cursor).multiplyScalar(6).add(player.pos).setY(0); player.target = null; }
    else { cam.floorAt(m.x, m.y, player.cursor); player.target = world.targeting.update(dt, m.x, m.y); }
    if (was !== player.target) { if (was) was.targeted = false; } if (player.target) player.target.targeted = player.state !== 'cine' && player.state !== 'dead';
    player.gap = player.target ? player.target.gapTo(player.pos) : Infinity;
    for (const q of input.presses) if (q.target === undefined) q.target = player.target;      // a buffered press means the enemy it was aimed at, wherever the cursor has gone since
  };
  const back = () => (player.follow > 0 && player.struck && player.struck.alive ? player.struck : null);
  /** One key, two abilities: Engage after a Recoil and from outside Recoil's reach, else Recoil. Without the cursor on him the gap to the boss decides what the
   *  slot shows, but the press does nothing (see blocked). A little slack where the two meet: his limbs move, and the slot must not flicker. */
  const formFor = (target) => {
    if (player.follow > 0) return 'closeIn';
    const gap = target && target === player.target ? player.gap : (target || boss()).gapTo(player.pos); return gap <= rangeOf(ABILITIES.recoil) + (player.form === 'recoil' ? CFG.aim.grace : 0) ? 'recoil' : 'closeIn';
  };
  /** Before the fight what otherwise needs an enemy can be tried out anywhere, toward the cursor. Not Recoil and Engage: without an enemy they would be a free dash (Patrick, 2026-12-27). */
  const practice = (id) => !boss().awake && ABILITIES[id].slot !== 'shift';
  /** Whom a press of the shift key means: the enemy the cursor was on when it was pressed, or, in the time after a Recoil, the one that hit. Never one the cursor has come across since. */
  const shiftTarget = (press) => (press && press.target && press.target.alive ? press.target : back());
  /** Why this ability cannot be used on this enemy: 'target' (it needs one), 'range' (too far away) or ''. */
  const blocked = (id, target = player.target) => {
    const def = ABILITIES[id]; if (!def || !def.target || practice(id)) return ''; if (!target || !target.alive) return 'target';
    return (target === player.target ? player.gap : target.gapTo(player.pos)) <= rangeOf(def) + CFG.aim.grace ? '' : 'range';
  };
  const aimYaw = (target) => {
    if (target) return Math.atan2(target.pos.x - player.pos.x, target.pos.z - player.pos.z);
    const dx = player.cursor.x - player.pos.x, dz = player.cursor.z - player.pos.z; return dx * dx + dz * dz < 0.09 ? player.rigYaw : Math.atan2(dx, dz);
  };
  /** Is he turned to `at` (a thing `radius` wide), within an arc of so many degrees? */

  // ------------------------------------------------------------------ collisions
  const pushOut = (cx, cz, r) => {
    const dx = player.pos.x - cx, dz = player.pos.z - cz, d = Math.hypot(dx, dz);
    if (d < r) { if (d < 1e-4) { player.pos.x = cx + r; return; } player.pos.x = cx + (dx / d) * r; player.pos.z = cz + (dz / d) * r; }
  };
  // everything solid on the floor, as circles
  const solids = [];
  const gather = () => {
    solids.length = 0; const b = boss(); if (b && b.alive) solids.push({ x: b.pos.x, z: b.pos.z, r: b.radius + P.radius, key: b, slide: b.travel });
    if (b && b.alive && player.state === 'free') { let i = 0; for (const o of b.feet()) if (Math.hypot(o.x - b.pos.x, o.z - b.pos.z) + o.r > b.radius) solids.push({ x: o.x, z: o.z, r: o.r * 0.8 + P.radius, key: 'limb' + i++, soft: true }); }   // its claw on the floor
    if (!(player.action && player.action.travelling)) for (const p of world.pillars) if (p.sink < 0.5 && !p.held) solids.push({ x: p.x, z: p.z, r: p.r + P.radius, key: p }); return solids;
  };
  const resolve = (dt) => {
    for (const o of gather()) {
      if (o.slide) {      // the boss runs into him: out of its way to the side, never along in front of it
        const s = o.slide, dx = player.pos.x - o.x, dz = player.pos.z - o.z, on = dx * s.x + dz * s.z, off = dx * s.z - dz * s.x, room = o.r * o.r - on * on, by = room > 0 ? Math.sqrt(room) - Math.abs(off) : 0;
        if (by > 0) { const k = Math.min(by, 14 * dt) * (off < 0 ? -1 : 1); player.pos.x += s.z * k; player.pos.z -= s.x * k; } continue;
      }
      if (!o.soft) { pushOut(o.x, o.z, o.r); continue; }
      const x = player.pos.x, z = player.pos.z; pushOut(o.x, o.z, o.r); const l = Math.hypot(player.pos.x - x, player.pos.z - z), most = 14 * dt; if (l > most) { player.pos.x = x + (player.pos.x - x) * most / l; player.pos.z = z + (player.pos.z - z) * most / l; }   // it moves: ease him out, never throw him
    }
    const d = Math.hypot(player.pos.x, player.pos.z); if (d > CFG.arena.edge) { player.pos.x *= CFG.arena.edge / d; player.pos.z *= CFG.arena.edge / d; }
  };

  // ------------------------------------------------------------------ running to a spot
  function setGoal(p) {
    goal.copy(p).setY(0); const d = Math.hypot(goal.x, goal.z), edge = CFG.arena.edge - 0.05; if (d > edge) { goal.x *= edge / d; goal.z *= edge / d; }
    for (const o of gather()) if (Math.hypot(goal.x - o.x, goal.z - o.z) < o.r + 0.05) {       // a spot inside something solid means "up to it", on his side of it
      const dx = player.pos.x - o.x, dz = player.pos.z - o.z, l = Math.hypot(dx, dz) || 1; goal.x = o.x + dx / l * (o.r + 0.06); goal.z = o.z + dz / l * (o.r + 0.06);
    }
    player.goal = goal;
  }
  // The direction to run in: straight at the goal, or along the tangent of the first thing in the way, on the shorter side of it.
  const steer = { key: null, side: 1, until: 0 };
  function course(out) {
    const px = player.pos.x, pz = player.pos.z; let tx = goal.x, tz = goal.z, blocked = false; gather();
    for (let pass = 0; pass < 3; pass++) {
      const lx = tx - px, lz = tz - pz, L = Math.hypot(lx, lz); if (L < 1e-4) break; const ux = lx / L, uz = lz / L; let hit = null, at = Infinity;
      for (const o of solids) {
        const R = o.r + P.clearance, ox = o.x - px, oz = o.z - pz, along = ox * ux + oz * uz, across = Math.abs(ox * uz - oz * ux);
        if (along <= 0.01 || along >= L - 0.02 || across >= R - 0.02) continue; const enter = along - Math.sqrt(R * R - across * across); if (enter < at) { at = enter; hit = o; }
      }
      if (!hit) break; blocked = true;
      const R = hit.r + P.clearance, ox = hit.x - px, oz = hit.z - pz, d = Math.hypot(ox, oz); let side = ox * uz - oz * ux > 0 ? 1 : -1;     // which side of it the straight line passes
      if (steer.key === hit.key && player.t < steer.until) side = steer.side;                                                // decided already: no dithering
      const off = d <= R ? Math.PI / 2 : Math.asin(R / d) + 0.01, reach = d <= R ? 1.5 : Math.max(0.5, Math.sqrt(d * d - R * R));
      const turn = (s) => { const c = Math.cos(off), n = Math.sin(off) * s; tx = px + (ox * c - oz * n) / d * reach; tz = pz + (ox * n + oz * c) / d * reach; };
      turn(side); if (Math.hypot(tx, tz) > CFG.arena.edge) { side = -side; turn(side); }                                      // not over the rim
      steer.key = hit.key; steer.side = side; steer.until = player.t + 0.35;
    }
    out.set(tx - px, 0, tz - pz); if (out.lengthSq() > 1e-8) out.normalize(); return blocked;
  }

  // ------------------------------------------------------------------ slot state for the HUD
  // block: '' | 'target' | 'range', why it cannot be used on what the cursor is on. It is separate from the cooldown, and costs nothing.
  player.slot = (id) => { const s = slotState(id); s.block = blocked(s.form || id, id === 'shift' ? player.target || back() : player.target); return s; };      // form: which of its abilities a key with several would do
  const slotState = (id) => {
    switch (id) {
      case 'basic': return { cd: 0, secs: 0, usable: true };
      case 'shift': { const cd = player.cds.shift; return { cd: cd / SHIFT.cooldown, secs: cd, usable: cd <= 0, form: player.form, window: player.follow / SHIFT.follow }; }
      case 'dodge': { const left = Math.max(0, player.dodge.readyAt - player.t); return { cd: left / D.cooldown, secs: left, usable: left <= 0 }; }
      case 'potion': { const c = player.potion; return { cd: c.cd / P.potion.cooldown, secs: c.cd, charges: c.charges, usable: c.charges > 0 && c.cd <= 0 }; }
      case 'tempoBreak': return { cd: 0, secs: 0, usable: DEBUG.break && boss().alive };
      default: { const cd = player.cds[id] || 0, total = ABILITIES[id].cooldown || 1; return { cd: cd / total, secs: cd, usable: cd <= 0 }; }
    }
  };
  const canUse = (a) => slotState(a).usable;
  const deny = (id, why) => { world.hud.denied(id, why); bus.emit('player:denied', { id, why }); };     // why: 'cooldown' | 'target' | 'range'

  // ------------------------------------------------------------------ taking hits
  // Called by hazards. Returns 'hit' | 'dodged' | 'immune'.
  // unavoidable: neither a dodge nor the moment of mercy after a hit helps, and the damage is exact.
  player.receive = ({ damage, source, name, unavoidable = false }) => {
    if (player.state === 'dead' || player.state === 'cine' || player.moment || (player.watching && !unavoidable)) return 'immune';
    if (!unavoidable && player.t < player.dodge.iframeUntil) return 'dodged';
    const a = player.action;
    if (!unavoidable && player.state === 'action' && a.def.iframes && a.t >= a.def.iframes[0] && a.t <= a.def.iframes[1]) {
      player.stats.evades++; world.floaters.note(player.pos, 'EVADE'); bus.emit('player:evade', { source }); return 'dodged';
    }
    if (!unavoidable && player.t < player.hurtUntil) return 'immune';
    const dealt = DEBUG.god ? 0 : Math.round(damage * (unavoidable ? 1 : 0.95 + Math.random() * 0.1));
    player.hp = Math.max(0, player.hp - dealt); player.hurtUntil = player.t + P.hitInvuln;
    player.stats.hitsTaken++; player.stats.damageTaken += dealt;
    cam.shake(0.55); time.hitStop(0.05); world.hud.hurt(Math.min(1, 0.2 + dealt / player.maxHp * 1.5));      // how red the screen's edge goes: with the size of the hit
    world.floaters.spawn(tmpA.set(player.pos.x, player.pos.y + 2.7, player.pos.z), DEBUG.god ? 'GOD' : `-${dealt}`, 'hurt');
    fx.hurt({ x: player.pos.x, y: player.pos.y, z: player.pos.z });
    bus.emit('player:hit', { damage: dealt, source, name });
    if (player.state === 'free') rig.play('hit', { restart: true });
    if (player.hp <= 0) die();
    return 'hit';
  };

  function die() {
    player.state = 'dead'; player.action = null; player.parryActive = false; player.stats.deaths++; rig.play('dead', { restart: true });
    bus.emit('player:dead', {});
  }

  // The boss calls this when a parry lands.
  player.onCounter = () => {
    player.stats.counters++; player.cds.counter = 0;
    bus.emit('player:counter', {});
    startAction('counterHit', true);          // it begins now; with a cut-in or the slow motion it lands after that
    if (CFG.counter.cutin && world.cutin) return counterCutin();
    counterMoment(fwd(player.rigYaw, V())); world.hud.callout('COUNTER', true);
  };

  // The reward for a counter: the screen is his alone for CFG.counter.length seconds (cutin.js), the fight standing still underneath, and then the
  // picture is back on the boss, already thrown back, with his riposte landing on it.
  function counterCutin() {
    const K = CFG.counter, dir = fwd(player.rigYaw, V()), a = player.action, hit = a.def.hits[0];
    player.goal = null;
    world.cutin.play({ seconds: K.length, onEnd: () => {
      player.riposte = true; input.last(); if (player.action !== a) return;
      a.t = hit.t; a.hit = 1; rig.update(hit.t); boss().update(0, K.back);        // the riposte lands on this very frame, whatever he has pressed
      resolveHit(a, hit, { at: V().copy(player.pos).setY(player.pos.y + 3.4), cls: 'big' });   // its number under the word
      const at = V().copy(player.pos).addScaledVector(dir, 1.5).setY(player.pos.y + 1.7); fx.counter({ px: at.x, py: at.y, pz: at.z, x: player.pos.x, z: player.pos.z, dir });
      cam.shake(0.9 * K.strength); world.hud.flash(0.6); world.hud.callout('STAGGERED', true);
    } });
  }

  // The other reward for a counter (off), in slow motion. Everything about it is in CFG.counter; the camera runs on real time. The order of things: the
  // clash in two flat tones, the burst that hangs in the air with the boss reeling, his riposte, and back to speed.
  function counterMoment(dir) {
    const K = CFG.counter, k = K.strength, at = V().copy(player.pos).addScaledVector(dir, 1.5).setY(player.pos.y + 1.7), clash = { px: at.x, py: at.y, pz: at.z, x: player.pos.x, z: player.pos.z, dir };   // at: where blade and limb meet
    if (!K.moment) { fx.counter(clash); cam.shake(0.7 * k); time.hitStop(0.1); return; }
    const T = K.stop + K.slow, crawl = 0.3, riposte = K.stop + ABILITIES.counterHit.hits[0].t / K.speed;     // crawl: the effects' own speed during the two-tone frames
    const kick = (t) => (t < 0 || t > K.settle ? 0 : (K.burst - K.speed) * (1 - t / K.settle) ** 2);
    fx.counter({ ...clash, moment: true, ink: K.ink, speed: crawl, strength: k });
    // From the side the fight camera is on, as far as that shows them both: never with the boss between the lens and him, nor square behind him.
    // It circles from behind his shoulder towards the side.
    const half = K.arc * RAD / 2, to = Math.atan2(dir.x, dir.z), off = wrapAngle(CFG.camera.yaw + Math.PI - to), side = off < 0 ? -1 : 1, mid = Math.min(2.4 - half, Math.max(1.4 + half, Math.abs(off)));
    const near = cam.dist + (K.dist - cam.dist) * Math.min(1, k), tilt = -side * K.roll * k, eased = (t, len) => 1 - (1 - Math.min(1, t / len)) ** 3;
    const look = (out, t) => out.copy(at).addScaledVector(dir, 0.3 + 0.7 * eased(t, T)).setY(at.y - 0.1 + 0.9 * eased(t, T));
    const pos = (out, t) => {
      const u = t / T, push = eased(t, 0.6), a = to + side * (mid + half - 2 * half * u), p = (K.pitch + 14 * (1 - push)) * RAD, d = near * (1.45 - 0.45 * push) * (1 - 0.1 * u);
      look(out, t); out.x += Math.sin(a) * Math.cos(p) * d; out.z += Math.cos(a) * Math.cos(p) * d; out.y += Math.sin(p) * d; return out;
    };
    player.moment = true; player.goal = null;
    cam.director.play({ letterbox: true, in: K.in, out: K.out, ramp: K.ramp, duration: T, shake: [{ t: 0, amount: 0.5 * k }],
      timeScale: (t) => (t < K.stop ? 0.001 : K.speed), pictures: (t) => (t < K.ink ? crawl : K.speed + kick(t - K.ink) + 0.6 * kick(t - riposte)),
      onEnd: () => { player.moment = false; player.riposte = true; input.last(); fx.counterOver(); },
      keys: [{ t: 0, fov: K.fov + 4, roll: 0, pos, look }, { t: 0.5, ease: 'out', fov: K.fov, roll: tilt, pos, look }, { t: T, ease: 'linear', fov: K.fov - 3, roll: tilt * 0.6, pos, look }] });
  }

  // ------------------------------------------------------------------ dealing hits
  function resolveHit(a, hit, shown = null) {      // shown: { at, cls }, a number of its own kind in a place of its own
    const b = boss(), yaw = player.rigYaw;
    fx.slash({ x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw, tilt: hit.tilt, dir: hit.dir, big: !!hit.big });
    bus.emit('player:slash', { ability: a.id, x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw, tilt: hit.tilt, dir: hit.dir, big: !!hit.big });
    if (hit.ground) { fx.groundBurst({ x: player.pos.x + Math.sin(yaw) * 2, z: player.pos.z + Math.cos(yaw) * 2 }); cam.shake(0.3); }
    // a targeted ability was let off within reach of its target, so it lands; a free one has to be aimed
    if (!b || !b.alive || player.pos.y > b.height || !(a.target === b || b.struckBy(player.pos, yaw, hit.reach, hit.arc))) { bus.emit('player:whiff', { ability: a.id }); return; }
    const crit = Math.random() < CFG.critChance;
    const dealt = b.takeHit(hit.dmg * (0.94 + Math.random() * 0.12) * (crit ? CFG.critMult : 1), { stagger: hit.stagger, big: hit.big });
    if (a.def.expose && !a.exposed) { a.exposed = true; b.expose(a.def.expose); }
    player.stats.hitsDealt++; player.stats.damageDealt += dealt;
    const hp = b.hitPoint(player.pos, tmpA, Math.min(b.height - 1, player.pos.y + 1.3 + Math.random() * 0.8));
    fx.hit({ x: hp.x, y: hp.y, z: hp.z, fromX: player.pos.x, fromZ: player.pos.z, big: !!hit.big, crit });
    if (shown) world.floaters.spawn(shown.at, String(dealt), shown.cls); else world.floaters.spawn(tmpB.set(hp.x, hp.y + 0.6, hp.z), String(dealt), crit ? 'crit' : '');
    time.hitStop(hit.stop * (crit ? 1.3 : 1)); cam.shake(hit.shake * (crit ? 1.3 : 1)); if (hit.big) cam.accent('heavy', { scale: Math.min(2, hit.shake / 0.35) });
    bus.emit('boss:hit', { ability: a.id, damage: dealt, crit, big: !!hit.big, x: hp.x, y: hp.y, z: hp.z, yaw });
  }

  // ------------------------------------------------------------------ abilities
  function startAction(id, free = false, target = player.target) {
    const def = ABILITIES[id];
    player.state = 'action'; player.parryActive = false;
    player.action = { id, def, target: def.target ? target : null, t: 0, hit: 0, from: player.pos.clone(), dir: V(), travelling: def.move && def.move.kind === 'lunge', travelT: 0, hopped: false, lastU: 0, ghostT: 0 };
    player.goal = null;      // an ability ends the run; the button still held starts it again afterwards
    const yb = player.rigYaw = player.yaw = def.slot === 'counter' && boss() ? yawToBoss() : aimYaw(target); fwd(yb, player.action.dir);
    if (player.action.travelling) {     // to the edge of the target's body, over whatever stands between. (Set free in abilities.js it flies to the cursor.)
      const m = def.move, to = target ? target.pos : player.cursor; player.action.left = Math.max(0, Math.min(m.range, Math.hypot(to.x - player.pos.x, to.z - player.pos.z) - (target ? target.radius + P.radius + m.stopAt : 0)));
    }
    rig.play(def.anim, { restart: true, duration: def.duration, hitAt: def.hits.length && !def.hits[0].onArrive ? def.hits[0].t : 0, hold: !!player.action.travelling });
    if (!free) {
      if (def.cooldown) player.cds[def.slot] = def.cooldown;
      if (id === 'recoil') { player.follow = SHIFT.follow; player.struck = target; } else if (id === 'closeIn') { player.follow = 0; player.cds.shift = SHIFT.cooldown; }
      player.stats.abilities[def.slot] = (player.stats.abilities[def.slot] || 0) + 1;
    }
    world.hud.pressed(def.slot);
    bus.emit('player:ability', { id, slot: def.slot });
  }

  function tryAbility(a, target) {
    if (a === 'tempoBreak') { startTempoBreak(); return; }
    if (a === 'basic') {
      const id = COMBO[player.combo.step]; player.combo.step = (player.combo.step + 1) % COMBO.length; player.combo.timer = ABILITIES[id].duration + CFG.comboWindow;
      startAction(id, false, target); return;
    }
    startAction(a, false, target);
  }

  function updateAction(dt) {
    const a = player.action, def = a.def, m = def.move;
    a.ghostT -= dt;
    // lunge: fly first, then the strike plays
    if (a.travelling) {
      const go = Math.min(a.left, m.speed * dt); a.left -= go; player.pos.addScaledVector(a.dir, go); player.vy = 0;
      if (a.ghostT <= 0) { a.ghostT = 0.07; ghost(0.22, 0.9); }
      if (a.left <= 0.01) {
        a.travelling = false; a.t = m.arriveAt; rig.play(def.anim, { duration: def.duration, hold: false });
        if (a.from.distanceTo(player.pos) > 2) fx.dashTrail({ from: a.from, to: player.pos, source: rig.root, color: COL.blade });
        for (const h of def.hits) if (h.onArrive) resolveHit(a, h); a.hit = def.hits.length;
      } else return;
    }
    a.t += dt;
    if (m) {
      if (m.kind === 'toward' || m.kind === 'away') {
        const u = smooth(clamp01((a.t - m.t0) / (m.t1 - m.t0))), du = u - a.lastU; a.lastU = u;
        if (du > 0) {
          if (m.kind === 'toward') player.pos.addScaledVector(a.dir, m.dist * du);
          else {
            player.pos.addScaledVector(a.dir, -m.dist * du);
            if (m.height) { player.pos.y = Math.max(0, a.from.y * (1 - u) + m.height * Math.sin(u * Math.PI)); player.vy = 0; player.grounded = u >= 1 && player.pos.y <= 0.001; a.air = u < 1; if (a.ghostT <= 0) { a.ghostT = 0.085; ghost(0.26, -0.6); } }
          }
        } else if (m.kind === 'away') a.air = false;
      } else if (m.kind === 'hop' && !a.hopped && a.t >= m.t0) { a.hopped = true; player.vy = m.speed; player.grounded = false; }
    }
    while (a.hit < def.hits.length && a.t >= def.hits[a.hit].t) { const h = def.hits[a.hit++]; if (!h.onArrive) resolveHit(a, h); }
    player.parryActive = !!def.parry && a.t >= def.parry[0] && a.t <= def.parry[1];
    if (a.t >= def.duration) endAction();
  }
  const endAction = () => { player.action = null; player.parryActive = false; if (player.state === 'action') player.state = 'free'; };

  // ------------------------------------------------------------------ dodge
  function startDodge() {
    const d = player.dodge;
    d.t = 0; d.readyAt = player.t + D.cooldown; d.cooling = true; d.trailed = false; d.iframeUntil = player.t + D.iframes; d.from.copy(player.pos);
    player.goal = null; fwd(aimYaw(null), d.dir);
    player.action = null; player.parryActive = false; player.state = 'dodge'; player.vy = 0;
    player.rigYaw = player.yaw = Math.atan2(d.dir.x, d.dir.z);
    rig.play('dodge', { restart: true, duration: D.time });
    player.stats.dodges++; world.hud.pressed('dodge');
    if (!fx.real) ghost();
    bus.emit('player:dodge', { x: player.pos.x, z: player.pos.z, dx: d.dir.x, dz: d.dir.z });
  }
  function updateDodge(dt) {
    const d = player.dodge, u0 = d.t / D.time; d.t += dt; const u1 = Math.min(1, d.t / D.time);
    // speed falls off as 1.5(1 - u^2): a burst that eases out. Integrate exactly so the distance is always the same.
    const s = (u) => 1.5 * u - 0.5 * u * u * u;
    player.pos.addScaledVector(d.dir, D.distance * (s(u1) - s(u0))); player.vy = 0;
    // the streak is laid once the figure is in its dash pose and most of the way there: from the start to where the dodge will end
    if (!d.trailed && u1 >= 0.42) { d.trailed = true; fx.dashTrail({ from: d.from, to: tmpA.copy(player.pos).addScaledVector(d.dir, D.distance * (1 - s(u1))), source: rig.root }); }
    if (!fx.real && Math.floor(u1 * 4) > Math.floor(u0 * 4)) ghost();
    if (u1 >= 1) player.state = 'free';
  }

  // ------------------------------------------------------------------ Last Light
  // Gather (close, low camera) -> a backflip up and away -> one cut straight through the boss -> the world freezes while a
  // storm of cuts stacks up on it -> they detonate for the damage -> control comes back on the far side.
  // The camera is four shots on cam.director. Lengths are for a 10 m boss and grow with a taller one (`tall`).
  function shotGather(c, b, tall) {
    const { from, dir, side } = c, mid = V().set(b.pos.x, 5.5 * tall, b.pos.z), at = (o, f, s, y) => o.copy(from).addScaledVector(dir, f).addScaledVector(side, s).setY(y);
    cam.director.play({ letterbox: true, in: 0.2, duration: Infinity, shake: [{ t: TB.charge - 0.12, amount: 0.5 }], keys: [
      { t: 0, fov: 40, pos: (o) => at(o, 4.6, 2.6, 0.55), look: (o) => at(o, 0, 0, 1.2) },                                  // low in front of him, closing in
      { t: TB.charge, fov: 31, ease: 'in', pos: (o) => at(o, 3.0, 1.5, 0.95), look: (o) => at(o, 0, 0, 1.45) },
      { t: TB.charge, cut: true, fov: 58, pos: (o) => at(o, -11.5, -4.2, 0.7), look: (o) => o.lerpVectors(player.pos, mid, 0.42) },  // behind and under the leap, the boss over it
      { t: TB.leap, ease: 'out', fov: 50, pos: (o) => at(o, -13.5, -5.2, 0.7), look: (o) => o.lerpVectors(player.pos, mid, 0.5) },
    ] });
  }
  function shotCut(c, b, tall) {                                                                                            // from the side: the line he draws, then the cuts
    const { dir, side } = c, mid = V().set(b.pos.x, 5.4 * tall, b.pos.z), at = (o, f, s, y) => o.copy(b.pos).addScaledVector(dir, f).addScaledVector(side, s * tall).setY(y), len = TB.cut - TB.leap + 1.1;
    cam.director.play({ letterbox: true, in: 0, duration: Infinity, keys: [
      { t: 0, fov: 46, pos: (o) => at(o, -5, 23, 2.2), look: mid }, { t: TB.cut - TB.leap, ease: 'linear', fov: 46, pos: (o) => at(o, -4, 23, 2.2), look: mid },
      { t: len, fov: 36, pos: (o) => at(o, 6, 20, 3.4), look: mid },
    ] });
  }
  function shotPayoff(c, b, tall) {                                                                                         // he stands with his back to it as it goes up
    const { far, dir, side } = c, at = (o, f, s, y) => o.copy(far).addScaledVector(dir, f).addScaledVector(side, s).setY(y);
    cam.director.play({ letterbox: true, in: 0, out: 1.0, duration: TB.settle - 0.25, drift: 0.02, keys: [
      { t: 0, fov: 47, pos: (o) => at(o, 4.4, 1.3, 0.75), look: (o) => at(o, -3, -0.6, 3.6) },
      { t: TB.settle - 0.25, ease: 'out', fov: 43, pos: (o) => at(o, 5.6, 1.7, 1.0), look: (o) => at(o, -3, -0.6, 3.9 * (0.7 + 0.3 * tall)) },
    ] });
  }
  const endCineFx = (c) => { if (!c) return; for (const h of [c.aura, c.sigil, c.lines]) if (h && h.stop) h.stop(); c.aura = c.sigil = c.lines = null; };
  function startTempoBreak() {
    const b = boss(); player.state = 'cine'; player.action = null; player.parryActive = false; player.stats.tempoBreaks++;
    b.interrupt();
    const yb = yawToBoss(), dir = fwd(yb, V()), side = V().set(-dir.z, 0, dir.x);
    // start from a sensible distance so the shot always works
    const from = player.pos.clone(); from.y = 0;
    const far = b.pos.clone().addScaledVector(dir, b.radius + TB.beyond); far.y = 0;
    player.cine = { t: 0, dir, side, from, far, apex: from.clone().addScaledVector(dir, -4).setY(6.5), stage: 0, struck: false, cuts: 0, ghostT: 0, detonate: Infinity, paid: false, back: false,
      aura: fx.aura({ target: rig.root, color: COL.blade, radius: 1.3, height: 3.2 }), sigil: fx.sigil({ x: from.x, z: from.z, radius: 4.2, color: COL.blade, layers: 2 }), lines: null };
    player.rigYaw = player.yaw = yb; player.vy = 0; player.goal = null; shotGather(player.cine, b, b.height / 10);
    rig.play('tempoBreak', { restart: true });
    time.cine = 0.04; world.hud.pressed('tempoBreak'); fx.dim(0.5, 0.35); fx.cinematic(true);
    if (!fx.real) fx.ring({ x: from.x, z: from.z, from: 0.5, to: 7, life: 0.7, color: new THREE.Color(0.5, 1.8, 3.2) });
    bus.emit('tempoBreak:start', { x: from.x, z: from.z });
  }
  function tempoBreakPayoff() {
    const c = player.cine, b = boss(); if (!c || c.paid) return; c.paid = true; shotPayoff(c, b, b.height / 10); c.detonate = Math.min(c.detonate, c.t); time.cine = 0.04;
    const dealt = b.takeHit(CFG.tempoBreak.damage, { big: true, tempoBreak: true });
    player.stats.damageDealt += dealt; player.stats.hitsDealt++;
    world.floaters.spawn(V().set(b.pos.x, b.height * 0.56, b.pos.z), String(dealt), 'big');
    world.hud.flash(fx.real ? 0.45 : 1); cam.shake(1); time.hitStop(0.22); fx.dim(0, 0.3);
    if (fx.real) { fx.shockwave({ x: b.pos.x, z: b.pos.z, radius: 30, duration: 0.8, strength: 1.8 }); fx.bigImpact({ x: b.pos.x, z: b.pos.z, radius: 3.5 * CFG.boss.scale }); }
    else { fx.pillar({ x: b.pos.x, z: b.pos.z, radius: 5, height: 60, color: new THREE.Color(1.5, 3, 5), life: 0.9 }); fx.ring({ x: b.pos.x, z: b.pos.z, from: 2, to: 30, life: 0.9, color: new THREE.Color(1.2, 2.6, 4.5) }); fx.impact({ x: b.pos.x, y: 5, z: b.pos.z, size: 7, streaks: 14 }); }
    bus.emit('tempoBreak:impact', { damage: dealt, x: b.pos.x, z: b.pos.z });
  }
  function updateTempoBreak(dt) {
    const c = player.cine, b = boss(); c.t += dt; const t = c.t; c.ghostT -= dt;
    const tall = b.height / 10, bossMid = tmpC.set(b.pos.x, 5 * tall, b.pos.z);
    if (t < TB.charge) {                 // gather: close and low, in front of the character
      player.pos.copy(c.from);
      const k = smooth(t / TB.charge);
      cam.shake(dt * 1.2);
      if (c.aura) c.aura.intensity = 0.4 + 1.1 * k;
      if (c.stage < 1 && t > TB.charge - 0.3) { c.stage = 1; c.lines = fx.speedLines({ duration: 1.0, strength: 1, color: 0xbfeaff }); }
      if (!fx.real && Math.random() < dt * 14) fx.ring({ x: c.from.x, z: c.from.z, from: 3.5, to: 0.4, life: 0.3, color: new THREE.Color(0.4, 1.4, 2.6), opacity: 0.6 });
    } else if (t < TB.leap) {            // leap: back and up
      if (c.stage < 2) { c.stage = 2; if (c.aura) c.aura.stop(); if (c.sigil) c.sigil.stop(); c.aura = c.sigil = null; fx.shockwave({ x: c.from.x, z: c.from.z, radius: 7, duration: 0.45, strength: 0.9 }); }
      const k = (t - TB.charge) / (TB.leap - TB.charge), e = 1 - (1 - k) * (1 - k);
      player.pos.lerpVectors(c.from, c.apex, e);
      if (c.ghostT <= 0) { c.ghostT = 0.1; ghost(0.4, -0.5); }
    } else if (t < TB.cut) {             // the cut: straight through the boss to the far side
      const k = (t - TB.leap) / (TB.cut - TB.leap), e = k * k * (3 - 2 * k);
      player.pos.lerpVectors(c.apex, c.far, e);
      if (c.stage < 2.5) { c.stage = 2.5; shotCut(c, b, tall); }
      if (!fx.real) ghost(0.4, 0.9);
      if (!c.struck && k > 0.5) {
        c.struck = true; cam.shake(1); time.cine = 0;
        if (fx.real) { fx.impactFrame({ duration: 0.08 }); fx.dashTrail({ from: c.apex, to: c.far, source: rig.root, color: COL.bladeBig }); fx.hit({ x: b.pos.x, y: 4.5 * CFG.boss.scale, z: b.pos.z, fromX: c.apex.x, fromZ: c.apex.z, big: true, crit: true }); }
        else { fx.line({ a: c.apex.clone(), b: c.far.clone().setY(1), width: 0.9, life: 1.1 }); world.hud.flash(0.9); }
        bus.emit('tempoBreak:cut', { ax: c.apex.x, ay: c.apex.y, az: c.apex.z, bx: c.far.x, bz: c.far.z });
      }
    } else if (!c.paid) {                // hold: the world is frozen, cuts stack up on the boss until they detonate
      player.pos.copy(c.far);
      if (c.stage < 3) {
        c.stage = 3;
        const x = fx.crossSlash({ x: b.pos.x, y: bossMid.y, z: b.pos.z, count: 9, scale: 1.45 * CFG.boss.scale, onDetonate: tempoBreakPayoff });
        c.detonate = TB.cut + (x ? x.detonateAt : TB.hold);
      }
      const k = clamp01((t - TB.cut) / (c.detonate - TB.cut));
      const want = Math.floor(k * 9);
      while (c.cuts < want) {
        c.cuts++; cam.shake(0.25);
        if (!fx.real) { const a = Math.random() * Math.PI * 2, tilt = (Math.random() - 0.5) * 1.6, r = 9; fx.line({ a: V().set(b.pos.x + Math.sin(a) * r, 5 + Math.sin(tilt) * r * 0.6, b.pos.z + Math.cos(a) * r), b: V().set(b.pos.x - Math.sin(a) * r, 5 - Math.sin(tilt) * r * 0.6, b.pos.z - Math.cos(a) * r), width: 0.35, life: 0.35 }); }
        world.floaters.spawn(V().set(b.pos.x + (Math.random() - 0.5) * 4, 3 + Math.random() * 5, b.pos.z + (Math.random() - 0.5) * 4), String(700 + Math.floor(Math.random() * 600)), 'crit');
        bus.emit('tempoBreak:slice', { x: b.pos.x, y: 5, z: b.pos.z });
      }
      if (t >= c.detonate + (fx.real ? 0.25 : 0)) tempoBreakPayoff();   // with the library the effect calls the payoff itself; this is the safety net
    } else if (t < c.detonate + TB.settle) {   // settle: he turns round as the camera cranes back up to the fight
      player.pos.copy(c.far); if (!c.back && t > c.detonate + TB.settle - 0.25) { c.back = true; player.yaw = player.rigYaw = yawToBoss(); }
    } else {
      endCineFx(c); fx.cinematic(false); player.cine = null; player.state = 'free'; time.cine = null;
      bus.emit('tempoBreak:end', {});
    }
  }

  // ------------------------------------------------------------------ frame update
  // dt is the player's (possibly slowed) time.
  player.update = (dt, realDt) => {
    player.t += dt; readCursor(realDt);

    if (player.state === 'cine') { updateTempoBreak(realDt); rig.root.rotation.y = player.rigYaw; rig.update(realDt); input.clear(); return; }

    // timers
    for (const k in player.cds) if (player.cds[k] > 0) player.cds[k] = Math.max(0, player.cds[k] - dt);
    if (player.follow > 0 && !(player.action && player.action.id === 'recoil' && player.action.t < player.action.def.lock)) { player.follow = Math.max(0, player.follow - dt); if (!player.follow) player.cds.shift = SHIFT.cooldown; }      // it runs from the landing
    player.form = formFor(player.target);
    if (player.potion.cd > 0) player.potion.cd = Math.max(0, player.potion.cd - dt);
    if (player.combo.timer > 0) { player.combo.timer -= dt; if (player.combo.timer <= 0) player.combo.step = 0; }

    if (player.state === 'dead') { player.goal = null; rig.update(dt); input.clear(); applyGravity(dt); return; }

    // the move button: a click sets a spot to run to, holding it keeps the spot under the cursor
    if (player.watching) { input.clear(); player.goal = null; }                                          // the shot of a missed counter: nothing pressed counts, nothing waits; what is still held counts again after it
    const hold = player.moment || player.watching, clicked = !hold && input.take('move', CFG.buffer), leading = !hold && input.held('move');   // hold: a counter's slow motion. What is pressed waits for its end
    if (clicked || leading) {
      if (Math.hypot(player.cursor.x - player.pos.x, player.cursor.z - player.pos.z) > (player.moving ? P.dead * 0.5 : P.dead)) setGoal(player.cursor); else player.goal = null;
      if (clicked && player.goal) { bus.emit('player:order', { x: goal.x, z: goal.z }); idleT = 0; }
    }

    // potion: instant, never interrupts anything
    if (!hold && input.take('potion', CFG.buffer)) {
      if (canUse('potion') && player.hp < player.maxHp) {
        const heal = Math.round(player.maxHp * P.potion.heal); player.hp = Math.min(player.maxHp, player.hp + heal); player.potion.charges--; player.potion.cd = P.potion.cooldown; player.stats.potions++;
        world.floaters.spawn(tmpB.set(player.pos.x, player.pos.y + 2.1, player.pos.z), `+${heal}`, 'heal'); world.hud.pressed('potion'); bus.emit('player:potion', { heal });
      } else deny('potion', 'cooldown');
    }

    // dodge: cancels anything. Pressed a moment too early it waits in the buffer for the moment it is ready; earlier than that it is refused
    const wait = player.dodge.readyAt - player.t; if (wait <= 0 && player.dodge.cooling) { player.dodge.cooling = false; bus.emit('player:dodgeReady', {}); }
    if (!hold && input.find('dodge')) { if (wait <= 0) { if (input.take('dodge', CFG.buffer)) startDodge(); } else if (wait > CFG.buffer) { input.drop('dodge'); deny('dodge', 'cooldown'); } }

    // abilities: a buffered press fires as soon as the current lock allows
    const a = player.action;
    const unlocked = player.state === 'free' || (player.state === 'action' && !a.travelling && a.t >= a.def.lock && !a.air);
    let want = hold ? '' : input.peek(ABILITY_ACTIONS, CFG.buffer);
    if (!hold && !want && unlocked && input.held('basic') && player.state !== 'dodge') want = 'basic'; // holding the key keeps swinging
    if (want) {
      const counterCancel = want === 'counter' && player.state === 'action' && !a.travelling && !a.air && a.def.slot !== 'counter';
      if (!canUse(want)) { input.drop(want); deny(want, 'cooldown'); }
      else if (want === 'shift' && !shiftTarget(input.find(want))) { input.drop(want); deny(want, 'target'); }      // at once, not when the current ability lets go: it must not wait for the cursor to find him
      else if (unlocked || counterCancel) {
        const q = input.find(want), target = want === 'shift' ? shiftTarget(q) : player.target || (q && q.target && q.target.alive ? q.target : null), id = want === 'shift' ? formFor(target) : want, why = blocked(id, target); input.drop(want);
        const def = ABILITIES[id], loose = target && def && def.target && practice(id) && target.gapTo(player.pos) > rangeOf(def) + CFG.aim.grace;      // tried out from too far away: a stroke in the air
        if (why) deny(want, why); else tryAbility(id, loose ? null : target);
      }
    }
    if (player.riposte && (unlocked || player.action !== a)) player.riposte = false;
    if (player.state === 'cine') { rig.update(0); return; }

    // state
    let moving = false;
    if (player.state === 'dodge') updateDodge(dt);
    else if (player.state === 'action') {
      updateAction(dt);
      // after the lock, moving breaks out of the rest of the animation
      const act = player.action;
      if (act && !act.travelling && !act.air && act.t >= act.def.lock && player.goal) endAction();
    }
    if (player.state === 'free') {
      if (player.goal) {
        const left = Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z), go = P.runSpeed * dt;
        if (left <= Math.max(P.arrive, go)) { if (left <= go) { player.pos.x = goal.x; player.pos.z = goal.z; } player.goal = null; moving = leading; }
        else {
          course(step); player.pos.addScaledVector(step, go); player.yaw = Math.atan2(step.x, step.z); moving = true;
          const x = player.pos.x, z = player.pos.z; resolve(dt);                     // held up by something there is no way round? then stop running on the spot
          idleT = Math.hypot(player.pos.x - x, player.pos.z - z) > go * 0.8 ? idleT + dt : 0; if (idleT > 0.3) { moving = false; if (!leading) player.goal = null; }
        }
      }
      player.speed = moving ? P.runSpeed : 0;
      player.rigYaw += wrapAngle(player.yaw - player.rigYaw) * (1 - Math.exp(-P.turnRate * dt));
      if (!player.grounded) rig.play('fall');
      else if (rig.name === 'hit' && !rig.done && !moving) { /* let the flinch play */ }
      else if (!moving) rig.play('idle');
      else rig.run(player.speed);
    }
    player.moving = moving;

    const airLocked = player.state === 'dodge' || (player.action && (player.action.travelling || player.action.air));
    if (!airLocked) applyGravity(dt);
    resolve(dt);

    rig.root.rotation.y = player.rigYaw;
    rig.update(dt);
  };

  function applyGravity(dt) {
    if (player.grounded && player.vy <= 0) { player.pos.y = 0; return; }
    player.vy -= P.gravity * dt; player.pos.y += player.vy * dt;
    if (player.pos.y <= 0) { player.pos.y = 0; player.vy = 0; if (!player.grounded) { player.grounded = true; bus.emit('player:land', {}); } }
    else player.grounded = false;
  }

  player.reset = () => {
    player.moment = player.riposte = player.watching = false; if (world.cutin) world.cutin.stop();
    endCineFx(player.cine); fx.cinematic(false); fx.dim(0, 0.05);
    world.targeting.clear(); player.target = null; player.pos.set(0, 0, CFG.fight.start); player.vy = 0; player.grounded = true; player.yaw = player.rigYaw = Math.PI;
    player.hp = player.maxHp; player.state = 'free'; player.action = null; player.cine = null; player.parryActive = false;
    player.dodge.readyAt = 0; player.dodge.cooling = false; player.dodge.iframeUntil = -1; player.goal = null; player.follow = 0; player.struck = null; player.form = 'recoil';
    player.potion.charges = P.potion.charges; player.potion.cd = 0; for (const k in player.cds) player.cds[k] = 0; player.combo.step = player.combo.timer = 0; player.hurtUntil = -1; player.speed = idleT = 0; player.moving = false;
    for (const k in player.stats) player.stats[k] = k === 'abilities' ? {} : 0;
    rig.play('idle', { restart: true }); rig.root.rotation.y = player.rigYaw;
    cam.reset(); cam.snap(player.pos, world);
    input.release();      // what is still held from the last round does not count in this one
  };

  player.reset();
  return player;
}
