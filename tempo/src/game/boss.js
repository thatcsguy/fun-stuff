// The boss's rules: it runs the attack loop from patterns.js. Health, the stagger check, stun, counter and death live here,
// the shapes on the floor live in hazards.js, and what it looks like is a "boss view" (render/bossView.js) that only reads this.
import * as THREE from 'three';
import { CFG, DEBUG } from '../core/config.js';
import { bus } from '../core/bus.js';
import { PATTERNS, LOOP } from './patterns.js';
import { CHARGE } from '../boss/charge.js';
import { easeOf } from '../boss/attacks.js';
import { wrapAngle } from '../render/camera.js';
import { COL } from '../render/fx.js';
import { createBossView } from '../render/bossView.js';
import { createChargeShot } from '../render/chargeShot.js';
import { playDoomFilm, doomTimes } from '../render/doomFilm.js';

export function createBoss(world, makeView = createBossView) {
  const B = CFG.boss;
  const view = makeView(world), K = B.scale;   // K: rune circles and auras round its body are sized for the full-size figure

  const boss = {
    view, pos: new THREE.Vector3(), yaw: 0, aim: 0, radius: B.radius,
    height: view.height ?? B.height, bodyRadius: view.bodyRadius ?? B.radius,   // the picture's size: what the camera frames and keeps clear of
    hp: B.hp, maxHp: B.hp, stagger: 0, staggerMax: B.staggerMax,
    check: null,             // the open stagger check: { t, window, need }
    state: 'idle',           // dormant (before the fight) | waking | idle | cast | recover | return (walks back to the middle) | stunned | dead
    travel: null,            // { x, z } the way it is moving, while it moves over the floor
    timer: 2.2, cast: null, loopIndex: 0, casts: {},      // casts: how often each attack was cast in this fight
    forced: '',
    enraged: 0,              // 0: not yet. 1: the slow beams have begun. 2: his last cast, the giant tower. 3: the bar has ended, the fight is lost and nothing can touch him any more. 4: the tower has come down, and nothing more follows
    stats: { casts: 0, countered: 0, stuns: 0, checksBroken: 0, checksFailed: 0 },
    get alive() { return boss.state !== 'dead'; },
    get awake() { return boss.state !== 'dormant'; },     // the fight is on (or over)
    get counterable() { return boss.state === 'cast' && boss.cast.def.counterable && !boss.cast.fired; },
    get castProgress() { const c = boss.cast; return c ? Math.min(1, c.t / c.telegraphEnd) : 0; },
  };
  /** Would a counter from p land: in front of it, and near enough? */
  boss.counterReach = (p) => boss.inFront(p, CFG.counter.cone * Math.PI / 360) && boss.distanceTo(p) <= CFG.counter.range;
  const yawTo = (p) => Math.atan2(p.x - boss.pos.x, p.z - boss.pos.z);

  // A point on the boss's surface facing `from`, for hit sparks and damage numbers.
  boss.hitPoint = (from, out = new THREE.Vector3(), y = 1.5) => { if (view.hitPoint && view.hitPoint(from, out, y)) return out; const a = yawTo(from); return out.set(boss.pos.x + Math.sin(a) * boss.radius * 0.85, y, boss.pos.z + Math.cos(a) * boss.radius * 0.85); };
  // Where the beam leaves the boss when it points along `yaw`.
  boss.beamOrigin = (yaw, out) => { if (view.beamOrigin && view.beamOrigin(yaw, out)) return out; return out.set(boss.pos.x + Math.sin(yaw) * (boss.radius + 0.2), 1.6, boss.pos.z + Math.cos(yaw) * (boss.radius + 0.2)); };
  // ---- a blow from p along `yaw`: does a sector of `reach` metres and `arc` degrees touch the footprint, or a limb that has come down?
  const limbs = [], body = { x: 0, z: 0, r: 0 };
  const touches = (p, yaw, reach, arc, o) => {
    const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d <= o.r) return true; if (d - o.r > reach) return false;
    const off = Math.max(0, Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) - arc * Math.PI / 360), across = d * Math.sin(off);   // the sector's nearest ray to its middle
    return off < Math.PI / 2 && across < o.r && d * Math.cos(off) - Math.sqrt(o.r * o.r - across * across) <= reach;
  };
  boss.struckBy = (p, yaw, reach, arc) => {
    body.x = boss.pos.x; body.z = boss.pos.z; body.r = boss.radius; if (touches(p, yaw, reach, arc, body)) return true;
    limbs.length = 0; if (view.lowLimbs) view.lowLimbs(limbs, 3.2); return limbs.some((o) => touches(p, yaw, reach, arc, o));
  };
  /** What of it stands on the floor besides the footprint, as circles: a resting claw. Nothing while it attacks, so that a swing never shoves the hero about. */
  const standing = [];
  boss.feet = () => { standing.length = 0; if (view.lowLimbs && (boss.state === 'idle' || boss.state === 'recover' || boss.state === 'dormant')) view.lowLimbs(standing, 1.1); return standing; };
  // ---- what targeting.js asks of an enemy
  boss.body = (out) => (view.volumes ? view.volumes(out) : out);
  boss.gapTo = (p) => { let gap = Math.hypot(p.x - boss.pos.x, p.z - boss.pos.z) - boss.radius; limbs.length = 0; if (view.lowLimbs) view.lowLimbs(limbs, 3.2); for (const o of limbs) gap = Math.min(gap, Math.hypot(p.x - o.x, p.z - o.z) - o.r); return Math.max(0, gap); };
  boss.distanceTo = (p) => Math.hypot(p.x - boss.pos.x, p.z - boss.pos.z) - boss.radius; // from the surface
  /** The way from p to the boss. */
  boss.yawFrom = (p) => Math.atan2(boss.pos.x - p.x, boss.pos.z - p.z);
  boss.inFront = (p, half = 1.3) => Math.abs(wrapAngle(yawTo(p) - boss.aim)) <= half;

  const stopCastFx = (c) => { for (const f of c.fxs) f.stop(); c.fxs.length = 0; };
  function endCast(nextState, time) {
    const c = boss.cast;
    if (c) { for (const h of c.hazards) if (!h.done && (!h.fired || h.shape.type === 'beam')) world.hazards.cancel(h); stopCastFx(c); }
    boss.cast = null; boss.check = null; boss.state = nextState; boss.timer = time; boss.travel = null;
    const fall = nextState === 'dead' && c && c.doom ? CFG.enrage.fall : 0; boss.fall = fall;      // killed under the giant tower: the picture stays on it for a while
    release();
    if (c && c.phase) { world.cam.include(null, { over: CH.camera.out }); if (c.tower.held) world.hazards.sink(c.tower); if (nextState !== 'stunned') tell('charge:cancel', { phase: c.phase, boss: xz(boss.pos) }); }      // stopped in the middle of its charge: what it holds falls apart
    if (c && c.doom) { world.cam.include(null, { over: 1, after: fall }); if (c.doom < 3) tell('enrage:cancel', { boss: xz(boss.pos) }); }
    if (c && !c.fired) view.event('cancel', { id: c.id });
  }

  // ---- the charge: it turns to a tower and glows; if nobody counters it runs there, takes the tower up and brings it down on the room.
  // Each step is told to the picture (view.event) and on the bus under the same name: docs/notes/charge-hooks.md.
  const tell = (name, o) => { view.event(name, o); bus.emit(name, o); }, xz = (p) => ({ x: p.x, z: p.z });
  const ease = (u) => u * u * (3 - 2 * u), pour = (u) => easeOf(CHARGE.pour)(u), pourBack = (u) => easeOf(CHARGE.pourBack)(u), canCast = (id) => !PATTERNS[id] || PATTERNS[id].shape.type !== 'charge' || world.hazards.standing().length > 0;
  // pour: how far it has come when it streams across the floor; the picture's own curves (CHARGE in boss/charge.js), so that rules and picture are in one place
  const CH = CFG.counter.charge, MIDDLE = { x: 0, z: 0 }; let slideLeft = 0, home = null, film = null;
  const move = (from, to, k) => { boss.pos.x = from.x + (to.x - from.x) * k; boss.pos.z = from.z + (to.z - from.z) * k; slideLeft = 0.25; };
  const heading = (from, to) => { const x = to.x - from.x, z = to.z - from.z, l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
  const turnTo = (c, u) => { boss.yaw = wrapAngle(c.yawFrom + wrapAngle(c.yawTo - c.yawFrom) * ease(Math.min(1, u))); };
  const phase = (c, name) => { c.phase = name; c.at = c.t; };
  // the shot of a missed counter: while it runs the hero stands still and only the blow can reach him
  const endFilm = (out) => { if (!film) return; film.stop(out); film = null; }, release = () => { endFilm(0.5); world.player.watching = false; };
  function beginCharge(c) {
    const all = world.hazards.standing(), t = c.tower = all[Math.floor(Math.random() * all.length)]; phase(c, 'window'); c.yawFrom = boss.yaw; c.yawTo = boss.aim = yawTo(t);
    tell('charge:turn', { tower: xz(t), boss: xz(boss.pos), yawFrom: c.yawFrom, yawTo: c.yawTo, turn: CFG.counter.turn, window: CFG.counter.window }); bus.emit('boss:counterable', { id: c.id, window: CFG.counter.window });
  }
  // where it will stand, and where the hammer comes down
  const layCharge = (c) => {
    const t = c.tower; c.from = xz(boss.pos); const w = c.way = heading(c.from, t), far = Math.hypot(t.x - c.from.x, t.z - c.from.z) + CH.beyond; c.to = { x: c.from.x + w.x * far, z: c.from.z + w.z * far };
    const out = Math.hypot(c.to.x, c.to.z) || 1, reach = Math.min(CH.reach[1], Math.max(CH.reach[0], out)); c.hit = { x: c.to.x * (1 - reach / out), z: c.to.z * (1 - reach / out) };
  };
  const shotOf = (c) => createChargeShot(world, { to: c.to, impact: c.hit, tower: c.tower, towers: world.hazards.standing().filter((q) => q !== c.tower), times: CH.film });
  function updateCharge(c) {
    const t = c.tower, at = c.t - c.at;
    if (c.phase === 'window') {
      turnTo(c, at / CFG.counter.turn);
      if (at < CFG.counter.window) { if (CH.cinematic && at > CFG.counter.turn) { if (!c.shot) { layCharge(c); c.shot = shotOf(c); } else c.shot.think(); } return; }      // the camera's way is chosen a little at a time
      c.fired = true; phase(c, 'travel'); const shot = CH.cinematic && world.player.state !== 'dead', S = c.S = shot ? CH.film : CH.short; layCharge(c); boss.travel = c.way; slideLeft = 0.25;
      const out = Math.hypot(c.to.x, c.to.z) || 1, top = 15.4;      // how high the hammer comes over its head; drawn back, its head lies 7.3 m behind it
      if (shot) { const set = c.t; world.player.watching = true; film = (c.shot || shotOf(c)).play(() => c.t - set); }
      else world.cam.include([[c.to.x, 0, c.to.z], [c.to.x * (1 + 2 / out), top, c.to.z * (1 + 2 / out)], [c.to.x * (1 + 9 / out), 4, c.to.z * (1 + 9 / out)], [c.hit.x, 0, c.hit.z]], { over: S.travel });
      tell('charge:start', { from: c.from, to: c.to, tower: xz(t), impact: c.hit, yaw: boss.yaw, duration: S.travel });
    } else if (c.phase === 'travel') {
      const u = Math.min(1, at / c.S.travel); move(c.from, c.to, pour(u)); if (u < 1) return;
      phase(c, 'take'); t.held = true; boss.yaw = boss.aim = yawTo(MIDDLE); world.cam.shake(0.5); tell('charge:arrive', { boss: xz(boss.pos), tower: xz(t), duration: c.S.take });
    } else if (c.phase === 'take') {
      if (at < c.S.take) return; phase(c, 'wind');
      tell('charge:taken', { boss: xz(boss.pos), tower: xz(t) }); tell('charge:wind', { boss: xz(boss.pos), tower: xz(t), impact: c.hit, yaw: boss.yaw, duration: c.S.wind, still: c.S.still, recover: c.S.recover });
      c.blow = world.hazards.spawn({ ...c.def.blow, telegraph: c.S.wind }, c.id, c.hit, boss.aim); c.hazards.push(c.blow); view.event('hazard', { id: c.id, def: c.def, hazard: c.blow, at: c.t + c.S.wind });
    } else if (c.phase === 'wind') {
      if (!c.blow.fired) return;
      phase(c, 'recover'); tell('charge:slam', { boss: xz(boss.pos), impact: c.hit, result: c.blow.result }); shatter('slam'); world.cam.include(null, { after: CH.camera.hold, over: CH.camera.out });
    } else if (at >= c.S.recover) { stopCastFx(c); boss.cast = null; endFilm(c.S.back); goHome(c.S.back); }
  }
  // ---- the enrage: the slow beams, then his last cast, in which the giant tower forms. The picture's side of the tower: view.doom, and the events 'enrage:raise' { seconds: the cast },
  // 'enrage:finish' { the times of what follows, see doomTimes in render/doomFilm.js; side } and 'enrage:end' (straight to the wreck). On the bus also 'enrage:seat' (the core is in its place) and 'enrage:blow'
  function beginEnrage() {
    boss.enraged = 1; if (world.hazards.standing().length) { view.event('enrage', { boss: xz(boss.pos) }); shatter('enrage'); }
    world.hud.callout('ENRAGED', true); bus.emit('boss:enrage', {}); startCast('enrageBeams');
  }
  const stepEnrage = () => { if (!boss.enraged) beginEnrage(); else if (boss.enraged < 3) startCast('enrageTower'); };
  const doomView = Array.from({ length: 6 }, () => [0, 0, 0]), doomAt = new THREE.Vector3();
  function lookAtDoom() {      // the camera holds these: his feet, and the tower's ends and sides wherever it is just now
    const D = view.doom ? view.doom(doomAt) : null, h = D ? D.height / 2 : 9, r = D ? D.radius : 3, { x, z } = boss.pos; if (!D) doomAt.set(x, boss.height + 11, z);
    const put = (i, a, b, c) => { const p = doomView[i]; p[0] = a; p[1] = Math.max(0, b); p[2] = c; }, cx = doomAt.x, cy = doomAt.y, cz = doomAt.z;
    put(0, x, 0, z); put(1, x, boss.height, z); put(2, cx, cy + h, cz); put(3, cx - r, cy, cz); put(4, cx + r, cy, cz); put(5, cx, cy - h, cz);
  }
  function updateDoom(c) {
    if (c.doom === 1) { lookAtDoom(); if (c.t >= c.telegraphEnd) lose(c); return; }
    const t = c.t - c.at; if (film) film.hint(); if (!c.seated && t >= c.times.seat) { c.seated = true; world.cam.shake(0.3); const A = world.arena; if (A.pulse) A.pulse(1.6); if (A.strike) A.strike(0.5, 0.3); if (!c.skipped) bus.emit('enrage:seat', {}); }
    if (c.doom === 2 && c.blow.fired) { c.doom = 3; boss.enraged = 4; world.floaters.clear();      // no number over that picture
      tell('enrage:blow', { boss: xz(boss.pos), result: c.blow.result, skipped: !!c.skipped }); }
    if (c.doom === 3) { if (t < c.times.blow + 1.2) world.cam.shake((c.times.blow + 1.2 - t) * 0.05); if (c.skipped || t >= c.times.end) endFilm(CFG.enrage.film.out); }
  }
  // The bar has ended and he still stands: from here on it only plays. The hero stands where he is and looks at it, and only the blow can reach him.
  function lose(c) {
    const T = c.times = doomTimes(), player = world.player, clock = () => c.t - c.at; c.doom = 2; c.at = c.t; c.fired = true; boss.enraged = 3; c.end = c.t + T.end + 0.1; stopCastFx(c); world.hazards.cancelPending(); world.cam.include(null, { after: 0.3, over: 0.6 });
    player.watching = true; player.goal = null; player.yaw = boss.yawFrom(player.pos);
    film = playDoomFilm(world, { clock, times: T, skip: () => { if (boss.cast !== c || c.doom !== 2) return; c.skipped = true; c.t = c.at + T.blow; c.blow.t = c.blow.telegraph; tell('enrage:end', {}); } });
    tell('enrage:finish', { ...T, boss: xz(boss.pos), side: film.side, clock: () => (boss.cast === c ? clock() : null) }); c.blow = world.hazards.spawn({ ...c.def.blow, telegraph: T.blow }, c.id, boss.pos, boss.aim); c.hazards.push(c.blow);
  }
  const shatter = (why) => tell('charge:shatter', { why, towers: world.hazards.shatter() });
  const away = () => Math.hypot(boss.pos.x, boss.pos.z) > 0.01;
  // Every other attack starts from the middle, so from wherever it was stopped it walks back first.
  function goHome(len = CH.short.back) { boss.state = 'return'; home = { t: 0, len, from: xz(boss.pos) }; boss.travel = heading(home.from, MIDDLE); slideLeft = 0.25; boss.aim = yawTo(MIDDLE); tell('charge:return', { from: home.from, to: { ...MIDDLE }, yaw: boss.aim, duration: len }); }

  function startCast(id) {
    const def = PATTERNS[id]; if (!def) { console.warn(`boss: no pattern "${id}"`); return; }
    if (!canCast(id)) return;
    const nth = boss.casts[id] = (boss.casts[id] || 0) + 1, repeat = def.repeats ? def.repeats[Math.min(nth, def.repeats.length) - 1] : def.repeat || 1, interval = def.interval || 0, late = def.lastDelay && repeat > 2 ? def.lastDelay - interval : 0, last = (repeat - 1) * interval + late, charge = def.shape.type === 'charge', doom = def.shape.type === 'doom', fx = world.fx;
    boss.aim = yawTo(world.player.pos);
    const c = boss.cast = { id, def, t: 0, spawned: 0, repeat: charge || doom ? 0 : repeat, startOf: (n) => n * interval + (n === repeat - 1 ? late : 0), hazards: [], fxs: [], aura: null, fired: false,
      telegraphEnd: last + def.telegraph, end: charge ? Infinity : last + def.telegraph + (def.shape.type === 'beam' ? def.shape.duration + (def.rest || 0) : doom ? Infinity : 0.25) };      // the giant tower: lose() says when
    if (def.shape.type === 'towers') c.plan = world.hazards.towerSpots(def, repeat);   // where all of them will land, settled at the start
    boss.state = 'cast'; boss.stats.casts++;
    // A rune circle for the length of the telegraph: upright behind the boss, or flat under it when the boss turns as it
    // fires (the beam) or the attack goes out in every direction.
    const s = def.shape, round = s.type === 'beam' || s.type === 'ring' || s.burst || doom, color = def.counterable ? COL.counter : def.check ? COL.check : COL.ember;
    const sig = !round && view.ownHalo ? null : round ? fx.sigil({ x: boss.pos.x + Math.sin(boss.aim) * (s.ahead || 0), z: boss.pos.z + Math.cos(boss.aim) * (s.ahead || 0), radius: (def.check || doom ? 11 : 7.5) * K, color, duration: c.telegraphEnd + 0.3, layers: 2 })
      : fx.sigil({ x: boss.pos.x - Math.sin(boss.aim) * 2.7 * K, y: 7.6 * K, z: boss.pos.z - Math.cos(boss.aim) * 2.7 * K, yaw: boss.aim, radius: 6.2 * K, color, duration: c.telegraphEnd + 0.3, layers: 2 });
    if (sig) c.fxs.push(sig);
    if (def.check) {
      boss.check = { t: 0, window: c.telegraphEnd, need: def.check.need }; boss.stagger = 0;
      c.aura = fx.aura({ target: new THREE.Vector3(boss.pos.x, 0, boss.pos.z), color: COL.check, radius: 4.4 * K, height: 11 * K });
      if (c.aura) { c.aura.intensity = 0.3; c.fxs.push(c.aura); }
      world.hud.callout('STAGGER CHECK'); bus.emit('boss:checkOpen', { id, need: def.check.need, window: c.telegraphEnd });
    }
    view.event('cast', { id, def, telegraph: def.telegraph, telegraphEnd: c.telegraphEnd, end: c.end, target: world.player.pos });
    bus.emit('boss:cast', { id, name: def.name, counterable: !!def.counterable, check: !!def.check, telegraph: c.telegraphEnd });
    if (charge) beginCharge(c);
    if (doom) { c.doom = 1; if (boss.enraged) boss.enraged = 2; tell('enrage:raise', { boss: xz(boss.pos), yaw: boss.yaw, seconds: CFG.enrage.cast }); lookAtDoom(); world.cam.include(doomView, { over: CFG.enrage.camera.open, view: CFG.enrage.camera }); }
  }

  // The fight starts. why: 'near' (he crossed the ring) | 'hit' | 'test' (at once, without the waking)
  boss.engage = (why) => {
    if (boss.awake) return; const now = why === 'test'; boss.state = now ? 'idle' : 'waking'; boss.timer = now ? 2.2 : CFG.fight.wake; boss.loopIndex = 0; boss.casts = {}; boss.stagger = 0;
    if (!now) { view.event('wake', { seconds: CFG.fight.wake }); world.cam.shake(0.35); } bus.emit('fight:engage', { why });
  };
  boss.forcePattern = (id) => { if (boss.state === 'dead') return false; boss.engage('test'); endCast('idle', 0); boss.forced = id; boss.enraged = 0; return true; };      // id: a name in PATTERNS, or 'enrage'
  // Stop whatever the boss is doing and clear the floor (Last Light does this: the cinematic owns the screen).
  boss.interrupt = (rest = 1.2) => { if (boss.state === 'dead') return; boss.engage('hit'); if (boss.state === 'cast') endCast('recover', rest); world.hazards.cancelAll(); };

  // Damage from the player. Returns what was actually dealt.
  boss.takeHit = (dmg, o = {}) => {
    if (boss.state === 'dead' || boss.enraged > 2) return 0; boss.engage('hit');
    const dealt = Math.round(dmg * (boss.state === 'stunned' ? B.stunDamageMult : 1) * (boss.exposed ? 1 + boss.exposed.more : 1));
    boss.hp = Math.max(0, boss.hp - dealt); view.event('hit', { damage: dealt, big: !!o.big, tempoBreak: !!o.tempoBreak });
    if (o.stagger) boss.addStagger(o.stagger);
    if (boss.hp <= 0) { endCast('dead', 0); view.event('dead', {}); world.hazards.cancelPending(); bus.emit('boss:dead', { finisher: !!o.tempoBreak, hold: boss.fall }); }
    return dealt;
  };
  /** For `time` seconds he takes `more` (0.2 = 20%) more damage from everything. Again while it runs: from the start. */
  boss.expose = ({ more, time }) => { if (boss.state !== 'dead') boss.exposed = { more, time, left: time }; };
  // Stagger only counts while a pattern's stagger check is open. Fill the bar in time and the boss breaks.
  boss.addStagger = (v) => {
    const k = boss.check; if (!k || boss.state !== 'cast') return;
    boss.stagger = Math.min(boss.staggerMax, boss.stagger + v * boss.staggerMax / k.need);
    if (boss.stagger >= boss.staggerMax) {
      boss.stats.checksBroken++; world.hud.callout('STAGGERED'); world.time.slowmo(0.3, 0.25, 0.3);
      bus.emit('boss:checkBroken', {}); boss.stun(B.stunTime, 'stagger');
    }
  };
  boss.stun = (seconds, why) => {
    if (boss.state === 'dead' || !boss.awake) return;
    endCast('stunned', seconds); boss.stunTotal = seconds; boss.stats.stuns++; view.event('stun', { seconds, why });
    world.cam.shake(0.6); if (why === 'stagger') world.cam.accent('stagger'); world.fx.bossStun({ x: boss.pos.x, z: boss.pos.z, why });
    bus.emit('boss:stunned', { seconds, why });
  };
  // The player countered the charge before it began.
  boss.countered = () => {
    boss.stats.countered++;
    bus.emit('boss:countered', { id: boss.cast ? boss.cast.id : '' });
    if (boss.cast && boss.cast.tower) tell('charge:countered', { boss: xz(boss.pos), tower: xz(boss.cast.tower) });
    boss.stun(B.counterStun, 'counter'); shatter('counter');
  };

  boss.reset = () => {
    endCast('dormant', 0); boss.exposed = null; boss.pos.set(0, 0, 0); home = null; for (const k in boss.stats) boss.stats[k] = 0; boss.hp = boss.maxHp; boss.stagger = 0; boss.loopIndex = 0; boss.casts = {}; boss.forced = ''; boss.enraged = 0; boss.yaw = yawTo(world.player.pos); boss.aim = boss.yaw; view.event('reset');
  };

  boss.update = (dt, viewDt = dt) => {
    const player = world.player; let turn = 0; if (boss.exposed && (boss.exposed.left -= dt) <= 0) boss.exposed = null; if (boss.travel && (slideLeft -= dt) <= 0) boss.travel = null;      // it goes on easing him aside for a moment after it has stopped

    if (boss.state === 'dormant') { if (player.state !== 'dead' && Math.hypot(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z) <= CFG.fight.engage) boss.engage('near'); }
    else if (boss.state === 'waking') { turn = B.turnRate * 2; boss.aim = yawTo(player.pos); boss.timer -= dt; if (boss.timer <= 0) { boss.state = 'idle'; boss.timer = 0; view.event('woken', {}); } }
    else if (boss.state === 'idle' && away()) goHome();
    else if (boss.state === 'idle') {
      turn = B.turnRate; boss.aim = yawTo(player.pos);
      boss.stagger = Math.max(0, boss.stagger - 250 * dt);
      boss.timer -= dt;
      if (boss.forced) { const id = boss.forced; boss.forced = ''; if (id === 'enrage') beginEnrage(); else startCast(id); }
      else if (boss.timer <= 0 && !DEBUG.bossIdle && player.state !== 'dead') {
        if (boss.enraged || DEBUG.pattern === 'enrage' || (!PATTERNS[DEBUG.pattern] && boss.loopIndex >= LOOP.length * CFG.enrage.after)) stepEnrage(); else {
        let id = DEBUG.pattern; if (!PATTERNS[id]) do id = LOOP[boss.loopIndex++ % LOOP.length]; while (!canCast(id));
        startCast(canCast(id) ? id : 'towers'); }
      }
    } else if (boss.state === 'cast') {
      const c = boss.cast, def = c.def; c.t += dt;
      while (c.spawned < c.repeat && c.t >= c.startOf(c.spawned)) { const at = c.startOf(c.spawned), h = world.hazards.spawn(def, c.id, boss.pos, boss.aim, c.plan, c.spawned); h.late = c.spawned > 0 && at > c.startOf(c.spawned - 1) + def.interval + 0.01; c.hazards.push(h); view.event('hazard', { id: c.id, def, hazard: h, at: at + def.telegraph }); c.spawned++; }
      if (!c.phase && !c.doom && !c.fired && c.t >= c.telegraphEnd) { c.fired = true; view.event('fire', { id: c.id, def }); }
      const u = Math.min(1, c.t / def.telegraph);
      if (boss.check) {
        boss.check.t = c.t; if (c.aura) c.aura.intensity = 0.3 + 0.9 * u;
        if (c.fired) { boss.check = null; boss.stats.checksFailed++; bus.emit('boss:checkFailed', {}); }   // too slow: the blast goes off
      }
      turn = def.shape.type === 'beam' || c.phase || c.doom > 1 ? 0 : c.doom ? 0.8 : 5; if (c.doom === 1) boss.aim = yawTo(player.pos);
      const beamH = c.hazards.find((h) => h.shape.type === 'beam'); if (beamH && beamH.fired && !beamH.done) boss.yaw = boss.aim = beamH.angle - Math.PI / 2; else if (beamH) boss.aim = beamH.yaw - Math.PI / 2, turn = 5;      // the beams leave him to the left and right
      // counter check: pressed since the glow began, in front, close enough
      if (boss.counterable && player.parryActive && player.action.t <= c.t && boss.counterReach(player.pos)) { player.onCounter(); boss.countered(); }
      else if (c.phase) updateCharge(c);
      else if (c.t >= c.end) { stopCastFx(c); if (c.doom) release(); boss.cast = null; boss.check = null; boss.state = 'recover'; boss.timer = def.recover; if (c.id === 'enrageBeams' && boss.enraged && player.state !== 'dead') stepEnrage(); }      // the tower follows straight on the beams
      else if (c.doom) updateDoom(c);
    } else if (boss.state === 'return') {
      home.t += dt; const u = Math.min(1, home.t / home.len); move(home.from, MIDDLE, pourBack(u)); turn = 6;
      if (u >= 1) { boss.pos.set(0, 0, 0); boss.yaw = boss.aim; release(); boss.state = 'idle'; boss.timer = B.gap; tell('charge:home', { boss: { ...MIDDLE } }); }
    } else if (boss.state === 'recover') {
      turn = B.turnRate * 0.5; boss.aim = yawTo(player.pos); boss.timer -= dt; boss.stagger = Math.max(0, boss.stagger - 250 * dt);
      if (boss.timer <= 0) { boss.state = 'idle'; boss.timer = B.gap; }
    } else if (boss.state === 'stunned') {
      boss.timer -= dt; boss.stagger = boss.staggerMax * Math.max(0, boss.timer / (boss.stunTotal || 1));
      if (boss.timer <= 0) { boss.stagger = 0; boss.state = 'idle'; boss.timer = B.gap; view.event('recover', {}); bus.emit('boss:recovered', {}); }
    }

    if (turn) { const d = wrapAngle(boss.aim - boss.yaw), step = turn * dt; boss.yaw = wrapAngle(boss.yaw + Math.max(-step, Math.min(step, d))); }

    view.update(dt, boss, viewDt);
  };

  return boss;
}
