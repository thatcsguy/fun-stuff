// QUORUM, the boss: 65,536 shards in three forms. See docs/notes/boss-renderer.md for the whole API.
//
//   const quorum = await createQuorum(renderer, scene, camera, { quality: 'high' });
//   each frame, before rendering: quorum.target.copy(playerPosition); quorum.update(dt);
//   quorum.morphTo('wyrm', { seconds: 8, style: 'curtain' });
//   quorum.play('rake', { target, onHit });
import * as THREE from 'three';
import { uniform } from 'three/tsl';
import { loadQuorumData, FORM_IDS, KEY_DIR } from './data.js';
import { Sim, SPLINE_SEGS, STYLE } from './sim.js';
import { Rig, WyrmPath, fitCapsule, clamp01, sstep, damp, DEG } from './rig.js';
import { createLook, createShards, createCore, createFilaments, createBackGlow } from './material.js';
import { SwarmDriver } from './swarm.js';
import { PILLAR, lentShards } from './pillar.js';
import { doomMethods, createDoomShadow, DOOM } from './doom.js';
import { createContact } from './contact.js';
import { assembleMethods } from './assemble.js';
import { chargeMethods, pourWay, COUNTER_PALETTE } from './charge.js';
import { ATTACKS, POSES, evalKeys, mixPose } from './attacks.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export { FORM_IDS };
const LIGHT_K = 0.26;      // a DirectionalLight's intensity to the units of this light model

// Linear colours. core: the star and what it lights; voice: filaments, and the strips when `voiceMix` > 0 (they carry their own colour in the data);
// rim: the glow behind the body and what the lacquer reflects; key: the one key light.
export const PALETTES = {
  conductor: { core: [1, 0.6, 0.24], voice: [1, 0.42, 0.1], rim: [0.075, 0.36, 0.52], key: [0.42, 0.6, 0.85], sky: [0.035, 0.075, 0.12], gold: [0.95, 0.66, 0.38], under: [0.13, 0.075, 0.036] },
  wyrm: { core: [1, 0.3, 0.26], voice: [1, 0.06, 0.13], rim: [0.26, 0.12, 0.62], key: [0.62, 0.42, 0.85], sky: [0.07, 0.03, 0.12], gold: [0.95, 0.5, 0.24], under: [0.16, 0.035, 0.035] },
  eye: { core: [0.74, 0.72, 1], voice: [0.5, 0.44, 1], rim: [0.24, 0.27, 0.58], key: [0.72, 0.75, 1], sky: [0.09, 0.09, 0.17], gold: [0.95, 0.68, 0.36], under: [0.11, 0.105, 0.16] },
};
const FORM = {
  conductor: { coreSize: 0.42, coreInt: 1.2, coreR: 1.9, vis: 1, light: 260, halo: 0.26, centre: V(0, 8, 0), size: 17, glow: 0.7, chase: 2.2, lodAt: 34 },
  wyrm: { coreSize: 0.55, coreInt: 2.4, coreR: 2.4, vis: 0.85, light: 320, centre: V(0, 9, 0), size: 34, glow: 0.4, chase: 5, lodAt: 40 },
  eye: { coreSize: 0.8, coreInt: 2.6, coreR: 5.5, vis: 0.3, light: 900, halo: 0.42, centre: V(0, 17, -16), size: 40, glow: 0.42, chase: 2.2, lodAt: 40 },
};
const MORPH = {      // defaults per style; `marks` are the fractions a camera can cut on
  flow: { seconds: 4, stagger: 0.45, order: [0.35, 0, 0.65, 0], swirl: 2.2, curl: 3, arc: 4, split: [0, 0], marks: { leave: 0, arrive: 1 } },
  curtain: { seconds: 9, stagger: 0.5, order: [0.12, 0, 0.88, 0], split: [0.15, 0.36], turns: 1.5, marks: { fail: 0, down: 0.27, rise: 0.36, feed: 0.55, whole: 1 } },
  burst: { seconds: 9, stagger: 0.55, order: [0.12, 0, -0.88, 0], orderBias: 0.88, swirl: 0.8, curl: 5, arc: 3, split: [0.17, 0.5], marks: { burst: 0, hang: 0.17, face: 0.26, rush: 0.5, whole: 1 } },
  pour: { seconds: 0.6, stagger: 0.42, order: [0, 0, 0, 0], split: [0, 0], marks: { leave: 0, arrive: 1 } },      // used by the charge (charge.js), which gives it pourFrom and pourTo
  scatter: { seconds: 2.6, stagger: 0.4, order: [0.4, 0, 0.6, 0], arc: 1.5, split: [0.24, 0.5], marks: { burst: 0, open: 0.24, close: 0.5, whole: 1 } },
};

export async function createQuorum(renderer, scene, camera, o = {}) {
  const data = await loadQuorumData(o.url);
  const Q = new Quorum(renderer, camera, data, o);
  scene.add(Q.root); return Q;
}

export class Quorum {
  constructor(renderer, camera, data, o) {
    this.renderer = renderer; this.camera = camera; this.data = data; this.o = o; this.webgpu = !!(renderer.backend && renderer.backend.isWebGPUBackend);
    this.root = new THREE.Group(); this.root.name = 'QUORUM'; this.root.matrixAutoUpdate = false;
    this.scale = o.scale ?? 1; this.root.matrix.makeScale(this.scale, this.scale, this.scale); this.root.matrixWorldNeedsUpdate = true;      // everything in here is in the boss's own metres; the root draws it at this size
    this.position = V(0, 0, 0); this.yaw = 0; this.target = V(0, 1.2, 16); this.attackTarget = V(0, 0, 9); this.turnRate = o.turnRate ?? 55; this.autoTurn = o.autoTurn ?? true; this.lookWeight = 1; this.lights = o.lights || null; this.tune = null;
    this.time = 0; this.form = 'conductor'; this.integrity = 1; this.wear = o.wear ?? 0; this.calm = 0; this._calm = 0; this._counter = 0; this.counterGlow = 0; this._flash = 0; this.charge = 0; this._charge = 0; this.quality = o.quality || 'high';
    this.bpm = o.bpm ?? 100; this.beatIndex = 0; this._beatT = 0; this.gesture = o.gesture ?? 1; this._pillarK = 1; if (o.towerRadius) this.towerRadius = o.towerRadius; this._bar = 0; this._tick = 0; this._pulse = 0; this.morph = null; this.attack = null; this.pose = null; this._poseW = 0; this._poseName = null; this.palette = null;
    this._swarm = new SwarmDriver(o.swarm, null); this.swarm = this._swarm.cfg;      // the numbers of the living swarm (SWARM in swarm.js), free to change; strength 0 turns it off
    this._initSim(); this._swarm.path = this.sim.swarmPath; this._initScene(); this._setForm('conductor'); this.setTowers(o.towers ?? 'loose'); for (const s of this.towers.conductor) if (s.state === 'loose') s.dissolve = 1;
  }

  _initSim() { this.sim = new Sim(this.renderer, this.data, this.webgpu); }
  _initScene() {
    const o = this.o, data = this.data, L = this.L = createLook(this.scale);
    this.rigs = {}; for (const id of FORM_IDS) this.rigs[id] = new Rig(data.forms[id]);
    this._setupRigs();
    if (this.webgpu) { this.shards = createShards(this.sim, data, L, this.camera); this.root.add(this.shards.group); } else { console.warn('[quorum] no WebGPU: drawing the hit volumes instead of the shards'); this.blocks = new THREE.Group(); this.root.add(this.blocks); this.blockMat = new THREE.MeshStandardNodeMaterial({ color: 0x15171d, roughness: 0.35, metalness: 0.7, flatShading: true }); this.blockGeo = [new THREE.CylinderGeometry(1, 1, 1, 9, 1, true), new THREE.IcosahedronGeometry(1, 1)]; }
    this.core = createCore(L, { light: o.light }); this.root.add(this.core.group, this.core.pool, this.core.eye);
    this.fil = createFilaments(L); this.root.add(this.fil.mesh);
    this.doomShadow = createDoomShadow(); this.root.add(this.doomShadow.mesh); this.glow = createBackGlow(L); this.root.add(this.glow.mesh); this.glowGain = o.backGlow ?? 1; this.coreWorld = V(0, 7, 0); this.eyeWorld = V(0, 11, 1); this._pal = {}; for (const k in PALETTES.conductor) this._pal[k] = V(...PALETTES.conductor[k]);
    // the two hairline rings of the dial
    const ring = this.data.forms.conductor.parts.find((p) => p.name === 'clock_ring'); this.dial = new THREE.Group(); this.dial.matrixAutoUpdate = false; this.root.add(this.dial);
    if (ring) { const m = new THREE.MeshBasicNodeMaterial({ fog: false }), n = V(...ring.axis); m.colorNode = L.voiceCol.mul(L.calm.mul(0.7).oneMinus()).mul(this.dialK = uniform(1)).mul(1.7); this.dialMat = m; for (const [r, t, back] of [[2.72, 0.018, 0], [5.25, 0.014, 0.3]]) { const g = new THREE.TorusGeometry(r, t, 5, 160), me = new THREE.Mesh(g, m); me.quaternion.setFromUnitVectors(V(0, 0, 1), n); me.position.set(...ring.pivot).addScaledVector(n, -back); me.name = 'quorum:dial'; this.dial.add(me); } }
  }

  _setupRigs() {
    const data = this.data, c = this.rigs.conductor, w = this.rigs.wyrm, e = this.rigs.eye;
    c.makeArm('r'); c.makeArm('l');
    for (const p of c.match(/^ribbon_/)) { p.parent = 0; p.bend = 1; } for (const p of c.match(/^(ribbon_\d+|vortex|flocks)$/)) p.free = true;      // the swarm keeps its own bearing in the room
                                 // the braid turns on the floor by itself and only follows the waist (uniform `waist`)
    for (const p of c.match(/^coat_/)) p.bend = 4;
    const R = c.arms.r, Lm = c.arms.l, arr = (v) => [v.x, v.y, v.z];
    this.idle = { body: [0, 0, 0], pelvis: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], hr: R ? arr(R.hand0) : [-5, 4, 4], er: R ? arr(R.pole0) : [-1, 0, 0], dr: R ? arr(R.dir0) : [0, -1, 0], nr: R ? arr(R.palm0) : [0, 0, -1], fr: [0, 0], hl: Lm ? arr(Lm.hand0) : [8, 11, 2], el: Lm ? arr(Lm.pole0) : [1, 0, 0], dl: Lm ? arr(Lm.dir0) : [0, 1, 0], nl: Lm ? arr(Lm.palm0) : [0, 0, 1], fl: [0, 0] };
    const copy = () => JSON.parse(JSON.stringify(this.idle)); this._idle = copy(); this._cur = copy(); this._posed = copy(); this._from = copy(); this.shoulders = { hr: R ? R.shoulder0.clone() : V(-4, 9, 0), hl: Lm ? Lm.shoulder0.clone() : V(4, 9, 0) };
    // wyrm: which parts bend along the path, which ride rigidly on the neck
    for (const p of e.match(/^(lid|lashes)_/)) p.bend = 5;
    const rigid = new Set(w.under('head')); for (const p of w.parts) if (p.bend !== 3) p.bend = p.space !== 'spine' ? 0 : rigid.has(p) ? 2 : 1;
    const wm = data.forms.wyrm.meta; this.path = new WyrmPath(wm.spineLength, SPLINE_SEGS); this.wyrm = { speed: 0, jaw: 0, wiggle: 0.35, look: 1 };
    this.eye = { look: 1, open: 1, lid: 1, blink: 0, _open: 1, _lid: 1, dir: V(...data.forms.eye.meta.normal), shift: V(0, 0, 0), q: new THREE.Quaternion() };
    // towers
    this.towers = {}; for (const id of FORM_IDS) this.towers[id] = this.rigs[id].towers.map((p) => (p.bend = 3, { part: p, state: 'hover', pos: p.pivot.clone(), home: p.pivot.clone(), yaw: 0, upright: 0, dissolve: 0, born: 0, k: 1, idle: 0 }));
    for (const s of this.towers.conductor) if (s.home.y < 4) { s.home.y += 11; s.pos.copy(s.home); }
    // hit volumes: capsules fitted to the shards of each group of parts
    const fit = (id, name, re, x = {}) => { const ids = this.rigs[id].match(re).map((p) => p.index), c = ids.length ? fitCapsule(data.forms[id], ids, x) : null; return c && { name, part: this.rigs[id].parts[ids[0]], ...c, weak: false }; };
    this.vols = { conductor: [fit('conductor', 'torso', /^chest$/, { rq: 0.7, axis: UP }), fit('conductor', 'waist', /^pelvis$/), fit('conductor', 'stem', /^ribbon_/, { axis: UP, rq: 0.6 }), fit('conductor', 'head', /^head$/), fit('conductor', 'shoulder_r', /^shoulder_r$/, { rq: 0.7 }), fit('conductor', 'shoulder_l', /^shoulder_l$/, { rq: 0.7 }), fit('conductor', 'upper_arm_r', /^upper_arm_r$/), fit('conductor', 'upper_arm_l', /^upper_arm_l$/), fit('conductor', 'forearm_r', /^forearm_r$/), fit('conductor', 'forearm_l', /^forearm_l$/), fit('conductor', 'claw', /^(hand_r|finger_r\d(_tip)?)$/, { rq: 0.85, step: 1 }), fit('conductor', 'hand', /^(hand_l|finger_l\d(_tip)?)$/, { rq: 0.85, step: 1 })].filter(Boolean),
      wyrm: [fit('wyrm', 'head', /^head$/, { rq: 0.7, axis: V(0, 0, 1) }), fit('wyrm', 'jaw', /^jaw$/), fit('wyrm', 'jaw_l', /^jaw_l$/), fit('wyrm', 'jaw_r', /^jaw_r$/)].filter(Boolean), eye: [fit('eye', 'lid_upper', /^lid_upper$/, { rq: 0.5 }), fit('eye', 'lid_lower', /^lid_lower$/, { rq: 0.5 })].filter(Boolean) };
    this.volPool = [];
    this.fight = 0; this.contact = createContact(this.towers.conductor, PILLAR.R); this.root.add(...this.contact.meshes);      // fight: how far the game is in the fight's own view (1) and not in an authored shot (0); the game sets it
  }

  // ------------------------------------------------------------ forms and morphs
  _setForm(id) {
    this.form = id; this.rig = this.rigs[id]; const C = this.data.forms[id].core; this.coreRest = V(...C); { const ring = this.rig.part('clock_ring') || this.rig.part('dial'); if (this.sim) this.sim.U.ringPart.value = -1; if (this.sim && ring) { const U = this.sim.U, n = ring.axis; U.ringPart.value = ring.index; U.ringC.value.copy(ring.pivot); const ex = V(1, 0, 0), ey = V(0, 0, 0).crossVectors(n, ex).normalize(); if (ey.y < 0) ey.negate(); U.ringX.value.copy(ex); U.ringY.value.copy(ey); } const coat = this.rig.part('coat_r'); if (this.sim && coat) this.sim.U.coatC.value.set(0, coat.pivot.y, coat.pivot.z); }
    if (id === 'wyrm' && !this.path.table) this.setWyrmPath('coil'); if (this.sim) this.sim.U.spineL.value = this.path.L;
  }

  /** Cut straight to a form, no transition. */
  setForm(id) { this._endAssemble(true); this._clearDoom(); this.morph = null; this.cancelAttack(); this.morph = null; this._setForm(id); if (this.sim) { this.sim.U.morphOn.value = 0; this.sim.U.snapNow.value = 1; } this._applyPalette(1); return this; }

  /**
   * Fly every shard from where it is now to its place in form `id`.
   * o: seconds, style 'curtain' | 'burst' | 'flow' | 'scatter', scrub (true: you drive handle.scrub(0..1) yourself), hold (scatter and burst: freeze at the hanging moment until
   * handle.release()), and any of the style numbers in MORPH (stagger, swirl, curl, arc, split, turns, columnHeight, columnRadius, centre, cloudCentre, cloudSize).
   */
  morphTo(id, o = {}) {
    if (!this.data.forms[id]) throw new Error('quorum: no form ' + id);
    this._endAssemble(true); this.cancelAttack(); const style = o.style || (id === 'eye' ? 'burst' : id === 'wyrm' ? 'curtain' : 'flow'), D = { ...MORPH[style], ...o }, U = this.sim.U;
    this.sim.snapshot(); this._clearDoom(); const from = { form: this.form, con: 1 - (this._deadK || 0), core: this.coreWorld.clone(), size: this._size ?? FORM[this.form].coreSize, pal: {} }; for (const k in this._pal) from.pal[k] = this._pal[k].clone();
    const standing = this.towers[this.form].filter((s) => s.state === 'standing');
    if (id !== this.form) { this._setForm(id); if (standing.length || id !== 'conductor') this._placeTowers(standing.map((s) => ({ x: s.pos.x, z: s.pos.z, yaw: s.yaw })), !standing.length); else this._placeTowers([]); }
    const c = o.centre || V(this.position.x, 0, this.position.z), top = FORM[id].centre;
    U.mStyle.value = STYLE[style]; U.mSeconds.value = D.seconds; U.mStagger.value = D.stagger; U.mSplit.value.set(...D.split); U.mSwirl.value = D.swirl ?? 0; U.mCurl.value = D.curl ?? 0; U.mArc.value = D.arc ?? 0; U.mTurns.value = D.turns ?? 1.5;
    U.mColH.value = D.columnHeight ?? 27; U.mColR.value = D.columnRadius ?? 2.5; U.mHold.value = 0; U.mT.value = 0; U.morphOn.value = 1; U.mFace.value = D.face ?? 1;
    U.mC.value.copy(style === 'scatter' ? from.core : style === 'burst' ? V(top.x, 0, top.z * 0.5) : c); U.mCloudC.value.copy(o.cloudCentre || V(0, 13, 0)); U.mCloud.value.copy(o.cloudSize || V(36, 12, 36));
    if (style === 'pour') { U.mA.value.set(o.pourFrom.x, 0, o.pourFrom.z); U.mB.value.set(o.pourTo.x, 0, o.pourTo.z); }
    const ord = D.order; U.mOrder.value.set(ord[0], ord[1], ord[2], ord[3]); U.mBias.value = D.orderBias ?? 0;
    const m = this.morph = { to: id, from, style, seconds: D.seconds, t: 0, split: D.split, marks: D.marks || MORPH[style].marks, scrubbed: !!o.scrub, hold: !!o.hold, done: false, waiting: false, _q: this,
      pour: style === 'pour' ? [o.pourFrom, o.pourTo] : null, way: style === 'pour' ? pourWay(o.pour) : null, scrub(t) { this.scrubbed = true; this.t = clamp01(t); }, release() { this.hold = false; }, finish() { this.t = 1; this.hold = false; this.scrubbed = false; } };
    m.promise = new Promise((r) => { m._resolve = r; }); m.onDone = o.onDone; m.onMark = o.onMark; m._fired = {};
    return m;
  }

  /** The body bursts apart and leaves the core bare; it closes again at `to` (default: where it was). hold: true keeps it open until handle.release(). */
  scatter(o = {}) { const h = this.morphTo(this.form, { style: 'scatter', ...o }); h.moveTo = o.to ? V(o.to.x, 0, o.to.z) : null; return h; }

  _updateMorph(dt) {
    const m = this.morph, U = this.sim.U; if (!m) return; const b2 = m.split[1];
    if (!m.scrubbed) {
      const gate = m.style === 'scatter' ? m.split[0] + (b2 - m.split[0]) * 0.6 : m.style === 'burst' ? b2 * 0.96 : 1; m.waiting = m.hold && m.t >= gate;
      if (!m.waiting) m.t = Math.min(m.hold ? gate : 1, m.t + dt / m.seconds);
    }
    if (m.style === 'scatter' && m.t > m.split[0] * 0.5) U.mHold.value += dt;
    U.mT.value = m.way ? m.way.clock(m.t) : m.t; if (m.moveTo && m.t >= m.split[0]) { this.position.x = m.moveTo.x; this.position.z = m.moveTo.z; }
    for (const k in m.marks) if (!m._fired[k] && m.t >= m.marks[k]) { m._fired[k] = true; if (m.onMark) m.onMark(k, m); }
    if (m.t >= 1 && !m.scrubbed) { U.morphOn.value = 0; m.done = true; this.morph = null; if (m.onDone) m.onDone(m); m._resolve(m); }
  }

  /** core position, size and brightness while a morph runs */
  _morphCore(m, live, out) {
    const t = m.t, a = m.from.core, S = m.split, seconds = m.seconds;
    if (m.style === 'curtain') {
      const t0 = S[0] * 0.75, drop = Math.max(0, (t - t0) * seconds), y0 = Math.max(1.1, a.y - 11 * drop * drop), base = V(this.sim.U.mC.value.x, 0, this.sim.U.mC.value.z);
      out.set(lerp(a.x, base.x, sstep(t0, S[1], t)), y0, lerp(a.z, base.z, sstep(t0, S[1], t)));
      const up = sstep(S[1], S[1] + 0.3, t); out.y = lerp(out.y, this.sim.U.mColH.value * 0.92, up * up); out.lerp(live, sstep(S[1] + 0.2, S[1] + 0.42, t));
      this._coreK = lerp(1, 0.35, sstep(t0, S[1] * 0.85, t)) + 0.65 * sstep(S[1], S[1] + 0.12, t); return sstep(S[1], 0.8, t);
    }
    if (m.style === 'burst') {
      const c = this.sim.U.mCloudC.value, k = sstep(0, S[0], t), r = sstep(S[1], 0.86, t); out.copy(a).lerp(c, k * 0.8).lerp(live, r);
      this._coreK = 1 + 1.2 * Math.exp(-Math.pow((t - 0.02) / 0.04, 2)) - 0.72 * sstep(S[0] * 0.6, S[0] + 0.1, t) * (1 - sstep(S[1], 0.8, t)); return sstep(S[0], S[1] + 0.2, t);
    }
    if (m.style === 'pour') { const k = m.way.at(t); out.copy(a).lerp(live, k); out.y -= 2.2 * Math.sin(k * Math.PI); this._coreK = 1 + 0.5 * Math.sin(k * Math.PI); return 1; }
    if (m.style === 'scatter') { const k = sstep(S[1], 0.85, t); out.copy(a).lerp(live, k); out.y += Math.sin(k * Math.PI) * 1.5; this._coreK = 1 + 0.6 * sstep(0, S[0], t) * (1 - sstep(S[1], 1, t)); return 1; }
    out.copy(a).lerp(live, sstep(0.1, 0.9, t)); this._coreK = 1; return sstep(0.1, 0.9, t);
  }

  // ------------------------------------------------------------ towers
  /** 'loose' (their shards fly in the whirlwind), or an array of { x, z, yaw } to stand on the floor; the rest are loose. The Conductor has no towers in the air: 'hover', which hangs them there, means 'loose' to it. */
  setTowers(mode) { if (mode === 'hover' && this.form === 'conductor') mode = 'loose'; for (const s of this.towers[this.form]) { s.from = null; s.placed = false; if (mode === 'hover') { s.state = 'hover'; s.pos.copy(s.home); s.upright = 0; s.goalDissolve = 0; } else { s.state = 'loose'; s.goalDissolve = 1; } } if (Array.isArray(mode)) this._placeTowers(mode); return this; }
  _placeTowers(list, stored) {
    this.towers[this.form].forEach((s, i) => { const p = list[i]; s.from = null; s.placed = false;
      if (p) { s.k = this._pillarK; s.state = 'standing'; s.pos.set(p.x, p.y ?? -0.9, p.z); s.yaw = p.yaw || 0; s.upright = 1; s.dissolve = s.goalDissolve = 0; }
      else if (stored) { s.state = 'standing'; s.pos.copy(s.home); s.upright = 0; s.dissolve = s.goalDissolve = 0; } else { s.state = 'loose'; s.dissolve = s.goalDissolve = 1; } });
  }
  claimTowers(n) { const free = (s) => (s.state === 'loose' ? 0 : s.state === 'hover' ? 1 : s.state === 'broken' ? 1.5 : 2); return [...this.towers[this.form]].sort((a, b) => free(a) - free(b) || a.born - b.born).slice(0, n).map((s) => { s.born = ++_born; s.placed = false; s.state = 'building'; s.goalDissolve = null; return s; }); }
  /** The radius of a pillar in the game's metres, to its corners (it has six sides: 87 % of that to the middle of a face). Read when a tower is raised or placed; those that stand keep theirs. From 1.05, the stored shape, to 3.57. */
  get towerRadius() { return this._pillarK * PILLAR.R * this.scale; }
  set towerRadius(m) { this._pillarK = Math.min(PILLAR.MAX, Math.max(1, m / (PILLAR.R * this.scale))); }
  /** the towers now standing: [{ index, x, z, radius, height }] */
  getTowers() { return this.towers[this.form].map((s, index) => ({ index, state: s.state, x: s.pos.x, z: s.pos.z, radius: PILLAR.R * s.k, height: 11.5 })).filter((s) => s.state === 'standing'); }
  /** knock a standing tower apart; its shards rejoin the flock */
  breakTower(i) { const s = this.towers[this.form][i]; if (!s || s.state !== 'standing') return; this.sim.hit(V(s.pos.x, 4, s.pos.z), 8 + (s.k - 1) * 1.5, 9, 0.9, 1); s.state = 'loose'; s.goalDissolve = 1; }
  _updateTowers(dt) {
    if (this.form === 'conductor') { let lent = 0, loose = 0; this.towers.conductor.forEach((s, i) => { s.idle = s.state === 'loose' && s.dissolve >= 1 ? s.idle + dt : 0; if (s.idle > 2.5) s.k = 1; this.sim.pillars[i * 3].x = s.k; if (s.k > 1 && s.dissolve < 1) lent += lentShards(s.k); else loose++; }); const U = this.sim.U, show = 0.5 + 0.5 * Math.min(1, lent / Math.max(1, loose * 875)); U.swShow.value += (show - U.swShow.value) * (1 - Math.exp(-dt * 2)); }      // a wide one gives back what it borrowed when all of it has long been flying again; meanwhile more of the idle towers' shards show in the whirlwind
    for (const s of this.towers[this.form]) {
      if (s.state === 'hover' && this.form === 'conductor') { s.state = 'loose'; s.goalDissolve = 1; }      // the game's view still sends loose ones back to 'hover'
      if (s.state === 'broken' && !this._swarm.down && (s.wait -= dt) <= 0) s.state = 'loose';      // its pieces have come down
      if (s.state !== 'building' && s.goalDissolve != null) { const g = s.goalDissolve; s.dissolve += Math.max(-dt * 0.6, Math.min(dt * 0.6, g - s.dissolve)); }
      const p = s.part, bob = s.state === 'hover' ? Math.sin(this.time * 0.5 + p.index) * 0.35 : 0;
      p.dissolve = s.state === 'broken' ? 2 : clamp01(s.dissolve); _q.setFromUnitVectors(p.axis || UP, UP); p.q.identity().slerp(_q, s.upright); if (s.yaw) p.q.premultiply(_q.setFromAxisAngle(UP, s.yaw * s.upright)); p.t.copy(s.pos).sub(p.pivot); p.t.y += bob; if (s.state === 'held' && this._hammer) this._heldTower(p);
    }
  }

  // ------------------------------------------------------------ attacks and poses (the Conductor)
  /**
   * Start a named attack: 'rake' | 'downbeat' | 'raise' | 'lance'. o: target (Vector3 on the floor), wind, recover (seconds), towers (raise: [{x, z}, ...]), length (lance),
   * onWind, onLock, onHit, onRecover, onDone. Returns a handle { name, t, wind, recover, phase, done, cancel() }.
   */
  play(name, o = {}) {
    const D = ATTACKS[name]; if (!D || this.form !== 'conductor' || (this.morph && !this.morph.done)) return null; if (this._hammer) this.dropHammer(); this._own = null; return this._begin(name, D, o);
  }
  _begin(name, D, o) {
    if (this.tune) D = this.tune(name, D) || D;      // only the lab sets it (lab/tune.js): the same move with other times and easings
    this._endAssemble(true); this.cancelAttack(true); this._blue = false;
    const wind = o.wind ?? D.wind, recover = o.recover ?? D.recover; if (o.target) this.attackTarget.copy(o.target); else this.attackTarget.set(this.target.x, 0, this.target.z);
    this._poseCopy(this._from, this._cur); const keys = D.keys(wind, recover, o); keys[0] = [0, this._from]; if (o.towers && o.towers.length) this.attackTarget.set(o.towers[0].x, 0, o.towers[0].z);
    const h = this.attack = { name, D, t: 0, wind, recover, keys, opts: o, A: {}, phase: 'wind', done: false, target: this.attackTarget.clone(), end: keys[keys.length - 1][0], cancel: () => { if (this.attack === h) this.cancelAttack(); } };
    if (o.onWind) o.onWind(h); return h;
  }
  /** Stops what it is doing and eases back to idle. In the middle of a charge: the maul falls apart, a stream comes together where its head is, and the boss stays there. */
  cancelAttack(quick) {
    if (!quick) { this._blue = false; if (this._hammer) this.dropHammer(); if (this._own) { this._own = null; const a = this.attack; this.attack = null; this._stopPour(); this.attack = a; } }
    const h = this.attack; if (!h) return; this.attack = null; h.done = true; h.phase = 'cancelled'; this._poseCopy(this._from, this._cur); this._return = 0.0001; for (const s of h.A.slots || []) if (s.state === 'building') { s.state = 'loose'; s.goalDissolve = 1; s.from = null; }
    if (this.sim) { this.sim.U.useVia.value = 0; this._chOut = true; }
  }
  /** Hold a named pose ('slump' when stunned; any key of POSES). null lets go. */
  setPose(name) { this._poseName = name && POSES[name] ? name : null; if (this._poseName) this.pose = POSES[name]; return this; }
  _poseCopy(a, b) { for (const n in b) for (let i = 0; i < b[n].length; i++) a[n][i] = b[n][i]; }

  _updateConductor(dt) {
    const rig = this.rig, t = this.time, I = this._idle, B = this.idle, U = this.sim && this.sim.U, ph = (this.beatPhase * 2 - 1);
    // idle: a slow breath, the raised hand keeping time, the claw flexing
    const br = Math.sin(t * 1.15), sw = Math.sin(t * 0.43);
    // the raised hand conducts: one slow round stroke in eight beats, down and forward with some weight, out to the side, and up again more slowly. (Not from side to side: that reads as waving.) All of it is made of sines on a clock of its own
    // (at the tempo, but never reset by a beat), so it cannot step; the elbow goes a little ahead of the hand, the palm and then the fingers trail behind it. `gesture` is how much of it: 0 still, 1 full.
    this._gest = damp(this._gest ?? this.gesture, this.gesture, 3, dt); this._bar = (this._bar + dt * (this.bpm || 100) / 60 / 8) % 1; const g = this._gest, stroke = (lag) => { const a = (this._bar - lag) * Math.PI * 2; return a - 0.3 * Math.cos(a); };      // 0 at the top, faster on the way down
    const a0 = stroke(0), a1 = stroke(0.05), a2 = stroke(0.09), ae = stroke(-0.03), dip = (a) => -Math.cos(a);      // dip: -1 at the top, 1 at the bottom
    const set = (n, ...v) => { for (let i = 0; i < v.length; i++) I[n][i] = B[n][i] + v[i]; };
    set('body', sw * 0.12, 0.10 * br, 0.05 * sw); set('pelvis', 0.6 * br, 1.4 * sw, 0); set('chest', 1.6 * br, 2.4 * sw, 0.7 * Math.sin(t * 0.61)); set('head', 0, 0, 1.2 * Math.sin(t * 0.7));
    set('hr', 0.2 * sw, 0.18 * Math.sin(t * 0.9), 0.24 * br); set('hl', g * 0.5 * Math.sin(a0), g * (-0.85 * dip(a0) + 0.1 * br), g * 0.5 * dip(a0)); set('fr', 1.5 + 1.2 * br, 3 * Math.sin(t * 0.8)); set('fl', 1 - g * 2.2 * dip(a2), g * (4 + 7 * dip(a2))); set('er', 0, 0, 0); set('el', g * 0.12 * Math.sin(ae), g * -0.1 * dip(ae), 0); set('dr', 0, 0.03 * br, 0); set('dl', g * 0.1 * Math.sin(a1), 0, g * 0.3 * dip(a1)); set('nr', 0, 0, 0); set('nl', 0, 0, 0);
    void ph;
    const h = this.attack, S = this.shoulders, cur = this._cur; let atkW = 0;
    if (h) { h.t += dt; evalKeys(cur, h.keys, h.t, I, S); atkW = 1; }
    else if (this._asm) evalKeys(cur, this._asm.keys, this._asm.t, I, S);
    else if (this._return > 0) { this._return = Math.min(1, this._return + dt / 0.7); mixPose(cur, this._from, {}, sstep(0, 1, this._return), I, S); if (this._return >= 1) this._return = 0; }
    else this._poseCopy(cur, I);
    this._poseW = damp(this._poseW, this._poseName ? 1 : 0, this._poseName ? 6 : 3.5, dt); let P = cur; if (this._poseW > 0.002 && this.pose) P = mixPose(this._posed, cur, this.pose, this._poseW, cur, S);
    // turn to the target, unless an attack has locked its aim
    const own = !!this._own, locked = h && h.t >= h.wind * h.D.lock, free = !this._poseName && !locked && this.autoTurn && !this.morph && !own;
    if (h && !locked) { if (!h.opts.target && !h.opts.towers) h.target.set(this.target.x, 0, this.target.z); }
    if (free) { const at = h ? h.target : this.target, want = Math.atan2(at.x - this.position.x, at.z - this.position.z), d = wrap(want - this.yaw), far = Math.hypot(at.x - this.position.x, at.z - this.position.z); if (far > 2) this.yaw = wrap(this.yaw + Math.max(-1, Math.min(1, d * 2)) * Math.min(Math.abs(d), this.turnRate * DEG * dt * (h ? 2.2 : 1))); }
    // head: towards the target, on top of the pose
    _v.copy(this.target).sub(this.position).applyAxisAngle(UP, -this.yaw); const hy = Math.atan2(_v.x, _v.z), hx = Math.atan2(10.5 - _v.y, Math.hypot(_v.x, _v.z)); const lw = (own ? 0 : 1) * this.lookWeight * (1 - this._poseW) * (Math.abs(hy) < 2.2 ? 1 : 0);
    this._hy = damp(this._hy ?? 0, Math.max(-50, Math.min(50, hy / DEG - P.chest[1] - P.pelvis[1])) * lw, 5, dt); this._hx = damp(this._hx ?? 0, Math.max(-20, Math.min(32, hx / DEG * 0.75 - 10 - P.chest[0])) * lw, 5, dt);
    if (this._hammer) this._hammerPose(h, P);
    rig.clear();
    rig.move('pelvis', ...P.body); rig.rot('pelvis', ...P.pelvis); rig.rot('chest', ...P.chest); rig.rot('head', P.head[0] + this._hx, P.head[1] + this._hy, P.head[2]);
    for (const p of rig.match(/^ribbon_/)) p.q.setFromAxisAngle(UP, -t * 0.35);
    { const old = this.swarm.strength > 0 ? 0 : t; rig.spin('vortex', UP, -old * 0.5); rig.spin('flocks', UP, -old * 0.09); } const ring = rig.part('clock_ring'); if (ring && ring.axis) { rig.spin('clock_arc', ring.axis, Math.sin(t * 0.11) * 0.2); }
    { const k = Math.exp(-this.beatPhase * 7) * Math.cos(this.beatPhase * 22); for (const [n, a] of [['horn_minute', 5], ['horn_hour', -2]]) { const p = rig.part(n); if (p && p.axis) p.q.setFromAxisAngle(p.axis, a * k * DEG); } }      // the horns are clock hands: they twitch on the beat
    rig.fingers('r', P.fr[0], P.fr[1]); rig.fingers('l', P.fl[0], P.fl[1]);
    rig.solve(); rig.reach('r', _a.set(...P.hr), _b.set(...P.er), _c.set(...P.dr), _d.set(...P.nr)); rig.reach('l', _a.set(...P.hl), _b.set(...P.el), _c.set(...P.dl), _d.set(...P.nl)); this._updateTowers(dt); rig.solve();
    const air = this.swarm.strength > 0, pv = rig.part('pelvis'); _q.setFromAxisAngle(UP, this.yaw); if (pv) { rig.at(pv, pv.pivot, _a).sub(pv.pivot).applyQuaternion(_q); this.waist = (this.waist || V(0, 0, 0)).copy(_a); if (U) { U.waist.value.copy(_a); const r = rig.part('ribbon_0'); if (air && r) U.waist.value.add(_b.set(r.pivot.x, 0, r.pivot.z).applyQuaternion(_q)); } }      // the braid's foot stands in the middle of the spiral, its top follows the hips
    rig.root(_q, this.position, air);
    // attack: channels and events
    if (U) { const c0 = U.ch[0], c1 = U.ch[1]; if (this._hammer) this._hammerSolve(); else if (!h || h.name !== 'downbeat') { c0.w.value = damp(c0.w.value, 0, 6, dt); if (c0.w.value < 0.004) c0.w.value = 0; else this._armBits(1); } if (!h || h.name !== 'lance') { c1.w.value = damp(c1.w.value, 0, 6, dt); if (c1.w.value < 0.004) c1.w.value = 0; else this._armBits(2); } }
    if (h) {
      if (h.D.drive && U) h.D.drive({ t: h.t, W: h.wind, R: h.recover, q: this, target: h.target, A: h.A, opts: h.opts });
      if (h.phase === 'wind' && locked && !h.lockedFired) { h.lockedFired = true; if (h.opts.onLock) h.opts.onLock(h); }
      if (h.phase === 'wind' && h.t >= h.wind) { h.phase = 'hit'; if (h.opts.onHit) h.opts.onHit(h); }
      if (h.phase === 'hit' && h.t >= h.wind + h.D.hitSpan) { h.phase = 'recover'; if (h.opts.onRecover) h.opts.onRecover(h); }
      if (h.t >= h.end && h.D.hold) { if (!h.done) { h.done = true; h.phase = 'held'; if (h.opts.onDone) h.opts.onDone(h); } }      // it keeps its last pose until the next step
      else if (h.t >= h.end) { h.done = true; h.phase = 'done'; this.attack = null; if (h.opts.onDone) h.opts.onDone(h); }
    }
    void atkW;
  }
  _armBits(bit) { for (const p of this.rig.match(bit === 1 ? /^(forearm|hand|finger)_/ : /^(forearm|hand|finger)_r/)) p.bits |= bit; }

  // ------------------------------------------------------------ the Wyrm
  /** 'coil' (the concept's pose), 'lap' (a closed loop round the arena) or points [Vector3 or [x,y,z], ...] in travel order. o: closed, head (metres along the path), speed (m/s) */
  setWyrmPath(p, o = {}) {
    const f = this.data.forms.wyrm.meta;
    if (p === 'coil') { const pts = [...f.path].reverse(); this.path.setPoints(pts, {}); this.path.head = this.path.length; this.path.amp = 0.45; this.wyrm.speed = 0; }
    else if (p === 'lap') { const pts = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = 29 + 3 * Math.sin(a * 2), y = 6.5 + 4.5 * Math.sin(a * 3 + 0.6); pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); } this.path.setPoints(pts, { closed: true, head: 0 }); this.path.amp = 1; this.wyrm.speed = 14; }
    else { this.path.setPoints(p, o); this.path.amp = o.amp ?? 1; }
    if (o.head != null) this.path.head = o.head; if (o.speed != null) this.wyrm.speed = o.speed; return this;
  }
  _updateWyrm(dt) {
    const rig = this.rig, w = this.wyrm, P = this.path; P.head += w.speed * dt; if (!P.closed) P.head = Math.min(P.head, P.length + 40); P.wiggle = w.wiggle; P.sample(this.time, 0.9); if (this.sim) P.write(this.sim.splineP, this.sim.splineQ);
    // the head looks a little towards the target, and the jaw breathes
    P.toWorld(_a.set(0, 0, 0), _b); _q.copy(P.Q[0]).invert(); _v.copy(this.target).sub(_b).applyQuaternion(_q); const y = Math.atan2(_v.x, Math.max(0.01, _v.z)), x = Math.atan2(-_v.y, Math.hypot(_v.x, _v.z)), k = this.lookWeight * w.look * (this.morph ? 0 : 1) * (_v.z > 0 ? 1 : 0.4);
    this._wy = damp(this._wy ?? 0, Math.max(-0.4, Math.min(0.4, y)) * k, 2.5, dt); this._wx = damp(this._wx ?? 0, Math.max(-0.3, Math.min(0.22, x)) * k, 2.5, dt);
    rig.clear(); rig.rot('head', this._wx / DEG, this._wy / DEG, 0); rig.rot('jaw', w.jaw * 26 - 4 + 4 * Math.sin(this.time * 1.3), 0, 0); rig.spin('jaw_l', UP, w.jaw * 0.16 + 0.03 * Math.sin(this.time * 1.7)); rig.spin('jaw_r', UP, -w.jaw * 0.16 - 0.03 * Math.sin(this.time * 1.7 + 0.6)); rig.spin('escort', _c.set(0, 0, 1), this.time * 0.12); this._updateTowers(dt); rig.solve();
  }

  // ------------------------------------------------------------ the Eye
  _updateEye(dt) {
    const rig = this.rig, E = this.eye, f = this.data.forms.eye.meta, t = this.time, n = _a.set(...f.normal), C = _b.set(...f.center).add(this.position); const k = this.lookWeight * E.look;
    _c.copy(this.target).sub(C).normalize(); const max = 0.62, ang = Math.acos(Math.max(-1, Math.min(1, n.dot(_c)))), s = ang > max ? max / ang : 1; _q.setFromUnitVectors(n, _c); _q2.identity().slerp(_q, s * 0.75 * k); E.q.slerp(_q2, 1 - Math.exp(-2.2 * dt));      // the whole eye turns part of the way
    E._open = damp(E._open, E.open, 7, dt); this._blinkT = (this._blinkT ?? 5) - dt; if (this._blinkT < 0) { E.blink = 1; this._blinkT = 4 + Math.random() * 6; } E.blink = Math.max(0, E.blink - dt * 3.2); const bl = Math.sin(clamp01(E.blink) * Math.PI); E._lid = damp(E._lid, E.lid, 6, dt); const lid = E._lid * (1 - 0.8 * bl);
    _d.copy(_c).applyQuaternion(_q.copy(E.q).invert()).addScaledVector(n, -1).addScaledVector(n, -_d.dot(n)).multiplyScalar(5.5 * k); _d.addScaledVector(n, -_d.dot(n)); if (_d.length() > 3.2) _d.setLength(3.2); E.shift.lerp(_d, 1 - Math.exp(-4 * dt));      // and the iris slides the rest
    rig.clear(); const eye = rig.part('eye'); if (eye) { eye.q.copy(E.q); eye.t.set(Math.sin(t * 0.23) * 0.4, Math.sin(t * 0.4) * 0.5, 0); } rig.move('iris', E.shift.x, E.shift.y, E.shift.z);
    for (const p of rig.match(/^iris_leaf_/)) if (p.axis) p.q.setFromAxisAngle(p.axis, (1 - E._open) * 0.42 + 0.02 * Math.sin(t * 1.3 + p.index)); const pu = rig.part('pupil'); if (pu) pu.q.setFromAxisAngle(n, t * 0.15);
    const rx = _c.set(...f.right); rig.spin('lid_upper', rx, 0.015 * Math.sin(t * 0.9)); this._lidShut = sstep(0, 1, 1 - lid); if (this.sim) { const U = this.sim.U; U.lidC.value = this._lidShut; U.eyeC.value.set(...f.center); U.eyeX.value.set(...f.right); U.eyeY.value.set(...f.up); U.eyeZ.value.set(...f.normal); }
    for (const [nm, w] of [['ring_inner', 0.06], ['ring_outer', -0.045]]) { const p = rig.part(nm); if (p && p.axis) p.q.setFromAxisAngle(p.axis, t * w); } rig.spin('debris', n, t * 0.02); this._updateTowers(dt); rig.solve(); _q.identity(); rig.root(_q, this.position);
  }

  // ------------------------------------------------------------ state
  /** 0..1: how whole it is. It shows only with `quorum.wear` above 0 (0.86 is the old look): the lost share of the shards then lies dull on the floor for good. */
  setIntegrity(x) { this.integrity = clamp01(x); return this; }
  /** 0..1: darkens and quiets the body so a floor telegraph reads over it. Eases in by itself. */
  setCalm(x) { this.calm = clamp01(x); return this; }
  /** 0..1: the blue "you can counter this" glow. */
  /** Every shard light blue, with a flash as it begins. */
  setCounterGlow(x) { if (x > 0 && !this._counter) this._kick = 1; this._counter = clamp01(x); return this; }
  /** 0..1: the core winds up (before a beam). */
  /** Nothing large in front of the lens, whichever camera it is: loose shards, and towers in pieces, shrink from this distance (the game's metres) and are gone at half of it. */
  get camClear() { return this.L.camClear.value * this.scale; }
  set camClear(m) { this.L.camClear.value = m / this.scale; }
  setCharge(x) { this.charge = clamp01(x); return this; }
  /** Knock shards loose around a world position. strength 1 = a normal hit, 3 = a heavy finisher. */
  hit(pos, strength = 1) { this.sim.hit(pos, 1.3 + 0.85 * strength, 6 + 3.6 * strength, 0.5 + 0.2 * strength, Math.min(0.95, 0.6 + 0.12 * strength)); this._flash = Math.max(this._flash, Math.min(1, 0.35 * strength)); return this; }
  /**
   * Everything back at once, for a new round: every shard in its place, no charge, hammer, morph, attack or pose, the towers' shards in the whirlwind, whole, alive, standing idle at `at` { x, z } (default: the middle) and turned to `yaw`.
   */
  reset(at = {}, yaw = this.yaw) {
    this._own = null; if (this._hammer) this.dropHammer(); this.setForm('conductor'); this.setPose(null); this._poseW = 0; this._return = 0; this._poseCopy(this._cur, this.idle); this._poseCopy(this._from, this.idle); this._dead = false; this._deadK = 0; this._blue = this._wasBlue = false; this._counter = this.counterGlow = this._kick = this._flash = 0;
    this.charge = this._charge = this.calm = this._calm = 0; this.integrity = 1; this.slamPoint = null; this.setPalette(null); this.setTowers('loose'); for (const s of this.towers.conductor) { s.dissolve = 1; s.wait = 0; s.k = 1; s.part.burst = 0; } this.position.set(at.x || 0, 0, at.z || 0); this.yaw = yaw; this._swarm.home();
    const U = this.sim.U; U.fall.value = U.fallAll.value = U.hTrail.value = 0; for (const c of U.ch) c.w.value = 0; U.ch[0].mode.value = 0; U.useVia.value = 0; this.sim.clearHits(); U.snapNow.value = 1; return this;
  }
  /** Death: everything falls and stays down. collapse(false) lets the shards fly back up; morphTo('conductor', { style: 'curtain' }) from here is an entrance. */
  collapse(on = true) { this._endAssemble(true); if (on && this._own) this._fallOut(); this.sim.U.fallAll.value = on ? 1 : 0; this._dead = on; return this; }
  /** Override the colours: a form id, or { core, voice, rim, key, sky, gold, under } linear triples. null: follow the form. */
  setPalette(p) { this.palette = typeof p === 'string' ? PALETTES[p] : p; this._recolour = 1; return this; }
  /** Call on the game's beat, or leave bpm set and it keeps its own. */
  beat() { this._beatT = 0; this.beatIndex++; this._pulse = 1; this._tick = (this._tick + 1) % 60; if (this._tick >= 26 && this._tick <= 34) this._tick = 35; return this; }

  _applyPalette(k, from) {
    const base = PALETTES[this.form], own = this._blue ? COUNTER_PALETTE : this.palette, pal = own ? { ...base, ...own } : base; for (const n in this._pal) { const g = pal[n]; if (from) this._pal[n].copy(from[n]).lerp(_v.set(g[0], g[1], g[2]), k); else this._pal[n].lerp(_v.set(g[0], g[1], g[2]), k); }
    const L = this.L, P = this._pal; L.coreCol.value.copy(P.core); L.voiceCol.value.copy(P.voice); L.rimCol.value.copy(P.rim); L.keyCol.value.copy(P.key); L.skyCol.value.copy(P.sky); L.gold.value.copy(P.gold); L.under.value.copy(P.under); L.voiceMix.value = own && own.voice ? 1 : 0;
  }

  /**
   * Light the boss from the scene: `quorum.lights = { key, rim }`, two DirectionalLights read every frame (`arena.lights` fits as it is). null: its own key light.
   * The key keeps its baked shadow only while it stands about where the shadow was baked (KEY_DIR in data.js); elsewhere the baked openness takes over.
   */
  _applyLights() {
    const L = this.L, S = this.lights, set = (l, dir, col) => { l.updateWorldMatrix(true, false); l.target.updateWorldMatrix(true, false); dir.setFromMatrixPosition(l.matrixWorld).sub(_v.setFromMatrixPosition(l.target.matrixWorld)).normalize(); col.set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * LIGHT_K); };
    if (S && S.key) { set(S.key, L.keyDir.value, L.keyCol.value); L.keyBake.value = sstep(0.55, 0.92, L.keyDir.value.dot(KEY_DIR)); if (S.rim) set(S.rim, L.fillDir.value, L.fillCol.value); else L.fillCol.value.set(0, 0, 0); }
    else { L.keyDir.value.copy(KEY_DIR); L.keyBake.value = 1; L.fillCol.value.set(0, 0, 0); }
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    dt = Math.min(Math.max(dt, 0), 0.05); this.time += dt; const U = this.sim.U, L = this.L, F = FORM[this.form];
    this._beatT += dt; const per = 60 / this.bpm; if (this.bpm > 0 && this._beatT >= per) { const r = this._beatT - per; this.beat(); this._beatT = r; } this.beatPhase = this.bpm > 0 ? clamp01(this._beatT / per) : 1; this._pulse = Math.max(0, this._pulse - dt * 3.2);
    this._updateMorph(dt); this._updateAssemble(dt); const born = this._asmLight(); if (this._own) { this.position.set(this._own.x, 0, this._own.z); this.yaw = this._own.yaw; }      // in a charge the boss moves itself
    if (this.form === 'conductor') this._updateConductor(dt); else if (this.form === 'wyrm') this._updateWyrm(dt); else this._updateEye(dt);
    this.rig.write(this.sim.partQ, this.sim.partT, this.sim.partX);
    // the core
    const live = _live; if (this.form === 'wyrm') { this.path.toWorld(this.rig.at('head', this.coreRest, _a), live); } else this.rig.at(this.form === 'eye' ? 'iris' : 'chest', this.coreRest, live);
    const m = this.morph; this._coreK = 1; let palK = 1; this._size = F.coreSize; if (m) { palK = this._morphCore(m, live, this.coreWorld); this._size = lerp(m.from.size, F.coreSize, palK); } else this.coreWorld.copy(live); if (born) this._coreK = born.core;
    if (m) this._applyPalette(palK, m.from.pal); else this._applyPalette(1 - Math.exp(-(this._counter || this._blue ? 18 : 3) * dt));
    // state
    this._calm = damp(this._calm, this.calm, 5, dt); this.counterGlow = damp(this.counterGlow, Math.max(this._counter, this._blue ? 1 : 0), 28, dt); if (this._blue && !this._wasBlue && !this._counter) this._kick = 1; this._wasBlue = this._blue; this._kick = Math.max(0, (this._kick || 0) - dt * 6); this._flash = Math.max(0, this._flash - dt * 5); this._charge = damp(this._charge, this.charge, 6, dt); const deadK = (this._deadK = damp(this._deadK ?? 0, this._dead ? 1 : 0, 3, dt)); this._deadT = this._dead ? (this._deadT || 0) + dt : 0;
    const lineK = this._dead ? powerCut(this._deadT) : 1 - deadK;      // what is drawn as lines (filaments, dial) is not made of shards and cannot fall: it flickers out before the body comes down
    U.mPlayer.value.copy(this.target); U.fall.value = damp(U.fall.value, (1 - this.integrity) * this.wear, 3, dt); U.core.value.copy(this.coreWorld); U.chase.value = m && m.style === 'pour' ? 3.2 : m ? Math.max(1.2, Math.min(F.chase, 1.2 + 6 * Math.max(0, m.t - 0.7))) : this.attack ? (this.attack.D.chase ? this.attack.D.chase(this.attack.t, this.attack.wind, this.attack.keys) : 1.1) : (this._chase = damp(this._chase ?? F.chase, F.chase, 2, dt)); if (m || this.attack) this._chase = U.chase.value; if (this.form === 'wyrm') U.chase.value = Math.max(U.chase.value, m ? 1.2 : 5);
    U.breath.value = 0.009 * (1 - 0.5 * this._calm); U.spare.value = this.counterGlow > 0.01 ? 1 : 0; U.tickIdx.value = this._tick; U.tickPulse.value = 1.9 * (0.35 + 0.65 * this._pulse) * (1 - this._calm * 0.6); U.tickFill.value = 0.62; U.flockC.value.copy(this.form === 'conductor' ? this.position : _zero);
    if (this.form === 'conductor') this._swarm.update(dt, U, { down: STUNNED[this._poseName], dead: this._dead, centre: this.position, calm: this._calm, morphing: !!m, chase: F.chase, chest: this.rig.at(this.rig.part('chest'), _a.set(0, 9, 0.6), _d), into: this.rig.at(this.rig.part('chest'), _a.set(0, 9.2, -1.7), _b).sub(this.position), eye: (this.camera.updateMatrixWorld(), _c.setFromMatrixPosition(this.camera.matrixWorld).divideScalar(this.scale)) });
    if (born) U.swBodyClear.value *= born.chest; this._updateDoom(dt); this.sim.step(this.form, dt, this.time);

    const boost = 1 + 0.12 * this._pulse + 0.09 * Math.sin(this.time * 2.1) + 1.6 * this._charge + 0.7 * this._flash, k = this._coreK * (deadK > 0.985 ? 0 : 1 - deadK) * boost * (this.form === 'eye' ? 0.3 + 0.7 * this.eye._open * Math.min(1, 0.15 + this.eye._lid * 1.2) : 1);
    L.corePos.value.copy(this.coreWorld); L.coreInt.value = F.coreInt * k; L.coreR.value = F.coreR; L.coreVisK.value = F.vis; L.calm.value = this._calm; L.quiet.value = this.form === 'conductor' ? this.fight * (this.swarmQuiet ?? 1) : 0; L.flash.value = this.counterGlow * (1.05 + 0.12 * Math.sin(this.time * 18) + 1.8 * this._kick);
    this._applyLights(); const cam = this.camera; cam.updateMatrixWorld(); _c.setFromMatrixPosition(cam.matrixWorld).divideScalar(this.scale); const ctr = _d.copy(F.centre).add(this.form !== 'conductor' ? _zero : m && m.pour ? _live.set(lerp(m.pour[0].x, m.pour[1].x, m.way.at(m.t)), 0, lerp(m.pour[0].z, m.pour[1].z, m.way.at(m.t))) : this.position); L.viewDir.value.copy(ctr).sub(_c).normalize(); const H = this.renderer.getDrawingBufferSize(_v2).y || 1080; L.pixel.value = (2 * Math.tan((cam.fov * DEG) / 2 / (cam.zoom || 1))) / H;
    this.core.update(dt, this.coreWorld, this._size * (1 + 0.25 * this._charge), Math.min(1.3, k), this._pal.core, this._calm, F.light * this.scale * this.scale * (m ? this._coreK : 1)); this.core.U.halo.value = lerp(this.core.U.halo.value, F.halo ?? 1, 1 - Math.exp(-3 * dt)); this.core.U.pulse.value = 0.25 * this._pulse + this._charge + this._flash;
    this.glow.update(_c, ctr, F.size, F.glow * this.glowGain * (deadK > 0.985 ? 0 : 1 - deadK) * (1 - 0.6 * this._calm) * (born ? born.glow : 1) * (m ? 0.3 + 0.7 * Math.min(1, this._coreK) : 1));
    // the second star, in the Conductor's head; the dial; the filaments
    const con = this.form === 'conductor' ? (m ? Math.max(sstep(m.pour ? 0.9 : 0.6, 1, m.way ? m.way.clock(m.t) : m.t), m.pour ? 0 : m.from.form === 'conductor' && m.from.con > 0.5 ? 1 - sstep(0, 0.05, m.t) : 0) : 1) * lineK * (born ? born.lines : 1) : 0; const cm = this.data.forms.conductor.meta, eyeAt = cm.eye, star = eyeAt && !cm.eyes;      // `eyes`: the head has eyes made of shards, so no star is drawn in it, only its faint lamp
    if (eyeAt && this.form === 'conductor') this.rig.at('head', _a.set(...eyeAt), this.eyeWorld); this.core.eye.position.copy(this.eyeWorld); this.core.eye.visible = !!star && con > 0.01; this.core.U.eye.value = con * (1 - 0.5 * this._calm); L.eyePos.value.copy(this.eyeWorld); L.eyeInt.value = star ? 0.5 * this.core.U.eye.value : eyeAt ? 0.22 * this.core.U.eye.value : 0;
    const cr = this.rigs.conductor.part('clock_ring'); this.dial.visible = !!cr && con > 0.02; if (this.dialK) this.dialK.value = con * con; if (cr) { this.dial.matrix.compose(cr.wt, cr.wq, _one); this.dial.matrixWorldNeedsUpdate = true; }
    this._updateFilaments(m ? (this.form === 'conductor' ? con : sstep(0.88, 1, m.t)) : lineK * (born ? born.lines : 1), lineK);
    if (this.blocks) this._updateBlocks();
    this.contact.update(this.form === 'conductor' && !m ? this.fight : 0, lineK * (born ? born.lines : 1), this.position, this.fight > 0.01 ? this.getHitVolumes() : this.volPool);
    if (this.shards) { const d = _c.distanceTo(ctr) - F.size * 0.5; const far = this.quality === 'low' || d > F.lodAt * (this.shards.lod ? 0.92 : 1); this.shards.setLod(far ? 1 : 0); }
  }

  _updateFilaments(k, power) {
    const f = this.fil, r = this.rig; f.gain.value = power; f.begin(); const line = (pts, w, n = 5) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); const N = (pts.length - 1) * n; for (let i = 0; i <= N; i++) { c.getPoint(i / N, _v); f.add(_v.x, _v.y, _v.z, w); } f.cut(); };
    if (k > 0.03 && this.form === 'conductor' && this.sim) {
      const at = (part, x, y, z) => r.at(part, _a.set(x, y, z), V(0, 0, 0)), W = this.waist || _zero, ch = this.sim.U.ch, off = Math.max(ch[0].w.value, 0), offR = Math.max(off, ch[1].w.value);
      const air = this.swarm.strength > 0;
      line([V(this.position.x, 0.2, this.position.z).add(_a.set(0, 0, air ? 0 : -1.25).applyAxisAngle(UP, this.yaw)), at('root', 0, 2.3, air ? -0.5 : -1.3).addScaledVector(W, 0.5), at('pelvis', 0, 4.6, -0.8), at('chest', 0, 6.4, -0.2)], 0.055 * k); if (!this.data.forms.conductor.meta.eyes) line([at('chest', 0, 8.5, 0.35), at('chest', 0, 9.3, 0.6), this.eyeWorld.clone()], 0.035 * k);
      for (const sd of ['r', 'l']) { const A = r.arms[sd]; if (!A) continue; const s = sd === 'r' ? -1 : 1, pts = [at('chest', s * 1.3, 8.9, 0.5), r.at(A.U.parent >= 0 ? r.parts[A.U.parent] : A.U, A.U.pivot, V(0, 0, 0)), r.at(A.U, A.F.pivot, V(0, 0, 0))], o = sd === 'r' ? offR : off; if (o < 0.35) pts.push(r.at(A.F, A.H.pivot, V(0, 0, 0)), r.at(A.H, _a.copy(A.H.pivot).addScaledVector(A.dir0, 0.7), V(0, 0, 0))); line(pts, 0.05 * k); }
      if (ch[1].w.value > 0.35) { const c1 = ch[1], z = c1.size.value.z, h = sstep(0.35, 0.9, c1.w.value) * c1.heat.value; _q.copy(c1.quat.value); for (let i = 0; i <= 20; i++) { _v.set(0, 0, (z * i) / 20).applyQuaternion(_q).add(c1.centre.value); f.add(_v.x, _v.y, _v.z, (0.05 + 0.3 * h) * (1 - 0.75 * (i / 20))); } f.cut(); }      // the hot thread down the middle of the lance
    } else if (k > 0.03 && this.form === 'wyrm') { const P = this.path, n = 110; for (let i = 0; i <= n; i++) { P.toWorld(_a.set(0, 0, -(3 + ((P.L - 9) * i) / n)), _v); f.add(_v.x, _v.y, _v.z, 0.13 * k * (1 - 0.7 * (i / n))); } f.cut(); }
    for (const s of this.towers[this.form]) { const d = 1 - s.dissolve, p = s.part, top = Math.min(11.6, 14.7 * ((2.2 * d - 0.7) / 1.2 - 0.07)); if (top < 1.6 || !p.axis || s.state === 'held' || power < 0.03 || (this.morph && this.morph.t < 0.95 && this.morph.style !== 'scatter' && !this.morph.pour)) continue; for (const l of [0.6, (top + 0.6) / 2, top]) {      // as high as the pillar is by now
        r.at(p, _a.copy(p.pivot).addScaledVector(p.axis, l), _v); f.add(_v.x, _v.y, _v.z, 0.05); } f.cut(); }
    f.end();
  }

  /** WebGL2 fallback: the hit volumes as dark faceted capsules */
  _updateBlocks() {
    const v = this.getHitVolumes().filter((x) => !x.weak), G = this.blocks; while (G.children.length < v.length * 3) for (const g of [0, 1, 1]) { const m = new THREE.Mesh(this.blockGeo[g], this.blockMat); m.frustumCulled = false; G.add(m); }
    G.children.forEach((m, i) => { const c = v[Math.floor(i / 3)]; m.visible = !!c; if (!c) return; const k = i % 3; if (k === 0) { _a.copy(c.b).sub(c.a); const l = Math.max(0.01, _a.length()); m.quaternion.setFromUnitVectors(UP, _a.divideScalar(l)); m.scale.set(c.radius, l, c.radius); m.position.copy(c.a).add(c.b).multiplyScalar(0.5); } else { m.position.copy(k === 1 ? c.a : c.b); m.scale.setScalar(c.radius); } });
  }

  // ------------------------------------------------------------ for the game
  /** Capsules and spheres that follow the current form and pose, in world space: [{ name, a, b, radius, weak }]. The array and vectors are reused between calls. The core is the last one, `weak: true`. */
  getHitVolumes() {
    const out = this.volPool; let n = 0; const next = (name, radius, weak) => { const v = out[n] || (out[n] = { name: '', a: V(0, 0, 0), b: V(0, 0, 0), radius: 0, weak: false, exposed: false }); n++; v.name = name; v.radius = radius; v.weak = weak; v.exposed = false; return v; };
    const m = this.morph, whole = !m || (m.style === 'scatter' ? m.t < 0.03 || m.t > 0.85 : m.pour ? m.way.clock(m.t) > 0.86 : m.t > 0.9);
    if (whole && !this._dead) {
      for (const c of this.vols[this.form]) { const v = next(c.name, c.radius, false); this.rig.at(c.part, c.a, v.a); this.rig.at(c.part, c.b, v.b); if (this.form === 'conductor' && c.name === 'stem') { v.a.copy(this.position).setY(0.4); v.b.copy(this.position).add(this.waist || _zero).setY(4.4); } if (this.form === 'wyrm') { this.path.toWorld(_a.copy(v.a), v.a); this.path.toWorld(_a.copy(v.b), v.b); } }
      if (this.form === 'wyrm') { const P = this.path, R = this.data.forms.wyrm.meta.radius, seg = 7.5, N = Math.floor((P.L - 6) / seg), zs = this.data.forms.wyrm.meta.zSnout; let j = 0; for (let i = 0; i < N; i++) { const s0 = i * seg, u = (zs + s0 + seg / 2) / (zs + P.L); while (j < R.length - 1 && R[j + 1][0] < u) j++; const v = next('trunk_' + i, R[j][1] * 1.05, false); P.toWorld(_a.set(0, 0, -s0), v.a); P.toWorld(_a.set(0, 0, -s0 - seg), v.b); } }
      if (this.form === 'eye') for (let i = 0; i < n; i++) { const v = out[i]; if (!v.name.startsWith('lid')) continue; this.rig.at('eye', _a.set(...this.data.forms.eye.meta.center), _b); const k = 0.45 * (this._lidShut || 0), dy = _c.copy(_b).sub(_d.copy(v.a).add(v.b).multiplyScalar(0.5)).multiplyScalar(k); v.a.add(dy); v.b.add(dy); }      // the lids come together
      if (this.form === 'eye' && (this._lidShut || 0) < 0.5) { const f = this.data.forms.eye.meta, v = next('iris', 3.2, false); this.rig.at('iris', _a.set(...f.irisCenter), v.a); v.b.copy(v.a); }
    }
    if (this._dead) { out.length = 0; return out; }
    if (m && m.pour && !whole) { const v = next('stream', 2.4, false); v.a.copy(this.coreWorld); const k = m.way.tail(m.t); v.b.set(lerp(m.pour[0].x, m.pour[1].x, k), 1.8, lerp(m.pour[0].z, m.pour[1].z, k)); }
    if (this._hammer && this._hammer.w > 0.85) { const v = next('maul', 2.4 * this._hammer.fat, false); v.a.copy(this._hammer.head).addScaledVector(this._hammer.axis, 1.6); v.b.copy(this._hammer.head).addScaledVector(this._hammer.axis, -1.6); }
    const v = next('core', Math.max(0.9, this._size * 2), true); v.a.copy(this.coreWorld); v.b.copy(this.coreWorld); v.exposed = !!m || (this.form === 'eye' && (this._lidShut || 0) < 0.5); out.length = n; return out;
  }
  /** true from the first step of a charge to the end of its last: `position` and `yaw` are then set in here, and the game reads them */
  get charging() { return !!this._own; }
  /** the giant tower of doomRaise: { radius, height } in the game's metres (as large as it gets), state 'none' | 'raise' | 'up' | 'slam' | 'down', foot (its foot over the floor, game metres) */
  get doom() { const D = this._doom; return { radius: DOOM.R * this.scale, height: DOOM.H * this.scale, state: D ? D.state : 'none', foot: D ? D.foot * this.scale : 0 }; }
  getCorePosition(out = V(0, 0, 0)) { return out.copy(this.coreWorld); }
  /** named points: 'core', 'eye', 'claw', 'hand', 'head', 'mouth'; in a charge 'maul' (the middle of its head, or null when it holds none) and 'slam' (where it lands, or null) */
  getPoint(name, out = V(0, 0, 0)) {
    if (name === 'doom') { const D = this._doom; return D ? out.set(D.x, D.foot < 0 ? (D.foot + DOOM.H) / 2 : D.foot + DOOM.H / 2, D.z).multiplyScalar(this.scale) : null; }      // like quorum.doom this one is in the game's metres; while it still grows, the middle of what it will be
    if (name === 'maul') return this._hammer ? out.copy(this._hammer.head) : null; if (name === 'slam') return this.slamPoint ? out.copy(this.slamPoint) : null;
    const r = this.rig, A = r.arms; if (name === 'claw' && A.r) return r.at(A.r.H, _a.copy(A.r.hand0).addScaledVector(A.r.dir0, 3), out); if (name === 'hand' && A.l) return r.at(A.l.H, _a.copy(A.l.hand0).addScaledVector(A.l.dir0, 2), out);
    if (name === 'head' || name === 'eye') return this.form === 'conductor' ? out.copy(this.eyeWorld) : out.copy(this.coreWorld); return out.copy(this.coreWorld);
  }
  /** Compile everything during loading: every compute pipeline and both levels of detail. Render a frame afterwards. */
  prime() { const s = this.sim, a = s.U.morphOn.value; for (const id of FORM_IDS) s.step(id, 0, 0); s.snapshot(); s.U.morphOn.value = a; s.U.snapNow.value = 1; return this; }
  dispose() { this.root.removeFromParent(); this.sim.dispose(); if (this.shards) this.shards.dispose(); this.core.dispose(); this.fil.dispose(); this.glow.dispose(); this.contact.dispose(); this.doomShadow.mesh.geometry.dispose(); this.doomShadow.mesh.material.dispose(); if (this.dialMat) this.dialMat.dispose(); for (const c of this.dial.children) c.geometry.dispose(); }
}
/** the light going out of the lines as he dies, t s after the blow: it stutters and is gone in 0.42 s (the kill plays slowed down, so about a second and a half on the clock) */
const powerCut = (t) => (t >= 0.42 ? 0 : (1 - t / 0.42) * (1 - 0.75 * Math.max(0, Math.sin(t * 85))));
const STUNNED = { slump: true, beatUp: true };      // the poses in which the swarm lies on the floor
Object.assign(Quorum.prototype, chargeMethods, doomMethods, assembleMethods);
let _born = 0;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V(0, 0, 0), _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _d = V(0, 0, 0), _live = V(0, 0, 0), _zero = V(0, 0, 0), _one = V(1, 1, 1), _v2 = new THREE.Vector2();
