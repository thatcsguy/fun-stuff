// The companion, from 0.4 m hatchling to the 12 m whale that flies into the storm. One body, one spring; most of the charm is easing.
// This file is the body: it flies to a point, faces things, grows. What it wants to do next is decided in js/companion.js.
// growth 0..1 is one continuous value: length = 0.4 * 30^growth, so 1.6 m = 0.41, 5 m = 0.74, 12 m = 1.
import * as THREE from 'three';
import { makeWhaleModel } from './whale.js';
import { patch, clamp, damp, lerp, smooth, angDelta, G } from './glsl.js';
import { Companion } from './companion.js';
import { WhaleFx } from './whale-fx.js';

// where the body is and how thick, nose to tail, for a hatchling and grown: [along, radius when small, radius when grown], in lengths
const BODY = [[.42, .15, .055], [.30, .23, .095], [.15, .24, .115], [0, .22, .095], [-.15, .14, .06], [-.30, .07, .035], [-.45, .04, .02]];
// its underside as measured from the mesh in every clip: [along, how far down, how far the fins reach out], in lengths. The fins hang lower in some clips: above()
const UNDER = [[.52, .13], [.38, .16], [.24, .17, .27], [.10, .26, .42], [-.03, .26, .42], [-.15, .24, .40], [-.32, .10], [-.46, .09, .21]];
/** Some 250 points of her real skin, the furthest out of every bone's share in 14 directions, as they are before the bones move them: at her present growth, with the bones that pull on each. For feel() */
function feelers(W, growth) {
  const K = { W, growth, n: 0, p: [], j: [], w: [], sk: null }; let o = null; W.group.traverse((q) => { if (!o && q.isSkinnedMesh && q.name === 'glass') o = q; }); if (!o) return K; const n = o.geometry.attributes.position.count, J = o.geometry.attributes.skinIndex, S = o.geometry.attributes.skinWeight, v = new THREE.Vector3(), best = new Map(), P = new Float32Array(n * 3);
  const D = []; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) { const q = Math.abs(a) + Math.abs(b) + Math.abs(c); if (q === 1 || q === 3) D.push([a, b, c]); }
  for (let i = 0; i < n; i++) { THREE.Mesh.prototype.getVertexPosition.call(o, i, v).applyMatrix4(o.bindMatrix); v.toArray(P, i * 3); let k = 0; for (let q = 1; q < 4; q++) if (S.getComponent(i, q) > S.getComponent(i, k)) k = q; const b = J.getComponent(i, k); let B = best.get(b); if (!B) best.set(b, B = D.map(() => [-1e9, 0])); for (let q = 0; q < D.length; q++) { const d = v.x * D[q][0] + v.y * D[q][1] + v.z * D[q][2]; if (d > B[q][0]) { B[q][0] = d; B[q][1] = i; } } }
  for (const i of new Set([...best.values()].flat().map((q) => q[1]))) { K.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (let q = 0; q < 4; q++) { K.j.push(J.getComponent(i, q)); K.w.push(S.getComponent(i, q)); } K.n++; } K.sk = o.skeleton; return K;
}
const _a = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3();
export const lengthOf = (g) => .4 * Math.pow(30, clamp(g)), growthOf = (len) => clamp(Math.log(len / .4) / Math.log(30));
import { around, clearOf, towerR } from './tower-solid.js';

export const STAGE = { hatched: 0, first: growthOf(1.6), second: growthOf(5), full: 1 };

export class Hatchling {
  constructor(scene, col) {
    this.g = new THREE.Group(); this.g.rotation.order = 'YXZ'; this.g.visible = false; scene.add(this.g); this.w = makeWhaleModel(); this.g.add(this.w.group);
    this.col = col; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.tgt = new THREE.Vector3(); this.sfx = () => {}; this.fx = new WhaleFx(scene); this.mind = null; this.bumps = 0; this.reset();
  }
  reset() {
    this.g.visible = false; this.v.set(0, 0, 0); this.growth = 0; this.len = .4; this.lenT = .4; this.lenV = 0; this.yaw = 0; this.pitch = 0; this.roll = 0; this.ph = 0; this.noseT = -9; this.upT = 0; this.mode = 'none'; this.arg = null; this.t = 0; this.wander = new THREE.Vector3(); this.wT = 0; this.blink = 2;
    this.glow = 1; this.glowT = 1; this.heat = 0; this.excite = 0; this.look = null; this.spin = 0; this.side = 1; this.boop = 0; this.called = 0; this.answerIn = 0; this.swellS = null; this.mood = 1; this.clip = ''; this.path = null; this.forceLook = 0; this.singT = 0; this.shy = 0; this.glowB = 0; this.flow = 0; this.hush = 0; this.gazeAt = null; this.clipT = null; this.st = 1; this.stV = 0; this.nsign = 0; this.look2 = { y: 0, p: 0 }; this.fx.clear(); if (this.mind) this.mind.drop(); if (this.w.setPulse) this.w.setPulse(0, 0); if (this.w.setGrown) this.w.setGrown(0);
  }
  // Real model: nose toward +Z. With js/whale-glass.js it arrives dressed (1 unit long, centred); without it, any length is scaled to 1.
  useGltf(gltf, dress) {
    this.g.remove(this.w.group); const inert = { eyes: [], u: { uGlowK: { value: 1 }, uFlow: { value: 0 } }, setPhase() {} };
    if (dress) { const D = dress(gltf, { patch }); // glass takes no shadows; leaving the shadow maps out keeps its shader within 16 textures
      { const seen = new Set(); D.group.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (!seen.has(m)) { seen.add(m); const was = m.onBeforeCompile; m.onBeforeCompile = function (s, r) { was.call(this, s, r); s.fragmentShader = '#undef USE_SHADOWMAP\n' + s.fragmentShader; }; m.needsUpdate = true; } }); }
       this.w = Object.assign(D, inert, { dressed: true }); this.g.add(D.group); if (D.setGrown) D.setGrown(this.growth); return; }
    const s = gltf.scene, b = new THREE.Box3().setFromObject(s), L = Math.max(.01, b.max.z - b.min.z), c = b.getCenter(new THREE.Vector3()); const g = new THREE.Group(); s.scale.multiplyScalar(1 / L); s.position.addScaledVector(c, -1 / L); g.add(s); const gm = [], mo = [];
    s.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.morphTargetInfluences) for (const k in o.morphTargetDictionary) if (/grow|adult/i.test(k)) mo.push([o, o.morphTargetDictionary[k]]); for (const m of [].concat(o.material)) { patch(m, { ambSelf: .3 }); if (/_glow$/.test(m.name)) { m.userData.base = m.emissiveIntensity; gm.push(m); } } } });
    const mix = gltf.animations.length ? new THREE.AnimationMixer(s) : null; if (mix) mix.clipAction(gltf.animations.find((a) => /swim|idle/i.test(a.name)) || gltf.animations[0]).play();
    this.w = Object.assign({ group: g, mix, gm, setGrown: (k) => { for (const [o, i] of mo) o.morphTargetInfluences[i] = k; } }, inert); this.g.add(g);
  }
  // ---- growth ----------------------------------------------------------
  setGrowth(g) { this.growth = clamp(g); this.swellS = null; this.lenT = this.len = lengthOf(this.growth); this.lenV = 0; if (this.w.setGrown) this.w.setGrown(this.growth); }
  // drinks a big light: white-hot, blown up like glass, then cooling into its new size
  swell(to, seconds = 4) { const b = clamp(to), big = b - this.growth > .1; this.swellS = { a: this.growth, b, T: seconds, t: 0, big, n: 0 }; return seconds; }
  // a snack lamp: small, but visible
  nibble(g = .012, cap = 1) {
    const grow = () => { if (this.growth + g < cap) this.swell(this.growth + g, 1.2); }, G_ = globalThis.game, z = G_ && G_.zone; this.w.u.uFlow.value = 0;
    if (this.mind && this.g.visible && z && this.mind.feed(grow)) return; // it goes and gets it, and grows when it has
    grow(); this.gulp(); this.excite = 1;
  }
  /** a lamp has just been lit and she is on her way to it, or drinking. A scene the lamp sets off can wait for this, so that the two are not on top of each other: yield () => !pet.hungry. Never true for more than 7 s */
  get hungry() { const m = this.mind && this.g.visible && /^(follow|orbit)$/.test(this.mode) && this.mind.queue[0]; return !!(m && globalThis.game && game.zone === this.mind.z && game.time - m.at < 7); }
  // light swallowed: it runs from the mouth to the tips of the tail
  gulp() { this.flow = 1e-3; }
  pulse(rate, depth) { if (this.w.setPulse) this.w.setPulse(rate, depth); }
  get backY() { return this.len * (this.w.dressed ? lerp(.133, .068, this.growth) : lerp(.17, .105, this.growth)); }
  appear(p, yaw) { this.p.copy(p); this.v.set(0, 0, 0); this.yaw = yaw; this.g.visible = true; this.mode = 'follow'; this.t = 0; this.len = .06; this.lenT = lengthOf(this.growth); }
  show(p) { if (!this.g.visible) this.appear(p, 0); this.len = this.lenT; this.lenV = 0; }
  put(p, yaw) { this.show(p); this.p.copy(p); this.v.set(0, 0, 0); this.yaw = this.lastWy = yaw; }
  // follow | pose {p, look, k} | feed {p, r} | awe {p, look} | hover {p, yaw, k} | orbit {c, r, up} | path {pts, T, done, lead} | free (someone else moves it)
  set(m, arg) { if (this.mode !== m) this.t = 0; if (this.mind && (!/^(follow|orbit)$/.test(m) || m === 'orbit' && this.mode !== m)) this.mind.drop(); /* what it was up to beside the robot has no place outside the wall */ this.mode = m; this.arg = arg; if (m === 'path') { this.path = new THREE.CatmullRomCurve3(arg.pts, false, 'centripetal'); this.pt = 0; } }
  carry(robot) { this.rider = robot || null; }
  /** where its mouth and its glowing gut are, in the world */
  lips(o) { return this.w.lips ? this.w.lips(o) : o.copy(this.p); }
  heart(o) { return this.w.heart ? this.w.heart(o) : o.copy(this.p); }
  seat(o) { return o.set(0, this.backY, this.len * .06).applyEuler(this.g.rotation).add(this.g.position); }
  // stuck at a gate: it goes to the lamp that was missed, however far, and waits by it. False: too near, too big or busy, call() will do
  guide(l) {
    if (!this.g.visible || this.mode !== 'follow' || !this.mind || this.len > 3) return false; const A = this.mind.act; if (A && A.name === 'guide' && this.guided === l) return true; if (l.p.distanceTo(this.p) < 5) return false;
    this.guided = l; if (!this.mind.start('guide', this.mind.guide(l), 2)) this.toGuide = 9; return true; /* frightened just now: it goes as soon as it dares */
  }
  // the robot's Call: it sings back and turns to whatever comes next
  call(next) {
    if (!this.g.visible || /^(feed|pose|free|path)$/.test(this.mode)) return false; this.answerIn = .75; this.point = next ? next.clone() : null;
    if (this.mode === 'follow' && this.mind) this.mind.start('lead', this.mind.lead(this.point), 2); else this.singT = 1.4; return true;
  }
  play(name) { if (this.clip === name) return; const fast = /^(flinch|bonk)$/.test(name); this.clip = name; if (this.w.play) this.w.play(name, fast ? .12 : name === 'sad' || name === 'reach' ? 1.2 : .45); }

  // ---- growing: glass blown from the inside -----------------------------------
  // Heat climbs out of the heart; one long breath swells it evenly while it hangs a little and its fins shorten; a ring of light comes off it;
  // the fins run out to their new length and it cools. The spine never bends more than in a slow swim (measured: art/characters/whale/out/ef.cjs).
  blowing(dt) {
    const S = this.swellS, W = this.w, F = W.soft;
    // where the heat is: it comes in at the mouth with the light and runs to the tail, and goes from the thin parts first
    { const q = this.heat; if (S && S.big) { const k = S.t / S.T; this.big = true; this.reach = Math.max(this.reach || 0, smooth(-.03, .24, k)); this.cooled = .58 * smooth(.67, 1, k); } else if (q < .02) { this.reach = 0; this.cooled = 0; } else if (q >= (this.heatW || 0) - 1e-4) { this.reach = Math.max(this.reach || 0, clamp(q * 1.25)); this.cooled = damp(this.cooled || 0, 0, 3, dt); } else this.cooled = Math.min(1, (this.cooled || 0) + dt * .16); this.heatW = q; }
    if (!S) { this.heat = damp(this.heat, 0, this.cooled < 1 && this.big ? .75 : 1.4, dt); if (this.cooled >= 1) this.big = false; if (F) { F.sag = damp(F.sag, 0, 2, dt); F.fold = damp(F.fold, 0, 4, dt); F.wob = damp(F.wob, 0, 2, dt); } this.stT = 1; return; }
    S.t += dt; const k = clamp(S.t / S.T);
    if (!S.big) { this.growth = lerp(S.a, S.b, smooth(.1, .8, k)); this.lenT = lengthOf(this.growth); if (W.setGrown) W.setGrown(this.growth); if (W.setSwell) W.setSwell(Math.sin(k * Math.PI) * .3); if (k >= 1) this.swellS = null; return; }
    const B = [[.22], [.38], [.54]], e = smooth(.20, .70, k), puff = smooth(.20, .50, k) * (1 - smooth(.56, .80, k));   // one long breath
    this.growth = lerp(S.a, S.b, e); this.lenT = lengthOf(this.growth); if (W.setGrown) W.setGrown(this.growth);
    const h = smooth(0, .26, k) * (1 - .72 * smooth(.66, 1.0, k)); this.heat = Math.max(h, damp(this.heat, 0, 2.2, dt)); const cool = smooth(.62, .70, k);
    if (W.setSwell) W.setSwell(clamp(.72 * puff + .05 * cool * Math.sin((k - .62) * 40) * Math.exp(-(k - .62) * 9)));
    if (F) { F.sag = .30 * smooth(.12, .36, k) * (1 - smooth(.56, .84, k)); F.fold = .50 * smooth(.12, .40, k) * (1 - smooth(.56, .94, k)); F.wob = 0; }
    this.stT = 1 - .04 * puff;
    if (W.squeeze) W.squeeze(k > .06 && k < .69 ? 1 : 0);   // eyes shut while the glass is soft, open again with the snap
    if (S.n < 3 && k > B[S.n][0]) { S.n++; this.fx.sparks(this.p, 5 + S.n * 2, this.len * .26, .7 + this.len * .25); }
    if (!S.ring && k > .635) { S.ring = true; const g = globalThis.game, z = g && g.zone; if (z && z.ambient && z.ambient.burst) { z.ambient.burst(this.p, this.lenT); this.fx.sparks(this.p, 12, this.lenT * .24, 1.5 + this.lenT * .45); } else { this.fx.ring(this.p, this.lenT * .85 + 1.8, 1.25); this.fx.sparks(this.p, 34, this.lenT * .24, 1.5 + this.lenT * .45); } this.stV = -.5; if (g) g.cam.trauma = Math.max(g.cam.trauma, .28); if (z && z.wet && z.waterY !== undefined && this.p.y - z.waterY < 5 + this.lenT) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, q = this.lenT * .45 + .6; z.wet.splash(_v.set(this.p.x + Math.cos(a) * q, z.waterY, this.p.z + Math.sin(a) * q), .7); } }
    if (k >= 1) { this.swellS = null; if (W.setSwell) W.setSwell(0); if (W.squeeze) W.squeeze(0); if (F) F.fold = 0; }
  }
  // Never through the robot, and never between it and the eye that follows it. Whatever the whale was up to, its body is eased clear, sooner the bigger it is
  apart(dt, rp, touch) {
    const L = this.len, g = this.growth, cp = Math.cos(this.pitch), fx = Math.sin(this.yaw) * cp, fy = Math.sin(this.pitch), fz = Math.cos(this.yaw) * cp, gap = touch ? 0 : Math.min(.55, .02 + .09 * L); let bn = gap, bl = 0;
    const cam = globalThis.game && game.stage && !game.takeover ? game.stage.camera.position : null, see = cam && !(game.cam && game.cam.shot) && L > 1; if (see) { _q.set(rp.x - cam.x, rp.y + 1 - cam.y, rp.z - cam.z); } const D = see ? _q.length() : 1; if (see) _q.multiplyScalar(1 / D);
    _a.set(0, 0, 0); _w.set(0, 0, 0);
    for (const [s, r0, r1] of BODY) { const r = (r0 + (r1 - r0) * g) * L; _c.set(this.p.x + fx * s * L, this.p.y + fy * s * L, this.p.z + fz * s * L);
      const dx = _c.x - rp.x, dy = _c.y - clamp(_c.y, rp.y + .25, rp.y + 1.5), dz = _c.z - rp.z, d = Math.hypot(dx, dy, dz) || .01, n = d - r - .3; if (n < bn) { bn = n; _a.set(dx / d, dy / d + (_c.y > rp.y + .6 ? .35 : 0), dz / d).normalize(); }
      if (see && D > .8) { _d.subVectors(_c, cam); const u = clamp(_d.dot(_q), 0, D - .4), q = _d.addScaledVector(_q, -u).length(), o = q - r - .10; if (o < bl) { bl = o; _w.copy(_d).multiplyScalar(1 / (q || .01)); _w.y += .25; _w.normalize(); } } }
    const push = (n, m, k) => { if (m <= 0) return; this.p.addScaledVector(n, m * (1 - Math.exp(-dt * k))); const vn = this.v.dot(n); if (vn < 0) this.v.addScaledVector(n, -vn * (1 - Math.exp(-dt * k))); };
    push(_a, gap - bn, bn < 0 ? 24 : 7); push(_w, -bl, 8);
  }
  // The tower is solid for it, whatever it is doing (js/tower-solid.js). Its body is carried straight out from the axis by exactly as much as it is in; there is no way through
  outside(over) {
    const L = this.len, g = this.growth, cp = Math.cos(this.pitch), fx = Math.sin(this.yaw) * cp, fy = Math.sin(this.pitch), fz = Math.cos(this.yaw) * cp; let m = 0, nx = 0, nz = 0; const wide = this.mode === 'follow' && L > 3 ? .15 * L : 0; /* at the foot of it, beside the robot: her flukes too */
    for (const [s, r0, r1] of BODY) { const r = s < -.2 ? Math.max(wide, (r0 + (r1 - r0) * g) * L) : (r0 + (r1 - r0) * g) * L, x = this.p.x + fx * s * L, z = this.p.z + fz * s * L, d = Math.hypot(x, z) || .01, n = clearOf(this.p.y + fy * s * L, r, over, this.gapK) - d; if (n > m) { m = n; nx = x / d; nz = z / d; } }
    if (m <= 0) return; if (Math.hypot(this.p.x, this.p.z) < 1) { nx = Math.sin(this.yaw); nz = Math.cos(this.yaw); } this.p.x += nx * m; this.p.z += nz * m; const vn = this.v.x * nx + this.v.z * nz; if (vn < 0) { this.v.x -= nx * vn; this.v.z -= nz * vn; }
  }
  /** The ground is solid for it too, where the zone has a map of it (js/tower-solid.js, groundMap): belly, chin, tail and the tips of its fins stay over whatever stands there. */
  above(F, dt) {
    { const q = .3, m = this.need(F, this.p.x + this.v.x * q, this.p.y + this.v.y * q, this.p.z + this.v.z * q, dt); if (m > 0 && this.mode !== 'path') this.v.y += m / q * (1 - Math.exp(-dt * 12)); } /* what she is coming to: she is on her way up before she is there */
    const m = this.need(F, this.p.x, this.p.y, this.p.z, 0); if (m > 0) { this.upT = .6; this.p.y += Math.min(m, dt * 6) /* this keeps her well clear; that she touches nothing is up to feel() */; if (this.v.y < 0) this.v.y = 0; } return m;
  }
  /** its nose is in the tower's door: the cones would keep it well above that */
  inDoor() { return !!this.mind && this.mind.t - this.noseT < .1; }
  /** how much higher she would have to be at x y z */
  need(F, px, py, pz, dt) {
    const L = this.len, cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), fy = Math.sin(this.pitch) * L, tip = .16 * Math.min(1, Math.abs(this.roll) * 2.2); let m = 0;
    this.finK = damp(this.finK ?? .26, /shelter|play|eat|flinch/.test(this.clip) || this.jolt ? .42 : this.clip === 'carry' ? .21 : .26, 5, dt); const out = this.clip === 'carry' ? .85 : 1; for (const [s, r, w] of UNDER) { const d = (w ? this.finK + tip : r + .02) * L + .08, y = py + s * fy - d; for (const k of w ? [-w * out, -w / 2, 0, w / 2, w * out] : [-.1, .1]) { const h = F.at(px + (sy * cp * s + cy * k) * L, pz + (cy * cp * s - sy * k) * L) - y; if (h > m) m = h; } }
    return m;
  }
  /** The last word, once the pose of this frame is known: the points of her skin that are furthest out, as the bones have them now, against the ground. Whatever she is doing, a flinch, a turn, a clip nobody has thought of. wall: and against the tower's wall */
  feel(F, wall) {
    let K = this.skin; if (!K || K.W !== this.w || Math.abs(K.growth - this.growth) > .02) K = this.skin = feelers(this.w, this.growth); if (!K.n) return 0; this.g.updateMatrixWorld(true); K.sk.update(); const B = K.sk.boneMatrices, Q = K.q || (K.q = new Float32Array(K.n * 3)); let m = 0, o = 0, ox = 0, oz = 0;
    for (let i = 0; i < K.n; i++) { const a = K.p[i * 3], b = K.p[i * 3 + 1], c = K.p[i * 3 + 2]; let x = 0, y = 0, z = 0; for (let q = i * 4; q < i * 4 + 4; q++) { const w = K.w[q]; if (!w) continue; const o = K.j[q] * 16; x += w * (B[o] * a + B[o + 4] * b + B[o + 8] * c + B[o + 12]); y += w * (B[o + 1] * a + B[o + 5] * b + B[o + 9] * c + B[o + 13]); z += w * (B[o + 2] * a + B[o + 6] * b + B[o + 10] * c + B[o + 14]); }
      Q[i * 3] = x; Q[i * 3 + 1] = y; Q[i * 3 + 2] = z; if (wall) { const d = Math.hypot(x, z) || .01, h = towerR(y) + .08 - d; if (h > o) { o = h; ox = x / d * h; oz = z / d * h; } } }
    for (let i = 0; i < K.n; i++) { const h = F.top(Q[i * 3] + ox, Q[i * 3 + 2] + oz) + .06 - Q[i * 3 + 1]; if (h > m) m = h; }
    if (m > 0 || o > 0) { _a.set(ox, m, oz); this.p.add(_a); this.g.position.add(_a); if (m > 0 && this.v.y < 0) this.v.y = 0; this.g.updateMatrixWorld(true); } return m;
  }
  /** A bolt struck close: it shies, whatever it is doing, even in the middle of a path with the robot on its back. k: 1 a start, 2 a bad one. It drops (about .8 k metres at 5 m long) and rolls to one side, and is over it in 2.7 s. floor: a height it does not drop below */
  fright(k = 1, { side = Math.random() < .5 ? 1 : -1, floor = -1e9 } = {}) { this.jolt = { k, side, floor, t: 0, e: 0, s: 0 }; this.shy = Math.max(this.shy, .9 * k); this.sfx('flinch'); if (this.clip === 'flinch') this.clip = ''; if (this.mode !== 'path') this.v.y -= 1.6 * k; }
  update(dt, robot, ctx) {
    const GM = globalThis.game; if (!this.g.visible) { if (this.fx.pts.visible || this.fx.ringM.visible) this.fx.clear(); return; }
    this.t += dt; const t = G.uTime.value, rp = robot.p, yaw = robot.yaw, big = Math.max(0, this.len - .4); if (this.answerIn > 0) { this.answerIn -= dt; if (this.answerIn <= 0) { this.sfx('answer'); this.excite = 1; this.singT = 1.6; } }
    this.blowing(dt); this.singT = Math.max(0, this.singT - dt); this.shy = Math.max(0, this.shy - dt * .55); this.forceLook = Math.max(0, this.forceLook - dt);
    if (this.w.u.uFlow.value > 0 && this.w.dressed) { this.w.u.uFlow.value = 0; this.gulp(); } if (this.flow > 0) { this.flow += dt / (1.1 + .5 * this.growth); if (this.flow >= 1) this.flow = 0; }
    if (!this.mind && GM && GM.zone && GM.stage) this.mind = new Companion(this, GM); if (this.mind && GM) this.mind.note();
    const J = this.jolt; if (J) { J.t += dt; J.e = smooth(0, .24, J.t) * (1 - smooth(.7, 2.6, J.t)); J.s = Math.sin(J.t * 21) * Math.exp(-J.t * 3.2); if (J.t > 2.7) this.jolt = null; }
    // where does it want to be?
    const fx = Math.sin(yaw), fz = Math.cos(yaw), T = this.tgt; let stiff = 5.2, face = null, gaze = null, maxV = 5 + big * .9, wantYaw = null, clip = null, free = false, exact = false, tilt = 0, wish = null, still = false;
    if (this.mode === 'pose') { T.copy(this.arg.p); face = this.arg.look; stiff = this.arg.k || 3; clip = this.arg.clip; }
    else if (this.mode === 'free') free = true;
    else if (this.mode === 'path') {
      const A = this.arg; this.pt = Math.min(1, this.pt + dt / A.T); const k = A.ease ? A.ease(this.pt) : smooth(0, 1, this.pt); this.path.getPointAt(k, T); _d.copy(this.path.getTangentAt(Math.min(1, k)));
      if (J) T.y = Math.max(Math.min(T.y, J.floor), T.y - .36 * J.k * Math.sqrt(this.len) * J.e); this.p.lerp(T, 1 - Math.exp(-dt * 6)); if (A.exact) this.p.copy(T); wantYaw = Math.atan2(_d.x, _d.z); this.pathPitch = Math.asin(clamp(_d.y, -1, 1)); this.v.copy(_d).multiplyScalar(this.path.getLength() / A.T); free = true; if (this.pt >= 1 && A.done) { const f = A.done; A.done = null; f(); }
    }
    else if (this.mode === 'hover') { const a = this.arg; T.copy(a.p); stiff = a.k || 2.4; maxV = a.v || 9 + big; if (Number.isFinite(a.yaw) && this.p.distanceTo(T) < 1.5 + this.len) { wantYaw = a.yaw; still = true; } if (a.look) face = a.look; }
    else if (this.mode === 'feed') { const a = this.arg, sp = t * .9 / (1 + big * .25), r = (a.r + big * .55) * (1 - .3 * smooth(3, 9, this.t)); T.set(a.p.x + Math.cos(sp) * r, a.p.y + Math.sin(sp * .7) * .5 + big * .1, a.p.z + Math.sin(sp) * r); stiff = 2.6; clip = 'eat'; }
    else if (this.mode === 'awe' && this.arg && ctx.dist(this.arg.p) < 14) { T.copy(this.arg.p); T.y += .12 * Math.sin(t * .8); face = this.arg.look; stiff = 2.2; }
    else if (this.mind) {
      if (this.forceLook > 0 && this.point && this.mode === 'follow') { this.forceLook = 0; this.mind.start('beckon', this.mind.beckon(this.point), 1); } // a zone script wants it to show the way
      if (this.toGuide > 0) { this.toGuide -= dt; const A = this.mind.act, l = this.guided; if (l.lit || this.mind.z !== GM.zone) this.toGuide = 0; else if (this.mode === 'follow' && (!A || A.pri < 3)) { this.toGuide = 0; this.mind.start('guide', this.mind.guide(l), 2); } }
      wish = this.mind.think(dt, robot, ctx); if (wish) { T.copy(wish.T); face = wish.face; gaze = wish.gaze || null; wantYaw = wish.yaw; stiff = wish.stiff; maxV = wish.maxV; clip = wish.clip; exact = wish.exact; tilt = wish.roll; }
    } else T.set(rp.x - fz * .6, rp.y + 1, rp.z + fx * .6);
    const baby = !!(wish && this.len < .7 && this.mind.z && this.mind.z.def.id === 'observatory');
    if (!free) {
      T.y += (Math.sin(t * 1.9) * .045 + Math.sin(t * 3.1) * .015) * (1 + big * .5);
      // keep it out of walls: pull the target back along the line from the robot's head, and never under the water
      if (exact) { _v.subVectors(T, this.p).multiplyScalar(1 / Math.max(dt, .001)); this.v.lerp(_v, 1 - Math.exp(-dt * 14)); this.p.addScaledVector(this.v, dt); }
      else if (wish && this.mode === 'follow') { _w.set(rp.x, rp.y + .9, rp.z); const D = _w.distanceTo(T), q = this.mind.reach(_w, T, .12 + this.len * .16); if (q < D - .02 && !wish.wild) { T.lerpVectors(_w, T, Math.max(.1, q) / D); T.y += Math.min(.5, (D - q) * .4); } if (ctx.waterY !== undefined && !wish.wet) T.y = Math.max(T.y, ctx.waterY + this.len * .16 + .06); }
      else if (!/pose|feed|hover|orbit/.test(this.mode)) { const ox = rp.x, oy = rp.y + .85, oz = rp.z, rad = .3 + big * .22; _d.set(T.x - ox, T.y - oy, T.z - oz); const D = _d.length(); if (D > .05) { _d.multiplyScalar(1 / D); const h = this.col.ray(ox, oy, oz, _d.x, _d.y, _d.z, D + rad); if (h) { const q = Math.max(.1, h.d - rad); T.set(ox + _d.x * q, oy + _d.y * q + .12 + (D - q) * Math.min(.7, big * .5), oz + _d.z * q); } } if (ctx.waterY !== undefined) T.y = Math.max(T.y, ctx.waterY + this.len * .16); }
      if (GM && GM.zone && GM.zone.def.id === 'tower') { if (!this.way) this.way = { s: 0 }; const over = /pose|hover/.test(this.mode); if (!over) T.y = Math.min(T.y, 68); if (around(this.p, T, .115 * this.len + .1, over, this.gapK, this.way)) { stiff = Math.max(stiff, 5); maxV = Math.max(maxV, 11); face = wantYaw = null; } }
      if (!exact) { if (this.p.distanceTo(T) > 14 + big * 12) { this.p.copy(T); this.v.set(0, 0, 0); }
      // underdamped spring: it overshoots a little, being new at this
      _v.subVectors(T, this.p).multiplyScalar(stiff * 1.9 / (1 + big * .12)); this.v.addScaledVector(_v, dt); this.v.multiplyScalar(Math.exp(-dt * Math.sqrt(stiff) * (baby ? 1.25 : 1.75))); const s = this.v.length(); if (s > maxV) this.v.multiplyScalar(Math.max(maxV / s, Math.exp(-dt * 6)));
      // new to all this, it flies into things. Glass on stone: a small clear note, and it bounces
      this.hitT = Math.max(0, (this.hitT || 0) - dt); if (wish && this.len < 1 && s > .8 && !this.hitT) { const h = this.col.ray(this.p.x, this.p.y, this.p.z, this.v.x / s, this.v.y / s, this.v.z / s, this.len * .42 + s * dt); if (h && h.t && (wish.wild || h.t.g !== 1)) { const n = h.t, dn = this.v.x * n.nx + this.v.y * n.ny + this.v.z * n.nz; if (Math.abs(dn) > .7) { const q = -1.55 * dn; this.v.x += n.nx * q; this.v.y += n.ny * q; this.v.z += n.nz * q; this.hitT = 1; this.bumps++; this.stV = -2.4; this.mind.tink(1); this.fx.sparks(this.p, 4, .08, .6); } } }
      this.p.addScaledVector(this.v, dt); }
    }
    if (J && J.t < 1) clip = 'flinch';
    if (!this.rider && !/path|free/.test(this.mode)) this.apart(dt, rp, exact || wish && wish.touch || this.mode === 'hover' || (GM && !GM.control));
    const sp = this.v.length();
    // facing
    let wy, wp; if (wantYaw !== null && wantYaw !== undefined) { wy = wantYaw; wp = this.mode === 'path' ? this.pathPitch : still || sp < .5 ? (wish && wish.nod || 0) : clamp(this.v.y * .3 / (1 + big * .3), -.5, .5); } else if (face && sp < 1.8 + big * .3) { _d.subVectors(face, this.p); wy = Math.atan2(_d.x, _d.z); wp = clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -.9, .9); } else if (sp > .22) { wy = Math.atan2(this.v.x, this.v.z); wp = clamp(this.v.y * .45 / (1 + big * .3), -.7, .7); } else { wy = this.lastWy ?? yaw; wp = 0; }
    // its eyes are on the sides of its head: held in the lens nose-on it has no face. Turn enough that one eye is on us; the head makes up the rest
    if (GM && GM.stage && sp < 1.6 + big * .3 && wantYaw === null && !/free|path/.test(this.mode)) { const c = GM.stage.camera.position, ac = Math.atan2(c.x - this.p.x, c.z - this.p.z), d = angDelta(ac, wy); if (Math.abs(d) < .66) { if (!this.nsign || Math.abs(d) > .3) this.nsign = d < 0 ? -1 : 1; wy = ac + this.nsign * .66; } else { this.nsign = 0; if (GM.cam.shot && Math.abs(d) > 1.85 && this.mode !== 'awe') wy = ac + Math.sign(d) * 1.85; } this.eyeA = GM.cam.shot ? ac : null; } else this.eyeA = null;   // nor its back, while a shot is held
    if (this.upT > 0) { this.upT -= dt; wp = clamp(wp, -.15, .15); } // over a rail she lies flat: tilted, one end of her would be in it
    if (this.mode !== 'free') { this.lastWy = wy; const dy = angDelta(this.yaw, wy), k = 1 - Math.exp(-dt * (3.4 + sp * .5) / (1 + big * .25)); this.yaw += dy * k; this.pitch = damp(this.pitch, wp, 4 / (1 + big * .1), dt); this.roll = damp(this.roll, clamp(-dy * .75, -.7, .7) + tilt, 4, dt); }
    if (GM && GM.zone && GM.zone.def.id === 'tower' && this.mode !== 'free') { const b = GM.zone.bridges.whale_bridge_01; this.gapK = damp(this.gapK || 0, b && (b.busy || b.on) ? 1 : 0, b && b.busy ? 6 : 1.4, dt); this.outside(/pose|hover|path/.test(this.mode)); if (GM.zone.floorMap && this.p.y < 20) { const F = GM.zone.floorMap; if (!this.inDoor()) this.above(F, dt); } }
    { const L = this.look2, q = this.gazeAt || gaze || (sp < 1.8 ? face : null); let y = 0, p = 0; if (q && this.mode !== 'free' && !this.swellS) { _d.subVectors(q, this.p); y = angDelta(this.yaw, Math.atan2(_d.x, _d.z)); y = Math.abs(y) > 2.4 ? 0 : clamp(y, -.75, .75); p = clamp(this.pitch - Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -.55, .45); if (this.eyeA != null) { const d = angDelta(this.eyeA, this.yaw), e = d + y; if (Math.abs(e) > 2) y = Math.sign(e) * 2 - d; y = clamp(y, -.75, .75); } } const k = 2.6 / (1 + big * .1); L.y = damp(L.y, y, k, dt); L.p = damp(L.p, p, k, dt); if (this.w.look) { this.w.look.yaw = L.y; this.w.look.pitch = L.p; } }
    if (this.spin > 0 && !this.swellS && this.heat < .16) this.spin = Math.max(0, this.spin - dt / 1.2); /* the happy roll waits until the glass has set */ const barrel = this.spin > 0 ? (1 - this.spin) * Math.PI * 2 : 0; this.stV += ((this.stT - this.st) * 90 - this.stV * 7) * dt; this.st = clamp(this.st + this.stV * dt, .8, 1.25);
    // growth is a springy swell, not a fade
    this.lenV += ((this.lenT - this.len) * 30 - this.lenV * (6.5 + big)) * dt; this.len = clamp(this.len + this.lenV * dt, .02, this.lenT * 1.12 + .02);
    this.excite = Math.max(0, this.excite - dt * .5); this.ph += dt * (2.6 + sp * 2.1 / (1 + big) + this.excite * 5) * Math.pow(.4 / Math.max(.3, this.len), .4);
    this.g.position.copy(this.p); { const e = J ? J.e * J.k : 0, s = J ? J.s * J.k : 0, q = J ? J.side : 0; this.g.rotation.set(-this.pitch + .16 * e + .05 * s, this.yaw + .12 * e * q, this.roll + barrel + .34 * e * q + .07 * s); } { const q = 1 / Math.sqrt(this.st); this.g.scale.set(this.len * q, this.len * q, this.len * this.st); } this.g.updateMatrixWorld(true);
    this.glow = damp(this.glow, Math.max(.05, this.glowT + this.glowB - .55 * Math.min(1, this.shy)) + this.excite * .7 + this.heat * 3.2, 4, dt); this.blink -= dt; if (this.blink < 0) this.blink = 2 + Math.random() * 4; const shut = this.blink < .14, W = this.w;
    if (W.dressed) { // the glass whale does its own shading; it only needs to know how it feels
      if (W.setLight) W.setLight(clamp((.68 + .20 * this.growth) * (.28 + .72 * Math.min(1, this.glow) + .40 * Math.max(0, this.glow - 1)), 0, 1.25)); if (W.setHeat) W.setHeat(this.heat, this.reach, this.cooled); if (W.setBlink) W.setBlink(shut ? 1 : 0); if (W.setFlow) W.setFlow(this.flow); if (W.setMouth) { this.mouth = damp(this.mouth || 0, this.mode === 'feed' || this.fx && this.fx.stream.live > 6 ? (this.mode === 'feed' ? .5 : .72) + (this.mode === 'feed' ? .5 : .22) * Math.sin(t * 2.2) : this.singT > 0 ? .42 + .22 * Math.sin(t * 9) : 0, 12, dt); W.setMouth(this.mouth); }
      this.play(this.clipT || clip || (this.rider ? 'carry' : this.excite > .6 ? 'joy' : sp > .5 + big * .1 ? 'swim' : 'hover')); if (W.update) W.update(dt * (this.mode === 'free' ? 1 : 1 + Math.min(.6, sp * .12 / (1 + big * .2)))); if (this.mode !== 'free' && this.p.y < 20 && GM && GM.zone && GM.zone.floorMap) this.feel(GM.zone.floorMap, /follow|orbit|hover/.test(this.mode) && !this.inDoor()); if (GM && GM.stage) this.fx.update(dt, GM.stage.camera, GM.stage.h);
    } else {
      W.setPhase(this.ph); if (W.mix) W.mix.update(dt * (1 + sp * .4)); W.u.uGlowK.value = this.glow; if (W.gm) for (const m of W.gm) m.emissiveIntensity = m.userData.base * this.glow;
      if (W.u.uFlow.value > 0) { W.u.uFlow.value += dt * .8; if (this.mode !== 'feed' && W.u.uFlow.value % 1 > .95) W.u.uFlow.value = 0; } for (const e of W.eyes) e.scale.y += ((shut ? .12 : e.userData.s || 1) - e.scale.y) * Math.min(1, dt * 30);
    }
  }
}
