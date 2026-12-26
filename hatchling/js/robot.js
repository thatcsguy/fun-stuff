// The robot stand-in, its procedural walk, and its lamp (a real shadow-casting light).
import * as THREE from 'three';
import { patch, clamp, damp, lerp, smooth, angDelta, G } from './glsl.js';

const V = (x, y) => new THREE.Vector2(x, y);
const lathe = (pts, seg = 48) => { const c = new THREE.SplineCurve(pts.map((p) => V(p[0], p[1]))); const q = c.getPoints(pts.length * 7); if (q[0].y > q[q.length - 1].y) q.reverse(); const g = new THREE.LatheGeometry(q, seg); g.computeVertexNormals(); return g; };

function worn(o, wear = 1, key = 'enamel') {
  return patch(new THREE.MeshPhysicalMaterial(o), {
    key: 'worn-' + key, ambSelf: .11, uniforms: { uNoise: G.uNoise, uWear: { value: wear } },
    vertPars: 'varying vec3 vOb;', vertMain: 'vOb = position;',
    fragPars: 'varying vec3 vOb; uniform sampler2D uNoise; uniform float uWear; float gW, gD;',
    fragColor: `{ vec3 q = vOb * 1.7; float n = texture2D(uNoise, q.xy + q.z * .31).r * .5 + texture2D(uNoise, q.zy * 1.3 + q.x * .27 + .4).r * .5; float f = texture2D(uNoise, q.xy * 4.1 + q.z).b * .5 + texture2D(uNoise, q.zy * 5.3 + .2).b * .5;
      gW = smoothstep(.60, .66, n + (f - .5) * .32) * uWear; gD = smoothstep(.35, .75, f) * .5 + .3;
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(.72, 1.05, gD), vec3(.30, .17, .075), gW * .85); }`,
    fragEmissive: 'roughnessFactor = clamp(roughnessFactor * mix(1.35, .8, gD) + gW * .15, .05, 1.); metalnessFactor = mix(metalnessFactor, .85, gW);',
  });
}

export function buildStandIn() {
  const enamel = worn({ color: 0xb9b6a2, roughness: .38, metalness: 0, clearcoat: .7, clearcoatRoughness: .22 }, 1), blue = worn({ color: 0x1b3547, roughness: .42, metalness: .1, clearcoat: .6, clearcoatRoughness: .25 }, .9, 'enamel');
  const brass = worn({ color: 0xb98a43, roughness: .30, metalness: 1 }, .25, 'enamel'), dark = worn({ color: 0x15171a, roughness: .7, metalness: .4 }, 0, 'enamel');
  const glow = new THREE.MeshStandardMaterial({ color: 0x20140a, emissive: 0xffb066, emissiveIntensity: 6, roughness: .3 }); patch(glow, {}); const vent = glow.clone(); vent.userData = { base: 2.0 }; vent.emissive.set(0xff8a3a); patch(vent, {});
  const M = (g, m, p, r, par) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); o.castShadow = o.receiveShadow = true; if (par) par.add(o); return o; };
  const root = new THREE.Group(), hips = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); hips.position.y = .23; root.add(hips); hips.add(body);
  M(lathe([[0, -.005], [.12, -.002], [.215, .055], [.262, .16], [.268, .27], [.235, .39], [.17, .475], [.10, .50], [0, .505]]), enamel, null, null, body);
  M(lathe([[.0, -.012], [.13, -.008], [.226, .052], [.262, .125], [.2705, .165], [.266, .172], [.2, .172]]), blue, null, null, body);
  M(new THREE.TorusGeometry(.2715, .0085, 12, 64), brass, [0, .172, 0], [Math.PI / 2, 0, 0], body);
  M(new THREE.TorusGeometry(.172, .012, 12, 48), brass, [0, .478, 0], [Math.PI / 2, 0, 0], body);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; M(new THREE.SphereGeometry(.0062, 8, 6), brass, [Math.sin(a) * .2705, .150, Math.cos(a) * .2705], null, body); }
  // chest lamp
  const chest = new THREE.Group(); chest.position.set(0, .285, .245); chest.rotation.x = -.10; body.add(chest);
  M(new THREE.TorusGeometry(.094, .017, 16, 48), brass, [0, 0, .012], null, chest); M(new THREE.CylinderGeometry(.092, .10, .05, 40), dark, [0, 0, -.012], [Math.PI / 2, 0, 0], chest);
  const lens = M(new THREE.SphereGeometry(.088, 36, 16, 0, Math.PI * 2, 0, 1.15), glow, [0, 0, -.030], [Math.PI / 2, 0, 0], chest); lens.castShadow = false;
  for (let i = 0; i < 3; i++) M(new THREE.TorusGeometry(.099, .0035, 8, 24, Math.PI), brass, [0, 0, .014], [0, i ? 0 : 0, i * Math.PI / 3], chest).scale.z = 1.0;
  // back: warm vents and a small pack, since this is the side the player sees
  const back = new THREE.Group(); back.position.set(0, .30, -.243); body.add(back);
  M(new THREE.CapsuleGeometry(.052, .13, 8, 24), brass, [0, .01, -.012], [0, 0, Math.PI / 2], back);
  for (const s of [-1, 1]) M(new THREE.TorusGeometry(.054, .007, 10, 32), dark, [s * .055, .01, -.012], [0, Math.PI / 2, 0], back);
  for (let i = 0; i < 3; i++) { M(new THREE.TorusGeometry(.2665 - i * .004, .0055, 8, 24, .62 - i * .12), vent, [0, -.082 - i * .023, .243], [Math.PI / 2, 0, -Math.PI / 2 - (.62 - i * .12) / 2], back).castShadow = false; }
  // how much light is left: a glass tube on the back, the side the player sees
  const tube = new THREE.Group(); tube.position.set(0, .165, -.018); back.add(tube); const fillM = glow.clone(); fillM.userData = { base: 7 }; patch(fillM, {});
  for (const y of [-.075, .075]) M(new THREE.CylinderGeometry(.026, .028, .018, 20), brass, [0, y, 0], null, tube); M(new THREE.CylinderGeometry(.021, .021, .14, 20), dark, [0, 0, .012], null, tube).scale.z = .5;
  const fill = new THREE.Group(); fill.position.y = -.066; tube.add(fill); M(new THREE.CylinderGeometry(.018, .018, .132, 16), fillM, [0, .066, 0], null, fill).castShadow = false;
  // head
  head.position.y = .495; body.add(head);
  M(new THREE.CylinderGeometry(.092, .11, .05, 32), dark, [0, .012, 0], null, head); for (let i = 0; i < 3; i++) M(new THREE.TorusGeometry(.099, .006, 8, 32), dark, [0, i * .014, 0], [Math.PI / 2, 0, 0], head);
  const cap = new THREE.Group(); cap.position.y = .045; head.add(cap);
  M(lathe([[0, .185], [.06, .180], [.125, .148], [.168, .09], [.196, .030], [.206, .004], [.200, -.004], [.17, .004], [.0, .012]]), enamel, null, null, cap);
  M(new THREE.TorusGeometry(.2035, .0085, 12, 64), brass, [0, .004, 0], [Math.PI / 2, 0, 0], cap); M(lathe([[.0, .215], [.03, .21], [.05, .19], [.066, .172], [.05, .168]], 32), brass, null, null, cap);
  const bail = M(new THREE.TorusGeometry(.17, .0065, 10, 48, Math.PI), dark, [0, .05, -.01], [-.55, 0, 0], cap); M(new THREE.CapsuleGeometry(.013, .09, 6, 16), brass, [0, .17, 0], [0, 0, Math.PI / 2], bail);
  for (const s of [-1, 1]) M(new THREE.SphereGeometry(.018, 16, 12), brass, [s * .172, .05, -.01], null, cap);
  // paddles
  const arms = [];
  for (const s of [1, -1]) {
    const a = new THREE.Group(); a.position.set(s * .262, .36, .0); body.add(a); M(new THREE.SphereGeometry(.036, 20, 14), brass, null, null, a);
    const g = new THREE.SphereGeometry(1, 28, 20), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = (1 - y) / 2, w = .030 + .042 * Math.sin(Math.min(1, t * 1.15) * Math.PI * .8); p.setXYZ(i, p.getX(i) * .017 + s * (.030 + .055 * Math.sin(t * Math.PI * .85)), -.165 + y * .165, p.getZ(i) * w + .035 * t * t); }
    g.computeVertexNormals(); M(g, enamel, null, null, a); arms.push(a);
  }
  // legs
  const legs = [];
  for (const s of [1, -1]) {
    const l = new THREE.Group(); l.position.set(s * .105, .035, 0); hips.add(l);
    for (let i = 0; i < 5; i++) M(new THREE.TorusGeometry(.042, .012, 10, 24), dark, [0, -.035 - i * .021, 0], [Math.PI / 2, 0, 0], l);
    const f = new THREE.Group(); f.position.y = -.15; l.add(f);
    const g = new THREE.SphereGeometry(1, 32, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = Math.max(-.62, p.getY(i)); p.setXYZ(i, p.getX(i) * .072, y * .085 - .06, p.getZ(i) * .092 + .018); } g.computeVertexNormals(); M(g, blue, null, null, f);
    M(new THREE.CylinderGeometry(.0725, .076, .018, 32), brass, [0, -.105, .018], null, f).scale.z = 1.26; M(new THREE.TorusGeometry(.045, .008, 10, 28), brass, [0, .008, 0], [Math.PI / 2, 0, 0], f);
    legs.push({ l, f });
  }
  return { root, hips, body, head, cap, arms, legs, bail, lampNode: chest, glowMats: [glow, vent, fillM], fill, standIn: true };
}

// A stopped keeper: the same body with its lamp out, holding a pose. dressed: a fresh copy from js/robot-lamp.js, if there is one.
export function* makeKeeperS(pose, dressed) { return dressed && dressed.keeperS ? yield* dressed.keeperS(pose) : makeKeeper(pose, dressed); }
export function makeKeeper(pose = 'stand', dressed = null) {
  if (dressed && dressed.keeper) return dressed.keeper(pose); // shares the robot's own geometry and textures
  const m = dressed || buildStandIn(), g = new THREE.Group(); g.add(dressed ? m.group : m.root); if (dressed) { if (m.setLevel) m.setLevel(0); if (m.setDark) m.setDark(true); const name = { stand: 'dark', kneel: 'kneel', reach: 'reach' }[pose]; if (m.play) m.play(name in (m.clips || {}) || (m.clips || []).some?.((c) => c.name === name) ? name : 'dark', 0); if (m.update) { m.update(.01); m.update(1.2); } }
  else { for (const q of m.glowMats) q.emissiveIntensity = 0; m.fill.scale.y = .001; m.cap.rotation.x = .42; m.body.rotation.x = .16; if (pose === 'kneel') { m.hips.position.y = .13; m.legs.forEach((L, i) => { L.l.rotation.x = i ? .9 : -.9; L.l.position.y = .06; }); m.body.rotation.x = .34; } else m.hips.position.y = .19; if (pose === 'reach') { m.arms[0].rotation.x = -1.7; m.cap.rotation.x = -.1; } }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g;
}

export class Robot {
  constructor(scene, q) {
    this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); this.use(buildStandIn());
    this.yaw = 0; this.phase = 0; this.speed = 0; this.lean = 0; this.leanS = 0; this.squash = 0; this.squashV = 0; this.wake = 1; this.pour = 0; this.lamp = 1; this.mood = 0; this.arm = 0; this.hum = 0; this.lookYaw = 0; this.lookPitch = 0; this.flick = 1; this.stepCb = null; this.carry = 0; this.level = 1; this.levelT = 1; this.dark = 0; this.darkT = 0; this.sit = 0;
    const s = this.spot = new THREE.SpotLight(0xffbe84, 0, 24, .84, .8, 1.75); s.castShadow = true; s.shadow.mapSize.set(q.lamp, q.lamp); s.shadow.camera.near = .12; s.shadow.bias = -.0006; s.shadow.normalBias = .012; s.shadow.radius = 2.6; scene.add(s, s.target);
    const o = this.omni = new THREE.PointLight(0xffb27a, 0, 5.5, 2); scene.add(o);
    this.lampPos = new THREE.Vector3(); this.lampDir = new THREE.Vector3(0, 0, 1); this._t = new THREE.Vector3();
  }
  use(m) { if (this.m) this.g.remove(this.m.root); this.m = m; this.g.add(m.root); }
  // ---- the lamp level: 1 full, 0 empty. Dark is its own state, because an empty lamp still tries.
  setLampLevel(v, instant = true) { this.levelT = clamp(v); if (instant) this.level = this.levelT; }
  goDark(instant) { this.darkT = 1; this.levelT = 0; if (instant) { this.dark = 1; this.level = 0; } }
  relight(level = 1) { this.darkT = 0; this.levelT = level; }
  // js/robot-lamp.js dresses assets/characters/robot.glb: it owns the look of the lamp and the clips
  useDressed(D) { const root = new THREE.Group(); root.add(D.group); D.group.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); this.spot.shadow.camera.near = .3; this.use({ root, body: root, hips: root, lampNode: D.lampNode, glowMats: [], D, standIn: false }); }
  // Swap in a real model: feet at the origin, facing +Z, any height (it is scaled to 1 m).
  useGltf(gltf) {
    const root = new THREE.Group(), s = gltf.scene, box = new THREE.Box3().setFromObject(s), h = Math.max(.01, box.max.y - box.min.y); s.scale.multiplyScalar(1 / h); s.position.y -= box.min.y / h; root.add(s);
    const glowMats = []; let lamp = null; s.traverse((o) => { if (/lamp|bulb|chest/i.test(o.name) && !lamp) lamp = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; for (const m of [].concat(o.material)) { patch(m, { ambSelf: .11 }); if (/_glow$/.test(m.name)) { m.userData.base = m.emissiveIntensity; glowMats.push(m); } } } });
    const mix = gltf.animations.length ? new THREE.AnimationMixer(s) : null, act = {}; for (const a of gltf.animations) act[a.name.toLowerCase()] = mix.clipAction(a);
    this.use({ root, body: root, hips: root, lampNode: lamp, glowMats, mix, act, standIn: false });
  }
  update(dt, st) {
    const m = this.m, t = G.uTime.value; this.speed = damp(this.speed, st.speed, 12, dt); const sp = this.speed, run = smooth(1.9, 3.1, sp), mv = smooth(.1, .8, sp);
    const prev = this.phase; if (st.grounded) this.phase += dt * lerp(7.2, 11.5, run) * (1 - (this.low || 0) * .12) * Math.min(1, sp / 1.0) * (sp > .08 ? 1 : 0);
    if (st.grounded && sp > .3 && !(m.D && m.D.mixer) && Math.floor(this.phase / Math.PI) !== Math.floor(prev / Math.PI) && this.stepCb) this.stepCb(run);
    if (st.landed > 1) this.squashV -= Math.min(4, st.landed) * .9; if (st.hopped) this.squashV += 1.6;
    this.squashV += (-this.squash * 190 - this.squashV * 15) * dt; this.squash += this.squashV * dt;
    this.lean = damp(this.lean, st.accF * .05 + run * .13, 7, dt); this.leanS = damp(this.leanS, clamp(st.turn * .055, -.16, .16), 6, dt);
    const s = Math.sin(this.phase), c = Math.cos(this.phase), idle = 1 - mv, br = Math.sin(t * 1.6), w = this.wake, P = this.pour; this.level = Math.abs(this.levelT - this.level) < .002 ? this.levelT : damp(this.level, this.levelT, 1.6, dt); this.dark += clamp(this.darkT - this.dark, -dt * .55, dt * .4); const low = this.low = 1 - smooth(.05, .75, this.level), slump = Math.max(1 - smooth(0, 1, w), smooth(.2, 1, this.dark), low * .2);
    this.flick = damp(this.flick, 1 + .035 * Math.sin(t * 11.3) * Math.sin(t * 3.7) + this.hum * .5 * Math.sin(t * 26), 20, dt); this.hum = Math.max(0, this.hum - dt * 1.1);
    if (m.standIn) {
      m.hips.position.y = .23 + (Math.abs(s) - .5) * mv * lerp(.022, .045, run) + br * .004 * idle - slump * .055 + (st.grounded ? 0 : .02);
      m.hips.scale.set(1 - this.squash * .5, 1 + this.squash, 1 - this.squash * .5);
      m.body.rotation.set(this.lean + slump * .34 + P * -.05, s * .07 * mv, -c * .055 * mv + this.leanS + Math.sin(t * .7) * .010 * idle);
      const ly = clamp(this.lookYaw, -1.0, 1.0), lp = clamp(this.lookPitch, -.5, .5);
      m.head.rotation.y = damp(m.head.rotation.y, ly * .75, 7, dt); m.cap.rotation.x = damp(m.cap.rotation.x, -lp * .45 + slump * .42 - P * .16 + (st.grounded ? 0 : -.15) - this.hum * .22, 8, dt); m.cap.rotation.z = damp(m.cap.rotation.z, -ly * .16 + Math.sin(t * .53) * .035 * idle + this.mood * .15 + s * .035 * mv, 6, dt);
      m.bail.rotation.x = damp(m.bail.rotation.x, -.55 - sp * .10 + Math.abs(s) * .12 * mv, 6, dt);
      const up = clamp(P + this.carry * .8);
      m.arms.forEach((a, i) => { const d = i ? -1 : 1; a.rotation.x = damp(a.rotation.x, (i ? s : -s) * lerp(.34, .75, run) * mv * (1 - up) - up * 1.05 + (st.grounded ? 0 : -.5), 14, dt); a.rotation.z = damp(a.rotation.z, d * (.06 + .05 * run + (st.grounded ? 0 : .75) + this.hum * .5 - up * .12), 10, dt); a.rotation.y = damp(a.rotation.y, -d * up * .35, 10, dt); });
      m.legs.forEach((L, i) => { const p = this.phase + (i ? Math.PI : 0), sw = Math.sin(p), lf = Math.max(0, Math.cos(p)) * mv, a = lerp(.42, .72, run); L.l.rotation.x = st.grounded ? -sw * a * mv : (i ? -.45 : .35); L.l.position.y = .035 + lf * lerp(.030, .055, run) + slump * .05; L.f.rotation.x = -L.l.rotation.x * .75 + lf * .25; });
      m.fill.scale.y = Math.max(.001, this.level);
    } else if (m.D) {
      const D = m.D; m.root.scale.set(1 - this.squash * .4, 1 + this.squash * .8, 1 - this.squash * .4); m.root.rotation.set(this.lean * .5, 0, this.leanS); if (D.setLevel) D.setLevel(this.level * (1 - this.dark)); if (D.setDark) D.setDark(this.dark > .85);
      const has = (n) => Array.isArray(D.clips) ? D.clips.some((c) => (c.name || c) === n) : D.clips && (n in D.clips), pick = (...l) => l.find(has) || l[l.length - 1];
      const want = this.clipT ? pick(this.clipT, 'idle') : this.dark > .5 ? pick('dark', 'idle') : this.wake < .5 ? pick('dark', 'idle') : this.sit ? pick('ride', 'sit', 'idle') : !st.grounded ? pick('hop', 'idle') : P > .4 ? pick('pour', 'idle') : this.hum > .35 ? pick('call', 'idle') : sp > .15 ? (run > .5 ? pick('run', 'walk') : pick(low > .5 ? 'walk_tired' : 'walk', 'walk')) : pick(low > .5 ? 'idle_tired' : 'idle', 'idle');
      if (want !== this.clip) { this.clip = want; if (D.play) D.play(want, want === 'hop' ? .08 : .22); } if (D.setLook) D.setLook(clamp(this.lookYaw, -1.1, 1.1) * (1 - this.dark), clamp(this.lookPitch, -.5, .6) * (1 - this.dark)); if (D.setGait) D.setGait(sp); if (D.update) D.update(dt);
      const ac = D.mixer && /^(walk|run)/.test(D.current || '') && D.clips[D.current] && D.mixer.existingAction(D.clips[D.current]); if (ac) { const h = Math.floor(ac.time / ac.getClip().duration * 2) % 2; if (h !== this.foot) { this.foot = h; if (st.grounded && sp > .3 && this.stepCb) this.stepCb(run); } }
    } else {
      m.root.position.y = Math.abs(s) * mv * (m.mix ? 0 : .03); m.root.scale.set(1 - this.squash * .5, 1 + this.squash, 1 - this.squash * .5);
      if (!m.mix) m.root.rotation.set(this.lean + slump * .3, 0, -c * .05 * mv + this.leanS); else { const want = sp > .15 ? (run > .5 && m.act.run ? 'run' : 'walk') : 'idle'; for (const k in m.act) { const a = m.act[k]; if (!a.isRunning()) { a.play(); a.setEffectiveWeight(0); } a.setEffectiveWeight(damp(a.getEffectiveWeight(), k === want ? 1 : 0, 9, dt)); } m.mix.update(dt); }
    }
    this.g.rotation.y = this.yaw; this.g.updateMatrixWorld(true);
    // lamp
    const L = this.lamp * this.flick * lerp(.34, 1, smooth(0, .9, this.level)) * (1 - smooth(0, .9, this.dark)) * (this.dark > .02 && this.dark < .9 ? .6 + .4 * Math.sin(t * 37) * Math.sin(t * 13) : 1); this.shine = L; const f = this._t.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (m.lampNode) this.lampPos.setFromMatrixPosition(m.lampNode.matrixWorld); else this.lampPos.copy(this.g.position).setY(this.g.position.y + .52);
    const ya = this.yaw + clamp(this.lookYaw, -.7, .7) * .8, pi = clamp(this.lookPitch * .8 - .05, -.6, .75) - slump * .5; const d = this._d || (this._d = new THREE.Vector3()); d.set(Math.sin(ya) * Math.cos(pi), Math.sin(pi), Math.cos(ya) * Math.cos(pi)); if (st.aim) d.lerp(st.aim, P); d.normalize(); const dk = 1 - Math.exp(-dt * 9); this.lampDir.lerp(d, dk).normalize();
    this.spot.position.copy(this.lampPos).addScaledVector(f, .075); this.spot.target.position.copy(this.spot.position).add(this.lampDir); this.spot.intensity = 27 * L * (1 + P * .35); this.spot.target.updateMatrixWorld();
    this.omni.position.copy(this.lampPos).addScaledVector(f, .22); this.omni.position.y += .12; this.omni.intensity = 1.15 * L;
    for (const g of m.glowMats) g.emissiveIntensity = (g.userData.base || 7) * L * (1 + P * .8);
  }
}
