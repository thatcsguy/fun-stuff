// QUORUM shard simulation: one compute pass a frame over all 65,536 shards. Nothing here loops over shards on the CPU.
//
// For each shard: stored pose -> part transforms (rigid, blended at joints) -> wyrm spline bend -> breathing, tremble,
// clock tick -> attack channels (dissolve into a block, a line) -> morph path from the snapshot of the previous form ->
// integrity, hits, chase -> written to `out`, which the shard material reads.
//
// Buffers (rows of vec4):
//   form[id]  N*5  the .bin file as it is: (px py pz qx) (qy qz qw scale) (kind flip glow r) (g b partA partB) (weightB u widthMul thickMul)
//   occ[id]   N    baked (openness, core light, key light, loose)
//   out       N*5  what is drawn: (position, length) (quaternion) (flip, glow, energy, dull) (voice colour, widthMul) (thickMul, openness, core light, key light)
//   snap      N*5  copy of `out` taken when a morph starts
//   vel       N    (velocity, timer): timer > 0 knocked loose, <= 0 flying back or in formation
import * as THREE from 'three';
import { Fn, If, uniform, uniformArray, instancedArray, instanceIndex, vec2, vec3, vec4, float, int, uint, bool, sin, cos, mix, exp, normalize, dot, length, max, min, smoothstep, hash, saturate, select, floor, fract, atan, asin, sqrt, abs, pow, round } from 'three/tsl';
import { qrot, qmul, qAxisAngle, qFromTo, qnlerp, qFacing, irand, rndDir, flow, blotch, rotY } from './tsl.js';
import { pillarPlaces, PILLAR, PLACE } from './pillar.js';
import { doomPlaces, doomUniforms, doomLetsGo, doomClear, doomStream, doomWreck, DOOM } from './doom.js';
import { assemblePose, assembleUniforms } from './assemble.js';
import { swarmPose, swarmSkin, swarmHero, swarmClear, swarmFree, swarmMember, swarmBurst, swarmFall, swarmFloor, swarmLie, swarmTower, swarmUniforms, PATH } from './swarm.js';

export const SPLINE_SEGS = 128, MAX_HITS = 4;
export const STYLE = { flow: 0, curtain: 1, burst: 2, scatter: 3, pour: 4 };
export const CHANNEL = { block: 0, line: 1, maul: 2 };
const PI = Math.PI, TAU = Math.PI * 2;

export class Sim {
  constructor(renderer, data, live = true) {
    this.live = live;      // false: no compute on this backend; the uniforms still work, nothing is simulated
    this.renderer = renderer;
    const N = this.count = data.shardCount;
    this.out = instancedArray(N * 5, 'vec4'); this.snap = instancedArray(N * 5, 'vec4'); this.vel = instancedArray(N, 'vec4');
    { const a = this.vel.value.array; for (let i = 0; i < N; i++) a[i * 4 + 3] = -1; }
    this.form = {}; this.occ = {}; let maxParts = 1;
    for (const id in data.forms) { const f = data.forms[id]; this.form[id] = instancedArray(f.data, 'vec4'); this.occ[id] = instancedArray(f.occ, 'vec4'); maxParts = Math.max(maxParts, f.parts.length); }
    const v4s = (n, w = 0) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, w));
    this.partQ = v4s(maxParts, 1); this.partT = v4s(maxParts); this.partX = v4s(maxParts);      // partX: channel bits, dissolve (2: just broken), bend mode, pivot y
    this.splineP = v4s(SPLINE_SEGS + 1); this.splineQ = v4s(SPLINE_SEGS + 1, 1);
    { const w = pillarPlaces(data.forms.conductor); this.doomed = doomPlaces(data.forms.conductor, w.array, PLACE, 12); this.wide = instancedArray(live ? w.array : new Float32Array(PLACE), 'vec4'); this.pillars = v4s(w.slots.length * 3); w.slots.forEach((s, i) => { this.pillars[i * 3].set(1, s.part, 0, 0); this.pillars[i * 3 + 1].copy(s.q); this.pillars[i * 3 + 2].set(...s.pivot, 0); }); }      // per tower: how many times as wide as stored, its part; the turn from upright to its stored lean; its foot
    this.swarmPath = v4s(PATH); this.hitP = v4s(MAX_HITS); this.hitS = v4s(MAX_HITS); this._hits = 0;
    const channel = () => ({ w: uniform(0), frac: uniform(0), mode: uniform(0), stagger: uniform(0.6), centre: uniform(new THREE.Vector3()), quat: uniform(new THREE.Vector4(0, 0, 0, 1)), size: uniform(new THREE.Vector3(1, 1, 1)), via: uniform(new THREE.Vector3()), twist: uniform(0), heat: uniform(0) });
    const U = this.U = {
      time: uniform(0), dt: uniform(1 / 60), snapNow: uniform(1), chase: uniform(1),
      core: uniform(new THREE.Vector3(0, 7, 0)), breath: uniform(0.01), tremble: uniform(0.045),
      fall: uniform(0), fallAll: uniform(0),
      morphOn: uniform(0), mT: uniform(0), mStyle: uniform(0), mSeconds: uniform(4), mStagger: uniform(0.5), mOrder: uniform(new THREE.Vector4(1, 0, 0, 0)), mHold: uniform(0), mBias: uniform(0),
      mC: uniform(new THREE.Vector3()), mCloudC: uniform(new THREE.Vector3(0, 12, 0)), mCloud: uniform(new THREE.Vector3(34, 11, 34)), mPlayer: uniform(new THREE.Vector3(0, 1.4, 20)),
      mSwirl: uniform(2.5), mCurl: uniform(3), mArc: uniform(4), mSplit: uniform(new THREE.Vector2(0.3, 0.38)), mFace: uniform(1), mTurns: uniform(1.6), mColR: uniform(2.6), mColH: uniform(26),
      mA: uniform(new THREE.Vector3()), mB: uniform(new THREE.Vector3(0, 0, 1)),      // pour: where the root was and where it goes
      spare: uniform(0),      // 1 while the body glows for a counter: standing towers are marked (key light below 0), and the material leaves them out of the glow
      burstC: uniform(new THREE.Vector4()),      // a breaking part (partT.w, for one step): where the blow came from; w 1 = there is such a place
      tickIdx: uniform(-1), tickN: uniform(60), tickPulse: uniform(0), tickFill: uniform(0), ringPart: uniform(-1), ringC: uniform(new THREE.Vector3()), ringX: uniform(new THREE.Vector3(1, 0, 0)), ringY: uniform(new THREE.Vector3(0, 1, 0)),
      spineL: uniform(150), waist: uniform(new THREE.Vector3()), coatC: uniform(new THREE.Vector3(0, 5.4, -1.15)), lidC: uniform(0), eyeC: uniform(new THREE.Vector3()), eyeX: uniform(new THREE.Vector3(1, 0, 0)), eyeY: uniform(new THREE.Vector3(0, 1, 0)), eyeZ: uniform(new THREE.Vector3(0, 0, 1)), flockC: uniform(new THREE.Vector3()), streamVia: uniform(new THREE.Vector3(0, 10, 0)), useVia: uniform(0),
      hQ: uniform(new THREE.Vector4(0, 0, 0, 1)), hP: uniform(new THREE.Vector3()), hGrip: uniform(5), hTrail: uniform(0), hFat: uniform(1),      // hFat: how thick the maul is. The tower that is held: turns its stored shape upright into the maul's frame; its foot; the height of the grip; how much of the head trails
      ch: [channel(), channel()], ...swarmUniforms(uniform, new THREE.Vector3()), ...doomUniforms(new THREE.Vector3()), ...assembleUniforms(),
    };
    const partQ = uniformArray(this.partQ, 'vec4'), partT = uniformArray(this.partT, 'vec4'), partX = uniformArray(this.partX, 'vec4');
    const splineP = uniformArray(this.splineP, 'vec4'), splineQ = uniformArray(this.splineQ, 'vec4');
    const hitP = uniformArray(this.hitP, 'vec4'), hitS = uniformArray(this.hitS, 'vec4');
    U.swPath = uniformArray(this.swarmPath, 'vec4'); const pillars = uniformArray(this.pillars, 'vec4');
    const { out, snap, vel } = this;

    const build = (formId) => Fn(() => {
      const F = this.form[formId], i = instanceIndex, b = i.mul(uint(5));
      const f0 = F.element(b).toVar(), f1 = F.element(b.add(uint(1))).toVar(), f2 = F.element(b.add(uint(2))).toVar(), f3 = F.element(b.add(uint(3))).toVar(), f4 = F.element(b.add(uint(4))).toVar();
      const oc = this.occ[formId].element(i).toVar();
      // a wide tower: its own shards move out to its faces, and some of the whirlwind's belong to it for as long as it is wide (pillar.js)
      const lent = bool(false).toVar(), broad = float(1).toVar(), len0 = f1.w.toVar(), wide0 = f4.z.toVar(), col0 = vec3(f2.w, f3.x, f3.y).toVar(), kindW = (k) => select(k.lessThan(0.5), float(0.22), select(k.lessThan(1.5), float(0.4), select(k.lessThan(2.5), float(0.088), select(k.lessThan(3.5), float(0.5), float(0.115)))));
      if (formId === 'conductor') {
        const w0 = this.wide.element(i.mul(uint(5))).toVar(), w2 = this.wide.element(i.mul(uint(5)).add(uint(2))).toVar(), si = int(max(w0.x, 0)).mul(3).toVar(), S0 = pillars.element(si).toVar(), k = S0.x, lid = w2.x.lessThan(-0.5);
        If(w0.x.greaterThan(-0.5).and(k.greaterThan(1.01)).and(select(lid, w0.y.lessThan(k.mul(PILLAR.AP).sub(0.12)), w0.y.lessThan(k))), () => {
          const like = uint(w2.y).mul(uint(5)).toVar(), own = f3.z.toVar(); lent.assign(abs(own.sub(S0.y)).greaterThan(0.5)); wide0.mulAssign(kindW(f2.x));
          If(lent, () => { f1.assign(F.element(like.add(uint(1)))); f2.assign(F.element(like.add(uint(2)))); f3.assign(F.element(like.add(uint(3)))); f4.assign(F.element(like.add(uint(4)))); oc.assign(this.occ[formId].element(uint(w2.y))); });
          const a = w2.x.mul(TAU / 6).add(PILLAR.PHI), n = vec3(cos(a), 0, sin(a)), t = vec3(sin(a).negate(), 0, cos(a)), along = w0.y.div(min(k, PILLAR.TILES)).sub(0.5).mul(k).mul(PILLAR.S);
          const at = select(lid, vec3(w0.z, w0.w, w2.w), n.mul(w0.z.add(k.sub(1).mul(PILLAR.AP))).add(t.mul(along)).add(vec3(0, w0.w, 0))), wq = this.wide.element(i.mul(uint(5)).add(uint(1))).toVar();
          f0.assign(vec4(pillars.element(si.add(2)).xyz.add(qrot(pillars.element(si.add(1)), at)), wq.x)); f1.assign(vec4(wq.yzw, f1.w)); broad.assign(saturate(k.sub(1).mul(2)).mul(PILLAR.BROAD - 1).add(1)); f4.z.mulAssign(broad);
          If(w2.z.greaterThan(-0.5), () => { f2.y.assign(1); f2.z.assign(w2.z); });
        });
      }
      const restP = f0.xyz, restQ = vec4(f0.w, f1.x, f1.y, f1.z), u = f4.y, kind = f2.x;
      const pA = int(f3.z), pB = int(f3.w), wB = f4.x;
      const h1 = irand(1).toVar(), h2 = irand(2).toVar(), h3 = irand(3).toVar(), h4 = irand(4).toVar(), h5 = irand(5).toVar(), h6 = irand(6).toVar();
      const time = U.time, dt = U.dt;

      // ---- pose: two part transforms blended by the joint weight
      const qa = partQ.element(pA).toVar(), ta = partT.element(pA).toVar(), px = partX.element(pA).toVar(), qb = partQ.element(pB).toVar(), tb = partT.element(pB).toVar();
      const local = vec3(restP).toVar(), grow = float(1).toVar(), glowK = float(1).toVar(), jumped = bool(false).toVar(), rigid = float(0).toVar(), swim = float(0).toVar(), warm = float(0).toVar(), flySize = float(1).toVar(), ownQ = restQ.toVar();
      if (formId === 'conductor') swarmPose({ If, form: data.forms.conductor, U, partId: pA, local, restQ: ownQ, oc, len: f1.w, glowK, sizeK: grow, warm, jumped, swim });      // the whirlwind, and the stream down the braid
      if (formId === 'eye') {      // the lids close by drawing out from the rim to the middle line, like a shutter; the lashes stay on the outer edge and droop
        If(px.z.greaterThan(4.5), () => {
          const r = restP.sub(U.eyeC), x = dot(r, U.eyeX), y = dot(r, U.eyeY).toVar(), z = dot(r, U.eyeZ), up = y.greaterThan(0), a = abs(y).toVar();
          const yi = select(up, float(9.2), float(7.5)).mul(max(float(0), x.div(21.5).pow2().oneMinus())), yo = select(up, float(12), float(10.3)).mul(max(float(0.1), x.div(24).pow2().oneMinus())).toVar();
          const t = max(float(0), a.sub(yi)).div(max(float(0.4), yo.sub(yi))).toVar(), shut = select(t.greaterThan(1), a, yo.mul(t)).mul(0.8), c = U.lidC, a2 = mix(a, shut, c);
          local.assign(U.eyeC.add(U.eyeX.mul(x)).add(U.eyeY.mul(select(up, a2, a2.negate()))).add(U.eyeZ.mul(z.add(c.mul(max(float(0), x.div(22).pow2().oneMinus())).mul(max(float(0), a2.div(12).pow2().oneMinus())).mul(1.2)))));
          grow.assign(select(t.greaterThan(1), float(1), c.mul(0.9).add(1)));
        });
      }
      const p = mix(qrot(qa, local).add(ta.xyz), qrot(qb, local).add(tb.xyz), wB).toVar();
      const q = qmul(qnlerp(qa, qb, wB), ownQ).toVar();
      const glow = f2.z.mul(glowK).toVar(), heat = warm.toVar(), open = float(0).toVar();
      const oScale = f1.w.mul(grow).toVar(), oFlip = f2.y.toVar(), oCol = vec3(f2.w, f3.x, f3.y).toVar(), oWm = f4.z.toVar(), oTm = f4.w.toVar();
      if (formId === 'conductor') swarmHero({ If, form: data.forms.conductor, U, partId: pA, p, scale: oScale });

      if (formId === 'wyrm') {     // bend the straight body along the run-time spline. px.z: 0 world, 1 follows the path, 2 rigid with the neck frame, 3 a tower, 4 a coat tail, 5 a lid
        If(px.z.greaterThan(0.5).and(px.z.lessThan(2.5)), () => {
          const sc = select(px.z.greaterThan(1.5), float(0), p.z.negate().clamp(0, U.spineL)).toVar(), lat = vec3(p.x, p.y, p.z.add(sc));
          const fi = sc.div(U.spineL).mul(SPLINE_SEGS), i0 = min(int(floor(fi)), int(SPLINE_SEGS - 1)).toVar(), fr = fi.sub(float(i0));
          const Qs = qnlerp(splineQ.element(i0), splineQ.element(i0.add(int(1))), fr).toVar();
          p.assign(mix(splineP.element(i0).xyz, splineP.element(i0.add(int(1))).xyz, fr).add(qrot(Qs, lat)));
          q.assign(qmul(Qs, q));
        });
      }

      if (formId === 'conductor') { If(px.z.greaterThan(0.5).and(px.z.lessThan(2.5)), () => { p.addAssign(U.waist.mul(smoothstep(0.1, 4.5, local.y))); }); }      // the braid stays on the floor and follows the waist

      if (formId === 'conductor') {      // the coat tails ripple, more the further they hang from the waist
        If(px.z.greaterThan(3.5), () => { const r = restP.sub(U.coatC), d = length(r.yz).div(6).toVar(), k = d.mul(d).mul(0.8).add(d.mul(0.2)), s = select(r.x.lessThan(0), float(0), float(1.3)); p.addAssign(vec3(sin(time.mul(1.25).sub(d.mul(3.6)).add(s)).mul(0.4), sin(time.mul(1.6).sub(d.mul(4.6)).add(s)).mul(0.42), sin(time.mul(0.9).sub(d.mul(3)).add(s)).mul(0.5)).mul(k)); });
      }

      // ---- life: a slow breath out from the core, each shard trembling on its own clock
      const heart = formId === 'conductor' ? select(swarmFree({ form: data.forms.conductor, U, partId: pA, bend: px.z }), vec3(U.flockC.x, U.core.y, U.flockC.z), U.core) : U.core;      // the core moves round as the boss turns: the swarm must not feel that
      const toCore = p.sub(heart).toVar(), ph = h1.mul(TAU), small = saturate(f1.w.oneMinus().mul(1.6)).mul(oc.w.mul(0.9).add(0.1)).toVar();      // the skin is laid in flat fields: only loose shards tremble freely
      p.addAssign(toCore.mul(U.breath.mul(sin(time.mul(1.15).sub(length(toCore).mul(0.22))))));
      p.addAssign(vec3(sin(time.mul(2.3).add(ph)), sin(time.mul(1.7).add(ph.mul(2.3))), sin(time.mul(2.9).add(ph.mul(1.7)))).mul(U.tremble.mul(f1.w).mul(small.mul(0.8).add(0.2))));
      q.assign(qmul(q, qAxisAngle(vec3(0, 0, 1), sin(time.mul(1.9).add(ph.mul(3.1))).mul(U.tremble.mul(2.0).mul(small)))));

      if (formId === 'conductor') swarmSkin({ If, form: data.forms.conductor, U, bend: px.z, loose: oc.w, restP, p, q, len: f1.w });

      // ---- a dissolved part (a tower not yet built): its shards are part of the whirlwind, and stream down out of it to where the tower rises, lowest shards first
      If(px.y.greaterThan(0.001), () => {
        const ord = saturate(restP.y.sub(px.w).div(12.5)).mul(0.85).add(h2.mul(0.15));
        const arrive = smoothstep(0, 1, saturate(px.y.oneMinus().mul(2.2).sub(ord.mul(1.2)))).toVar();
        const fly1 = formId === 'conductor' ? swarmTower({ U, lent, len0, len: f1.w }) : null, whirl = U.swK.greaterThan(0);
        const lane = floor(h3.mul(5)).toVar(), oa = lane.mul(1.2566).add(h4.mul(2.6)).add(time.mul(lane.mul(0.02).add(0.1))), orad = lane.mul(1.7).add(9).add(h5.sub(0.5).mul(1.1));
        let fl = U.flockC.add(vec3(cos(oa).mul(orad), sin(oa.mul(2).add(lane.mul(1.9))).mul(3.4).add(9).add(h6.sub(0.5).mul(1.1)), sin(oa).mul(orad)));
        let flQ = qmul(qFromTo(vec3(0, 0, 1), vec3(sin(oa).negate(), 0, cos(oa))), qAxisAngle(vec3(0, 0, 1), h1.mul(TAU).add(time)));
        if (fly1) { fl = select(whirl, U.flockC.add(fly1.p), fl); flQ = select(whirl, fly1.q, flQ); const g = arrive.oneMinus(); flySize.assign(mix(select(whirl, fly1.size, float(1)), float(1), smoothstep(0, 0.4, arrive))); oWm.mulAssign(mix(select(whirl, select(lent, wide0.div(max(kindW(f2.x).mul(f4.z), 1e-3)), fly1.wide.div(broad)), float(1)), float(1), arrive)); oCol.assign(select(lent.and(whirl), mix(col0, oCol, smoothstep(0.1, 0.8, arrive)), oCol)); heat.assign(max(heat, select(whirl, fly1.warm, float(0)).mul(g))); swim.assign(max(swim, select(whirl, fly1.swim, float(0)).mul(g))); oc.w.assign(max(oc.w, g)); jumped.assign(whirl.and(fly1.jumped).and(arrive.lessThan(0.02))); }
        const mid = mix(mix(fl, p, 0.62).add(vec3(0, 3, 0)), U.streamVia.add(rndDir(h4, h5).mul(0.9)), U.useVia.mul(formId === 'conductor' ? 0.35 : 1));
        p.assign(mix(mix(fl, mid, arrive), mix(mid, p, arrive), arrive));
        q.assign(qnlerp(flQ, q, smoothstep(0.5, 1, arrive)));
        const mv = sin(arrive.mul(PI)); heat.assign(max(heat, mv)); open.assign(max(open, arrive.oneMinus())); oc.z.assign(mix(float(2), oc.z, arrive)); glow.assign(mix(fly1 ? select(whirl, pow(h1, 9).mul(0.3).mul(fly1.glow), h1.mul(h1).mul(0.35)) : h1.mul(h1).mul(0.35), glow, arrive));
      });

      const isTick = float(0).toVar(), lag = float(0).toVar();
      {
        // the clock (on the ring behind the Conductor, round the Wyrm's neck, round the iris: the same shards) lights one tick per beat (tick 0 at twelve o'clock, counting clockwise seen from the front), and keeps a trail of lit ticks
        const rr = restP.sub(U.ringC), ang = atan(dot(rr, U.ringX), dot(rr, U.ringY));
        const tick = round(fract(ang.div(TAU).add(1)).mul(U.tickN)).mod(U.tickN);
        const onTick = abs(f3.z.sub(U.ringPart)).lessThan(0.5).and(f1.w.greaterThan(0.7)).and(kind.greaterThan(3.5).or(abs(kind.sub(2)).lessThan(0.5)));
        const behind = U.tickIdx.sub(tick).add(U.tickN).mod(U.tickN);           // ticks since this one was lit
        glow.assign(select(onTick.and(U.tickIdx.greaterThanEqual(0)), select(behind.lessThan(0.5), U.tickPulse, float(0)).add(select(behind.lessThan(22), U.tickFill, float(0.05))), glow)); isTick.assign(select(onTick, float(1), float(0)));
      }
      if (formId === 'conductor') {
        const kw = select(kind.lessThan(0.5), float(0.22), select(kind.lessThan(1.5), float(0.4), select(kind.lessThan(2.5), float(0.088), select(kind.lessThan(3.5), float(0.5), float(0.115)))));

        // attack channels: chosen parts (and a share of the rest) leave the rig and build a hexagonal block, or a drill-shaped line
        U.ch.forEach((ch, c) => {
          const bit = c === 0 ? fract(px.x.mul(0.5)).greaterThan(0.25) : px.x.greaterThan(1.5);
          If(bit.or(h5.lessThan(ch.frac)).and(ch.w.greaterThan(0.001)), () => {
            const line = ch.mode.greaterThan(0.5).and(ch.mode.lessThan(1.5)), maul = ch.mode.greaterThan(1.5), ord = h6;
            const e = smoothstep(0, 1, saturate(ch.w.mul(ch.stagger.add(1)).sub(ord.mul(ch.stagger)))).toVar();
            const alt = vec3(0).toVar(), altQ = vec4(0, 0, 0, 1).toVar(), aS = oScale.toVar(), aW = oWm.toVar(), aT = oTm.toVar(), aG = float(0).toVar(), aF = oFlip.toVar();
            If(line, () => {             // along local +Z from 0 to 1: three strands wound into a drill, tapering to a point
              const z = h6, strand = floor(h2.mul(3)), a = strand.mul(TAU / 3).add(z.mul(ch.size.z).mul(0.42)).add(ch.twist).add(h3.sub(0.5).mul(0.9));
              const r = z.oneMinus().pow(0.6).mul(ch.size.x).mul(h4.mul(0.35).add(0.75)), dirR = vec3(cos(a), sin(a), 0);
              alt.assign(ch.centre.add(qrot(ch.quat, vec3(dirR.xy.mul(r), z.mul(ch.size.z)))));
              const t = normalize(vec3(sin(a).negate().mul(0.5), cos(a).mul(0.5), 1));
              altQ.assign(qmul(ch.quat, qmul(qFromTo(vec3(0, 0, 1), t), qFacing(vec3(cos(a), sin(a), 0), vec3(0, 0, 1)))));
              aS.assign(min(max(oScale, h1.mul(0.35).add(0.35)), float(0.8))); aW.assign(min(oWm, float(0.8))); aG.assign(h1.mul(h1).mul(0.9));
            }).ElseIf(maul, () => {      // a maul drawn out of a tower. Both live in one frame (local +Y along the haft, 0 where it is gripped; Z the head's long axis, in the plane of the swing) and every shard goes from its place on the pillar
              // straight to the matching place on the maul: the lower half draws thin into the haft, the top swells into the head, a six-sided drum that flares to its two striking faces, and some of the lower ones slide up the haft into it
              const L = ch.size.y, HL = 3.7, rows = 9, r = qrot(U.hQ, restP.sub(U.hP)).toVar(), up = saturate(r.y.div(12)).toVar(), slides = up.lessThan(0.5).and(h5.lessThan(0.4)), isHead = up.greaterThan(0.5).or(slides), isHaft = isHead.not(), isCap = h3.lessThan(0.24).and(isHead);
              const side = asin(r.z.div(max(length(r.xz), 0.1)).clamp(-1, 1)).mul(2 / PI).toVar(), end = select(side.lessThan(0), float(-1), float(1)), yy = mix(select(slides, h4, up.mul(2).sub(1)), h4, 0.35).toVar();
              const round6 = (a) => round(a.div(TAU / 6)), aHead = select(r.x.greaterThan(0), mix(float(-PI / 2), float(PI / 2), yy), mix(float(PI * 1.5), float(PI / 2), yy)).toVar(), an = round6(aHead).mul(TAU / 6), nn = vec3(cos(an), sin(an), 0), tt = vec3(sin(an).negate(), cos(an), 0);
              const face = round6(atan(r.z, r.x)), af = face.mul(TAU / 6), hn = vec3(cos(af), 0, sin(af)), along = mix(up.mul(2), h4, 0.3).toVar(), hrow = floor(along.mul(15.99)).toVar(), hband = hrow.mod(5).lessThan(0.5), hp = hn.mul(U.hFat.mul(0.42)).add(vec3(0, hrow.add(0.5).div(16).mul(L.add(0.4)).sub(1.9), 0));
              const row = floor(side.mul(0.5).add(0.5).clamp(0, 0.999).mul(rows)).toVar(), zz = row.add(0.5).div(rows).mul(2).sub(1), az = abs(zz), rad = select(az.greaterThan(0.72), float(2.45), select(az.greaterThan(0.5), float(2.1), float(1.7))).mul(U.hFat), col = floor(h2.mul(3)).sub(1), band = az.greaterThan(0.72);
              const sp = nn.mul(rad.mul(0.87).mul(select(h1.lessThan(0.3), float(0.86), float(1)))).add(tt.mul(col.mul(rad.mul(0.32)))).add(vec3(0, 0, zz.mul(HL)));
              const cr = sqrt(h4).mul(2.1).mul(U.hFat), cp = vec3(cos(aHead).mul(cr), sin(aHead).mul(cr), end.mul(HL + 0.12));
              alt.assign(ch.centre.add(qrot(ch.quat, select(isHaft, hp, vec3(0, L, 0).add(select(isCap, cp, sp))))));
              altQ.assign(qmul(ch.quat, select(isHaft, qFacing(hn, vec3(0, 1, 0)), select(isCap, qFacing(vec3(0, 0, 1).mul(end), vec3(cos(aHead), sin(aHead), 0)), qFacing(nn, vec3(0, 0, 1).mul(select(zz.lessThan(0), float(-1), float(1))))))));
              aS.assign(select(isHaft, L.add(0.4).div(16).mul(1.55), select(isCap, float(1.0), float(HL * 2 / rows * 1.5))));
              aW.assign(select(isHaft, float(0.5), select(isCap, float(0.55), rad.mul(0.42))).div(kw.mul(aS))); aT.assign(1.7); aF.assign(select(isHaft, select(hband, float(1), float(0)), select(isCap.not().and(band), float(1), float(0))));
              aG.assign(select(isHaft, select(face.abs().lessThan(0.5), float(0.8), float(0)), select(isCap, float(0.5), select(row.equal(floor(float(rows / 2))), float(0.95), h6.mul(h6).mul(0.3)))));
              e.assign(smoothstep(0, 1, saturate(ch.w.mul(1.7).sub(select(slides, h6.mul(0.45).add(0.2), select(isHead, h6.mul(0.25).add(yy.mul(0.4)), h6.mul(0.2).add(saturate(r.y.sub(U.hGrip).div(4)).mul(0.25)))).mul(1)).div(1.05))));
              lag.assign(select(isHead.and(h1.greaterThan(0.76)), U.hTrail, float(0)));
            }).Else(() => {              // hexagonal prism, axis local Y: rows of plates like the towers, two layers deep, with a studded striking face and a lid of plates on top
              const face = floor(h2.mul(6)), cap = h3.lessThan(0.34), lid = h3.lessThan(0.15), rows = 7.0, cols = 9.0;
              const row = floor(h4.mul(rows)).toVar(), colI = floor(h1.mul(cols)), lx = colI.add(0.5).add(fract(row.mul(0.5)).sub(0.25)).div(cols).sub(0.5), layer = select(h5.lessThan(0.35), float(0.82), float(1));
              const a = face.mul(TAU / 6), n = vec3(cos(a), 0, sin(a)), t = vec3(sin(a).negate(), 0, cos(a)), R = ch.size.x.mul(0.5), ap = R.mul(0.866).mul(layer);
              const yy = row.add(0.5).div(rows).sub(0.5).mul(ch.size.y);
              const side = n.mul(ap).add(t.mul(lx.mul(R).mul(layer))).add(vec3(0, yy, 0));
              const rad = sqrt(h4).mul(R).mul(0.86), ca = h1.mul(TAU), capP = vec3(cos(ca).mul(rad), ch.size.y.mul(-0.5).sub(h6.mul(0.25)).mul(select(lid, float(-0.92), float(1))), sin(ca).mul(rad));
              const L = ch.size.y.div(rows).mul(1.35), W = R.div(cols).mul(1.25);
              alt.assign(ch.centre.add(qrot(ch.quat, select(cap, capP, side))));
              altQ.assign(qmul(ch.quat, select(cap, qFacing(normalize(vec3(cos(ca), select(lid, float(-0.12), float(0.4)), sin(ca))), vec3(0, select(lid, float(1), float(-1)), 0)), qFacing(n, vec3(0, -1, 0)))));
              aS.assign(select(lid, float(1.1), select(cap, float(0.75), L))); aW.assign(select(lid, float(0.42), select(cap, float(0.16), W)).div(kw.mul(aS))); aT.assign(1.6);
              aG.assign(select(row.greaterThan(rows - 1.5).or(row.lessThan(0.5)).or(cap), select(lid, h6.mul(h6).mul(0.2), select(cap, float(0.4), float(0.75))), h6.mul(h6).mul(0.25)));
            });
            const mid = mix(p, alt, 0.5).add(ch.via.add(flow(p.mul(0.35).add(h4.mul(3)), time.mul(0.6)).mul(0.7)).mul(select(maul, float(0), float(1))));
            const mv = sin(e.mul(PI)).mul(select(maul, float(0.55), float(1))).toVar();
            p.assign(mix(mix(p, mid, e), mix(mid, alt, e), e)); q.assign(qnlerp(q, altQ, e));
            oScale.assign(mix(oScale, aS, e)); oWm.assign(mix(oWm, aW, e)); oTm.assign(mix(oTm, aT, e)); glow.assign(mix(glow, aG, e)); oFlip.assign(mix(oFlip, aF, e)); rigid.assign(max(rigid, select(maul.and(bit), float(1), float(0))));      // the maul is one solid thing in his hands from the moment he takes hold
            heat.assign(max(heat, max(mv.mul(0.8), e.mul(ch.heat)))); open.assign(max(open, e.mul(select(line, float(0.12), select(maul, float(0.9), float(0.7))))));
          });
        });
      }

      // ---- the giant tower: everything that flies round him is drawn up into it, the foot first; in the end his body too, into its top (doom.js)
      const dE = float(0).toVar(), ground = bool(false).toVar(), struck = bool(false).toVar(), dAt = vec3(0).toVar();
      if (formId === 'conductor') If(U.dmOn.greaterThan(0.5), () => {
        const d0 = this.wide.element(i.mul(uint(5)).add(uint(3))).toVar(), d1 = this.wide.element(i.mul(uint(5)).add(uint(4))).toVar();
        const his = d0.w.greaterThan(5), what = select(his, floor(d0.w.sub(10)), d0.w).toVar();
        If(d0.w.greaterThan(-0.5).and(his.not().or(U.dmB.greaterThan(0))), () => {
          const s = saturate(U.dmK.sub(d0.y.div(DOOM.H).pow(0.8).mul(0.68).add(h6.mul(0.09)).add(0.04)).div(0.19)).toVar(), e = smoothstep(0, 1, s).toVar(), C = vec3(U.dmC.x, 0, U.dmC.z), bell = sin(e.mul(PI)).toVar();
          dE.assign(e); dAt.assign(d0.xyz);
          const to = rotY(d0.xyz, U.dmYaw).add(vec3(0, U.dmC.y, 0)).toVar(), from = p.sub(C).toVar(), A = float(-2.4), m = mix(rotY(from, A.mul(e)), rotY(to, A.mul(e.sub(1))), e).toVar();
          const r0 = max(length(m.xz), 0.05).toVar(), r = max(r0, mix(length(from.xz), length(to.xz), e).mul(0.8)).add(bell.mul(h3.mul(4).add(1))), y = mix(from.y, to.y, smoothstep(0, 0.85, e));      // up along a wide turn round the shaft, never through its middle
          const way = vec3(m.x.div(r0).mul(r), y, m.z.div(r0).mul(r)).toVar(); If(his, () => { const S = doomStream({ U, from, to, ord: fract(d0.w).div(0.9) }); e.assign(S.e); way.assign(S.at); bell.assign(sin(e.mul(PI))); dE.assign(e); });
          p.assign(C.add(way));
          const a = d1.x.sub(U.dmYaw), out = vec3(cos(a), 0, sin(a)), dq = select(what.greaterThan(1.5), qFacing(vec3(0, select(what.greaterThan(2.5), float(1), float(-1)), 0), out), qFacing(out, vec3(0, 1, 0)));
          q.assign(qnlerp(q, dq, smoothstep(0.55, 1, e))); oScale.assign(mix(oScale.mul(flySize), d1.y, e)); flySize.assign(1); oWm.assign(mix(oWm, d1.z.div(kindW(kind).mul(d1.y)), e)); oTm.assign(mix(oTm, float(1.5), e)); oFlip.assign(mix(oFlip, select(what.greaterThan(0.5).and(what.lessThan(1.5)), float(1), float(0)), e));
          glow.assign(mix(glow, d1.w.mul(U.dmLit.add(U.dmFull.mul(smoothstep(U.dmWave.sub(2), U.dmWave.add(5), d0.y)))), e)); heat.assign(max(heat.mul(e.oneMinus()), bell.mul(0.75))); swim.assign(max(swim.mul(e.oneMinus()), bell)); open.assign(max(open, smoothstep(0.3, 1, e).mul(0.6))); oc.z.assign(2); oc.w.mulAssign(e.oneMinus());
          rigid.assign(max(rigid, smoothstep(0.9, 1, e).mul(U.dmRigid))); jumped.assign(jumped.and(e.lessThan(0.3)));
          ground.assign(U.dmHit.greaterThan(-0.5).and(to.y.lessThan(0.15)).and(e.greaterThan(0.5))); struck.assign(ground.and(d0.y.add(U.dmFoot0).greaterThanEqual(0.15)));
        });
      });

      const tgtP = p.toVar(), tgtQ = q.toVar(), fly = heat.mul(0.6).toVar();
      if (formId === 'conductor') If(U.asOn.greaterThan(0.5), () => { assemblePose({ U, loose: select(swarmMember({ form: data.forms.conductor, partId: pA, px }), float(1), float(0)), p: tgtP, q: tgtQ, scale: oScale, glow, heat, open, swim, fly, jumped }); });      // the entrance: he puts himself together (assemble.js)

      // ---- morph: an analytic path from the snapshot to the live pose, driven by mT (0..1), so it can be scrubbed
      If(U.morphOn.greaterThan(0.5), () => {
        const S0 = snap.element(b).toVar(), S1 = snap.element(b.add(uint(1))).toVar(), S2 = snap.element(b.add(uint(2))).toVar(), S3 = snap.element(b.add(uint(3))).toVar(), S4 = snap.element(b.add(uint(4))).toVar(); If(S4.w.lessThan(0), () => { S4.w.assign(S4.w.negate().sub(1)); });
        const from = S0.xyz, fromQ = S1, T = U.mT, C = U.mC;
        const key = saturate(U.mBias.add(dot(U.mOrder, vec4(h1, saturate(from.y.div(14)), u, saturate(length(from.xz.sub(C.xz)).div(40)))))).toVar();
        const smooth = (x) => x.mul(x).mul(x.mul(-2).add(3));
        const back = (x) => { const m = x.sub(1); return m.mul(m).mul(m.mul(2.0).add(1.0)).add(1); };       // eases out past the end and settles
        const blend = float(1).toVar(), axis = rndDir(h4, h5).toVar();

        If(U.mStyle.lessThan(0.5), () => {
          // FLOW: straight flight with a swirl about the centre, curl noise and an arc, staggered by `key`
          const D = U.mStagger, s = saturate(T.sub(key.mul(D)).div(D.oneMinus())).toVar(), e = mix(smooth(s), back(s), s).toVar(), bell = sin(s.mul(PI)).toVar();
          const A = U.mSwirl.mul(h2.mul(0.6).add(0.7));
          tgtP.assign(mix(rotY(from.sub(C), A.mul(e)), rotY(p.sub(C), A.mul(e.oneMinus()).negate()), e).add(C)
            .add(flow(from.mul(0.09).add(h3.mul(1.5)), time.mul(0.25)).mul(U.mCurl.mul(bell))).add(vec3(0, U.mArc.mul(bell), 0)));
          tgtQ.assign(qnlerp(fromQ, q, e));
          heat.assign(max(heat, bell)); fly.assign(bell); blend.assign(e);
        }).ElseIf(U.mStyle.lessThan(1.5), () => {
          // CURTAIN: the body fails in patches and drops like a cut curtain; the pile is caught by the vortex; three strands climb a column and pour into the new form
          const tSec = T.mul(U.mSeconds), g = float(22), a2 = U.mSplit.y;
          const tA = max(tSec.sub(h1.mul(0.2).add(blotch(from.mul(0.3)).mul(0.8)).mul(U.mSplit.x.mul(U.mSeconds))), 0).toVar();
          const fy = h2.mul(h2).mul(0.5).add(0.05), tLand = sqrt(max(from.y.sub(fy), 0).mul(2).div(g)).toVar(), tf = min(tA, tLand).toVar(), since = max(tA.sub(tLand), 0).toVar();
          const outDir = normalize(from.xz.sub(C.xz).add(vec2(h3.sub(0.5), h4.sub(0.5)).mul(1.5)).add(vec2(1e-4, 0)));
          const xz = from.xz.add(outDir.mul(tf.mul(h3.mul(1.7).add(0.3)).add(exp(since.mul(-4)).oneMinus().mul(h5.mul(1.6)).mul(saturate(tLand)))));
          const y = max(from.y.sub(g.mul(0.5).mul(tf).mul(tf)), fy).add(sin(saturate(since.mul(3.2)).mul(PI)).mul(h6.mul(h6)).mul(0.9).mul(saturate(tLand)));      // one small bounce
          const rel = xz.sub(C.xz), rp = length(rel).toVar(), ap = atan(rel.y, rel.x);
          const DB = U.mStagger.mul(a2.oneMinus()), sB = saturate(T.sub(a2).sub(key.mul(DB)).div(a2.oneMinus().sub(DB))).toVar();
          // the pile starts turning before it lifts
          const pull = saturate(T.sub(a2.mul(0.72)).div(a2.mul(0.28))).toVar(), spin = pull.mul(pull).mul(tSec.sub(a2.mul(0.72).mul(U.mSeconds))).mul(1.5).div(rp.mul(0.12).add(1));
          const a0 = ap.add(spin).toVar(), rIn = mix(rp, min(rp, float(9)).mul(0.75).add(h5.mul(1.5)), pull.mul(pull)).toVar();
          const climb = pow(sB, 1.25), hy = mix(y, U.mColH.mul(h1.mul(0.12).add(0.94)), smoothstep(0.05, 0.8, sB).mul(climb.mul(0.5).add(0.5))).toVar();
          const strand = floor(h5.mul(3)), as = strand.mul(TAU / 3).add(hy.mul(0.3)).add(tSec.mul(U.mTurns)).add(h4.sub(0.5).mul(0.75)).toVar();
          const asn = as.sub(round(as.sub(a0).div(TAU)).mul(TAU));                    // the nearest equal angle, so nothing whips round
          const inCol = smoothstep(0, 0.38, sB).toVar(), rCol = U.mColR.mul(h3.mul(0.5).add(0.75)).add(exp(hy.mul(-0.32)).mul(6)), rr = mix(rIn, rCol, inCol), aa = mix(a0, asn, inCol);
          const helix = vec3(C.x.add(cos(aa).mul(rr)), hy, C.z.add(sin(aa).mul(rr)));
          const w = smoothstep(0.5, 1, sB).toVar(), wb = mix(w, back(w), w);
          const lift = vec3(cos(aa.add(1.2)).mul(5), 3, sin(aa.add(1.2)).mul(5)).mul(sin(w.mul(PI)));      // leaves the column along its turn
          tgtP.assign(mix(helix, p, wb).add(lift));
          const qFall = qmul(qAxisAngle(axis, tf.mul(h6.mul(7).add(3))), fromQ), qFlat = qAxisAngle(vec3(0, 1, 0), h4.mul(TAU).sub(spin));
          tgtQ.assign(qnlerp(qnlerp(qFall, qFlat, saturate(since.mul(6)).mul(saturate(tLand.mul(8)))), q, w));
          const run = sin(sB.mul(PI));
          heat.assign(max(heat, run.mul(0.9))); fly.assign(smoothstep(0.02, 0.2, sB).mul(smoothstep(1.0, 0.85, w))); blend.assign(w);
          glow.assign(glow.mul(max(w, isTick))); open.assign(max(open, saturate(tA.mul(3))));
        }).ElseIf(U.mStyle.lessThan(2.5), () => {
          // BURST: blown out into a cloud that hangs across the arena; every shard turns its strip light to the player; then all rush to the new form
          const b1 = U.mSplit.x, b2 = U.mSplit.y;
          const dirC = normalize(mix(rndDir(h2, h3), normalize(from.sub(U.mCloudC).add(vec3(0, 1e-3, 0))), 0.35));
          const Ci = U.mCloudC.add(dirC.mul(U.mCloud).mul(pow(h4, 0.42))).toVar(); Ci.y.assign(max(Ci.y, h5.mul(1.5).add(0.4)));
          const sA = saturate(T.sub(h1.mul(b1).mul(0.25)).div(b1.mul(0.75))).toVar(), eA = float(1).sub(pow(sA.oneMinus(), 3.5)).toVar();
          const hold = mix(from, Ci, eA).add(flow(Ci.mul(0.07), time.mul(0.18)).mul(U.mCurl.mul(0.3)).mul(eA)).toVar();
          const dPl = U.mPlayer.sub(hold).toVar(), dist = length(dPl).toVar();
          const faceW = smoothstep(0, 0.055, T.sub(mix(b1, b2, 0.25)).sub(dist.mul(0.0014))).mul(U.mFace).toVar();
          const qTumble = qmul(qAxisAngle(axis, eA.mul(h1.sub(0.5)).mul(22).add(time.mul(h6.sub(0.5)))), fromQ), qLook = qFacing(dPl.div(max(dist, 0.01)), vec3(0, 1, 0));
          const DC = U.mStagger.mul(b2.oneMinus()), sC = saturate(T.sub(b2).sub(key.mul(DC)).div(b2.oneMinus().sub(DC))).toVar(), eC = mix(pow(sC, 2.4), back(sC), smoothstep(0.35, 0.95, sC)).toVar();
          const A = U.mSwirl.mul(eC.oneMinus()).mul(eC).mul(2), ctrl = mix(hold, p, 0.45).add(vec3(0, U.mArc, 0));
          tgtP.assign(rotY(mix(mix(hold, ctrl, eC), mix(ctrl, p, eC), eC).sub(C), A).add(C));
          tgtQ.assign(qnlerp(qnlerp(qTumble, qLook, faceW), q, smoothstep(0.4, 1, eC)));
          const look = faceW.mul(smoothstep(0.25, 0, sC));
          heat.assign(max(heat, max(sin(sA.mul(PI)).mul(0.85), max(look.mul(0.6), sin(sC.mul(PI)).mul(0.9))))); fly.assign(max(smoothstep(1, 0.6, eA).mul(smoothstep(0, 0.02, sA)), sin(saturate(sC).mul(PI)))); blend.assign(smoothstep(0.2, 1, eC));
          glow.assign(mix(mix(glow, max(glow, float(0.45)), look), glow, eC)); open.assign(max(open, smoothstep(0, 0.2, sA)));
        }).ElseIf(U.mStyle.lessThan(3.5), () => {
          // SCATTER: the body bursts around its core and hangs there in a slow orbit (the game may hold it), then snaps back together, maybe somewhere else
          const b1 = U.mSplit.x, b2 = U.mSplit.y, rel = from.sub(C), l = max(length(rel), 0.3), d = normalize(rel.div(l).add(rndDir(h2, h3).mul(0.55)));
          const sA = saturate(T.div(b1)).toVar(), eA = float(1).sub(pow(sA.oneMinus(), 4)).toVar();
          const far = d.mul(l.mul(0.7).add(4).add(h4.mul(h4).mul(9))).toVar(), orb = rotY(mix(rel, far, eA), U.mHold.mul(h5.mul(0.35).add(0.2)).add(eA.mul(0.5))).toVar();
          const hold = C.add(orb).add(flow(far.mul(0.12), time.mul(0.3)).mul(eA.mul(0.8))).toVar(); hold.y.assign(max(hold.y, h5.mul(0.8).add(0.15)));
          const DC = U.mStagger.mul(b2.oneMinus()), sC = saturate(T.sub(b2).sub(key.mul(DC)).div(b2.oneMinus().sub(DC))).toVar(), eC = mix(pow(sC, 2), back(sC), smoothstep(0.3, 0.95, sC)).toVar();
          tgtP.assign(mix(mix(hold, mix(hold, p, 0.5).add(vec3(0, U.mArc, 0)), eC), p, eC));
          tgtQ.assign(qnlerp(qmul(qAxisAngle(axis, eA.mul(h1.sub(0.5)).mul(16).add(U.mHold.mul(h6.sub(0.5)).mul(2))), fromQ), q, smoothstep(0.35, 1, eC)));
          heat.assign(max(heat, max(sin(sA.mul(PI)), sin(sC.mul(PI)).mul(0.8)))); fly.assign(max(smoothstep(1, 0.6, eA).mul(smoothstep(0, 0.05, sA)), sin(sC.mul(PI)))); blend.assign(eC);
          open.assign(max(open, eA.mul(eC.oneMinus())));
          If(px.z.greaterThan(2.5).and(px.z.lessThan(3.5)).and(px.y.lessThan(0.5)), () => { tgtP.assign(p); tgtQ.assign(q); heat.assign(0); fly.assign(0); blend.assign(1); open.assign(0); });      // towers stand through a scatter
        }).Else(() => {
          // POUR: the body lets go front first, narrows into a braided stream along the line from mA to mB, low at its tail, and fills the pose at the far end; the spiral leaves last and trails behind
          const run = U.mB.sub(U.mA), rl = length(run.xz).toVar(), d = select(rl.greaterThan(0.1), vec3(run.x, 0, run.z).div(max(rl, 0.1)), vec3(0, 0, 1)).toVar(), sd = vec3(d.z, 0, d.x.negate()).toVar();
          const f0 = from.sub(U.mA).toVar(), f1_ = p.sub(U.mA).toVar(), high = smoothstep(9, 13, f0.y).mul(oc.w).toVar(), tail = oc.w.mul(select(from.y.lessThan(1.2), float(1), float(0.7)));
          const key4 = saturate(dot(f0, d).div(16).add(0.5).oneMinus().mul(0.38).add(h1.mul(0.2)).add(tail.mul(0.42))).toVar(), DP = U.mStagger, s = saturate(T.sub(key4.mul(DP)).div(DP.oneMinus())).toVar(), e = mix(smooth(s), s.mul(s).mul(s).mul(s.mul(s.mul(6).sub(15)).add(10)), 0.4).toVar(), bell = sin(s.mul(PI)).toVar(), nar = smoothstep(0, 0.65, bell).mul(high.mul(0.75).oneMinus()).toVar();
          const al = mix(dot(f0, d), dot(f1_, d), e), hy = mix(float(5.2), float(1.3), key4), off = vec2(mix(dot(f0, sd), dot(f1_, sd), e), mix(f0.y, f1_.y, e).sub(hy)).mul(nar.mul(0.86).oneMinus()).toVar();
          const tw = al.mul(0.02).add(1.3).mul(nar), ct = cos(tw), st = sin(tw), sa = floor(h3.mul(3)).mul(TAU / 3).add(al.mul(0.42)).add(h4.sub(0.5).mul(0.9)), sr = mix(float(1.7), float(0.55), key4).mul(h5.mul(0.5).add(0.6)).mul(nar);
          tgtP.assign(U.mA.add(d.mul(al)).add(sd.mul(off.x.mul(ct).sub(off.y.mul(st)).add(cos(sa).mul(sr)))).add(vec3(0, max(hy.add(off.x.mul(st)).add(off.y.mul(ct)).add(sin(sa).mul(sr)), select(p.y.lessThan(0.1), p.y, float(0.1))), 0)));
          tgtQ.assign(qnlerp(fromQ, q, e)); heat.assign(max(heat, bell.mul(h6.mul(0.6).add(0.25)))); fly.assign(smoothstep(0.1, 0.5, bell)); blend.assign(e); open.assign(max(open, bell));
          If(px.z.greaterThan(2.5).and(px.z.lessThan(3.5)).and(px.y.lessThan(0.5)), () => { tgtP.assign(p); tgtQ.assign(q); heat.assign(0); fly.assign(0); blend.assign(1); open.assign(0); });
        });
        oScale.assign(mix(S0.w, oScale.mul(flySize), blend)); flySize.assign(1); oFlip.assign(mix(S2.x, oFlip, blend));
        oCol.assign(mix(S3.xyz, oCol, blend)); oWm.assign(mix(S3.w, oWm, blend)); oTm.assign(mix(S4.x, oTm, blend));
        oc.x.assign(mix(S4.y, oc.x, blend)); oc.y.assign(mix(S4.z, oc.y, blend)); oc.z.assign(mix(S4.w, oc.z, blend));
        open.assign(max(open, sin(saturate(blend).mul(PI)).mul(0.8)));
      });

      // ---- dynamics: fallen (integrity), knocked loose (hits), or chasing the target
      const O0 = out.element(b).toVar(), O2 = out.element(b.add(uint(2))).toVar();
      const cur = O0.xyz.toVar(), curQ = out.element(b.add(uint(1))).toVar(), V = vel.element(i).toVar(), v = V.xyz.toVar(), timer = V.w.toVar();
      const fallen = irand(7).mul(0.55).add(blotch(restP.mul(0.45)).mul(0.45)).lessThan(U.fall.mul(U.morphOn.oneMinus()).mul(rigid.oneMinus())).or(U.fallAll.greaterThan(0.5)).toVar();
      if (formId === 'conductor') If(fallen.and(dE.greaterThan(0.5)).and(U.dmDead.greaterThan(-0.5)), () => {      // he dies under it: it comes apart in pieces, one after another
        const go = doomLetsGo(dAt, blotch).toVar(), cell = floor(dAt.mul(0.22)).add(100), ci = uint(cell.x).add(uint(cell.y).mul(uint(401))).add(uint(cell.z).mul(uint(160801))), c1 = hash(ci), c2 = hash(ci.add(uint(77777))), c3 = hash(ci.add(uint(555555)));
        fallen.assign(U.dmDead.greaterThan(go)); If(fallen.and(U.dmDead.sub(dt).lessThanEqual(go)), () => { v.assign(rndDir(c1, c2).mul(vec3(1, 0.25, 1)).mul(c3.mul(7).add(1.5)).add(rndDir(h3, h4).mul(h5.mul(h5).mul(2.5)))); timer.assign(0); });
      });
      for (let k = 0; k < MAX_HITS; k++) {
        const hp = hitP.element(int(k)), hs = hitS.element(int(k));
        If(hs.x.greaterThan(0).and(h1.lessThan(hs.z)), () => {
          const d = cur.sub(hp.xyz).toVar(), l = length(d).toVar();
          If(l.lessThan(hp.w), () => {
            const f = l.div(hp.w).oneMinus();
            v.addAssign(d.div(max(l, 0.05)).add(rndDir(h3, h4).mul(0.7)).add(vec3(0, 0.5, 0)).mul(hs.x.mul(f).mul(h5.mul(0.8).add(0.4))));
            timer.assign(max(timer, h6.mul(1.3).add(0.5).mul(hs.y)));
          });
        });
      }
      // staggered: the swarm is thrown off and lies on the floor until it gets up; then they take off one after another and stream back in along the turn of the spiral
      const downed = bool(false).toVar();
      if (formId === 'conductor') If(swarmMember({ form: data.forms.conductor, partId: pA, px }).and(fallen.not()).and(U.swDown.greaterThan(0.5).or(U.swSince.lessThan(9))), () => {
        If(U.swThrow.greaterThan(0.5), () => { v.assign(swarmBurst({ U, cur })); timer.assign(0); });
        downed.assign(U.swDown.greaterThan(0.5).or(U.swSince.lessThan(irand(19).mul(U.swLift))).and(dE.lessThan(0.01)));
        If(downed.not().and(timer.lessThanEqual(0)), () => {
          const e = saturate(timer.negate()).toVar(), left = e.oneMinus(), c = U.flockC.xz;      // the boss's position
          const rel = rotY(vec3(tgtP.x.sub(c.x), 0, tgtP.z.sub(c.y)), left.mul(left).mul(-0.9));
          tgtP.assign(vec3(c.x.add(rel.x), tgtP.y.add(sin(e.mul(PI)).mul(h5.mul(h5).mul(5).add(1.2))), c.y.add(rel.z))); swim.assign(max(swim, left)); fly.assign(max(fly, min(left.mul(3), float(1)))); heat.assign(max(heat, sin(e.mul(PI)).mul(h6.mul(0.6).add(0.2))));
        });
      });
      // the giant tower is ground away on the floor, and all of it is flung out over the arena (doomWreck)
      if (formId === 'conductor') If(struck, () => { v.assign(vec3(0, h6.mul(h6).mul(h6).mul(38).add(2), 0)); cur.y.assign(max(cur.y, 0.2)); timer.assign(0); });
      // a part that breaks (a tower, or the maul as it strikes): it cracks into pieces a metre or two across, and each flies its own way
      If(abs(ta.w).greaterThan(0.01), () => {
        const cell = floor(restP.mul(0.6)).add(200).toVar(), ci = uint(cell.x).add(uint(cell.y).mul(uint(401))).add(uint(cell.z).mul(uint(160801))), c1 = hash(ci).toVar(), c2 = hash(ci.add(uint(77777))).toVar(), c3 = hash(ci.add(uint(555555))).toVar(), k = abs(ta.w);
        const away = cur.xz.sub(U.burstC.xz).toVar(), al = max(length(away), 0.3).toVar(), own = rndDir(h3, h4).toVar(), n = qrot(curQ, vec3(0, 1, 0)).toVar();
        If(ta.w.greaterThan(0), () => {
          v.assign(vec3(n.x, 0, n.z).add(rndDir(c1, c2).mul(vec3(0.7, 0.5, 0.7))).mul(c3.mul(8).add(4)).add(vec3(away.x.div(al), 0, away.y.div(al)).mul(U.burstC.w.mul(c1.mul(6).add(3)))).add(vec3(0, c2.mul(6).add(1), 0)).add(own.mul(h5.mul(h5).mul(h5).mul(4).add(0.25))).mul(k)); timer.assign(c2.mul(0.35).add(h2.mul(0.25)).add(0.75));
        }).Else(() => {        // struck into the floor: a low ring of splinters, some thrown high
          v.assign(vec3(away.x.div(al), 0, away.y.div(al)).add(vec3(own.x, 0, own.z).mul(0.55)).mul(h5.mul(h5).mul(20).add(7)).add(vec3(0, h6.mul(h6).mul(h6).mul(15).add(1.5), 0))); timer.assign(h2.mul(0.7).add(0.65)); cur.y.assign(max(cur.y, 0.15));
        });
      });
      const heavy = px.z.greaterThan(2.5).and(px.z.lessThan(3.5)).and(px.y.greaterThan(1.5).or(abs(ta.w).greaterThan(0.01))).toVar();      // the pieces of a broken tower have weight
      oScale.mulAssign(select(heavy.and(U.morphOn.lessThan(0.5)), saturate(timer.mul(2.2)).mul(h4.mul(0.9).add(0.7)).mul(select(lent, float(0.25), float(1))).add(1), float(1)));      // and size: splinters as small as its shards would read as dust from the game's camera (a morph starts from the enlarged size already)
      if (formId === 'conductor') oScale.mulAssign(select(heavy, mix(flySize, float(1), saturate(timer.mul(2.2))), flySize));      // in the whirlwind it is as small as the others; the pieces of a broken tower keep their size until they take off. A factor of 1 at most, here where nothing replaces the size any more
      const moving = dt.greaterThan(1e-4), stretch = float(1).toVar();
      If(fallen, () => {
        v.y.subAssign(dt.mul(18)); v.addAssign(vec3(h3.sub(0.5), 0, h4.sub(0.5)).mul(dt.mul(4))); v.mulAssign(exp(dt.mul(-0.5)));
        cur.addAssign(v.mul(dt));
        const fy0 = h2.mul(h2).mul(0.3).add(0.04), fy = formId === 'conductor' ? select(swarmMember({ form: data.forms.conductor, partId: pA, px }), swarmFloor(), fy0) : fy0;
        If(cur.y.lessThan(fy), () => {
          cur.y.assign(fy); v.assign(vec3(v.x, 0, v.z).mul(exp(dt.mul(-9))));
          curQ.assign(qnlerp(curQ, qAxisAngle(vec3(0, 1, 0), h4.mul(TAU)), saturate(dt.mul(10))));
        }).Else(() => { curQ.assign(normalize(qmul(qAxisAngle(rndDir(h5, h6), dt.mul(h1.mul(6).add(2))), curQ))); });
        timer.assign(0); open.assign(1);
      }).ElseIf(ground, () => {
        doomWreck({ If, U, dt, cur, curQ, v }); const fast = saturate(length(v).div(15)).toVar(); heat.assign(max(heat, fast.mul(0.8))); oScale.mulAssign(fast.mul(0.4).add(h4.mul(0.8)).add(0.5)); timer.assign(0); open.assign(1);
      }).ElseIf(downed.and(heavy.not().or(timer.lessThanEqual(0))), () => {      // after `timer`: the pieces of a tower have their own flight first
        swarmFall({ If, U, dt, cur, curQ, v }); const fast = saturate(length(v).div(15)).toVar(); heat.assign(max(heat, fast.mul(0.8))); oScale.mulAssign(fast.mul(0.55).add(1)); timer.assign(0); open.assign(1);
      }).ElseIf(timer.greaterThan(0), () => {
        v.addAssign(flow(cur.mul(0.4).add(h1.mul(7)), time).mul(dt.mul(1.5)));
        v.y.subAssign(dt.mul(select(heavy, float(24), float(3)))); v.mulAssign(exp(dt.mul(select(heavy, select(cur.y.lessThan(0.12), float(-4), float(-0.7)), float(-1.6)))));
        cur.addAssign(v.mul(dt));
        If(cur.y.lessThan(0.05), () => { cur.y.assign(0.05); v.y.assign(abs(v.y).mul(0.35)); });
        curQ.assign(normalize(qmul(qAxisAngle(rndDir(h5, h6), dt.mul(length(v).mul(1.5).add(1))), curQ)));
        timer.assign(max(timer.sub(dt), 0)); open.assign(1);
      }).Else(() => {
        const own = formId === 'conductor' ? oc.w.greaterThan(0.5).and(U.swK.greaterThan(0)).and(U.morphOn.lessThan(0.5)) : bool(false), late = formId === 'conductor' ? own.and(U.swSince.lessThan(9)) : bool(false);      // the swarm follows its places at one pace, whatever the body is doing
        const chase = select(own, U.swChase, U.chase), soft = saturate(timer.negate()), ramp = select(late, soft.mul(soft).mul(soft).mul(0.95).add(0.006), saturate(timer.negate().mul(1.4).add(0.06))).toVar();
        const k = exp(h1.mul(26).add(16).mul(ramp).mul(chase).mul(dt).negate()).oneMinus().toVar(); if (formId === 'conductor') If(jumped.and(U.morphOn.lessThan(0.5)), () => { k.assign(1); }); k.assign(max(k, rigid)); If(lag.greaterThan(0.01), () => { k.assign(exp(mix(float(120), fract(h1.mul(61)).mul(26).add(7), lag).mul(dt).negate()).oneMinus()); fly.assign(max(fly, lag)); heat.assign(max(heat, lag.mul(0.8))); });      // shards of the head that cannot keep up in the swing trail behind it
        const step = mix(cur, tgtP, k).sub(cur).toVar(), dist = length(step).toVar(), sp = select(moving, dist.div(max(dt, 1e-4)), float(0)).toVar();
        // in flight a shard points where it is going, and is drawn out a little
        const along = fly.mul(smoothstep(3, 11, sp)).toVar();
        If(along.greaterThan(0.01), () => { tgtQ.assign(qnlerp(tgtQ, qmul(qFromTo(vec3(0, 0, 1), step.div(max(dist, 1e-5))), qAxisAngle(vec3(0, 0, 1), h2.mul(TAU))), along)); });
        const face = swim.mul(U.morphOn.oneMinus()).mul(smoothstep(0.6, 2.6, sp)).toVar();
        If(face.greaterThan(0.01).and(moving), () => { tgtQ.assign(qnlerp(tgtQ, qmul(qFromTo(vec3(0, 0, 1), step.div(max(dist, 1e-5))), qAxisAngle(vec3(0, 0, 1), h2.mul(TAU).add(h4.sub(0.5).mul(6).mul(time)))), face)); });
        stretch.assign(min(sp.mul(0.03), float(1.3)).mul(along).add(1));
        cur.addAssign(step); curQ.assign(qnlerp(curQ, tgtQ, k));
        v.mulAssign(exp(dt.mul(-8)));
        timer.assign(max(timer.sub(select(late, dt.div(max(U.swBack, 0.05)), dt)), -1));
      });
      If(U.snapNow.greaterThan(0.5).and(fallen.not()).and(ground.not()), () => { cur.assign(tgtP); curQ.assign(tgtQ); timer.assign(-1); v.assign(vec3(0)); stretch.assign(1); });

      if (formId === 'conductor') {
        const few = irand(32).greaterThan(select(U.dmDead.greaterThan(-0.5), float(0.22), float(0.5))), gone = select(few, max(smoothstep(h2.mul(0.8).add(1.2), h2.mul(0.8).add(2), U.dmHit).mul(select(ground, float(1), float(0))), smoothstep(h2.add(1.8), h2.add(2.6), U.dmDead)), float(0));      // half of what falls stays to be seen on the floor, one in five when he dies
        oScale.mulAssign(max(mix(swarmClear({ form: data.forms.conductor, U, partId: pA, px, cur }).mul(swarmLie({ form: data.forms.conductor, U, partId: pA, px })), doomClear({ U, cur, y: dAt.y }).mul(gone.oneMinus()), dE), 0.002));
      }

      const energy = max(O2.z.mul(exp(dt.mul(-4))), max(heat, saturate(length(v).div(12)).mul(select(timer.greaterThan(0), 1, 0))));
      const dull = mix(O2.w, select(fallen.or(downed.or(ground).and(cur.y.lessThan(0.3)).and(length(v).lessThan(4))), float(1), float(0)), saturate(dt.mul(3).add(U.snapNow)));
      // hit-stop (dt near 0) keeps the stretch a flying shard had
      const O3w = out.element(b.add(uint(3))).w.toVar(), O4x = out.element(b.add(uint(4))).x.toVar(), keep = moving.not().and(U.snapNow.lessThan(0.5));
      out.element(b).assign(vec4(cur, select(keep, O0.w, oScale.mul(stretch))));
      out.element(b.add(uint(1))).assign(curQ);
      out.element(b.add(uint(2))).assign(vec4(oFlip, glow, energy, dull));
      out.element(b.add(uint(3))).assign(vec4(oCol, select(keep, O3w, oWm.div(stretch))));
      out.element(b.add(uint(4))).assign(vec4(select(keep, O4x, oTm.div(stretch)), mix(oc.x, float(1), open), mix(oc.y, float(0.6), open), select(U.spare.greaterThan(0.5).and(px.z.greaterThan(2.5)).and(px.z.lessThan(3.5)).and(px.y.lessThan(0.5)), mix(oc.z, max(oc.z, float(1)), open).add(1).negate(), mix(oc.z, max(oc.z, float(1)), open))));
      vel.element(i).assign(vec4(v, timer));
    })().compute(N);

    this.nodes = {}; for (const id in data.forms) this.nodes[id] = build(id);
    this.snapNode = Fn(() => {
      const b = instanceIndex.mul(uint(5));
      for (let k = 0; k < 5; k++) snap.element(b.add(uint(k))).assign(out.element(b.add(uint(k))));
    })().compute(N);
  }

  /** queue a knock for the next step. Up to MAX_HITS a frame; extra ones replace the weakest. */
  hit(pos, radius, speed, hold = 1, fraction = 0.6) {
    let k = this._hits; if (k >= MAX_HITS) { k = 0; for (let j = 1; j < MAX_HITS; j++) if (this.hitS[j].x < this.hitS[k].x) k = j; if (this.hitS[k].x > speed) return; } else this._hits++;
    this.hitP[k].set(pos.x, pos.y, pos.z, radius); this.hitS[k].set(speed, hold, fraction, 0);
  }

  clearHits() { for (let k = 0; k < MAX_HITS; k++) this.hitS[k].x = 0; this._hits = 0; }

  snapshot() { if (this.live) this.renderer.compute(this.snapNode); }

  step(formId, dt, time) {
    this.U.dt.value = dt; this.U.time.value = time;
    if (this.live) this.renderer.compute(this.nodes[formId]);
    this.U.snapNow.value = 0;
    for (let k = 0; k < MAX_HITS; k++) this.hitS[k].x = 0; this._hits = 0;
  }

  dispose() { for (const id in this.nodes) this.nodes[id].dispose(); this.snapNode.dispose(); for (const b of [this.out, this.snap, this.vel, ...Object.values(this.form), ...Object.values(this.occ)]) b.value.dispose?.(); }
}
