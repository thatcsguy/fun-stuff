// The whale's mind. The body (js/hatchling.js) can fly to a point and look at things; this decides where, and why.
// Every behaviour is a small generator that runs a tick at a time and can be dropped at any moment: by a fright, by the Call, or by
// a zone script that needs the whale. What triggers what is listed in art/characters/whale/BEHAVIOUR.md.
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth, angDelta } from './glsl.js';
import { SONG } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rail = (t) => t.g === 1, rnd = (a, b) => a + Math.random() * (b - a), _a = V(), _b = V(), _c = V();
const TAU = Math.PI * 2;

// round openings in the drowned city: x y z, the way in (x z), radius. Found once by art/characters/whale/holes.js, which ray-tests the real walls
const ROUND = [[-69.85,3.6,131.49,-1,0,1.48],[-53.97,3.6,132.28,0.99,0.11,1.51],[-69.85,3.65,136.5,-1,0,1.49],[-69.85,3.61,141.5,-1,0,1.48],[-54.31,3.6,141.14,1,-0.1,1.49],[-54.33,3.6,146.39,0.99,-0.11,1.51],[-73.05,2.7,151.98,-0.13,-0.99,1.54],[-67.29,2.69,151.63,0.07,-1,1.54],[-62,2.46,148.82,0,1,1.13],[-69.53,3.58,146.42,-0.98,0.19,1.48],[-62.01,2.45,151.75,0.03,-1,1.13],[-39.64,8.55,126.76,-0.78,-0.62,0.7],[-35.2,8.55,119.32,-0.87,-0.5,0.7],[-37.16,8.55,123.16,-0.93,-0.37,1.34],[-9.38,8.05,137.22,0.95,-0.31,0.7],[-17.33,6.78,111.17,0.14,-0.99,1.87],[-8.14,8.05,141.05,0.95,-0.31,1.36],[-16.85,3,-42.49,-1,0,1],[-16.82,7.54,-42.45,-0.99,0.12,0.73],[-16.85,7.62,-26.19,-1,0,0.7],[-16.94,7.62,-20.99,-1,-0.06,1.35],[-16.85,7.63,-15.79,-1,0,0.7],[-16.85,7.63,-4.5,-1,0,1.34],[0,2.58,3.23,0,1,1.72],[0.01,2.5,53.14,0,1,1.54],[0,2.5,56.5,0,1,1.56],[-12.81,7.29,100.26,-0.98,-0.21,0.7],[17.26,7.45,-42.61,0.95,0.3,0.72],[21.35,11.28,103.67,1,0,0.7],[21.35,7.34,108,1,0,1.36],[21.2,11.29,108.02,1,-0.1,1.36],[21.35,11.28,112.33,1,0,0.7]];

// the windows of the tower's climb: one every 40 degrees, the middle of each 2.8 m above the ramp (art/zone3: shell.py WINS, layout.py spz)
const WINDOWS = Array.from({ length: 26 }, (_, i) => { const a = i * 40; return { w: { 18: 3.2, 11: 3.1 }[i] || 2.3, x: 8.5 * Math.cos(a * Math.PI / 180), y: 6 + 18 * Math.min(1, (a + 60) / 1100) + 2.8, z: -8.5 * Math.sin(a * Math.PI / 180) }; }).filter((_, i) => i !== 21 && i !== 4 && i !== 13); // 21 is coloured glass, 4 and 13 are niches in the wall. 18 is the breach, 11 the round eye: w is the width of the opening

import { towerR } from './tower-solid.js';
/** The tower's lamps are indoors and she is not: the way their light gets out to her, door, window or stair, for each. [where the lamp is, the points it goes by]. Found by ray through the drawn walls: art/characters/whale/out/op*.cjs */
const WAYS = [[[1.9, 9, -7.5], [1.9, 9.6, -8.9]], [[-1.9, 12, 7.5], [-4.8, 12.8, 7.1]], [[1.9, 14.9, -7.5], [1.9, 15.8, -8.9]], [[-1.9, 17.9, 7.5], [-4.8, 19.5, 7.1]], [[1.9, 20.8, -7.5], [1.9, 21.5, -8.9]], [[-1.9, 23.7, 7.5], [.7, 24.5, 7], [1, 24.5, 9]], [[-5.2, 33.8, 7.7], [-5.7, 35.1, 8.2], [-6.7, 35.1, 10.7]], [[-7.2, 35.8, 2.6], [-8.7, 38.1, 2.6]], [[2.5, 60.2, -4.2], [1, 59.9, -1.7], [2, 58, -4.5], [2.3, 58, -8.6]], [[3.2, 36, 4.7], [3.4, 37.7, 4.9], [6.4, 38.9, 6.6]]].map((w) => w.map((p) => V(...p)));
const EATS = /^(snack|keylamp|feeder)$/; // the great lights it grows on are scenes of their own (js/zones/common.js), with their own stream (js/pour.js)

export class Companion {
  constructor(pet, game) { this.pet = pet; this.g = game; this.w = { T: V(), face: null, yaw: null, stiff: 5, maxV: 6, clip: null, exact: false, wet: false, roll: 0 }; this.z = null; this.act = null; this.t = 0; this.dt = 0; this.log = []; this.enter(null); }
  enter(z) { this.drop(); for (const m of this.queue || []) this.gone(m, 'left'); this.queue = []; this.z = z; this.cool = {}; this.lit = new Set(); this.litT = 0; this.next = 4; this.t = 0; this.side = 1; this.sideC = 1; this.sideT = 0; this.hd = null; this.fl = 0; this.count = {}; this.hole = null; this.arc = null; this.sips = null; this.seenIdle = 0; if (z) for (const k in z.light) if (z.light[k].lit) this.lit.add(k); if (this.pet.fx) this.pet.fx.clear(); }
  drop() { const a = this.act; this.act = null; if (a) try { a.gen.return(); } catch (e) { /* it was in the middle of a step */ } this.calm(); }
  calm() { const w = this.w; w.face = w.yaw = w.clip = w.gaze = null; w.exact = w.wet = w.wild = w.touch = false; w.roll = w.nod = 0; if (this.pet.fx) { this.pet.fx.mote.on = false; this.pet.fx.mote.s = 1; } }
  start(name, gen, pri = 0, cool = 0) { if (this.act) { if (this.act.pri > pri) return false; this.drop(); } this.calm(); this.act = { name, gen, pri, t: 0 }; this.cool[name] = this.t + cool; this.count[name] = (this.count[name] || 0) + 1; this.log.push([+this.t.toFixed(1), name]); if (this.log.length > 300) this.log.shift(); return true; }
  ready(n) { return this.t > (this.cool[n] || 0); }
  get doing() { return this.act ? this.act.name : ''; }

  // ---- what is in the way ----------------------------------------------------
  /** free distance from a toward b, up to its length: the walkable shell, and the scenery itself */
  reach(a, b, pad = 0) {
    _c.subVectors(b, a); const L = _c.length(); if (L < .02) return L; _c.multiplyScalar(1 / L); const z = this.z, h = z.col.ray(a.x, a.y, a.z, _c.x, _c.y, _c.z, L + pad, rail); let d = h ? h.d : L + pad;
    if (z.vox) { const s = z.vox.s * .5; for (let t = s * 2; t < d; t += s) if (z.vox.get(a.x + _c.x * t, a.y + _c.y * t, a.z + _c.z * t)) { d = t; break; } } else if (z.camCol) { const q = z.camCol.ray(a.x, a.y, a.z, _c.x, _c.y, _c.z, d); if (q) d = q.d; }
    return Math.min(L, Math.max(0, d - pad));
  }
  open(a, b, pad = 0) { return this.reach(a, b, pad) > a.distanceTo(b) - .05; }
  get head() { return V(this.R.x, this.R.y + .9, this.R.z); }
  get held() { const c = this.g.cam; return !!(c.shot || c.track) || !this.g.control; }

  // ---- one tick ----------------------------------------------------------------
  think(dt, robot, ctx) {
    const g = this.g, z = g.zone; if (!z) return null; if (z !== this.z) this.enter(z); this.dt = dt; this.t += dt; this.R = robot.p; this.yaw = robot.yaw; this.ctx = ctx; const L = this.L = this.pet.len, w = this.w;
    this.sense(dt); const A = this.act; if (A) { A.t += dt; let r; try { r = A.gen.next(); } catch (e) { console.warn('[whale]', A.name, e); r = { done: true }; } if (this.act === A && (r.done || (A.t > 40 && !/^(sleep|guide)$/.test(A.name)))) this.drop(); }
    if (!this.act) { w.stiff = 5.2; w.maxV = 5 + L; this.choose(dt); if (!this.act) { if (this.pet.mode === 'orbit') this.alongside(dt); else this.beside(dt); } }
    if (this.pet.mode !== 'orbit' && !w.touch) this.clearView(dt); return w;
  }
  sense(dt) {
    const z = this.z, pet = this.pet, f = G.uFlash.value.w, out = z.def.id !== 'observatory' || (z.flags && z.flags.open);
    if (f > .5 && this.fl <= .5 && out) { if (pet.mode === 'orbit') this.duck(); else if (!this.held) this.bolt(); } this.fl = f;
    // a lamp the robot has lit is waiting: nothing of her own comes before it
    const M = this.queue[0]; if (M && /^(follow|orbit)$/.test(pet.mode) && (!this.held || this.g.control && this.g.time - M.at > 6) /* a short look at a gate is waited for, never longer than that */ && !pet.swellS && !pet.rider && this.t > (M.after || 0) && this.doing !== 'eat') { if (this.act && this.act.pri > 2.5) this.drop(); /* a light it can eat is worth coming out for, thunder or not */ this.start('eat', this.eat(M), 2.5); }
    // the player has stood still for a while
    const idle = this.ctx.idle; if (idle < 1) this.seenIdle = 0; if (pet.mode === 'follow' && pet.t > 6 && !this.held && (!this.act || this.act.pri < 1)) { if (this.seenIdle < 1 && idle > 8) { this.seenIdle = 1; this.start('nudge', this.nudge(), 1); } else if (this.seenIdle < 2 && idle > 24) { this.seenIdle = 2; this.start('nudge', this.nudge(), 1); } else if (this.seenIdle < 3 && idle > 42 && this.L < 3) { this.seenIdle = 3; this.start('sleep', this.sleep(), 1); } }
  }
  // ---- eating ---------------------------------------------------------------------
  /** Every tick, whatever she is doing: has the robot just lit a lamp? Only what it lit itself, with its own light, is food; what comes on as a consequence never is. In the order they were lit, and none is forgotten */
  note() {
    const z = this.g.zone; if (!z) return; if (z !== this.z) this.enter(z); const by = this.g.pourL;
    for (const k in z.light) { const l = z.light[k]; if (!l.lit || this.lit.has(k)) continue; this.lit.add(k); if (EATS.test(l.kind) && (l === this.by || l.flick > .5)) this.queue.push({ l, id: k, kind: l.kind, zone: z.def.id, at: this.g.time, len: this.pet.lenT, tries: 0, grow: null, emitted: 0, reached: 0 }); } if (by) this.by = by; // js/zone.js: flick is only set when a lamp is lit in play
  }
  /** what a snack does for her growth, from the zone script, by way of pet.nibble() */
  feed(grow) { this.note(); const m = this.queue.filter((q) => q.kind === 'snack' && !q.grow).pop(); if (!m) return false; m.grow = grow; return true; }
  gone(m, how) { m.how = how; if (!m.fed && m.grow) m.grow(); m.fed = true; m.took = +(this.g.time - m.at).toFixed(1); (this.pet.diary = this.pet.diary || []).push(m); if (this.pet.diary.length > 80) this.pet.diary.shift(); }
  /** where she hangs to drink from F, and which way she lies. Beside the lamp, with the flame at her nose, seen from the side if there is room; from outside the tower, before the opening its light comes by */
  berth(F) {
    const L = this.L, me = this.pet.p, cam = this.g.stage.camera.position;
    if (this.z.def.id === 'tower' && Math.hypot(F.x, F.z) < 10.2) { let way = null, bd = 1.5; for (const w of WAYS) { const d = w[0].distanceTo(F); if (d < bd) { bd = d; way = w; } } const via = way ? way.slice(1) : Math.hypot(F.x, F.z) > 9.1 ? [] : [WINDOWS.reduce((a, w) => { const q = V(w.x, w.y, w.z); return !a || q.distanceTo(F) < a.distanceTo(F) ? q : a; }, null)], W = via.length ? via[via.length - 1] : F, a0 = Math.atan2(W.z, W.x), r = towerR(W.y) + .52 * L + .25; let a = a0; if (!via.length) { const f = V(0, 0, -1).applyQuaternion(this.g.stage.camera.quaternion).setY(0).normalize(); let bs = -9; for (const o of [0, .12, -.12, .24, -.24, .36, -.36]) { const d = V(Math.cos(a0 + o) * r - cam.x, 0, Math.sin(a0 + o) * r - cam.z).normalize(), s = d.dot(f) - .1 * Math.abs(o); if (s > bs) { bs = s; a = a0 + o; } } } /* out on the ramp there is no window to keep to: where the player is looking */ return { at: V(Math.cos(a) * r, W.y + .1, Math.sin(a) * r), look: W, via, yaw: a === a0 ? Math.atan2(-Math.cos(a), -Math.sin(a)) : Math.atan2(W.x - Math.cos(a) * r, W.z - Math.sin(a) * r), T: 7, near: 1.6, ok: 9 }; }
    const f = V().subVectors(F, cam).setY(0).normalize(), to = V().subVectors(me, F), s0 = to.x * -f.z + to.z * f.x > 0 ? 1 : -1, d = V(), at = V(), nr = V(), r = L > 3 ? .5 * L + 1.0 : .20 + .52 * L; let first = null;
    for (const [s, h, k] of [[s0, .15, -.2], [-s0, .15, -.2], [s0, .7, -.2], [-s0, .7, -.2], [s0, .3, .7], [-s0, .3, .7], [0, 1.4, -.5], [0, .5, -1], [0, 1, 0]]) { d.set(-f.z * s, h, f.x * s).addScaledVector(f, k).normalize(); at.copy(F).addScaledVector(d, r); if (at.y - .13 * L < this.R.y + .1) at.y = this.R.y + .1 + .13 * L; if (L > 3) at.y = Math.max(at.y, this.R.y + 1.9); nr.copy(F).addScaledVector(d, Math.min(.6, r * .6)); if (!first && s === 0) first = at.clone(); if (this.open(at, nr) && (this.open(me, at, .05) || this.open(this.head, at, .05))) { first = at.clone(); break; } }
    return { at: first, look: F, via: null, yaw: null, T: 2.2 + Math.max(0, me.distanceTo(first) - 5) / 6, near: .16 + .12 * L, ok: .9 + .9 * L };
  }
  /** straight at it, mouth open; the light runs out of the lamp in a stream of motes, in at her mouth and down to the heart; the lamp sinks and comes back; a gulp, and the glow goes from nose to tail */
  *eat(m) {
    const w = this.w, pet = this.pet, L = this.L, X = pet.fx, l = m.l, F = this.g.pourFx && this.g.pourFx.glassOf ? this.g.pourFx.glassOf(l).c.clone() : l.p.clone(), B = this.berth(F), lip = V(), W = B.via && B.via.length ? B.via[B.via.length - 1] : F; let done = false, begun = false; w.touch = w.wild = true; m.tries++; const n0 = m.emitted;
    try {
      yield* this.fly(B.at, { k: 7, v: B.via ? 11 : L > 3 ? 12 : 9, T: B.T, face: B.look, near: B.near }); if (pet.lips(lip).distanceTo(W) > B.ok && m.tries < 4) return; /* not there yet: once more */
      this.clip('eat'); w.gaze = W; if (B.yaw !== null) { w.face = null; w.yaw = B.yaw; } yield* this.wait(.3); if (this.held) { yield* this.until(() => !this.held, 3.5); this.clip('eat'); } /* the picture was looking elsewhere, and this is worth seeing */ const T = 1.5 + .12 * Math.min(6, L); X.drink(pet, F, B.via, L, m); begun = true; l.mul = .3;
      for (let t = 0; t < T; t += this.dt) { if (!m.fed && m.reached > 5) this.swallow(m); yield; } X.stopDrink(); l.mul = 1; l.flick = Math.max(l.flick, .6); if (!m.fed) this.swallow(m); yield* this.until(() => X.stream.live < 4, 2.6); done = true;
      if (this.queue[0] === m) this.queue.shift(); this.gone(m, 'eaten'); if (this.act) this.act.pri = 1; w.gaze = null;
      if (this.queue.length) return; if (l.kind !== 'snack' && L < 3 && pet.mode === 'follow' && l.p.distanceTo(this.R) < 6) yield* this.lampLoop(l); else { w.face = w.yaw = null; w.clip = 'play'; w.T.y += .3 + .1 * L; this.sfx('joy'); yield* this.wait(1); }
    } finally { l.mul = 1; if (X.stream.rec === m) X.stopDrink(); w.touch = w.wild = false; if (!done) { m.after = this.t + .4; if (begun && m.emitted - n0 > 60 && this.queue[0] === m) { this.queue.shift(); this.gone(m, 'eaten'); } } }
  }
  swallow(m) { m.fed = true; this.pet.gulp(); if (m.grow) m.grow(); this.pet.excite = 1; this.tink(.5); this.sfx('joy'); }
  choose(dt) {
    if (this.held || this.ctx.pouring || this.pet.mode !== 'follow' || this.ctx.idle > 7) { this.next = Math.max(this.next, 1.5); return; } this.next -= dt; const id = this.z.def.id, L = this.L; if (id === 'observatory' && !this.count.echo) this.next = Math.min(this.next, 1.4); if (id === 'city' && this.ready('peek') && this.next < .3) this.scan(); if (this.next > 0) return;
    const c = [], put = (n, k, f, cool) => { if (this.ready(n)) c.push([n, k, f, cool]); };
    if (id === 'observatory') { if (!this.count.echo && this.room() > 5) put('echo', 9, () => this.echo(), 1e9); put('motes', 2, () => this.motes(), 22); if ((this.count.clumsy || 0) < 4) put('clumsy', 2.4, () => this.clumsy(), 16); put('cling', 1.2, () => this.cling(), 14); put('song', 1.2, () => this.song(), 24); }
    else if (id === 'city') { if (this.hole && this.hole.p.distanceTo(this.R) < 11) put('peek', 9, () => this.peek(this.hole), 26); put('dip', L > 3 ? 1 : 3, () => this.dip(), 17); put('race', L > 3 ? .4 : 3, () => this.race(), 13); put('motes', L > 2 ? .6 : 1.4, () => this.motes(), 34); put('song', 1.6, () => this.song(), 26); }
    else { put('song', 1, () => this.song(), 30); put('watch', 1, () => this.watch(), 12); }
    let s = 0; for (const q of c) s += q[1]; let r = Math.random() * s; for (const [n, k, f, cool] of c) { r -= k; if (r <= 0) { this.start(n, f(), 0, cool); break; } } this.next = id === 'tower' ? rnd(8, 14) : L > 3 ? rnd(6, 11) : rnd(3.5, 7.5);
  }

  // ---- how it keeps company --------------------------------------------------
  heading(dt) { const cam = this.g.cam, want = this.ctx.speed > .5 || cam.shot || cam.track ? this.yaw : cam.yaw; if (this.hd === null) this.hd = want; this.hd += angDelta(this.hd, want) * (1 - Math.exp(-dt * 2)); return this.hd; }
  /** a place beside and a little ahead of the robot, on whichever side has room */
  spot(o, side, lat, fwd, up) { const s = Math.sin(this.hd), c = Math.cos(this.hd); return o.set(this.R.x - c * lat * side + s * fwd, this.R.y + up, this.R.z + s * lat * side + c * fwd); }
  beside(dt) {
    const w = this.w, L = this.L, R = this.R, t = G.uTime.value, sp = this.ctx.speed, small = 1 - smooth(.5, 1.6, L), baby = this.z.def.id === 'observatory' ? 1 : 0, bold = this.z.def.id === 'city' ? 1 : 0; this.heading(dt); this.calm();
    const lat = (.46 + .64 * L) * (1 + .25 * small), fwd = .22 + .62 * L + sp * (.20 + .10 * bold) + small * (.5 * bold + .42 * baby) + this.lift(dt), up = .82 + (this.z.def.id === 'tower' ? .22 /* under this sky it keeps low */ : .35) * L + .22 * small, head = this.head;
    this.sideT -= dt; if (this.sideT <= 0) { this.sideT = .7; const F = this.z.floorMap, q = (s) => { this.spot(_a, s, lat, fwd, up); return this.reach(head, _a, .15 + L * .16) / Math.max(.1, _a.distanceTo(head)) + (s === this.side ? .22 : 0) + (s > 0 ? .06 : 0) - (F ? .5 * Math.max(0, Math.max(F.at(_a.x, _a.z), F.at(_a.x - Math.cos(this.hd) * s * .35 * L, _a.z + Math.sin(this.hd) * s * .35 * L)) - R.y - .3) : 0); /* the side with less to clear */ }; if (q(-this.side) > q(this.side) || Math.random() < .05) this.side *= -1; }
    this.sideC = damp(this.sideC, this.side, 1.7, dt); const cross = 1 - Math.abs(this.sideC); this.spot(w.T, this.sideC, lat, fwd * (1 + cross * .6), up + cross * (.35 + .3 * L));
    // it never holds quite still; newly hatched it can hardly hold a line at all
    const a = (.07 + .055 * L) * (1 + 1.3 * baby); w.T.x += a * (Math.sin(t * .83) + .6 * Math.sin(t * 1.91 + 1)); w.T.z += a * (Math.sin(t * .71 + 2) + .6 * Math.sin(t * 1.63)); w.T.y += a * .8 * Math.sin(t * 1.1 + .5) + .05 * baby * Math.sin(t * 5.3); w.roll = baby * (.20 * Math.sin(t * 1.27) + .12 * Math.sin(t * 2.9)); w.stiff = baby ? 4.2 : 4.6 / (1 + .10 * L);
    const P = this.ctx.pouring; if (P) { // it cannot take its eyes off the light
      _a.subVectors(P, R).setY(0).normalize(); const d = .55 + .62 * L; w.T.set(P.x - _a.x * d * .5 - _a.z * d * this.side, Math.max(P.y + .15 + .1 * L, R.y + .7), P.z - _a.z * d * .5 + _a.x * d * this.side); if (!this.open(head, w.T, .1)) this.spot(w.T, this.side, lat, .3, up); w.face = P; w.stiff = 3.4; return; }
    if (this.held) { const S = this.g.cam.shot; if (S) w.face = V(0, 0, -1).applyQuaternion(S.quat).multiplyScalar(12).add(S.pos); return; }   // a show is on: watch it too
    if (sp < .4) { const q = (t * .11) % 1, n = this.ctx.guide; w.face = q < .45 ? V(R.x, R.y + .75, R.z) : q < .75 && n ? n : null; }
  }
  /** rails and posts keep her up (js/hatchling.js, above): the higher she has to go, the further ahead she goes, so that the lens still has her */
  lift(dt) { return this.high = this.z.floorMap ? damp(this.high || 0, clamp(this.pet.p.y - this.R.y - 1.9, 0, 2) * 2.6, 2.5, dt) : 0; }
  /** never between the player and the way ahead, never in the lens */
  clearView(dt) {
    const g = this.g, pet = this.pet, C = g.stage.camera.position, L = this.L, w = this.w; if (this.held) return; const f = g.cam.forward(_a), r = .24 + .40 * L, far = C.distanceTo(this.R) + 5 + L;
    if (!w.exact) { const p = w.T; _b.subVectors(p, C); const d = clamp(_b.dot(f), 0, far); _b.addScaledVector(f, -d); const m = _b.length(), want = r * (.62 + .38 * smooth(.5, 3, d)) * (d < C.distanceTo(this.R) + .4 ? 1.25 : 1); if (m < want) { if (m < .02) _b.set(-Math.cos(g.cam.yaw), .3, Math.sin(g.cam.yaw)); _b.y = _b.y * .7 + .25 * m; p.addScaledVector(_b.normalize(), want - m); } }
    const n = pet.p.distanceTo(C), safe = .45 + .55 * L; if (n < safe) { _b.subVectors(pet.p, C).normalize(); pet.v.addScaledVector(_b, dt * 22 * (safe - n)); }
  }
  /** outside the tower: from window to window, always a little ahead of the climb, side-on so that one eye looks in */
  alongside(dt) {
    if (this.z.def.id === 'tower' && this.gallery(dt)) return; const w = this.w, R = this.R, L = this.L, t = G.uTime.value, z = this.z, rr = Math.hypot(R.x, R.z), ra = Math.atan2(R.z, R.x), A = this.arc || (this.arc = { a: Math.atan2(this.pet.p.z, this.pet.p.x), y: this.pet.p.y, r: Math.max(11, Math.hypot(this.pet.p.x, this.pet.p.z)), t: 0, duck: 0, to: null, dir: 1, w: 0 }); this.calm();
    { const d = angDelta(A.ra ?? ra, ra); A.ra = ra; if (Math.abs(d) < .3) A.w = damp(A.w, d / Math.max(dt, .001), 2, dt); if (Math.abs(A.w) > .06) A.dir = Math.sign(A.w); }
    const ramp = rr > 9.4 && R.y > 21 && R.y < 37.5;
    if (ramp) { // the wind comes in off the sea: it puts itself between
      if (!A.ramp) { A.ramp = true; A.climb = false; A.win = null; this.count.shelter = (this.count.shelter || 0) + 1; this.log.push([+this.t.toFixed(1), 'shelter']); }
      const want = ra + A.dir * (.5 + .82 * L) / rr; /* far enough on to be in the picture */ A.a += angDelta(A.a, want) * (1 - Math.exp(-dt * 1.8)); A.r = damp(A.r, rr + 1.4 + .27 * L, 1.4, dt); A.y = damp(A.y, R.y + .75 + .10 * L, 1.8, dt); w.clip = 'shelter'; w.roll = -.20 * A.dir; w.stiff = 3.6; w.maxV = 9;
    } else {
      A.ramp = false; A.t -= dt; const C = this.g.stage.camera.position, f = this.g.cam.forward(_a); let va = ra; { const b = C.x * f.x + C.z * f.z, a = f.x * f.x + f.z * f.z, c = C.x * C.x + C.z * C.z - 196, D = b * b - a * c; if (a > .05 && D > 0) { const s = (-b + Math.sqrt(D)) / a; va = Math.atan2(C.z + f.z * s, C.x + f.x * s); } }
      if (A.t <= 0 || !A.to) { A.t = 2.2; let best = null; for (const p of z.perches) { if (p.id === 'whale_perch_01' || p.id === 'whale_perch_15') continue; const pa = Math.atan2(p.p.z, p.p.x), s = Math.abs(p.p.y - R.y - 1.6) * .55 + Math.abs(angDelta(va, pa)) * 1.5 + Math.abs(angDelta(Math.atan2(-G.uStorm.value.z, -G.uStorm.value.x), pa)) * .5 /* the lee side */ - (A.to === p ? .9 : 0); if (!best || s < best.s) best = { s, p, pa }; } A.to = best && best.s < 9 ? best.p : null; A.pa = best ? best.pa : ra; }
      A.climb = rr < 8.4 && R.y > 5.4 && R.y < 25; const W = A.climb ? this.window(dt, A) : (A.win = null), go = Math.abs(A.w) > .06; let ta, ty, tr = towerR(A.y) + .115 * L + .75 /* as close to the stone as it can lie */, q = 1.5, top = .8;
      if (W) { // on the climb: on the line from the lens through the middle of a window, outside. It is seen for as long as the window is, whichever way the robot goes
        _c.set(W.x - C.x, W.y - C.y, W.z - C.z); const b = C.x * _c.x + C.z * _c.z, a = _c.x * _c.x + _c.z * _c.z, k = (-b + Math.sqrt(Math.max(0, b * b - a * (C.x * C.x + C.z * C.z - tr * tr)))) / Math.max(.01, a); ta = Math.atan2(C.z + _c.z * k, C.x + _c.x * k); ty = C.y + _c.y * k; const run = smooth(.3, .45, Math.abs(A.w)); q = 6 + 6 * run; top = 2.6 + 2 * run; A.run = run;
      } else if (go && rr < 8.4 && R.y < 25) { ta = va + clamp(A.w * 1.5, -.7, .7); ty = R.y + 4 + .94 * angDelta(ta, ra); q = 1.5; top = .9; } // no window in view: ahead, along the way it will turn
      else { ta = A.to ? A.pa : ra + A.dir * .35; ty = A.to ? lerp(A.to.p.y + .5, R.y + 1.6, .12) : R.y + 1.4; }
      const d = angDelta(A.a, ta); A.a += clamp(d * (1 - Math.exp(-dt * q)), -dt * top, dt * top); A.dirW = W ? A.dir : Math.abs(d) > .12 ? Math.sign(d) : A.dirW; A.r = damp(A.r, tr, 2.2, dt); A.y = damp(A.y, ty, W ? 2.4 : .8, dt); w.stiff = W ? 9 + 9 * A.run : 2.6; w.maxV = W ? 24 + 12 * A.run : 10;
    }
    const dir = ramp ? A.dir : A.dirW || A.dir; w.T.set(Math.cos(A.a) * A.r, Math.min(66, A.y + Math.sin(t * .7) * .12) - this.cower(dt, A), Math.sin(A.a) * A.r); if (A.duck > 0) { w.stiff = Math.max(w.stiff, 9); w.maxV = Math.max(w.maxV, 9); } w.yaw = Math.atan2(-Math.sin(A.a) * dir, Math.cos(A.a) * dir); w.gaze = _b.set(R.x, R.y + .8, R.z); const v = this.pet.v; if (!ramp && !A.win && Math.hypot(v.x, v.z) > 1.6) w.yaw = Math.atan2(v.x, v.z);
    if (!ramp && A.win) { // its eye, not its middle, belongs in the window. When the player stops it turns its face in
      A.still = damp(A.still || 0, Math.abs(A.w) < .06 ? 1 : 0, 1.6, dt); const inw = Math.atan2(-Math.cos(A.a), -Math.sin(A.a)); w.yaw += angDelta(w.yaw, inw) * .5 * A.still; const y = this.pet.yaw; w.T.x -= Math.sin(y) * .27 * L; w.T.z -= Math.cos(y) * .27 * L; }
    if (A.jump > 0) { A.jump -= dt; w.clip = 'flinch'; }
  }
  /** how far down it is, ducking: at once, held, and slowly up again */
  cower(dt, A) { if (!(A.duck > 0)) return 0; A.duck = Math.max(0, A.duck - dt); const k = 1.7 - A.duck; return (.9 + .22 * this.L) * smooth(0, .16, k) * (1 - smooth(.75, 1.7, k)); }
  /** at the tower's two ends, where there is no stair to follow. The door: its head down to the opening, looking in after the robot. The gallery: low, along the rail, close against the stone */
  gallery(dt) {
    const w = this.w, R = this.R, L = this.L, pet = this.pet, rr = Math.hypot(R.x, R.z), D = this.z.gates.gate_01, door = D && D.p && R.y < 7.7 && rr < 11.2, top = R.y > 63.2; if (!door && !top) return false; const A = this.arc || (this.arc = { t: 0, to: null, dir: 1, w: 0, duck: 0 }); this.calm();
    if (door) { const a = Math.atan2(D.p.z, D.p.x), c = Math.cos(a), s = Math.sin(a), k = this.doorS || (this.doorS = 1), out = rr > 7.4 && Math.abs(angDelta(a, Math.atan2(R.z, R.x))) < .5 ? 1 : 0; /* it comes out: make room */ A.o = damp(A.o || 0, out, 2.5, dt); const nx = c * 10.1 + s * .5 * k, nz = s * 10.1 - c * .5 * k /* on the side away from the key lamp, and turned so that her fin is clear of it */, bx = c * .6 - s * .8 * k, bz = s * .6 + c * .8 * k, l = L * .5 + A.o * .9; w.T.set(nx + bx * l, R.y + .38 + .06 * L /* the door is 1.3 m high */ + .14 * L * (1 - A.o) /* nose down to it, so that her fins stay off the step */ + .14 * L * A.o, nz + bz * l); w.yaw = Math.atan2(-bx, -bz); w.nod = -.42 * (1 - A.o); w.clip = 'peek'; w.stiff = 3.2; w.maxV = 9; if (Math.hypot(w.T.x - pet.p.x, w.T.z - pet.p.z) < (this.t - pet.noseT < .1 ? 1.6 : .7)) pet.noseT = this.t; /* she comes over the porch, and lined up with the door she sinks to it: js/hatchling.js, above() */ }
    else { const a0 = Math.atan2(pet.p.z, pet.p.x), ra = Math.atan2(R.z, R.x), d = angDelta(a0, ra + A.dir * .12), r = towerR(64.6) + .115 * L + .3; if (Math.abs(d) > .5) A.dir = -Math.sign(d); const a = a0 + clamp(d, -.5, .5); w.T.set(Math.cos(a) * r, R.y + .45 + .06 * L, Math.sin(a) * r); if (Math.abs(d) > .12) A.dirW = Math.sign(d); const s = A.dirW || 1; w.yaw = Math.atan2(-Math.sin(a) * s, Math.cos(a) * s); w.clip = 'shelter'; w.roll = .10 * s; w.stiff = 3.4; w.maxV = 8; }
    A.a = Math.atan2(pet.p.z, pet.p.x); A.y = pet.p.y; A.r = Math.hypot(pet.p.x, pet.p.z); A.ra = Math.atan2(R.z, R.x); A.w = 0; w.gaze = _b.set(R.x, R.y + .8, R.z); { const c = this.cower(dt, A); if (door) w.T.y += .08; /* no room to duck: her fins are just off the step */ else w.T.y -= c * .7; } if (A.jump > 0) { A.jump -= dt; w.clip = 'flinch'; } return true;
  }

  /** of the windows up the spiral, the one the player can best see through now. It is kept until it leaves the picture */
  window(dt, A) {
    A.wt = (A.wt || 0) - dt; if (A.wt > 0) return A.win; A.wt = .2; const cam = this.g.stage.camera, C = cam.position, c = []; for (const W of WINDOWS) { if (Math.abs(W.y - this.R.y - 2.8) > 1.8) continue; /* this turn of the stair, not the one above or below */ _a.set(W.x - C.x, W.y - C.y, W.z - C.z); const D = _a.length(), slant = (_a.x * W.x + _a.z * W.z) / (D * 8.5); const gap = W.w * slant - Math.sqrt(Math.max(0, 1 - slant * slant)); if (gap < (A.win === W ? .55 : .7) || D > 18) continue; /* the wall is a metre thick: what is left of the opening from here */ if (_a.dot(cam.getWorldDirection(_b)) < D * .3) continue; _b.set(W.x, W.y, W.z).project(cam); if (Math.abs(_b.x) > .97 || Math.abs(_b.y) > 1) continue; c.push([-gap / Math.pow(D, .6) + Math.abs(_b.x) * .10 + Math.abs(_b.y) * .10 - (A.win === W ? .03 : 0), W, D]); }
    c.sort((p, q) => p[0] - q[0]); A.win = null; for (const [, W, D] of c) { _b.set(C.x, C.y, C.z); if (this.z.col.ray(C.x, C.y, C.z, (W.x - C.x) / D, (W.y - C.y) / D, (W.z - C.z) / D, D - 1, rail)) continue; A.win = W; break; } return A.win;
  }

  // ---- parts of behaviours -----------------------------------------------------
  *wait(s) { for (let t = 0; t < s; t += this.dt) yield; }
  *until(f, s) { for (let t = 0; !f(); t += this.dt) { if (t > s) return false; yield; } return true; }
  *fly(p, { k = 4.5, v = 6, near = .3 + this.L * .22, T = 4, face = null, clip = null } = {}) { const w = this.w; w.T.copy(p); w.stiff = k; w.maxV = v + this.L * .8; w.face = face; w.yaw = null; w.clip = clip; w.exact = false; const ok = yield* this.until(() => this.pet.p.distanceTo(w.T) < near, T); return ok; }
  room() { let m = 0; const h = this.head; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = this.z.col.ray(h.x, h.y, h.z, Math.cos(a), 0, Math.sin(a), 12, rail); m += r ? r.d : 12; } return m / 8; }
  clip(n) { if (this.pet.clip === n) this.pet.clip = ''; this.w.clip = n; }
  look(p) { this.w.yaw = null; this.w.face = p; }
  /** notes of the one melody, by number. Bigger is lower; far is fainter. */
  sing(notes, { vol = 1, gap = .30, echo = 0 } = {}) {
    if (!echo) this.pet.singT = notes.length * gap + .15; const A = this.g.audio; if (!A || !A.ok) return; const b = Math.pow(2, 1 - Math.min(1.9, this.L) * .5), C = this.g.stage.camera, d = C.position.distanceTo(this.pet.p), v = vol / (1 + d * .10), pan = clamp(_b.subVectors(this.pet.p, C.position).normalize().dot(_c.set(1, 0, 0).applyQuaternion(C.quaternion)), -1, 1) * .7;
    notes.forEach((n, i) => { const f = 440 * Math.pow(2, (SONG[n] - 69) / 12) * b, at = i * gap + echo, e = i === notes.length - 1 ? .34 : .2, o = { at, pan: echo ? -pan : pan, vib: [6.5, 12], lp: echo ? 1300 : 3800, wet: echo ? 1.2 : .8, dry: echo ? .12 : 1 }; A.voice('sine', [[0, f * .88], [.07, f * 1.015], [e, f]], .035, .09, (echo ? .045 : .085) * v, o); if (!echo) A.voice('triangle', [[0, f * 1.76], [.07, f * 2.03], [e, f * 2]], .035, .06, .014 * v, o); });
  }
  tink(k = 1) { const A = this.g.audio; if (A && A.ok) { A.bell(93 - Math.min(24, this.L * 8), .030 * k); A.burst(3200, 7, .001, .014, .05 * k); } }
  get quiet() { return !this.g.music.playing.some((n) => /^song_|^call/.test(n)); }
  sfx(k) { this.pet.sfx(k); }

  // ---- fright --------------------------------------------------------------------
  bolt() {
    const L = this.L, pet = this.pet; if (this.doing === 'eat') { pet.shy = Math.max(pet.shy, .5); return; } if (this.act && this.act.pri > 1) return; if (!this.ready('bolt')) { if (!this.act && this.ready('startle')) this.start('startle', this.startle(.9), 1, 5); return; }
    this.cool.startle = this.t + 6; if (L < 3 && pet.mode === 'follow') this.start('bolt', this.hide(), 3, 26); else this.start('bolt', this.brave(), 1, 16);
  }
  /** outside the tower, every bolt: down below the sill, flat against the stone, and then up again for a look */
  duck() { const A = this.arc, pet = this.pet; if (!A) return; if (!(A.duck > 1)) A.duck = 1.7; pet.shy = Math.max(pet.shy, 1.1); this.count.duck = (this.count.duck || 0) + 1; if (this.ready('jump')) { this.cool.jump = this.t + 4; A.jump = .8; this.sfx('flinch'); } }
  *startle(T) { const w = this.w; w.T.copy(this.pet.p); w.stiff = 3; w.yaw = this.pet.yaw; this.clip('flinch'); this.pet.shy = 1; this.sfx('flinch'); yield* this.wait(T); }
  // small: behind the robot, on the far side from the storm, and only then a look
  *hide() {
    const w = this.w, pet = this.pet, S = G.uStorm.value, d = V(-S.x, 0, -S.z).normalize(), q = .26 + .42 * this.L, at = () => { w.T.set(this.R.x + d.x * q, this.R.y + .62 + .12 * this.L, this.R.z + d.z * q); if (!this.open(this.head, w.T, .05)) w.T.lerp(this.head, .5); }; at(); w.stiff = 11; w.maxV = 9; this.clip('flinch'); pet.shy = 1.6; this.sfx('flinch');
    for (let t = 0; t < 2.1; t += this.dt) { at(); w.face = V(this.R.x - d.x * 6, this.R.y + 1.4, this.R.z - d.z * 6); yield; } this.clip('peek'); w.stiff = 5; for (let t = 0; t < 3.6; t += this.dt) { at(); w.T.y += .35 * smooth(0, 1.5, t); yield; } this.sing([0], { vol: .6 }); yield* this.wait(.5);
  }
  // big, and it makes no difference: it drops, and tries to fit behind the robot all the same
  *brave() {
    const w = this.w, pet = this.pet, L = this.L, S = G.uStorm.value, d = V(-S.x, 0, -S.z).normalize(), p0 = pet.p.clone(); this.clip('flinch'); pet.shy = 1.4; this.sfx('flinch'); w.T.copy(p0); w.T.y -= .25 * L; w.stiff = 7; w.maxV = 8; w.yaw = pet.yaw; yield* this.wait(.7);
    if (pet.mode !== 'follow') return; w.clip = 'shelter'; w.stiff = 4; const lat = .5 + .45 * L; for (let t = 0; t < 4.2; t += this.dt) { w.T.set(this.R.x + d.x * lat, this.R.y + .5 + .13 * L + .16 * L * smooth(2.6, 4, t), this.R.z + d.z * lat); if (!this.open(this.head, w.T, .1)) w.T.lerp(this.head, .4).setY(this.R.y + .8 + .3 * L); w.yaw = Math.atan2(-d.z, d.x); w.gaze = this.head; if (t < 2.4) pet.shy = Math.max(pet.shy, .7); yield; }
    if (this.quiet) this.sing([0], { vol: .6 }); yield* this.wait(.4);
  }

  // ---- in answer to the player ---------------------------------------------------
  /** the Call: come, sing it back, then show the way, waiting at every stretch until the robot has caught up */
  *lead(to) {
    const w = this.w, pet = this.pet, L = this.L; this.heading(0); const h = this.head; yield* this.fly(this.spot(V(), this.side, .5 + .5 * L, .45 + .35 * L, .85 + .22 * L), { k: 9, v: 8, T: 1.1, face: h }); this.look(h); this.clip('sing'); yield* this.wait(1.5); if (!to) { this.clip('joy'); yield* this.wait(1.6); return; }
    for (let leg = 0; leg < 5; leg++) {
      const a = this.head, d = V().subVectors(to, a), D = d.length(), step = Math.min(D - (.7 + .5 * L), 3.4 + .9 * L); if (step < .5) break; d.multiplyScalar(1 / D); const p = a.clone().addScaledVector(d, step); p.y = clamp(p.y, this.R.y + .8 + .2 * L, this.R.y + 2.4 + .4 * L); const r = this.reach(a, p, .2 + .15 * L); if (r < 1) break; if (r < step - .1) p.lerpVectors(a, p, r / a.distanceTo(p)); const s = V(-d.z, 0, d.x).multiplyScalar((.25 + .32 * L) * this.side).add(p); if (this.open(p, s, .1)) p.copy(s);
      yield* this.fly(p, { k: 5, v: 5, T: 2.6, face: to }); w.face = null; w.yaw = Math.atan2(d.x, d.z) + .5 * this.side; this.clip('look_back'); if (leg) this.sfx('curious'); const was = this.R.clone(), came = yield* this.until(() => pet.p.distanceTo(this.R) < 2 + .75 * L, 6.5); if (!came && this.R.distanceTo(was) < 1) break;
    }
    if (this.R.distanceTo(to) < 4.5 + L) { this.look(to); w.clip = null; yield* this.wait(1.2); }
  }
  /** a way through the air from a to b for a body this size: straight, over the top, or round by a search spread over several ticks */
  *route(a, b) {
    const L = this.L, pad = .16 + .12 * L, m = (y) => { const p = [a, V(a.x, y, a.z), V(b.x, y, b.z), b]; for (let i = 0; i < 3; i++) if (!this.open(p[i], p[i + 1], pad)) return null; return p; }; if (this.open(a, b, pad)) return [a, b]; const top = Math.max(a.y, b.y); for (const h of [1.5, 3, 5, 7.5, 10]) { const p = m(top + h); if (p) return p; yield; }
    const S = 1.3, key = (i, j, k) => i + ',' + j + ',' + k, seen = new Map(), at = (n) => V(a.x + n.i * S, a.y + n.j * S, a.z + n.k * S), H = (p) => p.distanceTo(b), open = [{ i: 0, j: 0, k: 0, g: 0, f: H(a), from: null }]; seen.set('0,0,0', 0); const y0 = Math.min(a.y, b.y) - 1, y1 = top + 9;
    for (let n = 0; open.length && n < 2400; n++) { if (n % 24 === 23) yield; let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i; const c = open.splice(bi, 1)[0], p = at(c); if (p.distanceTo(b) < S * 2.5 && this.open(p, b, pad)) { const r = [b]; for (let q = c; q; q = q.from) r.unshift(at(q)); for (let i = 0; i < r.length - 2;) { if (this.open(r[i], r[i + 2], pad)) r.splice(i + 1, 1); else i++; } return r; }
      for (let d = 0; d < 6; d++) { const s = d & 1 ? 1 : -1, x = d >> 1, e = { i: c.i + (x === 0 ? s : 0), j: c.j + (x === 1 ? s : 0), k: c.k + (x === 2 ? s : 0), g: c.g + S, from: c }, id = key(e.i, e.j, e.k); if ((seen.get(id) ?? 1e9) <= e.g) continue; const q = at(e); if (q.y < y0 || q.y > y1 || !this.open(p, q, pad)) continue; seen.set(id, e.g); e.f = e.g + 1.25 * H(q); open.push(e); } }
    return null;
  }
  /** the player is stuck without a lamp that was walked past: go all the way to it, and wait there until the robot comes and lights it */
  *guide(l) {
    const w = this.w, pet = this.pet, L = this.L, P = l.p, d = V().subVectors(pet.p, P).setY(0).normalize(), end = V(); { let ok = false; for (const a of [0, .7, -.7, 1.4, -1.4, 2.2, -2.2, 3.1]) { end.copy(d).applyAxisAngle(V(0, 1, 0), a).multiplyScalar(.75 + .55 * L).add(P); end.y = P.y + .45 + .22 * L; if (this.open(V(P.x, end.y, P.z), end, .1 + .1 * L)) { ok = true; break; } } if (!ok) end.set(P.x, P.y + 1.2 + .4 * L, P.z); }
    this.look(P); w.T.copy(pet.p); w.wild = true; this.sfx('curious'); const way = yield* this.route(pet.p.clone(), end); this.way = way; if (!way) { this.drop(); this.start('lead', this.lead(P), 2); return; }
    const C = [0]; for (let i = 1; i < way.length; i++) C.push(C[i - 1] + way[i].distanceTo(way[i - 1])); const all = C[C.length - 1], v = 7 + L; let s = 0, i = 1, tr = 0; w.exact = true; w.face = null; w.clip = null; const M = pet.fx.mote, shine = () => { const D = pet.p.distanceTo(this.g.stage.camera.position), q = smooth(6, 15, D); pet.glowB = 1.5 * q; M.on = q > .05; M.p.copy(pet.p); M.s = Math.max(1, q * D * .62); return q; }; /* a small whale far off has to be a light, or nobody sees it */
    try {
    while (s < all) { s = Math.min(all, s + v * this.dt * Math.min(1, .25 + s, .3 + (all - s) * .5)); while (i < way.length - 1 && C[i] < s) i++; w.T.lerpVectors(way[i - 1], way[i], (s - C[i - 1]) / Math.max(.01, C[i] - C[i - 1])); shine(); if ((tr -= this.dt) < 0) { tr = .12; pet.fx.sparks(pet.p, 2, .25, 1.6); } yield; }
    w.exact = false; w.stiff = 3.4; w.wild = true; w.T.copy(end); this.there = true; let t = 0, near = 0, k = 2; const head = V();
    while (!l.lit && t < 90) { t += this.dt; k += this.dt; { const q = shine(), a = t * 1.1; w.T.set(end.x + Math.cos(a) * .9 * q, end.y + 2.2 * q, end.z + Math.sin(a) * .9 * q); if (q > .1 && !this.open(end, w.T, .2)) w.T.copy(end); } head.set(this.R.x, this.R.y + .8, this.R.z); w.face = t % 5 < 3.4 ? head : P; if (k > 4.5 && this.R.distanceTo(P) > 3) { k = 0; this.clip('look_back'); pet.fx.sparks(pet.p, 10, .7, 1.5); if (this.quiet) this.sing([0, 1], { vol: .9 }); } if (this.R.distanceTo(P) < 3 + .6 * L) { near += this.dt; if (this.ctx.pouring || near > 7) break; } yield; } } finally { this.there = false; pet.glowB = 0; }
  }
  /** the player stands about: come and bump the robot, then look the way it ought to go */
  *nudge() {
    const g = this.g, w = this.w, L = this.L, to = this.ctx.guide; this.heading(0); const s = this.side, at = this.spot(V(), s, .36 + .40 * L, .20 + .24 * L, .62 + .10 * L - .056 * (g.robot.seat || 0)); if (!this.open(this.head, at, .1)) return; w.touch = true; /* a bump is a bump: nothing holds it off */
    yield* this.fly(at, { k: 3.4, v: 3.5, T: 3, face: V(this.R.x, at.y - .05, this.R.z), near: .16 + .1 * L }); for (let i = 0; i < 2; i++) { this.clip('nudge'); yield* this.wait(.95); if (this.pet.p.distanceTo(this.R) < 1.1 + .7 * L) { g.robot.squashV = -.9 - .4 * Math.min(2, L); this.tink(.5); } if (!i) { this.sfx('curious'); yield* this.wait(1.2); } else yield* this.wait(.6); if (this.ctx.idle < .5) return; }
    w.touch = false; if (!to) return; const h = this.head, d = V().subVectors(to, h), D = d.length(), p = h.clone().addScaledVector(d.multiplyScalar(1 / D), Math.min(D - .6, 1.7 + .9 * L)); p.y = clamp(p.y, this.R.y + .8, this.R.y + 2 + .3 * L); const r = this.reach(h, p, .2); if (r < .8) return; p.lerpVectors(h, p, r / h.distanceTo(p)); yield* this.fly(p, { k: 4, v: 5, T: 2.4, face: to }); w.yaw = Math.atan2(d.x, d.z) + .4 * s; w.face = null; this.clip('look_back'); if (this.quiet) this.sing([0, 1], { vol: .7 }); yield* this.wait(3.6);
  }
  /** asked by a zone script: go part of the way to it, look at it, look back */
  *beckon(to) { const w = this.w, L = this.L, h = this.head, d = V().subVectors(to, h), D = d.length(), p = h.clone().addScaledVector(d.multiplyScalar(1 / Math.max(.01, D)), Math.max(.4, Math.min(D - .6, 1.6 + .6 * L))); p.y = clamp(p.y, this.R.y + .8, this.R.y + 2.4 + .3 * L); const r = this.reach(h, p, .2 + .1 * L); if (r < .8) return; p.lerpVectors(h, p, r / h.distanceTo(p)); yield* this.fly(p, { k: 4, v: 5, T: 2.4, face: to }); w.face = null; w.yaw = Math.atan2(d.x, d.z) + .4 * this.side; this.clip('look_back'); yield* this.wait(2.8); }
  /** nobody is going anywhere: it curls up against the robot's lamp and sleeps, and wakes with a start of joy */
  *sleep() { const pet = this.pet, w = this.w, L = this.L; this.heading(0); const at = this.spot(V(), this.side, .34 + .34 * L, .16 + .10 * L, .34 + .26 * L); if (!this.open(this.head, at, .1)) return; try { yield* this.fly(at, { k: 2, v: 2, T: 4, near: .12 }); w.face = null; w.yaw = this.hd + .9 * this.side; this.clip('sleep_curl'); this.sfx('sigh'); pet.glowB = -.35; yield* this.until(() => this.ctx.idle < .3 || this.ctx.speed > .3, 600); } finally { pet.glowB = 0; } this.clip('joy'); this.sfx('joy'); w.yaw = null; yield* this.wait(1.4); }
  /** the robot lit a lamp: once round it, singing */
  *lampLoop(l) {
    const w = this.w, L = this.L, pet = this.pet; pet.excite = 1; const c = l.p.clone(), r = Math.max(.75, .42 + .62 * L); let a = Math.atan2(pet.p.z - c.z, pet.p.x - c.x); const dir = this.side; c.y = Math.max(c.y + .35 + .2 * L, this.R.y + 1.0 + .2 * L); if (this.quiet) this.sing([0, 1, 3], { gap: .2 }); w.stiff = 9; w.maxV = 7; w.clip = 'play';
    for (let k = 0; k < 1; k += this.dt / (1.9 + .35 * L)) { a += dir * this.dt * (TAU * 1.2) / (1.9 + .35 * L); const e = V(c.x + Math.cos(a) * r, c.y + .35 * Math.sin(k * Math.PI) + .12 * Math.sin(a * 2), c.z + Math.sin(a) * r), q = clamp(this.reach(c, e, .12 + .1 * L) / r); w.T.lerpVectors(c, e, q); w.T.y += (1 - q) * .5; w.face = null; yield; } this.clip('joy'); yield* this.wait(1.2);
  }

  // ---- left to itself ------------------------------------------------------------
  /** it hears its own voice come back from the walls */
  *echo() {
    const w = this.w, pet = this.pet; this.heading(0); const s = this.side, far = V(this.R.x + Math.sin(this.hd) * 6, this.R.y + 2.6, this.R.z + Math.cos(this.hd) * 6); yield* this.fly(this.spot(V(), s, .75, 1.5, 1.35), { k: 3, v: 4, T: 2.5, face: far }); if (!this.quiet) return; this.clip('sing'); yield* this.wait(.5); this.sing([1, 2], { vol: 1.1 }); this.sing([1, 2], { vol: 1, echo: 1.35 }); this.sing([1, 2], { vol: .5, echo: 2.3 }); yield* this.wait(1.3);
    this.clip('flinch'); pet.shy = 1.4; w.stiff = 12; w.maxV = 8; for (let t = 0; t < 2.2; t += this.dt) { this.spot(w.T, s, .42, -.05, .72); w.face = V(this.R.x, this.R.y + .8, this.R.z); yield; } this.clip('peek'); w.stiff = 4; for (let t = 0; t < 3.4; t += this.dt) { this.spot(w.T, s, .55, .25, .95); w.face = far; yield; }
    this.clip('hover'); this.sing([1], { vol: .55 }); this.sing([1], { vol: .6, echo: 1.1 }); yield* this.wait(1.9); this.sing([1, 2], { vol: 1 }); this.sing([1, 2], { vol: .9, echo: 1.1 }); this.clip('joy'); pet.excite = 1; yield* this.wait(1.6); w.clip = 'play'; w.stiff = 5; for (let k = 0, a = 0; k < 2.6; k += this.dt) { a += this.dt * 3.2; w.face = null; this.spot(w.T, s, .75 + .5 * Math.sin(a), 1.2 + .5 * Math.cos(a), 1.35 + .2 * Math.sin(a * 1.4)); yield; }
  }
  /** new at flying: a dash, something in the way, a ringing head */
  *clumsy() {
    const pet = this.pet, w = this.w; let best = null; this.heading(0); for (let i = 0; i < 26; i++) { const a = this.hd + rnd(-1.5, 1.5), d = V(Math.sin(a), rnd(-.12, .15), Math.cos(a)).normalize(), h = this.z.col.ray(pet.p.x, pet.p.y, pet.p.z, d.x, d.y, d.z, 3.6); if (h && h.d > .7 && Math.abs(h.t.ny) < .5 && Math.abs(d.x * h.t.nx + d.z * h.t.nz) > .6 && (!best || Math.abs(h.d - 1.8) < Math.abs(best.d - 1.8))) best = { d: h.d, v: d }; } if (!best) return;
    w.clip = 'play'; w.stiff = 7; w.maxV = 3.6; this.sfx('curious'); w.T.copy(pet.p).addScaledVector(best.v, best.d + .5); w.face = null; w.wild = true; const n0 = pet.bumps; yield* this.until(() => pet.bumps > n0, 1.8); w.wild = false; if (pet.bumps === n0) return;
    w.T.copy(pet.p); w.stiff = 2; this.clip('bonk'); yield* this.wait(2.1); this.look(this.head); w.clip = null; this.heading(0); this.spot(w.T, this.side, .55, .45, 1); w.stiff = 3; this.sfx('sigh'); yield* this.wait(1.6);
  }
  /** close in to the robot's lamp, the first warm thing it knew */
  *cling() { const w = this.w; w.stiff = 3; for (let t = 0; t < 5; t += this.dt) { const p = this.g.robot.lampPos, h = this.heading(this.dt); w.T.set(p.x + Math.sin(h) * .34 - Math.cos(h) * .36 * this.side, p.y + .16 + .03 * Math.sin(t * 2), p.z + Math.cos(h) * .34 + Math.sin(h) * .36 * this.side); w.face = p; w.clip = t > 2 && t < 4.6 ? 'nudge' : null; if (this.ctx.speed > 1) w.T.addScaledVector(_a.set(Math.sin(h), 0, Math.cos(h)), .25); yield; } }
  *song() { const w = this.w, id = this.z.def.id, sets = id === 'observatory' ? [[1, 2], [1], [2, 1]] : this.L < 3 ? [[0, 1, 2], [0, 1], [1, 2, 3]] : [[0, 1, 2, 3], [0, 1, 2]]; if (!this.quiet) return; this.clip('sing'); for (let t = 0, d = false; t < 3.4; t += this.dt) { this.heading(this.dt); this.spot(w.T, this.side, .55 + .68 * this.L, .5 + .6 * this.L, .95 + .38 * this.L); if (!d && t > .7) { d = true; this.sing(sets[Math.random() * sets.length | 0], { gap: this.L > 3 ? .5 : .34 }); } yield; } }
  *watch() { const w = this.w; for (let t = 0; t < 4; t += this.dt) { this.heading(this.dt); this.spot(w.T, this.side, .5 + .6 * this.L, .3 + .3 * this.L, 1 + .3 * this.L); w.face = this.head; yield; } }
  /** a mote of light to chase: twice it gets away */
  *motes() {
    const w = this.w, pet = this.pet, M = pet.fx && pet.fx.mote; if (!M) return; this.heading(0); const L = this.L, c = V(), aim = () => this.spot(c, this.side, .9 + .5 * L, 1.7 + .7 * L, 1.25 + .3 * L); aim(); if (!this.open(this.head, c, .3)) return; M.p.copy(c); M.on = true; this.look(M.p); this.sfx('curious'); yield* this.wait(.9);
    for (let i = 0; i < 3; i++) { const a0 = Math.random() * 6, s = Math.random() < .5 ? -1 : 1; for (let t = 0; t < 5; t += this.dt) { aim(); const a = a0 + s * t * 2.1; M.p.lerp(_a.set(c.x + Math.cos(a) * (.55 + .3 * L), c.y + .32 * Math.sin(t * 2.7 + i), c.z + Math.sin(a) * (.55 + .3 * L)), 1 - Math.exp(-this.dt * 5)); w.T.copy(M.p).addScaledVector(_b.subVectors(M.p, pet.p).normalize(), -.42 * L); w.face = M.p; w.stiff = 6; w.maxV = 5; w.clip = 'play'; if (t > 1.1 && pet.p.distanceTo(M.p) < .16 + .54 * L) break; yield; }
      if (i < 2) { M.on = false; pet.fx.sparks(M.p, 5, .03, .5); this.tink(.4); this.sing([1 + i], { vol: .5 }); const n = Math.random() * 6; yield* this.wait(.5); aim(); M.p.set(c.x + Math.cos(n) * .6, c.y + .25, c.z + Math.sin(n) * .6); M.on = true; } else { this.clip('eat'); yield* this.wait(.8); M.on = false; pet.gulp(); pet.excite = 1; this.sfx('joy'); yield* this.wait(1.4); } }
  }
  /** off ahead, a look over the shoulder, and back again round the robot */
  *race() {
    const w = this.w, pet = this.pet, L = this.L, g = this.ctx.guide, h = this.head, d = g && g.distanceTo(this.R) > 5 ? V().subVectors(g, h).setY(0).normalize() : V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let best = null; for (const da of [0, .3, -.3, .6, -.6]) { const q = d.clone().applyAxisAngle(V(0, 1, 0), da), p = h.clone().addScaledVector(q, 5.5 + 2.5 * L).setY(h.y + .35 + .3 * L), r = this.reach(h, p, .3 + .2 * L); if (!best || r - Math.abs(da) * 3 > best.s) best = { s: r - Math.abs(da) * 3, r, q, p }; if (r > 7) break; } if (best.r < 3.5) return;
    const p = h.clone().lerp(best.p, (best.r - .3) / h.distanceTo(best.p)); this.sfx('joy'); yield* this.fly(p, { k: 5, v: 6.5, T: 3.2 }); w.yaw = Math.atan2(best.q.x, best.q.z) + .45 * this.side; this.clip('look_back'); yield* this.wait(.9); this.sfx('curious'); yield* this.until(() => pet.p.distanceTo(this.R) < 2.4 + .6 * L, 3.4);
    if (pet.p.distanceTo(this.R) > 3 + L) { w.yaw = null; w.clip = null; w.stiff = 7; w.maxV = 8 + L; let a = Math.atan2(pet.p.z - this.R.z, pet.p.x - this.R.x); const r = .85 + .55 * L; for (let t = 0; t < 2.6; t += this.dt) { if (pet.p.distanceTo(this.R) < r + 1.4) a += this.dt * 3.3 * this.side; const c = this.head, e = V(this.R.x + Math.cos(a) * r, this.R.y + .95 + .3 * L, this.R.z + Math.sin(a) * r); w.T.lerpVectors(c, e, clamp(this.reach(c, e, .15) / Math.max(.1, c.distanceTo(e)))); yield; } }
  }
  /** into the water and out again */
  *dip() {
    const z = this.z, w = this.w, pet = this.pet, L = this.L, Y = z.waterY; if (Y === undefined) return; const top = Math.max(this.R.y + 1.2, Y + 1.2 + .6 * L), wet = (p) => !z.col.ground(p.x, top, p.z, top - Y + .1) && !(z.vox && z.vox.blocked(V(p.x, top, p.z), V(p.x, Y - .2, p.z))), span = 1.5 + 1.5 * L; let hit = null; this.heading(0); const over = this.head.setY(this.R.y + 2 + .2 * L);
    for (let i = 0; i < 44 && !hit; i++) { const a = this.hd + rnd(-1, 1) * (i < 26 ? 1.1 : 1.9), r = rnd(1.8 + .5 * L, 5.5 + 1.2 * L), A = V(this.R.x + Math.sin(a) * r, Y, this.R.z + Math.cos(a) * r); if (!wet(A)) continue; for (const s of [1, -1, .5, -.5]) { const b = this.hd + Math.PI / 2 * s, B = A.clone().add(V(Math.sin(b) * span, 0, Math.cos(b) * span)); if (!wet(B) || !wet(A.clone().lerp(B, .5))) continue; const up = A.clone().setY(Math.max(Y + .7 + .7 * L, this.R.y + 2 + .2 * L)); if (this.open(over, up, .1 + .1 * L)) { hit = { B, up }; break; } } } if (!hit) { this.cool.dip = this.t + 6; return; }
    yield* this.fly(hit.up, { k: 4.5, v: 5, T: 3, near: .5 + .3 * L }); const from = pet.p.clone(), y0 = from.y - Y, T = 1.5 + .34 * L + .12 * Math.max(0, y0 - 1), deep = .22 + .34 * L, leap = .75 + .75 * L; w.exact = w.wet = true; w.face = null; w.clip = 'swim'; let was = pet.p.y > Y, out = false;
    for (let t = 0; t < T; t += this.dt) { const k = t / T, y = k < .45 ? lerp(y0, -deep, smooth(0, 1, k / .45)) : lerp(-deep, leap, Math.sin((k - .45) / .55 * Math.PI / 2) ** 2 * (1 - .15 * smooth(.85, 1, k))); w.T.set(lerp(from.x, hit.B.x, k), Y + y, lerp(from.z, hit.B.z, k)); const now = pet.p.y > Y; if (now !== was) { was = now; if (z.wet) z.wet.splash(pet.p, .5 + .55 * L); pet.fx.drops(_a.copy(pet.p).setY(Y + .05), now ? 16 : 9, .10 + .16 * L); if (now) out = true; } yield; }
    w.exact = false; w.wet = false; w.T.copy(pet.p).setY(Y + leap + .3); w.stiff = 3; if (out) { this.clip('bonk'); yield* this.wait(.5); pet.fx.drops(pet.p, 12, .08 + .12 * L); yield* this.wait(.8); this.sfx('joy'); this.clip('joy'); yield* this.wait(1); }
  }
  /** a round opening close by, seen from the robot's side of it */
  scan() {
    this.hole = null; let best = 11; for (const q of ROUND) { const [x, y, z, dx, dz] = q, D = Math.hypot(x - this.R.x, z - this.R.z), ahead = ((x - this.R.x) * Math.sin(this.hd) + (z - this.R.z) * Math.cos(this.hd)) / Math.max(.1, D), d = D + 5 * (1 - ahead); if (d > best || ahead < .3 || Math.abs(y - this.R.y) > 6 || (this.seenHole && this.seenHole.has(q))) continue; const p = V(x, y, z), k = Math.sign((x - this.R.x) * dx + (z - this.R.z) * dz) || 1, dir = V(dx * k, 0, dz * k); if (!this.open(this.head, p.clone().addScaledVector(dir, -.7 - .5 * this.L), .1)) continue; best = d; this.hole = { p, d: dir, q }; }
  }
  *peek(h) { this.hole = null; (this.seenHole = this.seenHole || new Set()).add(h.q); const L = this.L, w = this.w, p = h.p.clone().addScaledVector(h.d, -.18 - .56 * L), in_ = h.p.clone().addScaledVector(h.d, 4); yield* this.fly(p, { k: 4, v: 5, T: 3.6, face: in_, near: .25 + .15 * L }); if (this.pet.p.distanceTo(p) > 1 + L) return; this.look(in_); this.clip('peek'); yield* this.wait(1.1); this.sfx('curious'); yield* this.wait(1.4); if (this.quiet) this.sing([1], { vol: .5, echo: .7 }); yield* this.wait(1.9); if (Math.random() < .5) { this.clip('flinch'); this.pet.shy = .6; yield* this.wait(.7); } }
}

/** Alongside a railing, outside it, level with something on the inside: p that thing, out: away from the middle, r: how far the rail is from p.
 *  The whale lies side-on with its left eye beside p, whatever its length. Returns what pet.set('hover') wants. */
export const roost = (p, out, r, len, { up = 0, k = 1.4, slip = 0, lean = 0 } = {}) => { const s = V(-out.z, 0, out.x); return { p: p.clone().addScaledVector(out, r + .35 + .115 * len - lean).addScaledVector(s, .30 * len + slip).add(V(0, .55 + .055 * len + up, 0)), yaw: Math.atan2(-s.x, -s.z), k, lean }; };

/**
 * After the last pour (called from the tower's script, in its own time: numbers are seconds). p: the robot, out: away from the tower, rail: distance to it.
 * It lies along the rail with its eye by the robot. A fin comes over and pushes, gently. It sings, waits, pushes again, looks for a long time, and turns to the sky.
 */
export function* grieve(z, { p, out, rail: r, tap }) {
  const g = z.game, pet = g.pet, rb = g.robot, S = V(-out.z, 0, out.x), at = (o) => pet.set('hover', roost(p, out, r, pet.len, o)), clip = (n) => { if (pet.clip === n) pet.clip = ''; pet.clipT = n; }, eye = V(p.x, p.y + 1.5, p.z);
  let taps = 0; const push = (k) => { if (tap) tap(taps++, k); /* it rocks where it stands, limp: js/zones/vigil.js */ g.audio.burst(500, 2, .01, .05, .05 * k); g.audio.bell(50, .02 * k); return .9; };
  const wide = g.cam.shot && { ...g.cam.shot };
  const near = (a, b, h, a2, b2, h2, fov) => { const c = p.clone().addScaledVector(out, a).addScaledVector(S, b).add(V(0, h, 0)), l = p.clone().addScaledVector(out, a2).addScaledVector(S, b2).add(V(0, h2, 0)); g.cam.cut({ pos: c, quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(c, l, V(0, 1, 0))), fov, push: .035 }); };
  try {
    // so big now. It lowers itself beside the robot to be admired
    pet.gazeAt = eye; pet.glowT = 1; at({ up: .7, k: 1.3, slip: -1.0 }); clip('hover'); yield 3.0;
    // the fin comes over the rail and nudges. The robot rocks, and is still
    clip('reach'); at({ up: .62, slip: -2.5, k: 1.2 }); yield 1.2; near(-2.7, -2.0, .75, 1.0, -.85, 1.40, 56); yield 1.3; yield push(1); yield .3; yield push(.8); yield 2.4;
    // the whole song, for the first time, and nobody to hear it
    if (wide) g.cam.cut(wide); at({ up: .5, slip: -1.4 }); clip('sing'); yield .6; g.cue('song_grown') || g.audio.chirp('answer', 0, 1.8); yield 4.8; clip('hover'); yield 1.8;
    // the light in it sinks. A long look
    pet.glowT = .12; pet.pulse(1.1, 2.4); pet.gazeAt = V(p.x, p.y + 3.4, p.z); at({ up: .5, k: 1.1, slip: -.5, lean: 1.0 }); clip('sad');
    { const c = p.clone().addScaledVector(S, .9).addScaledVector(out, -3.7).add(V(0, .70, 0)), l = p.clone().addScaledVector(out, 1.5).addScaledVector(S, .35).add(V(0, 1.75, 0)), m = new THREE.Matrix4().lookAt(c, l, V(0, 1, 0)); yield 2.4; g.cam.cut({ pos: c, quat: new THREE.Quaternion().setFromRotationMatrix(m), fov: 55, push: .035 }); }
    yield 1.4; g.audio.chirp('sigh', 0, 1.8); yield 3.6; at({ up: 0, k: 3.4, slip: 0, lean: 3.4 }); /* once more, only its chin this time: over the rail, and down on the hat */ yield 1.9; yield push(.8); yield 1.8; at({ up: .1, k: .7, slip: 0, lean: 3.1 }); yield 3.6;
    // and then up. The light comes back, from the inside
    if (wide) g.cam.cut(wide);     pet.gazeAt = p.clone().addScaledVector(out, 8).addScaledVector(S, -9).add(V(0, 16, 0)); yield 1.5; g.sky.strike(g.stage.camera.position, 1.1); pet.pulse(0, 0); pet.glowT = 1.12; pet.gulp(); clip('hover'); at({ up: 1.3, k: 1 }); yield 2.2;
  } finally { pet.gazeAt = null; pet.clipT = null; pet.pulse(0, 0); g.player.p.copy(p); }
}
