// The Conductor's poses and timed attacks. Poses are in the boss's own space (metres, facing +Z, its right hand at -X).
//   body    [x, y, z]            moves the whole upper body (the braid below the waist stretches to follow)
//   pelvis, chest, head [x,y,z]  degrees; +X leans forward, +Y turns towards the boss's left (+X)
//   hr / hl wrist position       er / el which way the elbow swings     dr / dl where the fingers point     nr / nl where the palm faces
//   fr / fl [spread, curl]       degrees
// Anything a pose leaves out stays as the idle has it.
import * as THREE from 'three';
import { clamp01, sstep } from './rig.js';

/** How a movement goes from one key to the next: the share of the way done at each share of the time. */
export const EASE = {
  linear: (x) => x, inOut: (x) => x * x * (3 - 2 * x), in: (x) => x * x, in3: (x) => x * x * x, out: (x) => 1 - (1 - x) * (1 - x), out3: (x) => 1 - (1 - x) ** 3,
  snap: (x) => x ** 1.35, brake: (x) => 1 - (1 - x) ** 1.35,      // off at once and still faster; at full pace nearly to the end, then stopped
  gather: (x) => x ** 1.8,      // slower off the mark and harder at the end: the hammer's swing
  pour: (x) => { const u = clamp01((x - 0.08) / 0.72); return u * u * (3 - 2 * u); },      // the way across the floor in a charge: a moment before it sets out, and there with a fifth of the time left, in which the last of the stream comes in
  settle: (x) => sstep(0.3, 0.93, x), lift: (x) => sstep(0, 0.85, x), drop: (x) => x ** 2.3, crumble: (x) => 1 - (1 - x) ** 1.75,      // the giant tower (doom.js)
  back: (x) => { const m = x - 1; return 1 + 2.2 * m * m * m + 1.2 * m * m; },
};
const curves = new WeakMap();
/** The function of an easing: a name in EASE, or a curve drawn by hand (the lab's timing panel): its points [[time, progress], ...] from [0, 0] to [1, 1], which never go back. */
export const easeOf = (e) => { if (!Array.isArray(e)) return EASE[e || 'inOut']; let f = curves.get(e); if (!f) curves.set(e, (f = curveOf(e))); return f; };
/** one smooth line through the points that never overshoots them and lies flat between two of the same height (Fritsch and Carlson) */
function curveOf(p) {
  const n = p.length - 1, h = [], d = [], m = []; for (let i = 0; i < n; i++) { h[i] = Math.max(1e-6, p[i + 1][0] - p[i][0]); d[i] = (p[i + 1][1] - p[i][1]) / h[i]; }
  for (let i = 1; i < n; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  const end = (a, b, ha, hb) => (a <= 0 ? 0 : Math.max(0, Math.min(3 * a, ((2 * ha + hb) * a - ha * b) / (ha + hb)))); m[0] = n > 1 ? end(d[0], d[1], h[0], h[1]) : d[0]; m[n] = n > 1 ? end(d[n - 1], d[n - 2], h[n - 1], h[n - 2]) : d[0];
  return (x) => { if (x <= 0) return p[0][1]; if (x >= 1) return p[n][1]; let i = 0; while (i < n - 1 && x >= p[i + 1][0]) i++; const s = clamp01((x - p[i][0]) / h[i]), s2 = s * s, s3 = s2 * s; return p[i][1] * (2 * s3 - 3 * s2 + 1) + p[i + 1][1] * (3 * s2 - 2 * s3) + h[i] * (m[i] * (s3 - 2 * s2 + s) + m[i + 1] * (s3 - s2)); };
}
/** when an easing has come as far as y */
export const easeAt = (e, y) => { const f = easeOf(e); let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(m) < y) a = m; else b = m; } return (a + b) / 2; };
const HANDS = { hr: 1, hl: 1 }, UNIT = { er: 1, el: 1, dr: 1, dl: 1, nr: 1, nl: 1 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion();

/** out = pose a -> pose b by k. `idle` fills the gaps; `S` holds the shoulders, so hands travel on arcs round them. */
export function mixPose(out, a, b, k, idle, S) {
  for (const n in idle) {
    const x = a[n] || idle[n], y = b[n] || idle[n], o = out[n];
    if (HANDS[n]) {
      const c = S[n]; _a.set(x[0], x[1], x[2]).sub(c); _b.set(y[0], y[1], y[2]).sub(c); const la = _a.length(), lb = _b.length(); _a.normalize(); _b.normalize();
      _q.setFromUnitVectors(_a, _b); _q1.identity().slerp(_q, k); _a.applyQuaternion(_q1).multiplyScalar(la + (lb - la) * k).add(c); o[0] = _a.x; o[1] = _a.y; o[2] = _a.z;
    } else for (let i = 0; i < x.length; i++) o[i] = x[i] + (y[i] - x[i]) * k;
    if (UNIT[n]) { const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; }
  }
  return out;
}
/** keys: [[seconds, pose, ease into it (see easeOf)], ...] */
export function evalKeys(out, keys, t, idle, S) {
  let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], k = b[0] > a[0] ? clamp01((t - a[0]) / (b[0] - a[0])) : 1;
  return mixPose(out, a[1], b[1], easeOf(b[2])(k), idle, S);
}

const IDLE = {};
const P = {
  // rake: the claw goes out and back, then across the floor in front, right to left. The hand and the claws carry on the line of the forearm all the way (within some 40 degrees): forward in the wind-up, across him towards
  // his other arm at the end
  rakeWind: { body: [0.6, -0.3, -0.6], pelvis: [-4, -16, 3], chest: [-6, -34, 5], head: [6, 34, 0], hr: [-9.2, 9.4, -2.6], er: [-0.5, -0.4, -0.8], dr: [-0.75, 0.25, 0.6], nr: [0.6, -0.1, 0.8], fr: [9, 6], hl: [6.8, 8.6, 3.4] },
  rakeIn: { body: [-0.4, -1.9, 1.6], pelvis: [12, -8, 0], chest: [22, -22, 4], head: [-10, 22, 0], hr: [-7.6, 2.9, 5.6], er: [-1, 0.2, -0.2], dr: [-0.1, -0.55, 0.83], nr: [0.95, -0.1, 0.1], fr: [12, 10], hl: [6.2, 8.8, 0.8] },
  rakeMid: { body: [0, -2.4, 2.4], pelvis: [16, 6, 0], chest: [28, 10, 0], head: [-18, -4, 0], hr: [-1.6, 2.4, 9.2], er: [-1, 0.4, 0], dr: [0.72, -0.45, 0.53], nr: [0.55, -0.1, -0.83], fr: [13, 14], hl: [6.6, 9.2, -1.8] },
  rakeOut: { body: [0.6, -1.7, 1.6], pelvis: [12, 16, -2], chest: [18, 38, -5], head: [-10, -26, 0], hr: [5.2, 3.6, 7.2], er: [-0.6, 0.6, 0.6], dr: [0.86, -0.22, -0.46], nr: [-0.45, -0.1, -0.88], fr: [8, 14], hl: [7.6, 8.4, -3.6] },
  // downbeat: both arms thrown up, forearms gone, then the whole trunk drives down
  beatUp: { body: [0, 0.5, -0.9], pelvis: [-8, 0, 0], chest: [-17, 0, 0], head: [-14, 0, 0], hr: [-3.6, 15.6, 2.2], er: [-0.9, -0.2, -0.3], dr: [0.2, 0.95, 0.2], nr: [0.6, 0, 0.8], hl: [3.6, 15.6, 2.2], el: [0.9, -0.2, -0.3], dl: [-0.2, 0.95, 0.2], nl: [-0.6, 0, 0.8] },
  beatDown: { body: [0, -1.4, 0.4], pelvis: [10, 0, 0], chest: [24, 0, 0], head: [-16, 0, 0], hr: [-3.0, 4.2, 6.4], er: [-0.9, 0.3, 0], dr: [0.1, -0.8, 0.6], nr: [0.4, -0.5, -0.8], hl: [3.0, 4.2, 6.4], el: [0.9, 0.3, 0], dl: [-0.1, -0.8, 0.6], nl: [-0.4, -0.5, -0.8] },
  // raise: the left hand dips, gathers, and lifts the tower out of the flock
  raiseDip: { body: [0.2, -0.7, 0.5], pelvis: [3, 8, 0], chest: [9, 16, -3], head: [12, 6, 0], hl: [7.2, 6.0, 5.2], el: [1, -0.1, -0.5], dl: [0.2, 0.25, 0.95], nl: [-0.1, 1, 0.1], fl: [2, 22] },
  raiseUp: { body: [-0.2, 0.7, -0.4], pelvis: [-4, -6, 0], chest: [-14, -8, 4], head: [-22, -4, 0], hl: [5.6, 16.0, 3.0], el: [1, -0.3, 0.1], dl: [0.12, 0.92, 0.36], nl: [-0.3, 0.3, 0.9], fl: [9, -10], hr: [-6.6, 4.8, 1.6] },
  raiseThrow: { body: [0, -0.7, 0.9], pelvis: [6, 2, 0], chest: [17, 4, 0], head: [4, 0, 0], hl: [6.4, 8.6, 7.0], el: [1, 0, 0], dl: [0.05, -0.35, 0.95], nl: [0, -0.95, -0.35], fl: [8, 8] },
  // lance: the right arm draws back like a bow and its forearm becomes the bolt
  lanceDraw: { body: [0.3, -0.2, -0.5], pelvis: [-2, -18, 0], chest: [-3, -34, 0], head: [2, 44, 0], hr: [-7.6, 8.8, 1.6], er: [-0.3, -0.5, -0.8], dr: [0.15, -0.12, 0.98], nr: [0.9, 0, -0.1], hl: [3.6, 9.2, 7.6], el: [1, -0.3, 0], dl: [-0.4, 0.3, 0.86], nl: [-0.9, 0, -0.4] },
  lanceFire: { body: [-0.3, -0.7, 1.1], pelvis: [6, 10, 0], chest: [10, 30, 0], head: [2, -26, 0], hr: [-3.4, 7.8, 8.2], er: [-0.8, -0.5, 0], dr: [0.05, -0.12, 0.99], nr: [0.9, 0, 0], hl: [8.4, 8.8, -1.8], el: [1, 0, -0.4] },
  // bar: both arms straight out to the sides, low, along the two beams that turn with him
  barDraw: { body: [0, -0.9, -0.3], pelvis: [4, 0, 0], chest: [14, 0, 0], head: [-8, 0, 0], hr: [-4.6, 5.4, 4.2], er: [-0.9, -0.1, -0.4], dr: [0.6, -0.2, 0.75], nr: [0.4, 0, 0.9], hl: [4.6, 5.4, 4.2], el: [0.9, -0.1, -0.4], dl: [-0.6, -0.2, 0.75], nl: [-0.4, 0, 0.9] },
  barOut: { body: [0, 0.2, 0], pelvis: [-3, 0, 0], chest: [-8, 0, 0], head: [-6, 0, 0], hr: [-9.0, 5.2, 0.3], er: [-0.3, 0.8, -0.5], dr: [-0.97, -0.25, 0], nr: [0, 0, 1], hl: [9.0, 5.2, 0.3], el: [0.3, 0.8, -0.5], dl: [0.97, -0.25, 0], nl: [0, 0, 1] },
  // stunned: strings cut
  slump: { body: [0, -2.0, 0.8], pelvis: [14, 3, 5], chest: [28, 5, 7], head: [30, 10, 8], hr: [-4.6, 2.4, 4.4], er: [-1, 0.2, -0.2], dr: [0.05, -0.75, 0.65], hl: [5.0, 2.8, 4.0], el: [1, 0.2, -0.2], dl: [-0.1, -0.8, 0.55], nl: [-0.2, -0.4, -0.9] },
};
export const POSES = P;

const ARM = (sd) => ['forearm_' + sd, 'hand_' + sd, ...[0, 1, 2, 3, 4].flatMap((i) => ['finger_' + sd + i, 'finger_' + sd + i + '_tip'])];

/**
 * Each attack: wind (seconds of wind-up, the hit lands at its end), recover (seconds back to idle), lock (share of the
 * wind-up after which the body stops turning to the target), keys(W, R) and an optional drive(c): called every frame with
 * { t, W, R, q (the Quorum), target (world), A (scratch that lives as long as the attack) }.
 */
export const ATTACKS = {
  // hitSpan: the claw keeps cutting this long after the hit moment. chase: how eagerly the shards follow the bones (1.1 in the other attacks): in the swing they must keep up, or the arm arrives a tenth of a second after its own light. It is tied to the swing's first and last key
  rake: { wind: 1.25, recover: 1.1, lock: 0.75, hitSpan: 0.3, chase: (t, W, K) => 1.1 + 4.4 * sstep(K[2][0] - 0.04, K[2][0], t) * (1 - sstep(K[5][0] + 0.05, K[5][0] + 0.23, t)),
    // Patrick's own timing from the lab's panel (2026-12-28): he reaches the wind-up 0.3 s before the hit and holds it until 0.15 s before; from there the claw gathers along the curve (slow for the first third, fastest through the middle) down to the hit, and is across him 0.07 s after it. He holds that end for 0.17 s more. Before the panel: a 0.13 s snap from 0.06 s before the hit
    keys: (W, R) => [[0, IDLE], [W * 0.7816, P.rakeWind, 'inOut'], [W - 0.1489, P.rakeWind, 'linear'], [W, P.rakeIn, [[0, 0], [0.333, 0.072], [0.517, 0.258], [0.774, 0.742], [1, 1]]], [W + 0.03, P.rakeMid, 'linear'], [W + 0.07, P.rakeOut, 'brake'], [W + 0.239, P.rakeOut], [W + 0.3 + R, IDLE]] },

  downbeat: { wind: 1.5, recover: 1.3, lock: 0.8, hitSpan: 0,
    // Patrick's own timing from the lab's panel (2026-12-28): he gathers upwards slowly and is up late (was up at 0.45 W, easing out), and of the way down nearly two thirds are in the last fiftieth of its time (was 'in')
    keys: (W, R) => [[0, IDLE], [W * 0.5654, P.beatUp, 'in3'], [W * 0.84, P.beatUp], [W, P.beatDown, [[0, 0], [0.25, 0.016], [0.753, 0.136], [0.983, 0.381], [1, 1]]], [W + R * 0.3, P.beatDown], [W + R, IDLE]],
    drive({ t, W, R, q, target, A }) {
      const c = q.sim.U.ch[0]; if (!A.on) { A.on = true; A.h = 5.2; A.d = 7.4; A.s = q.rig.at('head', _a.set(0, 12, 1), new THREE.Vector3()).clone(); }
      for (const n of [...ARM('r'), ...ARM('l')]) { const p = q.rig.part(n); if (p) p.bits |= 1; }
      c.mode.value = 0; c.frac.value = 0.05; c.stagger.value = 0.7; c.size.value.set(A.d, A.h, A.d);
      const up = 8.5, fall = clamp01((t - W * 0.84) / (W * 0.16)), y = up + 1.4 * sstep(0.5, 0.84, t / W) - (up + 1.4) * fall * fall * fall;
      const dx = target.x - q.position.x, dz = target.z - q.position.z, far = Math.hypot(dx, dz) || 1, back = Math.min(4.6, far * 0.5) * (1 - fall * fall) / far;      // it gathers over his hands and is thrown forward as it comes down, so that it lands clear of him, turned as he is
      c.centre.value.set(target.x - dx * back, Math.max(y, 0) + A.h * 0.5 + 0.1, target.z - dz * back); const a = t < W ? 0.5 * (1 - fall) : 0; _q.setFromAxisAngle(_a.set(0, 1, 0), Math.atan2(dx, dz) + a); c.quat.value.set(_q.x, _q.y, _q.z, _q.w);
      c.via.value.set(0, 2.5, 0); c.heat.value = 0.35 * sstep(0.6, 0.84, t / W) + 1.2 * Math.exp(-Math.max(0, t - W) * 5) * (t >= W ? 1 : 0);
      c.w.value = t < W ? sstep(0.18, 0.72, t / W) : 1 - sstep(0.22, 0.85, (t - W) / R);
      if (t >= W && !A.hit) { A.hit = true; q.sim.hit(_a.set(target.x, 0.4, target.z), 5.5, 9, 0.5, 0.3); }
    } },

  raise: { wind: 1.9, recover: 1.0, lock: 1, hitSpan: 0,
    keys: (W, R, o = {}) => { const g = o.stagger || 0, n = g && o.towers ? o.towers.length - 1 : 0, E = W + g * n, more = []; for (let i = 1; i <= n; i++) more.push([W + g * i - 0.0581, P.raiseUp, [[0, 0], [0.274, 0.331], [0.469, 0.78], [0.757, 0.958], [1, 1]]], [W + g * i + 0.2059, P.raiseThrow, [[0, 0], [0.521, 0.076], [0.708, 0.246], [0.798, 0.788], [1, 1]]]);      // stagger: seconds between towers, with a throw for each
      // Patrick's own timing from the lab's panel (2026-12-28), tuned on two towers 0.7 s apart: the first throw hangs and then goes all at once (was 'in'); for each further tower the arm is back up just as that tower lands and its throw ends 0.2 s after it (was: up at 0.55 of the gap, the throw on the landing)
      return [[0, IDLE], [W * 0.2, P.raiseDip, 'out'], [W * 0.62, P.raiseUp, 'inOut'], [W * 0.86, P.raiseUp], [W, P.raiseThrow, [[0, 0], [0.25, 0.063], [0.764, 0.153], [0.934, 0.517], [1, 1]]], ...more, [E + R * 0.3, P.raiseThrow], [E + R, IDLE]]; },
    drive({ t, W, q, A, opts }) {          // the towers' shards stream down out of the whirlwind and each pillar grows from the floor on its spot; the upper half crashes down onto it, and it is whole at the hit moment
      if (!A.on) { A.on = true; const spots = opts.towers || [q.attackTarget]; A.slots = q.claimTowers(spots.length); A.slots.forEach((s, i) => { s.from = 'raise'; s.goal = spots[i % spots.length]; s.yaw = Math.random() * 6.28; }); }
      const hand = q.rig.at('hand_l', q.rig.arms.l ? q.rig.arms.l.hand0 : _a.set(8, 11, 2), _b); q.sim.U.streamVia.value.copy(hand).y += 2.4; q.sim.U.useVia.value = 1;
      const g = opts.stagger || 0; let i = 0;
      for (const s of A.slots) {
        const at = t - g * i++, k = at / W; if (s.from !== 'raise') continue;
        if (k < 0.1) { s.dissolve = Math.min(1, s.dissolve + 0.16); continue; }
        if (!s.placed) { s.placed = true; s.k = q._pillarK; s.dissolve = 1; s.upright = 1; s.pos.set(s.goal.x, -0.9, s.goal.z); }
        const last = clamp01((k - 0.8) / 0.2); s.dissolve = 1 - 0.7 * sstep(0.1, 0.84, k) - 0.3 * last * last;
        if (at >= W && s.state !== 'standing') { s.state = 'standing'; s.dissolve = 0; q.sim.hit(_a.set(s.pos.x, 0.6, s.pos.z), 3.6 + (s.k - 1) * 1.5, 7, 0.5, 0.45); }
      }
      if (t >= W + g * (A.slots.length - 1)) q.sim.U.useVia.value = 0;
    } },


  lance: { wind: 1.1, recover: 1.0, lock: 0.7, hitSpan: 0.15,
    keys: (W, R) => [[0, IDLE], [W * 0.55, P.lanceDraw, 'out'], [W * 0.92, P.lanceDraw], [W + 0.06, P.lanceFire, 'in'], [W + R * 0.35, P.lanceFire], [W + R, IDLE]],
    drive({ t, W, R, q, target, A, opts }) {
      const c = q.sim.U.ch[1], L = opts.length ?? 42; for (const n of ARM('r')) { const p = q.rig.part(n); if (p) p.bits |= 2; }
      const el = q.rig.at('upper_arm_r', q.rig.arms.r ? q.rig.arms.r.F.pivot : _a.set(-5.8, 6.1, 1.3), _a); if (t < W || !A.o) { A.o = (A.o || new THREE.Vector3()).copy(el); A.d = (A.d || new THREE.Vector3()).copy(target).setY(1.1).sub(el).normalize(); }
      const out = sstep(0, 0.09, t - W), back = sstep(0.3, 0.8, (t - W) / R);
      c.mode.value = 1; c.frac.value = 0.05; c.stagger.value = 0.5; c.centre.value.copy(A.o); _q.setFromUnitVectors(_b.set(0, 0, 1), A.d); c.quat.value.set(_q.x, _q.y, _q.z, _q.w);
      c.size.value.set(1.15 - 0.55 * out, 1, 8.5 + (L - 8.5) * out); c.twist.value = t * 9 + sstep(0.4, 1, t / W) * 14; c.via.value.set(0, 1, 0);
      c.heat.value = 0.25 + 0.75 * sstep(0.6, 1, t / W) * (1 - back); c.w.value = t < W ? sstep(0.12, 0.6, t / W) : 1 - back;
    } },
};
