// The end of the first phase: one tower larger than everything in the arena. It is made in two parts, by two calls.
//   doomRaise   his last cast. The Conductor stands in the middle, bows and heaves, and all that flies round him (the whirlwind and the loose towers, 33,800 shards) is drawn up into the shaft,
//               foot first. It hangs over him, foot 15 m up in the game, and it is not finished: the shaft ends in a broken edge, for the drones that are missing are his own body
//   doomFinish  nobody stopped him. His body comes apart, from the hands, the head and the coat inwards, and streams up round the shaft (the other 31,700 shards) into the shoulders, the steps and
//               the claws at the very top; the core follows close behind and is set between the claws as the last piece, and the light runs down the whole tower. Then it falls: straight down on the
//               middle, the foot at the given time; all of it is ground away on the floor and flung out until the floor is one even spread of pieces, and the core hangs low over the middle of it
// It stays so until reset().
//
// A shard's place in it is fixed here once (doomPlaces) and kept in the same buffer as the places of the wide pillars; the way there, the grinding down, the wreck and the death are in the simulation's
// pass (sim.js, `U.dm*`). Lengths in the boss's own metres: the game draws them at 0.7.
import * as THREE from 'three';
import { uniform, float, vec3, vec4, max, min, mix, abs, length, smoothstep, saturate, positionLocal, uint, hash, instanceIndex, floor, fract, round, atan, sin, cos, pow, exp, select, normalize } from 'three/tsl';
import { clamp01, sstep } from './rig.js';
import { easeOf } from './attacks.js';
import { irand, qmul, qAxisAngle, qnlerp, rndDir } from './tsl.js';
import { swarmFloor } from './swarm.js';

export const DOOM = {
  R: 12, SHAFT: 10.4,        // radius to the corners at the foot, and of the shaft
  CROWN: 44,                 // height at which the part ends that the whirlwind builds, in a broken edge up to 7 higher. From there up it is his body
  SHOULDER: 52,              // the shaft ends and the steps begin
  H: 70,                     // the last step's top, where the claws stand
  SEAT: 73.4,                // the middle of the core between them
  HOVER: 22,                 // height of the foot over the floor while it hangs. Patrick 2026-12-26: well clear of his hands (was 14.6, resting on them): they are drones, he need not touch it
  LIFT: 2.2,                 // how far it is heaved up before it comes down
  LEAD: 3.4,                 // rad the drones of his body and the core wind round the shaft on their way up
  SPREAD: 56,                // radius of the wreck: the floor ends there
  REST: 4.6,                 // height at which the core comes to rest over it
  seconds: 8.5,              // doomRaise, unless the caller says
  hang: 0.42,                // share of the drop before it starts to fall
  grind: 1.15,               // s it takes to run down into the floor after the foot has struck
  // How the tower moves: each an easing's name or a curve's points (easeOf in attacks.js), to be tuned in the lab (lab/boss.html?tune=doomFinish and doomRaise)
  build: 'linear',           // how much of it is there, over the raise
  rise: 'settle',            // the last 1.4 it rises to where it hangs, over the raise
  apart: 'linear',           // how many of the drones of his body have left, from the first to the last
  carry: 'inOut',            // the core's way up, from his chest to its place
  heave: 'lift',             // up by LIFT, over the first share (`hang`) of the drop
  fall: 'drop',              // down to the floor, over the rest of the drop
  crumble: 'crumble',        // the tower run down into the floor, over `grind`
};
/** When things happen in doomFinish, in s from its start: the first drone leaves and the last is in its place; the core leaves and is in its place; it is heaved up; and the blow. The game's own come from CFG.enrage.film. */
export const FINISH = { leave: [0.6, 5.2], core: [2.4, 5.6], lift: 7, blow: 8.2, after: 3.2 };
const AP = Math.sqrt(3) / 2, PHI = Math.PI / 6, ROW = 0.62, LEN = 0.98;

const STEPS = [[DOOM.SHOULDER, 8.5], [58, 6.5], [63, 4.7], [67, 3.2], [DOOM.H, 0]];      // height at which a step begins, its radius to the corners

/** Writes each shard's place into `out` from `at` on, every `step` floats: (x, y, z, what it is) and (angle its face looks, length, width, light). What: 0 wall, 1 gold, 2 faces down, 3 faces up;
 * for a shard of his body 10 more, plus 0.9 of its turn to leave (0: the first). */
export function doomPlaces(form, out, step, at) {
  const d = form.data, N = d.length / 20, member = form.parts.map((p) => /^(vortex|flocks|tower_\d+)$/.test(p.name)), swarm = [], body = []; for (let i = 0; i < N; i++) (member[d[i * 20 + 14]] ? swarm : body).push(i);
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const tooth = (f, u) => { const n = 5, k = Math.min(n - 1, Math.floor(u * n)), v = u * n - k, h = rnd(f * 17 + k * 3 + 5); return DOOM.CROWN + 1.6 + 5.2 * h * (1 - Math.abs(v * 2 - 1) * (0.35 + 0.5 * rnd(f * 7 + k))); };      // where the whirlwind's part ends: five broken teeth to a face
  const list = () => { const cells = []; return { cells, put: (f, s, ap, y, what, w, light, len = LEN) => { const a = PHI + f * Math.PI / 3; cells.push([Math.cos(a) * ap - Math.sin(a) * s, y, Math.sin(a) * ap + Math.cos(a) * s, what, a, len, w, light]); } }; };
  // the rows of the shaft from y0 to y1, each place only where `take(face, share of its width, height)` says so
  const shaft = (put, dx, y0, y1, take) => {
    for (let row = Math.ceil((y0 - 0.45) / ROW), y = 0.45 + row * ROW; y < y1; row++, y += ROW) {
      const foot = y < 7.2, lip = y < 1.6 || y > DOOM.SHOULDER - 1.3, ledge = foot && y > 6.2, course = !foot && row % 11 < 2, R = lip || ledge ? DOOM.R : foot ? DOOM.R - 0.7 : course ? DOOM.SHAFT + 0.45 : DOOM.SHAFT, ap = R * AP, n = Math.max(3, Math.round(R / dx)), gold = lip || ledge || course;
      for (let f = 0; f < 6; f++) for (let c = 0; c < n; c++) {
        const u = (c + 0.5 + (row % 2 ? 0.25 : -0.25)) / n, s = (u - 0.5) * R, j = rnd(row * 911 + f * 131 + c); if (!take(f, u, y)) continue;
        const slot = !gold && Math.abs(s) < 0.62;                                                                            // down the middle of each face a deep slot, lit from within
        put(f, s, slot ? ap - 0.75 : ap + (j - 0.5) * 0.14, y, gold ? 1 : 0, dx * 1.42, slot ? 1.5 : gold ? (row % 11 === 0 || y < 1 ? 1.1 : 0.45) : j > 0.93 ? 0.5 : 0.02);
      }
      if (!gold) for (let f = 0; f < 6; f++) for (const e of [-1, 1]) if (take(f, 0.5 + e * 0.49, y)) put(f, e * R * 0.5 * 0.985, ap + 0.32, y, 0, 0.62, 0, LEN * 1.15);      // a rib on each edge
    }
  };
  // a flat hexagonal ring from radius r0 to r1, its plates facing down (2) or up (3)
  const plate = (put, dx, r0, r1, y, what, slope = 0) => { for (let r = r0; r < r1; r += 0.8) for (let f = 0; f < 6; f++) { const w = r * 2 / Math.sqrt(3), n = Math.max(1, Math.round(w / (dx * 1.25))), g = Math.round((r - r0) / 0.8) % 4 === 0; for (let c = 0; c < n; c++) put(f, ((c + 0.5) / n - 0.5) * w, r, y + slope * r, what, dx * 1.7, g ? 1.2 : 0.03, 1.05); } };
  const lower = (dx) => { const { cells, put } = list(); shaft(put, dx, 0.45, DOOM.CROWN + 8, (f, u, y) => y <= DOOM.CROWN || y <= tooth(f, u)); plate(put, dx, 3.4, DOOM.R * AP - 0.3, 0.35, 2, 0.06); return cells; };
  const upper = (dx) => {
    const { cells, put } = list(); shaft(put, dx, DOOM.CROWN, DOOM.SHOULDER, (f, u, y) => y > DOOM.CROWN && y > tooth(f, u)); plate(put, dx, STEPS[0][1] * AP, DOOM.R * AP, DOOM.SHOULDER, 3);
    for (let k = 0; k < STEPS.length - 1; k++) {
      const [y0, R] = STEPS[k], [y1, inner] = STEPS[k + 1], ap = R * AP, n = Math.max(3, Math.round(R / dx)); if (inner) plate(put, dx, inner * AP, ap, y1, 3);
      for (let row = 0, y = y0 + 0.3; y < y1; row++, y += ROW) for (let f = 0; f < 6; f++) {
        const top = y > y1 - 1.1, low = y < y0 + 0.6, gold = top || low;
        for (let c = 0; c < n; c++) { const u = (c + 0.5 + (row % 2 ? 0.25 : -0.25)) / n, s = (u - 0.5) * R, slot = !gold && Math.abs(s) < 0.1 * R; put(f, s, slot ? ap - 0.6 : ap + (top ? 0.4 : 0), y, gold ? 1 : 0, dx * 1.42, slot ? 1.7 : top ? 0.7 : rnd(row * 37 + f * 11 + c + k * 501) > 0.9 ? 0.6 : 0.03); }
        if (!gold) for (const e of [-1, 1]) put(f, e * R * 0.5 * 0.985, ap + 0.25, y, 0, 0.5, 0, LEN * 1.15);
      }
    }
    // six claws round the place of the core: out from the last step's corners, up, and in over it. The angle of a face is where its middle looks, so a claw stands on the middle of each
    for (let f = 0; f < 6; f++) for (let k = 0, n = Math.round(26 / dx); k < n; k++) { const u = (k + 0.5) / n, r = 2.6 + 2.5 * Math.sin(u * 2.5) - 1.7 * u * u, y = DOOM.H - 0.6 + 7.6 * u, w = 0.62 * (1 - u) + 0.1; put(f, ((k * 0.618) % 1 - 0.5) * 2 * w, r, y, k % 3 ? 1 : 0, 0.3, k % 5 ? 0.12 : 1.2, 0.9); }
    return cells;
  };
  // as many places as there are shards for them: the plates as narrow as that asks for. A few share a place, and none is left over
  const fill = (build, n) => { let lo = 0.03, hi = 0.8; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (build(m).length > n) lo = m; else hi = m; } return { cells: build(hi), dx: hi }; };
  const low = fill(lower, swarm.length), top = fill(upper, body.length), put = (i, c, what = c[3]) => { const o = i * step + at; out.set(c, o); out[o + 3] = what; };
  swarm.forEach((i, k) => put(i, low.cells[Math.floor(k * low.cells.length / swarm.length)]));      // spread over all of them, so that every part gives its share
  // his body leaves from the outside in, what is furthest from the core first, and the first to leave go into the lowest places
  const C = form.core, far = (i) => Math.hypot(d[i * 20] - C[0], d[i * 20 + 1] - C[1], d[i * 20 + 2] - C[2]) + rnd(i) * 2.2; const turn = body.map((i) => [far(i), i]).sort((a, b) => b[0] - a[0]), up = top.cells.map((c, k) => [c[1] + rnd(k * 3 + 1) * 5, c]).sort((a, b) => a[0] - b[0]);
  turn.forEach(([, i], k) => { const c = up[Math.floor(k * up.length / turn.length)][1]; put(i, c, 10 + c[3] + 0.9 * k / turn.length); });
  return { swarm: { count: low.cells.length, spacing: low.dx }, body: { count: top.cells.length, spacing: top.dx } };
}

export const doomUniforms = (V3) => ({ dmOn: uniform(0), dmK: uniform(0), dmB: uniform(0), dmWave: uniform(99), dmFull: uniform(0), dmC: uniform(V3), dmYaw: uniform(0), dmFoot0: uniform(99), dmHit: uniform(-1), dmDead: uniform(-1), dmRigid: uniform(0), dmLit: uniform(0), dmVeil: uniform(1), dmIn: uniform(0) });

const TAU = Math.PI * 2, SPAN = 0.5;      // SPAN: the way up of one drone of his body, as a share of the time in which all of them go
/** The way of a drone of his body from `from` (where it is in the figure) to `to` (its place at the top), both seen from the tower's axis on the floor. ord: its turn to leave, 0..1. Out from under
 * the foot, up round the outside of the shaft in three strands that wind with it, and in over the edge. Returns { at, e: how far it is, 0..1 }. */
export function doomStream({ U, from, to, ord }) {
  const h = irand(3), s = saturate(U.dmB.sub(ord.mul(1 - SPAN)).div(SPAN)), e = mix(s, smoothstep(0, 1, s), 0.6).toVar(), up = smoothstep(0.14, 0.95, e).toVar();
  const rt = length(to.xz), at = atan(to.z, to.x).toVar(), strand = round(at.div(TAU / 3)).mul(TAU / 3).add(irand(4).sub(0.5).mul(0.55)), a = mix(strand, at, smoothstep(0.6, 0.97, e)).sub(up.oneMinus().mul(DOOM.LEAD));
  const wide = max(mix(float(DOOM.R + 2), rt.add(3), smoothstep(0.72, 0.95, e)), rt).add(h.mul(h).mul(2.6)), r = mix(wide, rt, smoothstep(0.86, 1, e)), fly = vec3(cos(a).mul(r), mix(from.y.mul(0.8).add(1), to.y, up), sin(a).mul(r));
  return { at: mix(from, fly, smoothstep(0, 0.26, e)), e };
}

/** One step of a shard of the tower that has reached the floor: it is flung to a place of its own on the arena, the nearer the slower, and lies there. The places are spread evenly, the middle included, and
 * a little thinner towards the edge. U.snapNow: it lies there at once. */
export function doomWreck({ If, U, dt, cur, curQ, v }) {
  const a = irand(41).mul(TAU), r = pow(irand(42), 0.56).mul(DOOM.SPREAD), c = irand(17), d = irand(18), y0 = swarmFloor().toVar(), to = vec3(U.dmC.x.add(cos(a).mul(r)), 0, U.dmC.z.add(sin(a).mul(r)));
  const flat = qmul(qAxisAngle(vec3(d.mul(TAU).cos(), 0, sin(d.mul(TAU))), c.mul(0.3)), qAxisAngle(vec3(0, 1, 0), c.mul(TAU * 7))).toVar();
  If(U.snapNow.greaterThan(0.5), () => { cur.assign(vec3(to.x, y0, to.z)); curQ.assign(flat); v.assign(vec3(0)); }).Else(() => {
    const go = to.sub(cur).mul(exp(dt.mul(irand(43).mul(1.6).add(1.3)).negate()).oneMinus()).toVar(), vy = v.y.sub(dt.mul(20)).toVar(); cur.x.addAssign(go.x); cur.z.addAssign(go.z); cur.y.addAssign(vy.mul(dt));
    If(cur.y.lessThan(y0), () => { cur.y.assign(y0); vy.assign(select(vy.lessThan(-2.5), vy.mul(-0.3), float(0))); });
    v.assign(vec3(go.x.div(max(dt, 1e-4)), vy, go.z.div(max(dt, 1e-4)))); const sp = length(v);
    curQ.assign(select(cur.y.lessThan(y0.add(0.02)).and(sp.lessThan(5)), qnlerp(curQ, flat, saturate(dt.mul(7))), normalize(qmul(qAxisAngle(rndDir(c, d), dt.mul(min(sp, 30).mul(0.9).add(3))), curQ))));
  });
}

/** When a shard of it lets go once he is dead: in pieces some metres across, the lower ones a little before those above. */
export const doomLetsGo = (at, blotch) => blotch(at.mul(0.14)).mul(1.1).add(at.y.div(DOOM.H).mul(0.45)).add(0.02);

/** Before the blow nothing of it may stand between the camera and the hero: a factor on the size of a shard at `cur`, 0 in a wide cone round the line from one to the other. With the hero on the far side of the boss the fight's camera hangs inside the shaft: then all of it above the foot goes
 * but for a trace, and what is left is the lit rim of the foot round the picture. `y`: the shard's height in the tower. */
export function doomClear({ U, cur, y }) {
  const own = hash(instanceIndex.add(uint(150661))), H = U.mPlayer, d = H.sub(U.swEye), L = max(length(d), 0.1).toVar(), n = d.div(L), to = cur.sub(U.swEye).toVar(), a = max(to.dot(n), 0.01).toVar();
  const wide = length(to.sub(n.mul(a))).mul(L.div(a)), lim = own.mul(own).mul(6).add(4.5);
  const front = smoothstep(L.sub(0.5), L.sub(3.5), a), shaft = smoothstep(0.06, 0.12, own).mul(smoothstep(1.4, 1.9, y)).mul(smoothstep(own.mul(0.6), own.mul(0.6).add(0.4), U.dmIn));
  return max(smoothstep(lim.add(1.2), lim, wide).mul(front).mul(U.dmVeil), shaft.mul(front)).oneMinus();
}

/** Its shadow on the floor. */
export function createDoomShadow() {
  const k = uniform(0), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000 }), p = positionLocal.xz.div(DOOM.R * 1.45), l = length(p);
  m.opacityNode = smoothstep(1, 0.42, l).mul(k); m.fog = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(DOOM.R * 1.45, 48).rotateX(-Math.PI / 2), m); mesh.name = 'quorum:doomshadow'; mesh.position.y = 0.05; mesh.visible = false; mesh.renderOrder = 1; return { mesh, k };
}

const _c = new THREE.Vector3();
const P = {
  // bows and gathers with both arms low and wide; then heaves, palms up, until it hangs on them; bends back under it; and tears it down
  gather: { body: [0, -2.0, 0.9], pelvis: [10, 0, 0], chest: [27, 0, 0], head: [6, 0, 0], hr: [-7.8, 3.4, 4.6], er: [-0.9, 0.2, -0.5], dr: [-0.5, -0.35, 0.8], nr: [0.2, 0.9, 0.3], fr: [8, 14], hl: [7.8, 3.4, 4.6], el: [0.9, 0.2, -0.5], dl: [0.5, -0.35, 0.8], nl: [-0.2, 0.9, 0.3], fl: [8, 14] },
  heave: { body: [0, -1.1, 0.2], pelvis: [2, 0, 0], chest: [4, 0, 0], head: [-14, 0, 0], hr: [-7.6, 10.6, 3.2], er: [-0.9, -0.3, -0.2], dr: [-0.35, 0.75, 0.55], nr: [0.1, 0.55, -0.85], fr: [9, -8], hl: [7.6, 10.6, 3.2], el: [0.9, -0.3, -0.2], dl: [0.35, 0.75, 0.55], nl: [-0.1, 0.55, -0.85], fl: [9, -8] },
  bear: { body: [0, 0.3, -0.7], pelvis: [-6, 0, 0], chest: [-15, 0, 0], head: [-18, 0, 0], hr: [-5.0, 14.6, 1.6], er: [-0.95, -0.2, -0.2], dr: [-0.3, 0.9, 0.3], nr: [0.1, 0.3, -0.95], fr: [11, -12], hl: [5.0, 14.6, 1.6], el: [0.95, -0.2, -0.2], dl: [0.3, 0.9, 0.3], nl: [-0.1, 0.3, -0.95], fl: [11, -12] },
  // he gives himself: the arms thrown wide, the chest out, the head back
  give: { body: [0, 0.6, 0.2], pelvis: [-4, 0, 0], chest: [-20, 0, 0], head: [-30, 0, 0], hr: [-9.6, 10.4, 1.2], er: [-0.6, -0.6, -0.4], dr: [-0.9, 0.35, 0.25], nr: [0.2, 0.75, 0.6], fr: [2, 18], hl: [9.6, 10.4, 1.2], el: [0.6, -0.6, -0.4], dl: [0.9, 0.35, 0.25], nl: [-0.2, 0.75, 0.6], fl: [2, 18] },
};
const IDLE = {};
export { P as DOOM_POSES };
export const DOOM_STEPS = {
  raise: { hold: true, lock: 0, hitSpan: 0, keys: (W) => [[0, IDLE], [W * 0.13, P.gather, 'inOut'], [W * 0.24, P.gather], [W * 0.6, P.heave, 'inOut'], [W * 0.93, P.bear, 'inOut'], [W, P.bear]] },
  finish: { hold: true, lock: 0, hitSpan: 0, keys: (W, R) => [[0, IDLE], [1.1, P.give, 'inOut'], [W, P.give], [W + R, P.give]] },      // he is gone long before the blow
};

/** The methods this file adds to Quorum (doom, a getter, is in index.js). */
export const doomMethods = {
  /** The whirlwind is drawn up into the shaft of the giant tower over him, which stands after `seconds`, its top missing. It hangs there until doomFinish. o: seconds, onDone, and build and rise as in DOOM. Returns the handle of the movement, or null in another form. */
  doomRaise(o = {}) {
    if (this.form !== 'conductor' || this._dead) return null; if (this._hammer) this.dropHammer(); this._own = null; const W = o.seconds ?? DOOM.seconds; this.shatterTowers();
    this._doom = { state: 'raise', t: 0, W, k: 0, foot: DOOM.HOVER, yaw: this.yaw, x: this.position.x, z: this.position.z, lit: 0, full: 0, dead: -1, body: 0, core: 0, flare: 0, build: easeOf(o.build ?? DOOM.build), rise: easeOf(o.rise ?? DOOM.rise) }; return this._begin('doomRaise', DOOM_STEPS.raise, { wind: W, recover: 0, target: this.target, onDone: o.onDone });
  },
  /** The rest of it, as at the top of this file: his body into its top, the core on it, and down; the foot strikes the floor exactly `blow` seconds after the call. o: leave, core, lift, blow and after as in FINISH;
   * side: the angle (atan2(x, z)) on which the core comes up; onHit, onDone; hang, grind and the curves as in DOOM. */
  doomFinish(o = {}) {
    if (this.form !== 'conductor' || this._dead) return null; if (!this._doom) this.doomRaise({ seconds: 0.4 }); const D = this._doom, F = { ...FINISH, ...o };
    Object.assign(D, { state: 'finish', t: 0, k0: D.k, y0: D.foot, lit0: D.lit, F, hang: o.hang ?? DOOM.hang, grind: o.grind ?? DOOM.grind, side: Math.PI / 2 - (o.side ?? this.yaw) }); for (const n of ['apart', 'carry', 'heave', 'fall', 'crumble']) D[n] = easeOf(o[n] ?? DOOM[n]);
    return this._begin('doomFinish', DOOM_STEPS.finish, { wind: F.blow, recover: F.after, target: this.target, onHit: o.onHit, onDone: o.onDone });
  },
  /** Straight to the end of doomFinish: the wreck lies on the floor and the core hangs over it. */
  doomEnd() {
    const D = this._doom; if (!D || D.state !== 'finish') return; const F = D.F; D.t = F.blow + 30; D.skip = true; if (this.attack && this.attack.name === 'doomFinish') this.attack.t = Math.max(this.attack.t, F.blow); this.sim.U.snapNow.value = 1;
  },
  _doomTop() { const D = this._doom; return D && D.F ? DOOM.SEAT + 4 : DOOM.CROWN + 6; },
  /** 0..1: how much of his body has left it for the tower. What is not made of shards (the lines, the dial, the light behind him) goes with it, and nothing can touch him any more. */
  _gone() { const D = this._doom; return D ? sstep(0, 0.4, D.body) : 0; },
  /** The core's way: out of his chest (`live`), up round the shaft behind the last of the drones, over the claws and down between them; from then on it goes where the tower goes, and stops over the floor. */
  _doomCore(live, out) {
    const D = this._doom, u = D.core, seat = D.foot + DOOM.SEAT; out.copy(live); if (u <= 0) return;
    const a = D.side - DOOM.LEAD * 0.75 * (1 - u), r = (DOOM.R + 3.4) * (1 - sstep(0.72, 0.96, u)), y = live.y + (seat - live.y) * u + 7 * Math.sin(Math.PI * sstep(0.5, 1, u));
    out.lerp(_c.set(D.x + Math.cos(a) * r, y, D.z + Math.sin(a) * r), sstep(0, 0.22, u)); if (out.y < DOOM.REST) { const s = D.since || 0; out.y = DOOM.REST + 0.25 * Math.sin(s * 1.4) + 1.1 * Math.exp(-s * 1.5) * Math.sin(s * 6); }
  },
  _clearDoom() { if (!this._doom) return; this._doom = null; const U = this.sim.U; U.dmOn.value = 0; U.dmHit.value = U.dmDead.value = -1; U.dmRigid.value = U.dmB.value = U.dmFull.value = 0; U.dmWave.value = 99; this.doomShadow.mesh.visible = false; },
  /** every frame, before the simulation's step */
  _updateDoom(dt) {
    const D = this._doom, U = this.sim.U; if (!D) return; const before = D.foot; D.first = false;
    if (this._dead) { D.dead = D.dead < 0 ? 0 : D.dead + dt; D.lit *= Math.exp(-dt * 3); }
    else {
      D.t += dt; const t = D.t; D.flare *= Math.exp(-dt * 2.6);
      if (D.state === 'raise') { const W = D.W, u = clamp01(t / W); D.k = D.build(u); D.foot = DOOM.HOVER - 1.4 * (1 - D.rise(u)) + 0.12 * Math.sin(t * 2.3) * sstep(0.3, 0.6, u) - 0.5 * Math.exp(-(((u - 0.985) / 0.02) ** 2)); D.yaw += dt * 0.32 * (1 - sstep(0.8, 1, u)); D.lit = 0.35 * sstep(0.1, 0.9, u); if (u >= 1) D.state = 'up'; }
      else if (D.state === 'up') { D.k = 1; D.foot = DOOM.HOVER + 0.12 * Math.sin(t * 2.3); }
      else if (D.state === 'finish') {
        const F = D.F, W = F.blow - F.lift, u = clamp01((t - F.lift) / W), h = D.hang, top = DOOM.HOVER + DOOM.LIFT, had = D.core; D.k = Math.max(D.k, D.k0 + (1 - D.k0) * clamp01(t / 0.5)); D.body = D.apart(clamp01((t - F.leave[0]) / (F.leave[1] - F.leave[0]))); D.core = D.carry(clamp01((t - F.core[0]) / (F.core[1] - F.core[0])));
        if (had < 1 && D.core >= 1) { D.flare = 1; this._flash = 1; }      // the last piece
        const lit = clamp01((t - F.core[1]) / 0.55); D.wave = lit > 0 ? (DOOM.H + 12) * (1 - lit) - 6 : 99; D.full = D.core >= 1 ? 1 : 0; D.lit = D.lit0;
        D.foot = t < F.lift ? D.y0 + (DOOM.HOVER - D.y0) * sstep(0, 1, t) : u < h ? DOOM.HOVER + DOOM.LIFT * D.heave(u / h) : top * (1 - D.fall((u - h) / (1 - h)));
        if (t >= F.blow - 1e-6) { D.state = 'down'; D.t = D.since = t - F.blow; D.foot = 0; D.first = !D.skip; this._flash = 1; }
      }
      if (D.state === 'down' && !D.first) { const s = D.since = D.skip && !D.done ? D.t : (D.since || 0) + dt; D.done = true; D.foot = -(DOOM.SEAT + 8) * D.crumble(clamp01(s / D.grind)); D.lit = 0.12 + 0.3 * Math.exp(-s * 1.6); D.full = 0.25 + 1.1 * Math.exp(-s * 1.6); }
    }
    U.dmOn.value = 1; U.dmK.value = D.k; U.dmB.value = D.body; U.dmWave.value = D.wave ?? 99; U.dmFull.value = D.full; U.dmC.value.set(D.x, D.foot, D.z); U.dmYaw.value = D.yaw; U.dmFoot0.value = before; U.dmHit.value = D.state === 'down' ? D.since || 0 : -1; U.dmDead.value = D.dead; U.dmLit.value = D.lit; U.dmRigid.value = D.state === 'down' || (D.F && D.t > D.F.lift - 0.3) ? 1 : 0; D.veil = D.F ? (D.veil ?? 1) * Math.exp(-dt * 8) : 1; U.dmVeil.value = D.veil;      // once the fight is lost no camera looks at the hero any more
    { const c = _c.setFromMatrixPosition(this.camera.matrixWorld).divideScalar(this.scale); U.dmIn.value = D.veil * (1 - sstep(20, 32, Math.hypot(c.x - D.x, c.z - D.z))); }
    const S = this.doomShadow, low = D.state === 'down' ? Math.exp(-(D.since || 0) * 2.5) : 1; S.mesh.visible = true; S.mesh.position.set(D.x, 0.05, D.z); S.k.value = (0.62 * sstep(0.05, 0.6, D.k) + 0.25 * (1 - clamp01(D.foot / DOOM.HOVER)) * D.k) * low * (D.dead >= 0 ? Math.exp(-D.dead * 1.5) : 1); S.mesh.scale.setScalar(1.25 - 0.25 * (1 - clamp01(D.foot / DOOM.HOVER))); if (D.dead >= 0) S.mesh.visible = S.k.value > 0.004;
  },
};
