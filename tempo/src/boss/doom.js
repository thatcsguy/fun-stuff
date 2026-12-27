// The end of the first phase: one tower larger than everything in the arena. The Conductor stands in the middle, bows and heaves, and all that flies round him (the whirlwind and the loose
// towers, 33,800 shards) is drawn up into it, foot first, until nothing is left in the air. It hangs over him, foot 10 m up in the game, and then comes down round him on the room: the foot strikes at the
// given time, the shaft runs down after it and is ground away on the floor, flung out to all sides, and the crown is left standing round him as a broken ring until reset().
//
// A shard's place in it is fixed here once (doomPlaces) and kept in the same buffer as the places of the wide pillars; the way there, the grinding down and the death are in the simulation's pass (sim.js, `U.dm*`).
// Lengths in the boss's own metres: the game draws them at 0.7.
import * as THREE from 'three';
import { uniform, float, max, length, smoothstep, positionLocal, uint, hash, instanceIndex } from 'three/tsl';
import { clamp01, sstep } from './rig.js';

export const DOOM = {
  R: 12, SHAFT: 10.4,        // radius to the corners at the foot, and of the shaft
  H: 58,                     // height to the tips of the crown
  CROWN: 51,                 // from here up it survives the blow
  HOVER: 22,                 // height of the foot over the floor while it hangs. Patrick 2026-12-26: well clear of his hands (was 14.6, resting on them): they are drones, he need not touch it
  LIFT: 2.2,                 // how far he heaves it up before he lets it come down
  raise: 7, slam: 1.2,       // seconds, unless the caller says
  hang: 0.42,                // share of the slam before it starts to fall
  grind: 1.15,               // s the shaft takes to run down after the foot has struck
};
const AP = Math.sqrt(3) / 2, PHI = Math.PI / 6, ROW = 0.62, LEN = 0.98;

/** Writes each shard's place into `out` from `at` on, every `step` floats: (x, y, z, what it is) and (angle its face looks, length, width, light). What: 0 wall, 1 gold, 2 underside; -1: not part of it. */
export function doomPlaces(form, out, step, at) {
  const d = form.data, N = d.length / 20, member = form.parts.map((p) => /^(vortex|flocks|tower_\d+)$/.test(p.name)), list = []; for (let i = 0; i < N; i++) { out[i * step + at + 3] = -1; if (member[d[i * 20 + 14]]) list.push(i); }
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const tooth = (f, u) => { const n = 5, k = Math.min(n - 1, Math.floor(u * n)), v = u * n - k, h = rnd(f * 17 + k * 3 + 5); return DOOM.CROWN + 1.6 + 5.2 * h * (1 - Math.abs(v * 2 - 1) * (0.35 + 0.5 * rnd(f * 7 + k))); };      // the crown: five broken teeth to a face
  const build = (dx) => {
    const cells = [], put = (f, s, ap, y, what, w, light, len = LEN) => { const a = PHI + f * Math.PI / 3; cells.push([Math.cos(a) * ap - Math.sin(a) * s, y, Math.sin(a) * ap + Math.cos(a) * s, what, a, len, w, light]); };
    for (let row = 0, y = 0.45; y < DOOM.H; row++, y += ROW) {
      const foot = y < 7.2, lip = y < 1.6, step = foot && y > 6.2, course = !foot && row % 11 < 2, R = lip || step ? DOOM.R : foot ? DOOM.R - 0.7 : course ? DOOM.SHAFT + 0.45 : DOOM.SHAFT, ap = R * AP, n = Math.max(3, Math.round(R / dx)), gold = lip || step || course;
      for (let f = 0; f < 6; f++) for (let c = 0; c < n; c++) {
        const u = (c + 0.5 + (row % 2 ? 0.25 : -0.25)) / n, s = (u - 0.5) * R, j = rnd(row * 911 + f * 131 + c); if (y > DOOM.CROWN && y > tooth(f, u)) continue;
        const slot = !gold && Math.abs(s) < 0.62;                                                                            // down the middle of each face a deep slot, lit from within
        put(f, s, slot ? ap - 0.75 : ap + (j - 0.5) * 0.14, y, gold ? 1 : 0, dx * 1.42, slot ? 1.5 : gold ? (row % 11 === 0 || y < 1 ? 1.1 : 0.45) : j > 0.93 ? 0.5 : 0.02);
      }
      if (!gold) for (let f = 0; f < 6; f++) for (const e of [-1, 1]) if (y < DOOM.CROWN + 1.5) put(f, e * R * 0.5 * 0.985, ap + 0.32, y, 0, 0.62, 0, LEN * 1.15);      // a rib on each edge
    }
    for (let r = 3.4; r < DOOM.R * AP - 0.3; r += 0.8) for (let f = 0; f < 6; f++) { const w = r * 2 / Math.sqrt(3), n = Math.max(1, Math.round(w / (dx * 1.25))), g = Math.round((r - 3.4) / 0.8) % 4 === 0; for (let c = 0; c < n; c++) put(f, ((c + 0.5) / n - 0.5) * w, r, 0.35 + 0.06 * r, 2, dx * 1.7, g ? 1.2 : 0.03, 1.05); }
    return cells;
  };
  let lo = 0.12, hi = 0.8; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (build(m).length > list.length) lo = m; else hi = m; } const cells = build(hi);
  cells.forEach((c, k) => { const o = list[Math.floor(k * list.length / cells.length)] * step + at; out.set(c, o); });      // spread over all of them, so that every part gives its share
  return { count: cells.length, spacing: hi };
}

export const doomUniforms = (V3) => ({ dmOn: uniform(0), dmK: uniform(0), dmC: uniform(V3), dmYaw: uniform(0), dmFoot0: uniform(99), dmHit: uniform(-1), dmDead: uniform(-1), dmRigid: uniform(0), dmLit: uniform(0), dmVeil: uniform(1), dmIn: uniform(0) });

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
  up: { body: [0, 1.2, -1.3], pelvis: [-9, 0, 0], chest: [-22, 0, 0], head: [-20, 0, 0], hr: [-4.2, 16.2, 0.6], er: [-0.95, -0.2, -0.2], dr: [-0.2, 0.95, 0.1], nr: [0.1, 0.1, -1], fr: [11, -14], hl: [4.2, 16.2, 0.6], el: [0.95, -0.2, -0.2], dl: [0.2, 0.95, 0.1], nl: [-0.1, 0.1, -1], fl: [11, -14] },
  down: { body: [0, -2.6, 1.8], pelvis: [16, 0, 0], chest: [36, 0, 0], head: [-16, 0, 0], hr: [-4.4, 2.6, 4.6], er: [-1, 0.4, 0], dr: [0, -0.95, 0.3], nr: [0.1, -0.3, -0.95], fr: [10, 6], hl: [4.4, 2.6, 4.6], el: [1, 0.4, 0], dl: [0, -0.95, 0.3], nl: [-0.1, -0.3, -0.95], fl: [10, 6] },
  rest: { body: [0, -2.0, 1.2], pelvis: [12, 0, 0], chest: [26, 0, 0], head: [-10, 0, 0], hr: [-6.2, 3.4, 6.2], er: [-1, 0.4, 0], dr: [-0.2, -0.65, 0.7], nr: [0.1, -0.7, -0.7], fr: [6, 12], hl: [6.2, 3.4, 6.2], el: [1, 0.4, 0], dl: [0.2, -0.65, 0.7], nl: [-0.1, -0.7, -0.7], fl: [6, 12] },
};
const STEP = {
  raise: { hold: true, lock: 0, hitSpan: 0, keys: (W) => [[0, {}], [W * 0.13, P.gather, 'inOut'], [W * 0.24, P.gather], [W * 0.6, P.heave, 'inOut'], [W * 0.93, P.bear, 'inOut'], [W, P.bear]] },
  slam: { hold: true, lock: 0, hitSpan: 0, keys: (W) => [[0, {}], [W * DOOM.hang * 0.8, P.up, 'inOut'], [W * DOOM.hang, P.up], [W, P.down, 'in'], [W + 0.7, P.down], [W + 2.2, P.rest, 'inOut']] },
};

/** The methods this file adds to Quorum (doom, a getter, is in index.js). */
export const doomMethods = {
  /** The whirlwind is drawn up into one giant tower over him, complete after `seconds`. It hangs there until doomSlam. o: seconds, onDone. Returns the handle of the movement, or null in another form. */
  doomRaise(o = {}) {
    if (this.form !== 'conductor' || this._dead) return null; if (this._hammer) this.dropHammer(); this._own = null; const W = o.seconds ?? DOOM.raise; this.shatterTowers();
    this._doom = { state: 'raise', t: 0, W, k: 0, k0: 0, foot: DOOM.HOVER, yaw: this.yaw, x: this.position.x, z: this.position.z, lit: 0, dead: -1, y0: 0 }; return this._begin('doomRaise', STEP.raise, { wind: W, recover: 0, target: this.target, onDone: o.onDone });
  },
  /** It comes down; the foot strikes the floor exactly `seconds` after the call. o: seconds, onHit, onDone. */
  doomSlam(o = {}) {
    if (this.form !== 'conductor' || this._dead) return null; if (!this._doom) this.doomRaise({ seconds: 0.4 }); const D = this._doom, W = o.seconds ?? DOOM.slam; Object.assign(D, { state: 'slam', t: 0, W, k0: D.k, y0: D.foot });
    return this._begin('doomSlam', STEP.slam, { wind: W, recover: 2.2, target: this.target, onHit: o.onHit, onDone: o.onDone });
  },
  _clearDoom() { if (!this._doom) return; this._doom = null; const U = this.sim.U; U.dmOn.value = 0; U.dmHit.value = U.dmDead.value = -1; U.dmRigid.value = 0; this.doomShadow.mesh.visible = false; },
  /** every frame, before the simulation's step */
  _updateDoom(dt) {
    const D = this._doom, U = this.sim.U; if (!D) return; const before = D.foot; D.first = false;
    if (this._dead) { D.dead = D.dead < 0 ? 0 : D.dead + dt; D.lit *= Math.exp(-dt * 3); }
    else {
      D.t += dt; const t = D.t, W = D.W;
      if (D.state === 'raise') { D.k = clamp01(t / W); const u = D.k; D.foot = DOOM.HOVER - 1.4 * (1 - sstep(0.3, 0.93, u)) + 0.12 * Math.sin(t * 2.3) * sstep(0.3, 0.6, u) - 0.5 * Math.exp(-(((u - 0.985) / 0.02) ** 2)); D.yaw += dt * 0.32 * (1 - sstep(0.8, 1, u)); D.lit = 0.35 * sstep(0.1, 0.9, u) + 0.65 * sstep(0.93, 1, u); if (u >= 1) D.state = 'up'; }
      else if (D.state === 'up') { D.k = 1; D.foot = DOOM.HOVER + 0.12 * Math.sin(t * 2.3); D.lit = 1; }
      else if (D.state === 'slam') {
        const u = clamp01(t / W), h = DOOM.hang, top = D.y0 + DOOM.LIFT; D.k = Math.max(D.k, D.k0 + (1 - D.k0) * clamp01(u / 0.4)); D.foot = u < h ? D.y0 + DOOM.LIFT * sstep(0, h * 0.85, u) : top * (1 - ((u - h) / (1 - h)) ** 2.3); D.lit = 1 + 0.3 * sstep(h, 1, u);
        if (t >= W - 1e-6) { D.state = 'down'; D.t = t - W; D.foot = 0; D.first = true; this._flash = 1; U.ch[0].w.value = 0; }
      } else { const k = clamp01(t / DOOM.grind); D.foot = -DOOM.CROWN * (1 - (1 - k) ** 1.75); D.lit = 0.3 + 1.3 * Math.exp(-t * 1.6); }
      if (D.state === 'down' && !D.first) D.since = (D.since || 0) + dt;
    }
    U.dmOn.value = 1; U.dmK.value = D.k; U.dmC.value.set(D.x, D.foot, D.z); U.dmYaw.value = D.yaw; U.dmFoot0.value = before; U.dmHit.value = D.state === 'down' ? D.since || 0 : -1; U.dmDead.value = D.dead; U.dmLit.value = D.lit; U.dmRigid.value = D.state === 'slam' || D.state === 'down' ? 1 : 0; U.dmVeil.value = D.state === 'down' ? Math.exp(-(D.since || 0) * 8) : 1;
    { const c = _c.setFromMatrixPosition(this.camera.matrixWorld).divideScalar(this.scale); U.dmIn.value = 1 - sstep(20, 32, Math.hypot(c.x - D.x, c.z - D.z)); }
    const S = this.doomShadow, low = D.state === 'down' ? Math.exp(-(D.since || 0) * 2.5) : 1; S.mesh.visible = true; S.mesh.position.set(D.x, 0.05, D.z); S.k.value = (0.62 * sstep(0.05, 0.6, D.k) + 0.25 * (1 - clamp01(D.foot / DOOM.HOVER)) * D.k) * low * (D.dead >= 0 ? Math.exp(-D.dead * 1.5) : 1); S.mesh.scale.setScalar(1.25 - 0.25 * (1 - clamp01(D.foot / DOOM.HOVER))); if (D.dead >= 0) S.mesh.visible = S.k.value > 0.004;
  },
};
