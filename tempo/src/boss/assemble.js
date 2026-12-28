// The entrance: the boss puts itself together out of nothing. The floor is empty; six rivers of shards come in from far outside the arena, low over the floor, and one falls from the opening overhead.
// They wind up into a whirlwind that rises and tightens; the body hangs in it as a loose figure, feet first, each shard a metre or two off its place and still circling; and on one moment, `seconds`
// after the start, all of it slams shut: the core and the lines of light come on, the arms are flung open, and the shock runs out through the whirlwind. By `TAIL` later he stands in his idle pose.
//
// Every shard flies on a path that is a formula of the time (nothing is simulated but the short lag every shard has), so it can be driven from outside: handle.seek(t). Its end is wherever the shard
// belongs at that moment, so what it runs into is the living swarm and the pose as they always are, and nothing has to be handed over. Lengths in the boss's own metres: the game draws them at 0.7.
import { uniform, float, vec3, sin, cos, mix, max, min, exp, pow, fract, floor, length, smoothstep, saturate, select, atan } from 'three/tsl';
import { qmul, qAxisAngle, qnlerp, irand, rndDir, rotY, flow } from './tsl.js';
import { sstep } from './rig.js';

export const ASSEMBLE = { seconds: 3.43, TAIL: 1.95, SNAP: 0.2 };      // until he is whole; from there to idle; the last of the way in
const TAU = Math.PI * 2, RIVERS = 6;

export const assembleUniforms = () => ({ asOn: uniform(0), asT: uniform(0), asW: uniform(ASSEMBLE.seconds) });

/** The shader part, inside `If(U.asOn > 0.5)`. `loose` (0 or 1): it belongs to the whirlwind and not to the body. Moves p and q back along the way they came, and sets how the shard looks on it. */
export function assemblePose({ U, loose, p, q, scale, glow, heat, open, swim, fly, jumped }) {
  const t = U.asT, W = U.asW, C = vec3(U.flockC.x, 0, U.flockC.z), r1 = irand(41).toVar(), r2 = irand(42).toVar(), r3 = irand(43).toVar(), r4 = irand(44).toVar(), r5 = irand(45).toVar(), r6 = irand(46).toVar(), r7 = irand(47).toVar();
  const left = W.sub(t).toVar(), since = left.negate().max(0).toVar(), body = loose.oneMinus();
  // when it sets out and when it is there: the body from the feet up, the whirlwind all along
  const there = W.mul(mix(r2.mul(0.07).add(0.58).add(saturate(p.y.div(15)).mul(0.27)), r2.mul(0.5).add(0.46), loose)).toVar(), out = max(there.sub(r3.mul(0.7).add(1.45)), r5.mul(r5).mul(0.6).add(0.03)).toVar();
  const u = saturate(t.sub(out).div(there.sub(out))).toVar(), away = u.lessThan(0.999), flying = smoothstep(0, 0.04, u).mul(smoothstep(1, 0.82, u)).toVar();

  // where it is going: its place, loosened. `ex` 1: wide of it and still circling, 0: shut
  const ex = min(pow(saturate(left.div(ASSEMBLE.SNAP)), 0.7), saturate(left.div(1.5)).mul(0.65).add(0.35)).mul(body).toVar(), rel = p.sub(C).toVar(), flat = max(length(rel.xz), 0.05), side = vec3(rel.x.div(flat), 0, rel.z.div(flat)).toVar();
  const to = rotY(rel.add(side.mul(ex.mul(r4.mul(r4).mul(3.4).add(0.7)))).add(flow(rel.mul(0.33).add(r6.mul(0.9)), t.mul(1.7)).mul(ex.mul(0.6))), ex.mul(r3.mul(0.7).add(0.35))).toVar();
  // the shock as it shuts: out through the whirlwind and back, a shiver in the body
  to.addAssign(side.mul(mix(sin(since.mul(24)).mul(exp(since.mul(-8))).mul(0.22), exp(since.mul(-4.2)).mul(exp(since.mul(-26)).oneMinus()).mul(r2.mul(3).add(1.6)), loose)).mul(select(left.lessThan(0), float(1), float(0))));

  // the way there: in along its river, down to the floor, round and up. th falls: the way the whirlwind turns
  const fall = r6.lessThan(0.24), k = floor(r1.mul(RIVERS)).toVar(), a0 = select(fall, r1.mul(TAU * 3), k.mul(TAU / RIVERS).add(0.42).add(fract(k.mul(0.618)).sub(0.5).mul(0.5)).add(r7.sub(0.5).mul(0.16))), R0 = select(fall, r4.mul(5).add(4), r4.mul(24).add(92)), y0 = select(fall, r5.mul(30).add(105), fract(k.mul(0.37)).mul(16).add(22));
  const rE = max(length(to.xz), 0.05).toVar(), thE = atan(to.x, to.z), turn = fract(a0.sub(thE).div(TAU)).add(0.55).mul(TAU).toVar(), g = mix(u.mul(u), smoothstep(0, 1, u), 0.45);
  const s1 = float(1).sub(pow(saturate(u.div(0.62)).oneMinus(), 1.7)), s2 = smoothstep(0.48, 1, u).toVar(), bell = sin(u.mul(Math.PI)).toVar();
  const y = mix(mix(y0, r5.mul(r5).mul(6).add(0.7), smoothstep(0, 0.58, u)), to.y, smoothstep(0.42, 1, u)).toVar(), wide = mix(float(9.5), float(3.5), saturate(t.div(W))).mul(r4.mul(0.6).add(0.6)).add(y.mul(0.55)), r = mix(mix(R0, wide, s1), rE, s2).toVar(), th = a0.sub(turn.mul(g)).toVar();
  const way = vec3(sin(th).mul(r), y, cos(th).mul(r)).add(rndDir(r3, r7).mul(u.oneMinus().mul(r5.mul(3.4).add(0.5)))).add(flow(vec3(k.mul(7.3), u.mul(5), r.mul(0.12)), t.mul(0.8)).mul(bell.mul(1.7))).toVar();
  p.assign(C.add(select(away, way, to))); p.y.assign(max(p.y, r2.mul(0.12).add(0.05)));

  const tumble = qAxisAngle(rndDir(r2, r5), r4.mul(TAU).add(t.mul(r3.sub(0.5).mul(5))));
  q.assign(qnlerp(q, qmul(tumble, q), max(ex.mul(0.6), flying)));
  scale.mulAssign(select(u.lessThanEqual(0), float(0), smoothstep(0, 0.05, u).mul(mix(float(1.2), float(1), smoothstep(0.7, 1, u)))).max(0.0005));
  const lit = select(left.lessThan(0), float(1), float(0)), spark = select(r7.greaterThan(0.86), float(1), float(0.12));
  glow.assign(mix(glow, glow.mul(mix(float(0.1), exp(since.mul(-3.5)).mul(1.4).add(1), lit)), body)); heat.assign(max(heat, max(flying.mul(spark).mul(0.7), ex.mul(spark).mul(0.35)))); open.assign(max(open, max(flying, ex)));
  swim.assign(max(swim, max(flying, ex.mul(0.5)))); fly.assign(max(fly, flying.mul(0.9))); jumped.assign(jumped.and(away.not()));
}

const P = {
  // drawn in on itself, arms before the chest; then thrown open
  curl: { body: [0, -1.7, 0.5], pelvis: [9, 0, 0], chest: [30, 0, 0], head: [26, 0, 0], hr: [-2.6, 6.6, 4.6], er: [-0.95, -0.35, 0.1], dr: [0.6, 0.6, 0.4], nr: [0.2, -0.3, -0.9], fr: [2, 30], hl: [2.6, 6.2, 4.8], el: [0.95, -0.35, 0.1], dl: [-0.6, 0.6, 0.4], nl: [-0.2, -0.3, -0.9], fl: [2, 30] },
  open: { body: [0, 1.0, -0.6], pelvis: [-7, 0, 0], chest: [-19, 0, 0], head: [-15, 0, 0], hr: [-9.6, 10.6, 2.0], er: [-0.5, -0.8, -0.3], dr: [-0.72, 0.62, 0.3], nr: [0.45, 0.1, 0.88], fr: [15, -14], hl: [9.6, 11.0, 2.0], el: [0.5, -0.8, -0.3], dl: [0.72, 0.62, 0.3], nl: [-0.45, 0.1, 0.88], fl: [15, -14] },
  stand: { body: [0, 0.7, -0.4], pelvis: [-5, 0, 0], chest: [-14, 0, 0], head: [-8, 0, 0], hr: [-9.3, 9.8, 2.6], er: [-0.5, -0.8, -0.3], dr: [-0.68, 0.58, 0.42], nr: [0.45, 0.1, 0.88], fr: [12, -8], hl: [9.3, 10.4, 2.6], el: [0.5, -0.8, -0.3], dl: [0.68, 0.62, 0.42], nl: [-0.45, 0.1, 0.88], fl: [12, -8] },
};

ASSEMBLE.poses = P; ASSEMBLE.keys = (W, R) => [[0, P.curl], [W - 0.16, P.curl], [W + 0.13, P.open, 'out'], [W + 0.6, P.stand, 'inOut'], [W + 1.05, P.stand], [W + R, {}, 'inOut']];

/** The methods this file adds to Quorum. */
export const assembleMethods = {
  /**
   * He puts himself together, from an empty floor. o: seconds (until he is whole), onWhole, onDone (idle). Returns { t, whole, done, seek(t): from now on the caller says how far it is, in seconds; finish(): whole and idle at once }.
   * Null in another form, when dead, and without WebGPU: there he simply stands.
   */
  assemble(o = {}) {
    if (this.form !== 'conductor' || this._dead || !this.webgpu) return null; this.reset(this.position, this.yaw); const W = o.seconds ?? ASSEMBLE.seconds, end = W + ASSEMBLE.TAIL;
    const h = this._asm = { t: 0, W, end, o, driven: false, whole: false, done: false, keys: ASSEMBLE.keys(W, ASSEMBLE.TAIL),
      seek: (t) => { if (h.done) return; h.driven = true; if (t < h.t - 0.02) { this.sim.U.snapNow.value = 1; h.whole = false; } h.t = t; }, finish: () => { if (this._asm === h) this._endAssemble(true); } };
    this.sim.U.asOn.value = 1; this.sim.U.asW.value = W; this.sim.U.asT.value = 0; return h;
  },
  /** `now`: cut to the end, nothing left in the air. */
  _endAssemble(now) { const h = this._asm; if (!h) return; this._asm = null; h.done = true; this.sim.U.asOn.value = 0; if (now) { this._poseCopy(this._cur, this._idle); this._flash = 0; this.sim.U.snapNow.value = 1; } },
  /** every frame, before the pose */
  _updateAssemble(dt) {
    const h = this._asm; if (!h) return; if (!h.driven) h.t += dt; this.sim.U.asT.value = h.t;
    if (!h.whole && h.t >= h.W) { h.whole = true; this._flash = 1; if (h.o.onWhole) h.o.onWhole(h); }
    if (h.t >= h.end) { this._endAssemble(false); if (h.o.onDone) h.o.onDone(h); }
  },
  /** how much there is of what is not made of shards: `core` the star (an ember in the eye of the whirlwind, then a flash), `lines` its filaments, dial and lamp, `glow` the light behind him, `chest` the clear view of his chest.
   *  The core is never quite 0: its lamp would leave the scene and come back, and every lit material is built again when the number of lights changes (0.15 to 0.3 s in the middle of the shot) */
  _asmLight() {
    const h = this._asm; if (!h) return null; const q = h.t - h.W; if (q >= 0) return { core: 1 + 1.6 * Math.exp(-q * 3.6), lines: 1, glow: 1, chest: sstep(0, 0.6, q) };
    return { core: 0.002 + 0.3 * sstep(0.3, 0.75, h.t / h.W) * (1 - 0.6 * sstep(0.3, 0.05, -q)), lines: 0, glow: 0.75 * sstep(0.15, 0.9, h.t / h.W), chest: 0 };
  },
};
