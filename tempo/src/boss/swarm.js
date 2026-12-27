// The living swarm: a whirlwind of shards round the Conductor (the parts `vortex` and `flocks`), the stream inside the braid at its waist, a wave through its skin, and
// what throws all of the loose ones to the floor when it is staggered. It runs inside the simulation's compute pass (sim.js), once per shard: nothing per shard on the CPU, no new buffers.
//
// The whirlwind is a funnel, tight at the floor under the boss, wider and wider as it winds up round it. Every shard is on one endless journey: up along one of the arms, over the
// rim, down in a tightening whirl above the head, into the back between the shoulders (gone from sight), down through the braid, and out again at the bottom of the funnel. The journey is a
// table of radius, height and angle at even steps of time (makePath), so the pace over the ground is the same everywhere; the dive goes a little faster. The arms as a whole turn about the
// upright axis at a pace of their own.
// The journey is only where a shard would like to be. On top come, scaled by `chaos`: a flow field that pushes whole regions about, packs that travel together, and free agents: every
// shard has a cycle of its own and in one part of it leaves its arm, loops out and back or cuts across to the next arm. Which way and how far is drawn anew each time.
// The motion never depends on the fight: one clock, one pace. Nor on the way the boss faces: only the end of the dive follows its back.
// The layers are closed formulas of that clock; only the fall and the way back are simulated.
import * as THREE from 'three';
import { float, vec3, vec4, sin, mix, max, min, abs, round, fract, floor, length, smoothstep, select, pow, hash, uint, instanceIndex, saturate, exp, normalize } from 'three/tsl';
import { qrot, qmul, qAxisAngle, qnlerp, qFacing, irand, rndDir, rotY, flow } from './tsl.js';

/** Every number can be changed while it runs (`quorum.swarm.chaos = 1.5`). Lengths in the boss's own metres: the game draws them at 0.7. */
export const SWARM = {
  strength: 1.14,     // master (Patrick's pick in the lab, 2026-12-26; was 1): pace and size of all of it. 0 = exactly the old figure, turning as one solid piece
  chaos: 1.12,        // (Patrick's pick; was 1) how unruly: 0 = every shard keeps to its lane, 1 = a swarm that happens to draw a spiral, above 1.5 the arms begin to dissolve
  speed: 11.76,       // m/s along the arms (Patrick's pick; was 12)
  spin: 0.84,         // (Patrick's pick; was 0.5) rad/s the whole shape turns, the same way as the shards wind. Negative: against them
  arms: 3,
  wind: 0.85,         // how flat the arms wind: the share of its speed a shard spends going round rather than up and out
  width: 1, height: 1,      // the size of the funnel: 1 = 14.8 m from the axis at the rim, 16 m up, and nearly 20 m over the crown
  armWidth: 1,        // how broad the arms are
  dive: 1.35,         // how much faster it goes on the way down into the body
  braid: 5,           // m/s down the braid
  vary: 0.5,          // shards run up to this share faster or slower
  against: 0.05,      // share that flies the other way
  dart: 0.035,        // how unevenly a shard goes: it hangs back, then darts. In journeys
  packs: 0.35,        // share that travels in packs
  free: 0.34,         // share of all shards that is out of the formation at any moment
  loop: 4.2,          // m a free one swings out of its arm
  sway: 0.9,          // m the flow field pushes whole regions about
  tumble: 0.7,        // rad a shard in formation rocks. One in six turns end over end instead
  body: 0.02,         // m the wave that runs through the skin lifts it
  bodyTilt: 0.035,    // rad the same wave tilts it: this is what glints
  calmThin: 0.6,      // while a warning lies on the floor: how much the lower half thins out
  heroThin: 0.6,      // close to the hero: how much smaller they are
  clear: 1,           // width of the cone between the camera and the hero that is kept free of them. 1: nothing within 1.35 m of his middle, and more and more of them over the next 3 m
  bodyClear: 1,       // the same between the camera and its chest: how much of what flies in front of it is left out
  // staggered: they burst away from it, drop, and lie there until it gets up
  fallen: 0.3,        // share of them that is seen to land and lie there. The rest shrink away in the air in the first half second, and grow back as they take off
  burst: 27,          // m/s outwards for the fastest
  burstUp: 11,        // m/s upwards for the fastest
  rim: 54,            // m from the middle of the arena beyond which none slides: the floor ends at 56
  lift: 0.8,          // s over which they take off again
  back: 1.15,         // s one of them needs to be back in its place
};

const TAU = Math.PI * 2, STEPS = 96, JOURNEYS = 64, BRAID = 1.75 * TAU, BRAID_LEN = 10, TOWER_SHOW = 0.5;      // BRAID: how far the braid winds from the waist to the floor (build.py), and the way along it in m
export const WRAP = 256;        // the clock runs from 0 to this and starts again. Every rate below is a whole number of turns in that time, so nothing shows when it does
export const PATH = STEPS + 1;
export const LOOSE_OCC = [1, 0.6, 2, 1];

// the way of a shard seen from the side: radius, height. The first seven are the climb, then over the rim and down
const SIDE = [[1.25, 0.12], [2.4, 0.6], [3.9, 2.5], [6.2, 6.0], [9.2, 9.8], [12.4, 13.2], [14.8, 16.0], [14.3, 18.6], [11.2, 19.8], [7.2, 19.2], [3.8, 16.9], [1.5, 13.6], [0.45, 9.4]], CLIMB = 6, CLOCKWISE = -1;
/** Fills `out` (PATH vec4s) with (radius, height, angle, half the width of an arm there) at even steps of time. Returns { length in m of the climb's pace, seconds at pace 1, climb: the share of the journey that is the climb, turns } */
export function makePath(C, out) {
  const crv = new THREE.CatmullRomCurve3(SIDE.map(([r, y]) => new THREE.Vector3(r * C.width, y * C.height, 0)), false, 'centripetal'), n = 1200, P = crv.getPoints(n), T = Math.min(0.98, Math.max(0.02, C.wind)), row = [[P[0].x, P[0].y, 0, 0]]; let t = 0, a = 0, climb = 0;
  for (let i = 1; i <= n; i++) {
    const k = i / n * (SIDE.length - 1), dm = P[i].distanceTo(P[i - 1]), fall = Math.min(1, Math.max(0, (k - CLIMB) / 3)), w = T * (1 - 0.3 * fall), ds = dm / Math.sqrt(1 - w * w), r = (P[i].x + P[i - 1].x) / 2;
    a += CLOCKWISE * w * ds / Math.max(r, 1.1); t += ds / (1 + (C.dive - 1) * fall); if (k <= CLIMB) climb = t; row.push([P[i].x, P[i].y, a, t]);
  }
  let j = 0; for (let i = 0; i <= STEPS; i++) { const want = (i / STEPS) * t; while (j < n - 1 && row[j + 1][3] < want) j++; const A = row[j], B = row[j + 1], f = B[3] > A[3] ? Math.min(1, (want - A[3]) / (B[3] - A[3])) : 0, m = (q) => A[q] + (B[q] - A[q]) * f, u = want / t, down = Math.max(0, (u - climb / t) / (1 - climb / t)); out[i].set(m(0), m(1), m(2), (0.26 + 0.115 * m(0)) * C.armWidth * (1 - 0.45 * down)); }
  return { length: t, climb: climb / t, turns: Math.abs(row[n][2]) / TAU, climbTurns: Math.abs(row.find((x) => x[3] >= climb)[2]) / TAU };
}

/** Where the journey is at w (0..1): the point, and where to from there. All of it nodes. `U.swPath` is the table. */
const journey = (U, w) => {
  const f = w.mul(STEPS), i = min(f.floor(), float(STEPS - 1)).toVar(), e0 = U.swPath.element(i.toInt()).toVar(), e1 = U.swPath.element(i.toInt().add(1)).toVar();
  return { at: mix(e0, e1, f.sub(i)).toVar(), d: e1.sub(e0).toVar() };
};
/** its way as a vector, for a shard at angle `th` and radius r, and the outer side of the funnel there */
const frame = (d, r, th) => { const s = sin(th), c = th.cos(), g = r.mul(d.z), k = max(length(d.xy), 1e-4); return { along: normalize(vec3(s.mul(d.x).add(c.mul(g)), d.y, c.mul(d.x).sub(s.mul(g)))), out: vec3(s.mul(d.y), d.x.negate(), c.mul(d.y)).div(k) }; };

/** Where a shard of the whirlwind is now, about the boss: place, attitude, size, light, and whether it has just gone from the end of its journey to the start. To be called inside an If. `len`: its stored length. */
function flight(U, len) {
  const t = U.swT, turn = (n) => t.mul(n).div(WRAP).mul(TAU);        // n: whole turns in WRAP
  const ft = turn(30), X = U.swX, K = U.swK, whole = (x, a, b) => round(x.mul(b - a).add(a)), rated = (pace) => round(pace.mul(JOURNEYS)).div(JOURNEYS);        // ft: time for flow(), whose own rates are tenths
  const wraps = (phase, rate) => abs(fract(phase.add(U.swJ.mul(rate))).sub(fract(phase.add(U.swJ0.mul(rate))))).greaterThan(0.5);
  // the cycle of a shard: `env` 0 in formation, up to 1 on its way outside it; `go` 0..1 the way through; `pick(n)` randoms that are new in every cycle; `was`, `is`: a random of the last and of this one
  const cycle = (seed) => {      // no mod() on whole numbers here: on the GPU n mod n is not always 0
    const n = whole(seed, 19, 40), c = t.mul(n).div(WRAP).add(irand(11)).toVar(), c0 = floor(c).toVar(), k = select(c0.greaterThan(n.sub(0.5)), c0.sub(n), c0).toVar(), u = fract(c).div(max(U.swFree, 0.001)).toVar(), rnd = (kk, m) => hash(instanceIndex.mul(uint(31)).add(uint(kk).mul(uint(7919 * m + 104729))));
    return { go: smoothstep(0.08, 0.92, u), env: smoothstep(0, 0.4, u).mul(smoothstep(1, 0.6, u)).toVar(), pick: (m) => rnd(k, m), was: rnd(select(k.lessThan(0.5), n.sub(1), k.sub(1)), 1), is: rnd(k, 1) };
  };
  const a = irand(8).toVar(), b = irand(9).toVar(), e = irand(10).toVar(), g = irand(12).toVar(), ph = a.mul(TAU).toVar();
  // who it travels with: about a third goes in packs, which share an arm, a pace and a place on it
  const x1 = X.min(1), pack = irand(23).lessThan(U.swPacks.mul(x1)).toVar(), pid = floor(irand(22).mul(170)), f1 = hash(uint(pid.add(301))).toVar(), f2 = hash(uint(pid.add(5003))).toVar(), f3 = hash(uint(pid.add(91007))).toVar();
  const rate = rated(select(pack, f3.sub(0.5).mul(0.7), a.sub(0.5).mul(2)).mul(U.swVary).mul(x1).add(1).mul(select(g.lessThan(U.swAgainst.mul(x1)).and(pack.not()), float(-0.7), float(1)))).toVar(), phase = select(pack, f1.add(e.sub(0.5).mul(b).mul(0.06)), irand(21)).toVar();
  const w0 = fract(phase.add(U.swJ.mul(rate))).toVar(); const jumped = wraps(phase, rate).toVar();
  const ends = smoothstep(0, 0.12, w0).mul(smoothstep(1, 0.86, w0)).toVar(), w = w0.add(sin(turn(whole(b, 30, 80)).add(ph)).mul(U.swDart).mul(X).mul(ends)).clamp(0, 1).toVar();
  const J = journey(U, w), P = J.at, room = ends.mul(0.85).add(0.15).mul(min(P.x.div(6), 1)).toVar();
  // free agents
  const cy = cycle(e), env = cy.env.mul(min(X, 1.5)).mul(select(pack, float(0.35), float(1))).toVar(), s1 = cy.pick(2).toVar(), s2 = cy.pick(3).toVar(), s3 = cy.pick(4).toVar();
  const from = select(X.greaterThan(0.01), floor(cy.was.mul(3)), float(0)), hop = floor(cy.is.mul(3)).sub(from).add(4).mod(3).sub(1).mul(select(pack.or(X.lessThan(0.01)), float(0), float(1))), arm = floor(select(pack, f2, irand(24)).mul(U.swArms)).add(select(pack, float(0), from)).add(hop.mul(cy.go));        // it changes to the arm on either side in some of its cycles
  // its own lane in the arm: more of them near the middle of it, a few on the fringe, some between the arms
  const stray = irand(25).lessThan(x1.mul(0.2)).and(pack.not()), q = irand(26).add(irand(27)).sub(1).toVar(), lane = select(pack, f3.mul(2).sub(1).mul(0.6).add(q.mul(0.42)), select(stray, irand(26).sub(0.5).mul(4.4), q.mul(1.15))).mul(P.w).toVar(), deep = irand(28).sub(0.5).mul(P.w).mul(0.7);
  const m = J.d.xy.div(max(length(J.d.xy), 1e-4)), r = max(P.x.add(m.x.mul(lane)).add(m.y.mul(deep)), 0.12).mul(abs(hop).mul(s1.mul(0.25).add(0.05)).mul(cy.env).oneMinus()).toVar(), y = P.y.add(m.y.mul(lane)).sub(m.x.mul(deep)), th = P.z.add(arm.mul(U.swArm)).add(U.swSpin).toVar();        // on the way to another arm: a chord rather than an arc
  const at = vec3(sin(th).mul(r), y, th.cos().mul(r)).toVar();
  // disorder: the field (the same for neighbours), the pack's own drift, the shard's own
  const field = flow(at.mul(0.3).add(vec3(0, a.mul(0.8), 0)), ft).mul(U.swSway).mul(0.5), drift = select(pack, flow(vec3(f1.mul(61), f2.mul(47), f3.mul(53)), ft.mul(2)).mul(0.6), vec3(0));
  const mine = vec3(sin(turn(whole(b, 40, 110)).add(ph)), sin(turn(whole(g, 34, 96)).add(ph.mul(3))), sin(turn(whole(a, 38, 104)).add(e.mul(TAU)))).mul(b.mul(b).mul(b).mul(1.1).add(0.08));
  at.addAssign(field.add(drift).add(mine).add(rndDir(s1, s2).mul(vec3(1, 0.7, 1)).mul(s3.mul(0.75).add(0.25)).mul(U.swLoop).mul(env)).mul(room).mul(X).mul(K.min(1.5)));
  const dive = smoothstep(U.swClimb.add(0.12), 1, w).toVar(), last = smoothstep(0.86, 1, w).toVar(); at.addAssign(U.swInto.mul(dive.mul(dive)));        // the end of the dive is where its back is
  const p = vec3(at.x, max(at.y, b.mul(0.09).add(0.04)), at.z);
  const F = frame(J.d, r, th), over = select(fract(g.mul(17)).lessThan(x1.mul(0.17)), float(1), float(0)).toVar(), lie = qmul(qFacing(F.out, F.along), qAxisAngle(vec3(0, 0, 1), sin(turn(whole(b, 60, 150)).add(ph)).mul(U.swTumble).mul(x1).add(q.mul(0.5)))).toVar();
  const attitude = qnlerp(lie, qmul(qAxisAngle(rndDir(a, b), turn(whole(e, 60, 230)).add(ph)), lie), over);
  const swim = env.mul(over.oneMinus()).mul(x1);
  // size: nothing at both ends of the journey; the small ones of the old flocks are drawn larger, or they are dust from the game's camera
  const low = smoothstep(9, 3, at.y);
  const size = smoothstep(0, 0.035, w0).mul(smoothstep(1, 0.95, w0)).mul(a.mul(0.5).add(0.8)).mul(select(len.lessThan(0.29), float(1.45), float(1))).mul(P.x.mul(0.045).add(0.95)).mul(smoothstep(-0.07, 0.07, b.sub(low.mul(U.swCalm).mul(U.swThin)))).max(0.002);
  const warm = last.mul(0.75).add(smoothstep(0.1, 0, w0).mul(0.55)).add(dive.mul(e.mul(e)).mul(0.3)), glow = f2.mul(0.7).add(0.35).add(dive.mul(1.1));
  return { p, q: attitude, size, warm, glow, jumped, swim };
}

/**
 * The shader part. Called while the pose is built; `If` is TSL's. Moves `local` (stored position), `restQ` and sets nodes for later: sizeK (factor on the shard's
 * length), glowK (factor on its light), warm (heat from passing through the core), jumped (it has just gone from the end of its journey to the start: do not draw the way between), swim (0..1: how much it points where it goes).
 */
export function swarmPose({ If, form, U, partId, local, restQ, oc, len, glowK, sizeK, warm, jumped, swim }) {
  const id = (n) => form.parts.findIndex((p) => p.name === n), vortex = id('vortex'), flocks = id('flocks'), braid = [0, 1, 2].map((k) => id('ribbon_' + k)), on = U.swK.greaterThan(0), t = U.swT, turn = (n) => t.mul(n).div(WRAP).mul(TAU);        // n: whole turns in WRAP
  if (vortex >= 0) If(partId.equal(vortex).or(partId.equal(flocks)), () => {
    If(on, () => {
      const C = select(partId.equal(vortex), vec3(...form.parts[vortex].pivot), vec3(...form.parts[flocks].pivot)), f = flight(U, len);
      local.assign(C.add(f.p)); restQ.assign(f.q); swim.assign(f.swim); sizeK.assign(f.size); warm.assign(f.warm); glowK.assign(f.glow); jumped.assign(f.jumped);
    });
    oc.assign(vec4(...LOOSE_OCC));
  });
  // the braid carries them down again: the strands stand, their shards run along them from the waist to the floor
  if (braid[0] >= 0) If(on.and(partId.equal(braid[0]).or(partId.equal(braid[1])).or(partId.equal(braid[2]))), () => {
    const T = (y) => saturate(float(5).sub(y).div(4.88)), rad = (y) => float(0.55).div(y.max(0).add(0.12)).add(0.36), mid = (u) => min(u.div(0.45), 1).mul(-0.42).sub(0.85), t0 = T(local.y).toVar(), late = saturate(t0.sub(0.72).div(0.28)).oneMinus();
    const phase = select(t0.lessThan(0.72), t0.mul(1.144), late.pow(1.8).mul(-0.176).add(1)).toVar(), u = fract(phase.add(U.swB)).toVar(); jumped.assign(abs(u.sub(fract(phase.add(U.swB0)))).greaterThan(0.5));        // phase: they stand thinner towards the floor, the stream must not
    const o = local.sub(vec3(0, 0, mid(t0))), y1 = local.y.sub(u.sub(t0).mul(4.88)).max(0.03).toVar(), by = u.sub(t0).mul(-BRAID), h = rotY(vec3(o.x, 0, o.z).mul(rad(y1).div(rad(local.y)).clamp(0.3, 3)), by);
    local.assign(vec3(h.x, y1, h.z.add(mid(u)))); restQ.assign(qmul(qAxisAngle(vec3(0, 1, 0), by), restQ));
    sizeK.assign(smoothstep(0, 0.04, u).mul(smoothstep(1, 0.96, u)).mul(smoothstep(-0.08, 0.08, irand(25).sub(smoothstep(0.72, 1, u).mul(0.7)))).max(0.002));
  });
}

/** A shard of a tower that is in pieces: one of the whirlwind like any other, as small, as wide and as dark as they are. Not all of them show (U.swShow), or six towers' worth would make it half as thick again and hide him; more of them do while wide pillars have borrowed from the whirlwind (`lent`: such a borrowed one, which flies as what it was). */
export function swarmTower({ U, lent, len0, len }) { const f = flight(U, select(lent, len0, float(1))); return { ...f, size: f.size.mul(select(lent, len0.div(len.max(0.01)), smoothstep(U.swShow, U.swShow.sub(0.04), irand(31)).mul(0.64))).max(0.002), wide: float(1.46) }; }

/** After the parts are placed: close to the hero they are smaller. */
export function swarmHero({ If, form, U, partId, p, scale }) {
  const v = form.parts.findIndex((x) => x.name === 'vortex'), f = form.parts.findIndex((x) => x.name === 'flocks'); if (v < 0) return;
  If(partId.equal(v).or(partId.equal(f)).and(U.swK.greaterThan(0)), () => { scale.mulAssign(smoothstep(4, 1.5, length(p.sub(U.mPlayer))).mul(U.swHero).oneMinus()); });
}

/**
 * Nothing of the swarm may hide the hero: a factor on the size of a shard at `cur` that is 0 in a cone from the camera to him and 1 well outside it. Only the size: the shard
 * flies on as it would. Every shard has its own limit, so the cone has no edge to see. What lies on the floor stays, it covers at most his feet.
 * A second cone, to its chest, thins out what flies in front of the boss, so that its trunk, its core and its head show through the whirl.
 */
export function swarmClear({ form, U, partId, px, cur }) {
  const v = form.parts.findIndex((x) => x.name === 'vortex'), f = form.parts.findIndex((x) => x.name === 'flocks'), tower = px.z.greaterThan(2.5).and(px.z.lessThan(3.5)), braid = px.z.greaterThan(0.5).and(px.z.lessThan(1.5));
  const H = U.mPlayer.sub(vec3(0, 0.4, 0)), d = H.sub(U.swEye), L = max(length(d), 0.1).toVar(), n = d.div(L), to = cur.sub(U.swEye).toVar(), a = max(to.dot(n), 0.01).toVar();
  const wide = length(to.sub(n.mul(a))).mul(L.div(a)), own = irand(20).toVar(), limit = own.mul(own).mul(2.4).add(1.35).mul(U.swClear);        // wide: how far off his middle the shard appears, in metres at his distance
  const hides = smoothstep(limit.add(0.6), limit, wide).mul(smoothstep(L.add(0.2), L.sub(0.7), a)).mul(smoothstep(0.15, 0.7, cur.y));
  const which = select(partId.equal(v).or(partId.equal(f)), float(1), select(tower, saturate(px.y.mul(2)), select(braid, U.swDown, float(0))));      // the braid is part of the figure while it stands
  const B = U.swChest, d2 = B.sub(U.swEye), L2 = max(length(d2), 0.1).toVar(), n2 = d2.div(L2), a2 = max(to.dot(n2), 0.01).toVar(), wide2 = length(to.sub(n2.mul(a2))).mul(L2.div(a2)), own2 = irand(29).toVar(), lim2 = own2.mul(3.4).add(1.7).mul(U.swBodyClear);
  const veils = smoothstep(lim2.add(0.7), lim2, wide2).mul(smoothstep(L2.sub(1.6), L2.sub(3), a2)).mul(smoothstep(0.3, 1.2, cur.y)).mul(select(partId.equal(v).or(partId.equal(f)), float(1), select(tower, saturate(px.y.mul(2)), float(0)))).mul(U.swDown.oneMinus()).mul(0.94);
  return hides.mul(which).mul(select(U.swClear.greaterThan(0), float(1), float(0))).oneMinus().mul(veils.oneMinus()).mul(U.swK.min(1)).add(U.swK.min(1).oneMinus());
}

/** The shards that go where the boss goes but do not turn with it: the spiral, the loose ones in the air, the braid. Their transforms come that way from Rig.root (parts marked `free`). */
export function swarmFree({ form, U, partId, bend }) {
  const v = form.parts.findIndex((x) => x.name === 'vortex'), f = form.parts.findIndex((x) => x.name === 'flocks');
  return U.swK.greaterThan(0).and(partId.equal(v).or(partId.equal(f)).or(bend.greaterThan(0.5).and(bend.lessThan(1.5))));
}

/** Which shards drop when it is staggered: the spiral, the loose ones in the air, the braid at its waist, and any tower that is in pieces. */
export function swarmMember({ form, partId, px }) {
  const v = form.parts.findIndex((x) => x.name === 'vortex'), f = form.parts.findIndex((x) => x.name === 'flocks');
  return partId.equal(v).or(partId.equal(f)).or(px.z.greaterThan(0.5).and(px.z.lessThan(1.5))).or(px.z.greaterThan(2.5).and(px.z.lessThan(3.5)).and(px.y.greaterThan(0.5)));
}

/** The throw itself: speed for a shard at `cur`. Most go a middling way, a few far; those high up go with less, they have further to fall. */
export function swarmBurst({ U, cur }) {
  const a = irand(13), b = irand(14), c = irand(15), d = cur.xz.sub(U.swC.xz).toVar(), l = max(length(d), 0.4).toVar(), dir = normalize(vec3(d.x.div(l), 0, d.y.div(l)).add(vec3(a.sub(0.5), 0, b.sub(0.5)).mul(1.3)).add(vec3(1e-4, 0, 0))), high = smoothstep(2, 9, cur.y);
  return dir.mul(c.mul(c).mul(0.72).add(0.28).mul(U.swBurst).mul(high.mul(0.45).oneMinus())).add(vec3(0, a.mul(0.7).add(b.mul(0.2)).add(0.1).mul(U.swBurstUp).mul(high.mul(0.7).oneMinus()).sub(smoothstep(8, 22, cur.y).mul(11)), 0));
}

/** How large a shard is when they are thrown to the floor: 1 for those that lie there to be seen (rather those thrown far, irand(15), or they would lie thickest round him), 0 for the others from the first half second until they fly again. */
export function swarmLie({ form, U, partId, px }) {
  const a = irand(33), off = irand(19).mul(U.swLift), out = smoothstep(a.mul(0.25).add(0.08), a.mul(0.25).add(0.4), U.swLie), back = smoothstep(off, off.add(0.7), U.swUp);
  return select(swarmMember({ form, partId, px }).and(irand(32).greaterThan(pow(U.swFallen.max(1e-4), float(1.5).sub(irand(15))))), out.mul(back.oneMinus()).oneMinus(), float(1));
}

/** the height at which a fallen shard of the swarm lies */
export const swarmFloor = () => irand(16).mul(0.09).add(0.03);
/** One step of a shard that is down: it falls, bounces, skitters and comes to rest, not quite flat, so that they catch the light one by one. */
export function swarmFall({ If, U, dt, cur, curQ, v }) {
  const a = irand(16), b = irand(17), c = irand(18), floorY = swarmFloor();
  { const r = max(length(cur.xz), 0.1), n = cur.xz.div(r).toVar(), o = max(v.x.mul(n.x).add(v.z.mul(n.y)), 0).mul(smoothstep(U.swRim.mul(0.9), U.swRim, r)); v.subAssign(vec3(n.x, 0, n.y).mul(o)); }
  v.y.subAssign(dt.mul(20)); v.mulAssign(exp(dt.mul(-0.35))); cur.addAssign(v.mul(dt));
  If(cur.y.lessThan(floorY), () => {
    cur.y.assign(floorY);
    If(v.y.lessThan(-2.2), () => { v.assign(vec3(v.x.mul(0.62).add(v.y.mul(b.sub(0.5)).mul(0.35)), v.y.mul(c.mul(0.28).add(0.16)).negate(), v.z.mul(0.62).add(v.y.mul(c.sub(0.5)).mul(0.35)))); })
      .Else(() => { v.assign(vec3(v.x, 0, v.z).mul(exp(dt.mul(-7)))); });
  });
  If(cur.y.lessThan(floorY.add(0.02)).and(abs(v.y).lessThan(0.6)), () => { const sp = length(v.xz); curQ.assign(qnlerp(curQ, qmul(qAxisAngle(vec3(c.mul(TAU).cos(), 0, sin(c.mul(TAU))), a.mul(0.22)), qAxisAngle(vec3(0, 1, 0), b.mul(TAU).add(sp.mul(0.5)))), saturate(dt.mul(11)))); })
    .Else(() => { curQ.assign(normalize(qmul(qAxisAngle(rndDir(b, c), dt.mul(length(v).mul(1.1).add(a.mul(6)).add(2))), curQ))); });
}

/** The skin: one slow wave through the whole body, along each shard's own outward side, so the flat fields stay flat. Wider and quicker on the braid that feeds the spiral. */
export function swarmSkin({ If, form, U, bend, loose, restP, p, q, len }) {
  const r0 = form.parts.findIndex((x) => x.name === 'ribbon_0'), braid = r0 < 0 ? float(0) : select(bend.greaterThan(0.5).and(bend.lessThan(1.5)), float(1), float(0));
  If(U.swK.greaterThan(0).and(loose.lessThan(0.5)).and(bend.lessThan(2.5).or(bend.greaterThan(3.5))), () => {
    const s = sin(restP.x.mul(0.8).add(restP.y.mul(mix(float(1.1), float(3.2), braid))).add(restP.z.mul(0.6)).add(U.swBodyT)).mul(U.swK).mul(smoothstep(1.6, 0.5, len)).toVar();
    p.addAssign(qrot(q, vec3(0, 1, 0)).mul(s.mul(U.swBody).mul(braid.mul(2.5).add(1))));
    q.assign(qmul(q, qAxisAngle(vec3(1, 0, 0), s.mul(U.swTilt))));
  });
}

/** The clock of the swarm. Called by Quorum.update. It has one pace, whatever the boss does. It stands still in a change of form and while the shards lie on the floor. */
const _i = new THREE.Vector3();
export class SwarmDriver {
  constructor(o, path) { this.cfg = { ...SWARM, ...o }; this.path = path; this.t = this.j = this.b = this.turn = 0; this.key = ''; this.body = 0; this.down = false; this.since = 99; this.near = 1; this.lie = 0; this.up = 99; }
  /** nothing of it is down or on its way back */
  home() { this.down = false; this.since = 99; this.near = 1; this.lie = 0; this.up = 99; }
  update(dt, U, s) {            // s: { down: staggered, dead, centre, calm, morphing, chase, eye, chest, into: the place in its back where the dive ends, seen from its position }
    const C = this.cfg, K = Math.max(0, C.strength), down = !!s.down && K > 0;
    const key = [C.width, C.height, C.wind, C.armWidth, C.dive].join(); if (key !== this.key) { this.key = key; this.shape = makePath(C, this.path); }
    U.swJ0.value = this.j; U.swB0.value = this.b; if (!s.morphing && !down) { this.t = (this.t + dt * K) % WRAP; this.j = (this.j + dt * K * C.speed / this.shape.length) % JOURNEYS; this.b = (this.b + dt * K * C.braid / BRAID_LEN) % 1; this.turn = (this.turn + dt * K * C.spin * CLOCKWISE) % TAU; }      // in a change of form the shards fly from a picture of where they were: a spiral that ran on would move the place they fly to. While they lie on the floor their sizes must hold still
    this.near += ((down ? 0 : 1) - this.near) * (1 - Math.exp(-dt * 3)); this.body = (this.body + dt * 1.9) % TAU;
    { const low = down || (!!s.dead && K > 0); if (low) { if (this.up > 0) { this.lie *= Math.max(0, 1 - this.up / (C.lift + 0.7)); this.up = 0; } this.lie = Math.min(9, this.lie + dt); } else this.up += dt; U.swLie.value = this.lie; U.swUp.value = s.morphing ? 99 : this.up; U.swFallen.value = C.fallen; }      // lie: how long they have been down; it keeps its value while they come back
    U.swThrow.value = down && !this.down ? 1 : 0; if (this.down && !down) this.since = 0; else if (!down) this.since += dt; this.down = down;
    U.swDown.value = down ? 1 : 0; U.swSince.value = s.morphing ? 99 : this.since; if (down) U.swC.value.copy(s.centre);
    U.swK.value = K; U.swX.value = Math.max(0, C.chaos); U.swT.value = this.t; U.swBodyT.value = this.body; U.swCalm.value = s.calm; U.swChase.value = s.chase;
    U.swJ.value = this.j; U.swB.value = this.b; U.swSpin.value = this.turn; U.swArms.value = Math.max(1, Math.round(C.arms)); U.swArm.value = TAU / U.swArms.value; U.swClimb.value = this.shape.climb; U.swPacks.value = C.packs; U.swBodyClear.value = C.bodyClear; if (s.chest) U.swChest.value.copy(s.chest); if (s.into) { const e = this.path[STEPS], I = U.swInto.value; _i.copy(s.into).y -= e.y; if (this.since > 90 && !this.led) { this.led = true; I.copy(_i); } else I.lerp(_i, 1 - Math.exp(-dt * 9)); } U.swVary.value = C.vary; U.swAgainst.value = C.against; U.swDart.value = C.dart; U.swFree.value = C.free; U.swLoop.value = C.loop; U.swSway.value = C.sway; U.swTumble.value = C.tumble;
    U.swBody.value = C.body; U.swTilt.value = C.bodyTilt; U.swThin.value = C.calmThin; U.swHero.value = C.heroThin * this.near; U.swBurst.value = C.burst; U.swBurstUp.value = C.burstUp; U.swLift.value = C.lift; U.swBack.value = C.back; U.swRim.value = C.rim; U.swClear.value = C.clear; if (s.eye) U.swEye.value.copy(s.eye);
  }
}
/** the uniforms the shader part reads */
export const swarmUniforms = (uniform, V3) => ({ ...Object.fromEntries(['K', 'X', 'T', 'J', 'J0', 'B', 'B0', 'Spin', 'Arms', 'Arm', 'Climb', 'Packs', 'BodyClear', 'BodyT', 'Calm', 'Chase', 'Vary', 'Against', 'Dart', 'Free', 'Loop', 'Sway', 'Tumble', 'Body', 'Tilt', 'Thin', 'Hero', 'Throw', 'Down', 'Since', 'Burst', 'BurstUp', 'Lift', 'Lie', 'Up', 'Fallen', 'Back', 'Rim', 'Clear'].map((n) => ['sw' + n, uniform(n === 'Since' || n === 'Up' ? 99 : 0)])), swShow: uniform(TOWER_SHOW), swC: uniform(V3), swEye: uniform(V3.clone()), swChest: uniform(V3.clone()), swInto: uniform(V3.clone()) });
