// The charge: the Conductor aims at one of its own towers, pours across the arena to it as a stream of shards, seizes it, wrenches it over behind its
// back, where the pillar draws out into a maul, swings that over its head and down towards the middle, and streams home. Each step is a method of Quorum (docs/notes/boss-renderer.md, "The charge").
//
// While `quorum.charging` is true this file sets `position` and `yaw` (the boss leaves its place in the middle of a movement); the game reads them back.
// All lengths in the boss's own metres, like the rest of the renderer: the game divides what it passes in by its scale and multiplies what it reads.
import * as THREE from 'three';
import { clamp01, sstep } from './rig.js';
import { PILLAR } from './pillar.js';
import { EASE, easeOf, easeAt } from './attacks.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), IDLE = {};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), lerp = (a, b, k) => a + (b - a) * k;
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** Seconds, and distances in the boss's own metres. */
export const CHARGE = {
  wind: 1.0, turn: 0.2, rush: 0.6, take: 0.5, heave: 0.5, recover: 0.8, back: 1.0,
  stand: 9,                 // how far short of the tower's middle it stops, on the side of the target: the tower stands before its hands
  haft: 11,                 // from the leading hand to the middle of the head
  rest: 0.16,               // how long the maul stays in the floor after the blow before it bursts
  swing: [[0, 0], [0.43, 0.119], [0.675, 0.364], [0.921, 0.5], [1, 1]],          // Patrick's own curve from the lab's timing panel, 2026-12-28 (was 'gather'): slow up to the top, a breath there, then the last twelfth of the time is the whole way down. the maul's way over the time from `still` to the blow: an easing's name or a curve's points (easeOf in attacks.js)
  pour: [[0, 0], [0.396, 0.119], [0.684, 0.822], [0.854, 0.975], [1, 1]],             // Patrick's own curve from the lab's timing panel, 2026-12-28 (was 'pour'). how far he has come across the floor to the tower over the time of the rush: an easing's name or a curve's points. The rules (game/boss.js) read it too
  pourBack: [[0, 0], [0.09, 0.025], [0.319, 0.051], [0.521, 0.178], [0.684, 0.746], [0.854, 1], [1, 1]],         // Patrick's own curve, 2026-12-28 (was 'pour'). the same for the way back to the middle
  reach: [15, 19],          // the least and the most in front of it that the blow lands: as near to the target as that allows
};
export const COUNTER_PALETTE = { core: [0.45, 0.85, 1.3], voice: [0.35, 0.8, 1.3] };

const P = {
  // drawn back for a moment, then the whole body an arrowhead: trunk low and forward, head at the tip, both arms swept back in a V
  draw: { body: [0, -0.6, -2.0], pelvis: [-4, 0, 0], chest: [4, 0, 0], head: [4, 0, 0], hr: [-8.6, 9.6, -2.6], er: [-0.7, 0.3, -0.6], dr: [-0.5, 0.1, -0.85], nr: [-0.6, 0.4, 0.3], fr: [3, 6], hl: [8.6, 9.6, -2.6], el: [0.7, 0.3, -0.6], dl: [0.5, 0.1, -0.85], nl: [0.6, 0.4, 0.3], fl: [3, 6] },
  coil: { body: [0, -1.9, 3.2], pelvis: [20, 0, 0], chest: [34, 0, 0], head: [-30, 0, 0], hr: [-8.2, 7.2, -2.6], er: [-0.8, 0.5, 0], dr: [-0.42, 0.06, -0.9], nr: [-0.5, 0.8, 0.2], fr: [2, 4], hl: [8.2, 7.2, -2.6], el: [0.8, 0.5, 0], dl: [0.42, 0.06, -0.9], nl: [0.5, 0.8, 0.2], fl: [2, 4] },
  // comes together again already reaching round the tower
  reach: { body: [0, -0.6, 0.6], pelvis: [6, 0, 0], chest: [12, 0, 0], head: [-6, 0, 0], hr: [-3.4, 6.2, 6.2], er: [-1, 0, 0], dr: [0.5, 0.1, 0.86], nr: [0.86, 0, -0.5], fr: [6, 10], hl: [3.4, 8.8, 6.0], el: [1, 0, 0], dl: [-0.5, 0.15, 0.85], nl: [-0.86, 0, -0.5], fl: [6, 10] },
  // both hands on the pillar, low into it; then wrenching it over as it turns away; then wound up, the maul trailing behind its right side
  seize: { body: [0, -1.5, 1.0], pelvis: [4, 0, 0], chest: [8, 0, 0], head: [-6, 0, 0], er: [-1, 0.1, -0.2], el: [1, 0.1, -0.2], nr: [0.9, 0, -0.4], nl: [-0.9, 0, -0.4], fr: [5, 14], fl: [5, 14] },
  wrench: { body: [-0.3, -1.5, 0.2], pelvis: [6, -22, 0], chest: [10, -40, -5], head: [-4, 34, 0], er: [-0.8, 0.3, -0.6], el: [0.6, -0.3, 0.7], nr: [0.4, -0.6, -0.6], nl: [-0.4, -0.7, 0.3], fr: [3, 30], fl: [3, 30] },
  coiled: { body: [-0.5, -1.9, 0.7], pelvis: [12, -20, 0], chest: [12, -44, -8], head: [-12, 56, 0], er: [-0.9, 0.35, -0.2], el: [0.5, -0.5, 0.8], nr: [0, -0.9, -0.3], nl: [0, -0.9, 0.3], fr: [2, 36], fl: [2, 36] },
  wound: { body: [-0.7, -2.5, 0.9], pelvis: [15, -25, 0], chest: [16, -52, -10], head: [-14, 66, 0], er: [-0.9, 0.35, -0.2], el: [0.5, -0.5, 0.8], nr: [0, -0.9, -0.3], nl: [0, -0.9, 0.3], fr: [2, 36], fl: [2, 36] },
  heave: { body: [0, 0.9, -1.6], pelvis: [-8, 0, 0], chest: [-20, 0, 0], head: [-6, 0, 0], er: [-1, 0, 0.2], el: [1, 0, 0.2], nr: [0, 0, -1], nl: [0, 0, -1], fr: [2, 34], fl: [2, 34] },
  smash: { body: [0, -2.4, 3.0], pelvis: [18, 0, 0], chest: [38, 0, 0], head: [-22, 0, 0], er: [-1, 0.4, 0], el: [1, 0.4, 0], nr: [0, -1, 0], nl: [0, -1, 0], fr: [2, 34], fl: [2, 34] },
  after: { body: [0, -2.2, 2.6], pelvis: [16, 0, 0], chest: [33, 0, 0], head: [-14, 0, 0], hr: [-3.4, 3.6, 8.2], er: [-1, 0.4, 0], dr: [0.1, -0.7, 0.7], hl: [3.4, 3.6, 8.2], el: [1, 0.4, 0], dl: [-0.1, -0.7, 0.7] },
};

// where the maul is held: the lower hand, which way the haft points from there, both in the boss's own frame
const HOLD = { G: [-2.4, 6.0, 0.3], D: [-0.16, -0.17, -0.97] }, TOP_Y = 12.4, DOWN_Y = 4.5, HEAD_Y = 3.5, GRIP = 5;      // GRIP: how high on the pillar it takes hold
// where the wrists are, seen from the haft (the leading hand l, and r 2.7 up it), and which way the fingers point: on the pillar, wound up, striking
const HANDS = [{ l: [1.7, 0, -0.9], r: [-1.7, 0, -0.9], dl: [-0.35, 0.1, 0.93], dr: [0.35, 0.1, 0.93] }, { l: [0.5, 0.75, 0.5], r: [-0.5, 0.85, 0.35], dl: [-0.75, -0.5, -0.4], dr: [0.4, -0.7, -0.55] }, { l: [1.1, -0.2, -0.5], r: [-1.1, -0.2, -0.5], dl: [-0.8, 0.2, 0.56], dr: [0.8, 0.2, 0.56] }], ARM_GAP = 2.7;

// The swing is one arc from where the maul formed to the floor, and one number, 0..1, says how far along it is: here that number over the time W. The maul lies still for `still` seconds while he coils,
// and then the whole way, up, over and down, is one push that only ever gets faster (CHARGE.swing). After the curve Patrick drew, 2026-12-26: it waits, then goes quick, no delay at the top.
export const TOP = 0.52; const STILL = 0.4;      // TOP: the share of the way where it goes over the top. STILL: the share of the time it waits if nobody says
const swingOf = (W, still, ease = CHARGE.swing) => { const f = easeOf(ease); return (t) => f(clamp01((t - still) / (W - still))); };
const overAt = (W, still, ease = CHARGE.swing) => still + (W - still) * easeAt(ease, TOP);      // when it is over the top

export { P as CHARGE_POSES };
export const STEPS = {
  chargeWind: { own: true, hold: true, lock: 0, hitSpan: 0, keys: (W) => [[0, IDLE], [W - 0.01, P.draw, [[0, 0], [0.128, 0.941], [0.306, 1], [0.656, 1], [1, 1]]], [W - 0.005, P.coil, 'inOut'], [W, P.coil]],      // Patrick's own timing from the lab's panel (2026-12-28): he is drawn back within 0.15 s and stays so for the whole of the time to counter; the coil is only the last hundredth, as he lets go (was: drawn at 1.15 x the turn, coiled 0.42 of the way from there and held)
    drive({ t, q, opts: o, A }) { if (A.y0 === undefined) { A.y0 = q.yaw; A.d = wrap(o.yaw - q.yaw); } q._own.yaw = wrap(A.y0 + A.d * (1 - (1 - clamp01(t / Math.max(0.01, o.turn))) ** 3)); q._blue = o.glow !== false && t < o.wind; } },
  chargeRush: { own: true, hold: true, lock: 0, hitSpan: 0, keys: (W) => [[0, P.reach], [W, P.reach]] },
  takeTower: { own: true, hold: true, lock: 0, hitSpan: 0, keys: (W) => [[0, IDLE], [W * 0.2, P.seize, 'out'], [W * 0.69, P.wrench, 'inOut'], [W, P.coiled, 'out']] },
  hammerSlam: { own: true, lock: 0, hitSpan: 0, still: (W, o) => o.still ?? W * STILL,
    keys: (W, R, o, w = STEPS.hammerSlam.still(W, o)) => [[0, IDLE], [w, P.wound, 'inOut'], [overAt(W, w, o.swing), P.heave, [[0, 0], [0.167, 0.39], [0.424, 0.602], [0.75, 0.844], [1, 1]]], [W, P.smash, 'in'], [W + 0.09, P.after, 'out'], [W + R * 0.35, P.after], [W + R, IDLE]],
    drive({ t, W, q, opts: o }) { const H = q._hammer; if (!H) return; H.w = 1; const s = H.arc ? H.arc.at(t) : 1, w = STEPS.hammerSlam.still(W, o); H.wound = sstep(0, w, t) * (1 - sstep(0.1, 0.7, s)); H.L = lerp(CHARGE.haft, H.L1, sstep(TOP, 1, s)); H.hands = 1 + sstep(0.08, 0.42, s); H.trail = Math.max(0.3 * sstep(0.05, 0.2, s) * (1 - sstep(0.38, 0.55, s)), sstep(0.55, 0.72, s) * (1 - sstep(W, W + 0.1, t))); if (t < W) return; if (!H.hit) { H.hit = true; q._flash = 1; if (o.shatter !== false) q.shatterTowers({ from: q.slamPoint, strength: 1 }); } if (t >= W + (o.rest ?? CHARGE.rest)) q._burstHammer(); } },
  chargeReturn: { own: true, lock: 0, hitSpan: 0, keys: (W) => [[0, IDLE], [W, IDLE]] },
};

/** The methods this file adds to Quorum. */
export const chargeMethods = {
  /** which tower is meant: its index, or a place { x, z } (the standing tower nearest to it) */
  _towerAt(t) { const S = this.towers.conductor; if (typeof t === 'number') return S[t] || null; let b = null, bd = 9; for (const s of S) { if (s.state !== 'standing') continue; const d = (s.pos.x - t.x) ** 2 + (s.pos.z - t.z) ** 2; if (d < bd) { bd = d; b = s; } } return b; },
  _spot(t) { const s = typeof t === 'number' ? this._towerAt(t) : t; return s ? { x: s.pos ? s.pos.x : s.x, z: s.pos ? s.pos.z : s.z } : null; },
  _step(name, W, R, o) { if (this.form !== 'conductor' || this._dead) return null; this._own = this._own || { x: this.position.x, z: this.position.z, yaw: this.yaw }; return this._begin(name, STEPS[name], { ...o, wind: W, recover: R }); },

  /** 1. Turns to `tower` (index or { x, z }) in `turn` seconds and coils to charge, light blue all over (glow: false leaves the glow to setCounterGlow). onHit when the window closes; the pose holds until the next step. */
  chargeWind(o = {}) { const at = this._spot(o.tower); if (!at) return null; if (this._hammer) this.dropHammer(); return this._step('chargeWind', o.seconds ?? CHARGE.wind, 0, { ...o, turn: o.turn ?? CHARGE.turn, yaw: Math.atan2(at.x - this.position.x, at.z - this.position.z), glow: o.glow }); },

  /** 2. Pours to the tower and forms again right before it, on the side of `target` (default: the middle), facing the tower with its hands out for it. `stand`: how far short of it. `to` { x, z } sets the place instead. `pour`: how it goes over the time, as CHARGE.pour. handle.to is where it will stand. */
  chargeRush(o = {}) {
    const at = this._spot(o.tower), T = o.target || { x: 0, z: 0 }; if (!at && !o.to) return null; let to = o.to; if (!to) { const dx = at.x - T.x, dz = at.z - T.z, l = Math.hypot(dx, dz) || 1, b = o.stand ?? CHARGE.stand; to = { x: at.x - (dx / l) * b, z: at.z - (dz / l) * b }; }
    const W = o.seconds ?? CHARGE.rush, h = this._pour('chargeRush', W, to, o.yaw ?? (at ? Math.atan2(at.x - to.x, at.z - to.z) : Math.atan2(to.x - T.x, to.z - T.z)), o); if (h) h.to = to; return h;
  },
  /** 5. Streams back to `to` (default: the middle) and gathers in its idle pose. Ends the charge: from onDone on, `position` and `yaw` belong to the game again. */
  chargeReturn(o = {}) { const to = o.to || { x: 0, z: 0 }, done = o.onDone; if (this._hammer) this.dropHammer(); return this._pour('chargeReturn', o.seconds ?? CHARGE.back, to, o.yaw ?? Math.atan2(this.target.x - to.x, this.target.z - to.z), { ...o, onDone: (h) => { this._own = null; if (done) done(h); } }); },
  _pour(name, W, to, yaw, o) {
    const from = { x: this.position.x, z: this.position.z }, yaw0 = this.yaw; const h = this._step(name, W, 0, o); if (!h) return null; const own = this._own; this.attack = this._own = null;      // morphTo clears whatever is running
    this.morphTo('conductor', { style: 'pour', seconds: W, pourFrom: from, pourTo: to, pour: o.pour ?? (name === 'chargeRush' ? CHARGE.pour : CHARGE.pourBack) }); this.morph.pourYaw = yaw0; this.attack = h; this._own = Object.assign(own, { x: to.x, z: to.z, yaw }); this.position.set(to.x, 0, to.z); this.yaw = yaw; if (name === 'chargeRush') this._poseCopy(this._cur, { ...this.idle, ...P.reach }); else this._poseCopy(this._cur, this.idle); this._poseCopy(this._from, this._cur); return h;
  },

  /**
   * 3. It takes hold of the tower and wrenches it over, away from `target` (default: the middle), while it turns its back on it: in its grip the pillar draws out into a maul, and is whole as it comes to rest low behind it, on the last frame: the swing sets out from there at once.
   * From the first frame the tower is no longer in getTowers().
   */
  takeTower(o = {}) {
    let s = this._towerAt(o.tower ?? { x: this.position.x, z: this.position.z }); if (!s) { const at = this._spot(o.tower); if (!at) return null; s = this.claimTowers(1)[0]; if (!s) return null; s.k = this._pillarK; s.pos.set(at.x, -0.9, at.z); s.upright = 1; }
    const h = this._step('takeTower', o.seconds ?? CHARGE.take, 0, o); if (!h) return null;
    s.state = 'held'; s.goalDissolve = null; s.dissolve = 0; const T = o.target || { x: 0, z: 0 }, own = this._own, y1 = Math.atan2(T.x - own.x, T.z - own.z), U = this.sim.U, p = s.part;
    const H = this._hammer = { slot: s, w: 0, L: CHARGE.haft, L1: CHARGE.haft, hands: 0, trail: 0, grab: 0, wide: (s.k - 1) * PILLAR.R, fat: Math.min(1.28, 1 + 0.16 * (s.k - 1)), G: V(0, 0, 0), D: V(0, 1, 0), grip: V(0, 0, 0), dir: V(0, 1, 0), head: V(0, 0, 0), axis: V(0, 0, 1), side: V(1, 0, 0).applyAxisAngle(UP, y1), quat: new THREE.Quaternion(), stood: new THREE.Quaternion(), downG: [0, DOWN_Y, 8], downDir: [0, 0, 1],
      from: V(s.pos.x, s.pos.y + GRIP, s.pos.z), to: V(...HOLD.G).applyAxisAngle(UP, y1).add(_a.set(own.x, 0, own.z)), lay: V(...HOLD.D).normalize().applyAxisAngle(UP, y1), y0: own.yaw, turn: 0 };
    H.turn = wrap(y1 - own.yaw); if (H.turn < -0.6) H.turn += Math.PI * 2;      // it turns by its left, so that the maul passes its right side
    this._maulFrame(H); H.stood.copy(H.quat).invert().multiply(_q.setFromUnitVectors(p.axis || UP, UP).premultiply(_q1.setFromAxisAngle(UP, s.yaw || 0))); U.hQ.value.set(H.stood.x, H.stood.y, H.stood.z, H.stood.w); U.hP.value.copy(p.pivot); U.hGrip.value = GRIP; U.hFat.value = H.fat; return h;
  },
  /** the frame of the maul: +Y along the haft, X square to the plane of the swing, Z the long axis of the head */
  _maulFrame(H) { _b.copy(H.side).addScaledVector(H.dir, -H.side.dot(H.dir)).normalize(); _c.crossVectors(_b, H.dir); H.quat.setFromRotationMatrix(_m.makeBasis(_b, H.dir, _c)); H.axis.copy(_c); },
  /** the held tower rides in that frame, gripped at GRIP: what is still pillar and what is already maul move as one */
  _heldTower(p) { const H = this._hammer; p.q.copy(H.quat).multiply(H.stood); p.t.copy(H.grip).addScaledVector(H.dir, -GRIP).sub(p.pivot); },

  /** 4. Swings the maul in one arc (`seconds`, of which it lies still for the first `still` while he coils; `swing`: how it goes from there, as CHARGE.swing) from where it is over the head and down towards `target` (default: the middle). At onHit every standing tower breaks, unless shatter: false; the maul stays where it struck for `rest` seconds and then bursts across the floor. Then `recover` seconds to stand up. handle.point: where it lands, on the floor. */
  hammerSlam(o = {}) {
    const T = o.target || { x: 0, z: 0 }, W = o.seconds ?? CHARGE.heave, R = o.recover ?? CHARGE.recover, h = this._step('hammerSlam', W, R, o); if (!h) return null; const H = this._hammer, own = this._own; own.yaw = this.yaw = Math.atan2(T.x - own.x, T.z - own.z);
    const d = Math.hypot(T.x - own.x, T.z - own.z), reach = Math.min(CHARGE.reach[1], Math.max(CHARGE.reach[0], d)); this.slamPoint = (this.slamPoint || V(0, 0, 0)).set(own.x + Math.sin(own.yaw) * reach, 0, own.z + Math.cos(own.yaw) * reach); h.point = this.slamPoint;
    if (H) { const y = HEAD_Y - DOWN_Y, gz = Math.min(8.4, Math.max(4.6, reach - CHARGE.haft + 0.1)), z = reach - gz, l = Math.hypot(y, z); H.downG = [0, DOWN_Y, gz]; H.downDir = [0, y / l, z / l]; H.L1 = l;
      _q.setFromAxisAngle(UP, -own.yaw); const G = V(0, 0, 0).copy(H.grip).sub(this.position).applyQuaternion(_q), D = V(0, 0, 0).copy(H.dir).applyQuaternion(_q); H.arc = { at: swingOf(W, STEPS.hammerSlam.still(W, o), o.swing), G, x: D.x, a0: Math.atan2(D.z, D.y), a1: Math.atan2(z / l, y / l) }; } return h;
  },

  /** The whole movement, one step after the other. o: tower, target, wind, turn, rush, take, heave, still, recover, back (seconds), swing, pour, pourBack, glow, and onStep(name, handle), onHit(point), onDone. Returns { step, handle, cancel() }. */
  chargeAll(o = {}) {
    const run = { step: '', handle: null, done: false, cancel: () => { run.done = true; if (run.handle) run.handle.cancel(); } }, at = this._spot(o.tower), T = o.target; if (!at) return null;
    const go = (name, f) => { if (run.done) return; run.step = name; run.handle = f(); if (!run.handle) { run.done = true; return; } if (o.onStep) o.onStep(name, run.handle); }, S = (k) => o[k];
    go('wind', () => this.chargeWind({ tower: at, seconds: S('wind'), turn: S('turn'), glow: o.glow, onDone: () => go('rush', () => this.chargeRush({ tower: at, target: T, seconds: S('rush'), pour: S('pour'), onDone: () => go('take', () => this.takeTower({ tower: at, seconds: S('take'), onDone: () =>
      go('slam', () => this.hammerSlam({ target: T, seconds: S('heave'), still: S('still'), swing: S('swing'), recover: S('recover'), onHit: () => { if (o.onHit) o.onHit(this.slamPoint); }, onDone: () => go('back', () => this.chargeReturn({ to: T, seconds: S('back'), pour: S('pourBack'), onDone: () => { run.done = true; if (o.onDone) o.onDone(); } })) })) })) })) }));
    return run;
  },

  /** 6. A standing tower breaks: it cracks into pieces that are thrown out, fall, lie a moment and are drawn back into the swarm. from: { x, z } the blow comes from there (the pieces fly away from it); strength 1. */
  shatterTower(i, o = {}) { const s = this.towers[this.form][i]; if (!s || (s.state !== 'standing' && s.state !== 'held')) return false; this._shatter(s, o.strength ?? 1, o.from); return true; },
  /** Every standing tower at once. Returns how many. */
  shatterTowers(o = {}) { let n = 0; this.towers[this.form].forEach((s, i) => { if (s.state === 'standing' && this.shatterTower(i, o)) n++; }); return n; },
  _shatter(s, k, from) { s.part.burst = k; s.state = 'broken'; s.wait = 1.4; s.from = null; s.placed = false; s.dissolve = s.goalDissolve = 1; if (from) this.sim.U.burstC.value.set(from.x, 0, from.z, 1); else if (k > 0) this.sim.U.burstC.value.w = 0; },
  _burstHammer() { const H = this._hammer; if (!H) return; this._hammer = null; this._letGo(); this._shatter(H.slot, -1, this.slamPoint); },
  /** It loses its hold: the maul falls apart where it is. */
  dropHammer() { const H = this._hammer; if (!H) return; this._hammer = null; this._letGo(); this._shatter(H.slot, 0.55); },
  _letGo() { const c = this.sim.U.ch[0]; c.w.value = 0; c.mode.value = 0; this.sim.U.hTrail.value = 0; },

  /** before the arms are solved: where the maul is now, and the hands on it. G and D are the grip and the way of the haft in the boss's own frame, grip and dir the same in the world. */
  _hammerPose(h, pose) {
    const H = this._hammer, K = h && h.name === 'hammerSlam' && H.arc, own = this._own; if (h && h.name === 'takeTower' && own) {
      const u = clamp01(h.t / h.wind), x = clamp01((u - 0.17) / 0.83), over = sstep(0, 1, x ** 1.25);      // it tips slowly, falls, and is caught softly
      H.grab = sstep(0, 0.16, u); H.w = clamp01((u - 0.12) / 0.86); H.hands = sstep(0.37, 0.92, u); own.yaw = this.yaw = wrap(H.y0 + H.turn * sstep(0.24, 0.98, u));
      H.grip.lerpVectors(H.from, H.to, sstep(0.12, 1, u)); H.grip.y += 0.7 * Math.sin(Math.PI * sstep(0.12, 1, u));
      _q.setFromUnitVectors(UP, H.lay); H.dir.copy(UP).applyQuaternion(_q1.identity().slerp(_q, over)); H.dir.normalize();
      _q.setFromAxisAngle(UP, -this.yaw); H.G.copy(H.grip).sub(this.position).applyQuaternion(_q); H.D.copy(H.dir).applyQuaternion(_q);
    } else {
      if (K) {      // the haft turns evenly with s, from low behind over the head to the floor; the hands rise and sink with it, come to the middle on the way up and go forward on the way down
        const s = K.at(h.t), a = lerp(K.a0, K.a1, s), side = 1 - sstep(0, 0.5, s), [, y1, z1] = H.downG;
        H.G.set(K.G.x * side, lerp(K.G.y, y1, s) + (TOP_Y - lerp(K.G.y, y1, 0.5)) * Math.sin(Math.PI * s), lerp(K.G.z, z1, sstep(0.4, 1, s))); H.D.set(K.x * side, Math.cos(a), Math.sin(a)).normalize();
      }
      _q.setFromAxisAngle(UP, this.yaw); H.grip.copy(H.G).applyQuaternion(_q).add(this.position); H.dir.copy(H.D).applyQuaternion(_q);
    }
    this._maulFrame(H); H.head.copy(H.grip).addScaledVector(H.dir, H.L);
    const i = Math.min(1, Math.floor(H.hands)), a = i || !H.wide ? HANDS[i] : { ...HANDS[0], l: [1.7 + 0.75 * H.wide, 0, -0.9 - 0.55 * H.wide], r: [-1.7 - 0.75 * H.wide, 0, -0.9 - 0.55 * H.wide] }, b = HANDS[i + 1], f = H.hands - i, G = H.G, D = H.D, g = H.grab, put = (n, m, up) => { for (let j = 0; j < 3; j++) pose[n][j] = lerp(pose[n][j], lerp(a[m][j], b[m][j], f) + (up == null ? 0 : [G.x, G.y, G.z][j] + [D.x, D.y, D.z][j] * up), g); };
    put('hl', 'l', 0); put('hr', 'r', ARM_GAP); put('dl', 'dl'); put('dr', 'dr');
  },
  /** after them: the maul handed to the simulation */
  _hammerSolve() {
    const H = this._hammer, c = this.sim.U.ch[0], q = H.quat; H.slot.part.bits |= 1; c.mode.value = 2; c.frac.value = 0; c.stagger.value = 0.7; c.centre.value.copy(H.grip); c.quat.value.set(q.x, q.y, q.z, q.w); c.size.value.set(1 - 0.06 * (H.wound || 0), H.L, 1 - 0.06 * (H.wound || 0)); c.via.value.set(0, 0, 0); c.heat.value = 0.12 + 0.25 * Math.sin(Math.PI * Math.min(1, H.w)) + 0.4 * (H.wound || 0); c.w.value = Math.max(0.002, H.w); this.sim.U.hTrail.value = H.trail;
  },
  /** death in the middle of a charge: everything drops from where it is, a stream too */
  _fallOut() { const m = this.morph; if (m && m.pour) { const k = m.way.at(m.t); this.position.set(lerp(m.pour[0].x, m.pour[1].x, k), 0, lerp(m.pour[0].z, m.pour[1].z, k)); if (k < 0.5) this.yaw = m.pourYaw; this.morph = null; this.sim.U.morphOn.value = 0; } this._own = null; this.cancelAttack(); },
  /** cut short in mid-stream: it comes together where the head of the stream is */
  _stopPour() { const m = this.morph; if (!m || m.style !== 'pour') return; const k = m.way.at(m.t), x = lerp(m.pour[0].x, m.pour[1].x, k), z = lerp(m.pour[0].z, m.pour[1].z, k); this.position.set(x, 0, z); this.morphTo('conductor', { style: 'flow', seconds: 0.55, swirl: 0.2, curl: 0.6, arc: 0.4, stagger: 0.35, centre: V(x, 0, z) }); },
};
/**
 * The way of a pour, from its easing. at(t): how far the head of the stream has come at time t (0..1). The shards have a formula of their own in the simulation, made to go with EASE.pour: clock(t) is
 * the time to give it, so that the stream is where `at` says; and it always comes to its end, however late he arrives. tail(t): where the end of the stream is.
 */
export const pourWay = (ease = 'pour') => {
  const f = easeOf(ease), old = EASE.pour, tail = (g) => (t) => old(Math.max(0, g(t) - 0.22)), same = (t) => t; if (ease === 'pour') return { at: f, clock: same, tail: tail(same) };
  const go = easeAt(ease, 1e-5), there = easeAt(ease, 1 - 1e-5);      // when he leaves and when he is there
  const clock = (t) => { const y = clamp01(f(t)); return clamp01(Math.max(t ** 6, t <= go ? 0.08 * (t / Math.max(go, 1e-6)) : t >= there ? 0.8 + 0.2 * ((t - there) / Math.max(1 - there, 1e-6)) : 0.08 + 0.72 * (0.5 - Math.sin(Math.asin(1 - 2 * y) / 3)))); };
  return { at: f, clock, tail: tail(clock) };
};
