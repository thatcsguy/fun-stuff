// Zone runtime: turns a glb (or the test room) that follows the naming contract into a playable zone.
// Zone-specific behaviour lives in js/zones/*.js as data plus small generator handlers.
import * as THREE from 'three';
import { G, patch, clamp, damp, lerp, smooth } from './glsl.js';
import { Collider, Mover, Voxels } from './physics.js';
import { KINDS } from './zones/kinds.js';
import { canPour, pourTarget } from './pour.js';
import { autoShot, settled } from './zones/common.js';
import { LENS, isLens, lensLook } from './lens-glass.js';
import { fuseLampsS } from './chainfuse.js';

const isGlow = (n) => /_glow(\.?\d+)?$/i.test(n || '');
const up = (o, f) => { for (let p = o; p; p = p.parent) if (p.name && f(p.name)) return p; return null; };
const GATE = /^(gate|lift)_\d+$/, CHAIN = /^chain_(.+)_(\d+)$/;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Zone {
  constructor(def, gltf, game) {
    this.def = def; this.kinds = {}; for (const k in KINDS) this.kinds[k] = { ...KINDS[k], ...((def.kinds || {})[k] || {}) }; for (const k in def.kinds || {}) if (!this.kinds[k]) this.kinds[k] = def.kinds[k];
    this.gates = {}; this.bridges = {}; this.perches = []; this.keepers = []; this.chains = {}; this.glowers = []; this.waters = []; this.plays = {}; this.extras = []; this.raw = new Set(); this.live = []; this.small = []; this.proxies = []; this.beat = null;
    this.game = game; this.root = gltf.scene; this.clips = gltf.animations || []; this.scene = game.stage.scene; this.col = new Collider(1); this.camCol = new Collider(1.5);
    this.light = {}; this.conduits = {}; this.named = {}; this.co = []; this.warned = []; this.flags = {}; this.t = 0; this.hallGlow = [];
    this.scene.add(this.root); this.root.updateMatrixWorld(true); this.mixer = new THREE.AnimationMixer(this.root);
  }
  // the long part, in steps (js/slice.js): a zone is ready for use once this is through
  *build() { yield* this.parse(); this.lights(); yield; this.fuse = this.def.id === 'city' ? yield* fuseLampsS(this) : null; } // the city's many small lamps, joined into a few draws
  // things made by scripts: added to the scene, thrown away with the zone
  own(o) { this.extras.push(o); this.scene.add(o); return o; }
  warn(m) { this.warned.push(m); console.warn('[zone] ' + m); }
  node(n) { return this.named[n] || null; }
  pos(n, o = new THREE.Vector3()) { const q = this.named[n]; return q ? o.setFromMatrixPosition(q.matrixWorld) : null; }
  *parse() {
    const D = this.def, KD = this.kinds, meshes = []; this.root.traverse((o) => { if (o.name && !this.named[o.name]) this.named[o.name] = o; if (o.isMesh) meshes.push(o); });
    // what moves when the dome opens is solid until it does
    const door = new Set(), dc = this.clip('dome_open'); if (dc) for (const t of dc.tracks) { const n = this.root.getObjectByName(THREE.PropertyBinding.parseTrackName(t.name).nodeName); if (n) door.add(n); } else if (D.dome) this.warn('no animation "dome_open"');
    const inDoor = (o) => { for (let p = o; p; p = p.parent) if (door.has(p)) return true; return false; };
    // lightables
    for (const n in this.named) for (const kind in KD) if (KD[kind].match && KD[kind].match.test(n)) {
      const node = this.named[n], k = KD[kind]; this.light[n] = { id: n, kind, def: k, node, p: new THREE.Vector3().setFromMatrixPosition(node.matrixWorld), lp: node.userData.light ? new THREE.Vector3().fromArray(node.userData.light) : null, lit: false, state: k.idle || 0, charge: 0, near: 0, mats: [], flick: 0, order: k.order || 0, seed: Math.random() * 9 };
    }
    for (const r of D.required) if (!this.named[r]) this.warn(`missing "${r}"`);
    this.names();
    const hub = this.pos('dome_center'); this.center = hub || new THREE.Vector3(); const db = new THREE.Box3(), dv = new THREE.Vector3(); this.domeR = 12;
    if (hub) { const n = this.named.dome_center; this.domeR = +n.userData.radius || 12; if (!n.userData.radius) this.warn('dome_center has no "radius" property, using 12'); }
    if (D.camMeshes === false) { const b = new THREE.Box3(); for (const o of meshes) if (!up(o, (n) => /^(vista|col|trigger|water)_/i.test(n))) { b.expandByObject(o); yield; } if (!b.isEmpty()) this.vox = new Voxels(b.min, b.max); }
    this.leaves = []; this.vistaBox = new THREE.Box3(); const solo = new Map(); let nCol = 0, tris = 0;
    const own = (m, key, o) => { const k = m.uuid + key; if (!solo.has(k)) { const c = m.clone(); c.name = m.name; solo.set(k, patch(c, o)); } return solo.get(k); };
    for (const o of meshes) {
      yield; const gn = up(o, (n) => this.gates[n]), wat = up(o, (n) => /^water_/i.test(n)), sp = up(o, (n) => this.plays[n]), ch = up(o, (n) => CHAIN.test(n)), colN = up(o, (n) => /^col_/i.test(n)), trig = up(o, (n) => /^trigger_/i.test(n)), vista = up(o, (n) => /^vista_/i.test(n)), con = up(o, (n) => /^conduit_(\w+_)?\d+$/i.test(n)), lit = up(o, (n) => this.light[n]);
      for (const m of [].concat(o.material)) this.raw.add(m);
      if (colN || trig) o.userData.never = true; if (colN && gn) { this.gates[gn.name].mv.addMesh(o, /rail/i.test(colN.name) ? 1 : 0); o.visible = false; nCol++; continue; }
      if (colN) { const nm = colN.name, dr = /shutter/i.test(nm) || inDoor(o) ? 1 : 0; yield* this.col.addMeshS(o, dr || /door/i.test(nm) ? 2 : /rail/i.test(nm) ? 1 : 0); if (dr) this.leaves.push(o); o.visible = false; nCol++; continue; }
      if (trig) { const b = new THREE.Box3().setFromObject(o); (this.triggers || (this.triggers = {}))[trig.name] = b; o.visible = false; continue; }
      if (wat) { this.waters.push(o); o.castShadow = o.receiveShadow = false; const wb = new THREE.Box3().setFromObject(o); this.waterY = Math.max(this.waterY ?? -1e9, wb.max.y); continue; }
      if (/^shadowproxy_/.test(o.name)) { this.proxies.push(o); o.visible = o.castShadow = false; continue; } // plain shapes that only the projector's shadow ever sees
      if (sp && !isGlow(o.material.name)) { const P = this.plays[sp.name]; if (!P.mesh) { P.mesh = o; o.castShadow = false; continue; } }
      if (gn) this.gates[gn.name].vis.push(o);
      const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; if (!g.attributes.normal) g.computeVertexNormals();
      const list = [].concat(o.material), out = [];
      for (const m of list) {
        if (!m.isMeshStandardMaterial) { out.push(m); continue; }
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) m[k].anisotropy = 8;
        let c;
        if (vista) { c = own(m, 'vista', { vista: true }); if (c.emissive.r + c.emissive.g + c.emissive.b > .01 && !c.userData.lamp) { c.userData.lamp = true; c.color.multiplyScalar(.05); c.roughness = 1; c.envMapIntensity = 0; if (c.emissiveMap) c.emissiveIntensity *= 3; } }
        else if (lit && lit.name === 'egg') { c = own(m, 'egg', this.eggPatch()); c.side = THREE.DoubleSide; // seen from inside once it is open
          (this.eggMats || (this.eggMats = [])).push(c); if (isGlow(m.name)) this.glowMat(this.light.egg, c); }
        else if (lit && isGlow(m.name)) { c = own(m, lit.name, {}); this.glowMat(this.light[lit.name], c); }
        else if (ch && isGlow(m.name)) { c = own(m, ch.name, {}); this.glowMat(this.chainOf(ch), c); }
        else if (con) { c = this.conduitMat(con.name, o, m, own); }
        else if (isGlow(m.name)) { c = own(m, 'hall', {}); if (!this.hallGlow.includes(c)) { c.userData.base = c.emissiveIntensity; this.hallGlow.push(c); } }
        else if (isLens(m.name)) c = lensLook(own(m, 'lens', LENS));
        else c = own(m, '', {});
        if (/add_glow$/.test(m.name)) { c.blending = THREE.AdditiveBlending; c.transparent = true; c.depthWrite = false; c.envMapIntensity = 0; c.polygonOffset = true; c.polygonOffsetFactor = c.polygonOffsetUnits = -1; o.renderOrder = 1; } // baked lamplight laid over the stone
        out.push(c);
      }
      o.material = Array.isArray(o.material) ? out : out[0]; const clear = out.every((m) => m.transparent || isGlow(m.name));
      o.castShadow = !vista && !clear; if (o.castShadow && (/^(props|kit|snack|globe|mount|keeper)_|rail/i.test(o.name) || up(o, (n) => /^(props|kit|snack|globe|mount|keeper)_|rail/i.test(n)))) this.small.push(o); o.receiveShadow = !vista; o.userData.vista = !!vista;
      if (vista) { this.vistaBox.expandByObject(o); o.layers.enable(2); } else { if (this.vox && !clear) yield* this.vox.addMeshS(o); if (D.camMeshes !== false && !gn && !/_marks$|^kit_fine_/.test(o.name)) yield* this.camCol.addMeshS(o, inDoor(o) ? 2 : 0, .05); if (inDoor(o)) { this.col.addMesh(o, 2, .004); this.leaves.push(o); db.expandByObject(o); } }
    }
    for (const n in this.gates) { const Gt = this.gates[n]; if (!Gt.mv.c.tris.length) { this.warn(`${n} has no col_* children: its visible meshes block instead`); for (const o of Gt.vis) Gt.mv.addMesh(o); } this.col.movers.push(Gt.mv); this.gateBox(Gt); }
    for (const k in this.chains) { this.chains[k].sort((a, b) => a.n - b.n); for (const c of this.chains[k]) for (const m of c.mats) m.emissiveIntensity = 0; } // dark until the chain reaches them
    if (!nCol) this.warn('no col_* meshes: nothing to stand on'); this.stats = { meshes: meshes.length, tris: Math.round(tris), col: this.col.tris.length };
    // directions
    this.center = hub || new THREE.Vector3(); const ex = this.triggers && this.triggers.trigger_exit ? this.triggers.trigger_exit.getCenter(new THREE.Vector3()) : null; const outP = db.isEmpty() ? ex : db.getCenter(dv); this.out = new THREE.Vector3(1, 0, 0); if (outP) { this.out.subVectors(outP, this.center).setY(0); if (this.out.length() < .5 && ex) this.out.subVectors(ex, this.center).setY(0); this.out.normalize(); }
    const sp = this.pos('spawn_player') || new THREE.Vector3(); this.spawn = sp; const cd = new THREE.Vector3().subVectors(sp, this.center).setY(0).normalize();
    if (D.region) D.region(this); else if (hub) { G.uDome.value.set(this.center.x, this.center.y, this.center.z, this.domeR); } else G.uDome.value.set(0, -1e5, 0, 1); G.uOutDir.value.copy(this.out); if (hub) G.uCorr.value.set(cd.x, 0, cd.z, sp.y + 2.8); else G.uCorr.value.set(1, 0, 0, -1e5); const po = this.pos('projector_origin') || this.center.clone().setY(this.center.y + 1); G.uProjPos.value.copy(po); this.proj = po;
    this.spawnYaw = this.heading('spawn_player', sp);
    // storm tower and air
    const sky = this.game.sky; let tower = null; for (const n in this.named) if (/^vista_.*(storm|tower)/i.test(n)) { const b = new THREE.Box3().setFromObject(this.named[n]); if (!b.isEmpty()) { const c = b.getCenter(new THREE.Vector3()); c.y = b.max.y; if (!tower || c.y > tower.y) tower = c; } }
    if (!tower && D.storm) tower = V3().fromArray(D.storm);
    if (!tower) { this.warn('no vista_* named storm or tower: lightning placed straight out from the balcony'); const far = this.vistaBox.isEmpty() ? 2500 : Math.max(400, this.vistaBox.getSize(dv).length() * .4); tower = this.center.clone().addScaledVector(this.out, far).setY(this.center.y + far * .03); }
    sky.tower.copy(tower); sky.scaleR = Math.max(200, tower.distanceTo(this.center)); this.towerDist = sky.scaleR; const s = this.towerDist; G.uHaze.value.set(1.2 / s, 2.4 / s, this.vistaBox.isEmpty() ? this.center.y - 20 : Math.min(this.vistaBox.min.y, this.center.y), 1);
    if (D.haze) G.uHaze.value.fromArray(D.haze);
  }
  // ---- everything in the contract that is found by name -----------------
  names() {
    const D = this.def;
    for (const n in this.named) {
      const o = this.named[n], u = o.userData; let m;
      if (GATE.test(n)) {
        const d = (D.gates && D.gates[n]) || {}; const g = this.gates[n] = { id: n, lift: n[0] === 'l', node: o, key: u.key || d.key || null, slide: u.slide || d.slide || null, time: +(u.time || d.time || 2.5), k: 0, open: false, done: false, vis: [], mv: new Mover(), base: o.position.clone(), p: V3() };
        if (!g.key) this.warn(`${n} has no "key" property, so nothing opens it`); else if (g.key !== 'call' && !this.named[g.key]) this.warn(`${n} is opened by "${g.key}", which does not exist`);
      } else if (/^whale_bridge_\d+$/.test(n)) this.bridges[n] = { id: n, p: this.pos(n), node: o, crossed: false, on: false };
      else if (/^whale_perch_\d+$/.test(n)) this.perches.push({ id: n, p: this.pos(n), node: o });
      else if (/^keeper_\d+$/.test(n)) this.keepers.push({ id: n, node: o, pose: u.pose || 'stand' });
      else if (/^shadowplay_\d+$/.test(n)) this.plays[n] = { id: n, node: o, key: u.key || null, reel: u.reel || 'lights', mesh: null, fx: null, played: false };
      else if ((m = n.match(CHAIN)) && !up(o.parent, (q) => CHAIN.test(q))) this.chainOf(o);
    }
  }
  chainOf(o) {
    const m = o.name.match(CHAIN), L = this.chains[m[1]] || (this.chains[m[1]] = []); let c = L.find((q) => q.id === o.name); if (c) return c;
    const b = new THREE.Box3().setFromObject(o), p = o.userData.flame ? V3().fromArray(o.userData.flame) : b.isEmpty() ? this.pos(o.name) : b.getCenter(V3()); c = { id: o.name, n: +m[2], node: o, p, def: this.kinds.chain, lit: false, state: 0, flick: 0, mats: [], dist: 1e9, seed: Math.random() * 9 }; L.push(c); return c;
  }
  // where a gate stands and how far it goes. slide is in world axes.
  gateBox(g) {
    const b = new THREE.Box3(); if (g.mv.c.tris.length) b.set(g.mv.c.min, g.mv.c.max); else b.setFromObject(g.node); if (b.isEmpty()) b.setFromCenterAndSize(this.pos(g.id), V3(1, 1, 1)); g.box = b; g.p = b.getCenter(V3());
    if (!g.slide) { g.slide = [0, -(b.max.y - b.min.y) - .1, 0]; this.warn(`${g.id} has no "slide" property: sinking it into the floor`); } g.slide = V3().fromArray(g.slide);
    const q = new THREE.Quaternion(), s = V3(1, 1, 1); if (g.node.parent) g.node.parent.matrixWorld.decompose(V3(), q, s); g.local = g.slide.clone().applyQuaternion(q.invert()).divide(s);
  }
  setGate(g, k) { g.k = k; g.node.position.copy(g.base).addScaledVector(g.local, k); g.node.updateMatrixWorld(true); g.mv.off.copy(g.slide).multiplyScalar(k); }
  openGate(g, instant) {
    if (typeof g === 'string') g = this.gates[g]; if (!g || g.open) return; g.open = true; if (instant) { this.setGate(g, 1); g.done = true; return; }
    const z = this, A = this.game.audio; this.run((function* () { A.gate(true); z.game.cam.trauma = Math.max(z.game.cam.trauma, .22); yield* z.tween(g.time, (k) => z.setGate(g, smooth(0, 1, k))); A.gate(false); g.done = true; z.event('gate:' + g.id, g); })());
  }
  keyed(id) { return Object.values(this.gates).filter((g) => g.key === id); }
  // light a chain of lamps one after another. A chain may be cut into groups along the way (chain_<id>_a_001, chain_<id>_b_001 ...): each is a chain of its own, and the plain id means all of them in order
  chainGroups(id) { return Object.keys(this.chains).filter((k) => k.startsWith(id + '_') && /^[a-z]$/.test(k.slice(id.length + 1))).sort(); }
  // call every frame: starts each group that is still dark when somebody at p comes within r metres of one of its lamps. Returns true when all have started.
  ripple(id, p, r = 15, step = .32) { let all = true; for (const k of this.chainGroups(id)) { const L = this.chains[k]; if (L.on) continue; if (L.some((c) => c.p.distanceTo(p) < r)) this.chain(k, step * new Set(L.map((c) => c.n)).size); else all = false; } return all; }
  chain(id, T = 9, instant) {
    if (!this.chains[id]) { const G = this.chainGroups(id).filter((k) => !this.chains[k].on), n = (k) => new Set(this.chains[k].map((c) => c.n)).size, N = G.reduce((a, k) => a + n(k), 0); if (!N) return 0; if (instant) { for (const k of G) this.chain(k, 0, true); return 0; } const z = this; this.run((function* () { for (const k of G) { const t = T * n(k) / N; z.chain(k, t); yield t; } })()); return T; }
    const L = this.chains[id]; if (!L || L.on) return 0; L.on = true; const steps = [...new Set(L.map((c) => c.n))], z = this; if (instant) { for (const c of L) { c.lit = true; c.state = 1; } return 0; }
    this.run((function* () { let i = 0; for (const n of steps) { for (const c of L) if (c.n === n) { c.lit = true; c.flick = 1; } z.game.audio.tick(i++); yield T / steps.length; } })()); return T;
  }
  // ---- the order of things, for hints, debug jumps and tests ------------
  stepDone(id) { const L = this.light[id]; if (L) return L.lit; const g = this.gates[id]; if (g) return g.lift ? g.done : g.open; const b = this.bridges[id]; if (b) return b.crossed; return !!this.flags[id]; }
  stepAt(id) { const L = this.light[id]; if (L) return L.p; const g = this.gates[id]; if (g) return g.p; const b = this.bridges[id]; if (b) return b.p; const t = this.triggers && this.triggers[id]; return t ? t.getCenter(V3()) : null; }
  next() { for (const id of this.def.path || []) if (this.stepAt(id) && !this.stepDone(id)) return id; return null; }
  // something that takes light but is not in the glb, such as the whale itself
  addLight(id, kind, p) { return (this.light[id] = { id, kind, def: this.kinds[kind], node: null, p, lit: false, state: 0, charge: 0, near: 0, mats: [], flick: 0, order: 0, seed: Math.random() * 9 }); }
  // finish one step at once, as a debug jump needs
  complete(id) {
    if (this.stepDone(id)) return; const L = this.light[id], g = this.gates[id], b = this.bridges[id];
    if (L) { this.lit(L, true); L.state = 1; this.conduit(L, true); for (const q of this.keyed(id)) if (!q.lift) this.openGate(q, true); { const W = this.def.wakes || {}; if (!Object.values(W).flat().includes(id)) this.chain(id, 0, true); for (const k of W[id] || []) this.chain(k, 0, true); } this.game.drain(L.def.drain || 0, true); }
    else if (g) { g.open = true; this.setGate(g, 1); g.done = true; } else if (b) b.crossed = true; else this.flags[id] = true;
    if (this.def.completed) this.def.completed(this, id);
  }
  clip(n) { return this.clips.find((c) => c.name === n) || this.clips.find((c) => c.name.toLowerCase().startsWith(n)) || null; }
  // which way an empty faces. Blender's -Y and +Y conventions both occur, so check against the walls.
  heading(n, p) {
    const q = this.named[n]; if (!q) return 0; const F = q.userData.forward; if (F && Math.hypot(F[0], F[2]) > .1) return Math.atan2(F[0], F[2]); const e = q.matrixWorld.elements, c = [[-e[8], -e[10]], [e[8], e[10]], [e[0], e[2]], [-e[0], -e[2]]], free = c.map(([x, z]) => { const l = Math.hypot(x, z); if (l < .1) return 0; const h = this.col.ray(p.x, p.y + .6, p.z, x / l, 0, z / l, 6); return h ? h.d : 6; });
    let i = 0; if (free[0] < 1.3) { i = free.indexOf(Math.max(...free)); this.warn(`${n} faces a wall along its -Z axis (${free[0].toFixed(1)} m); using the open side instead`); } return Math.atan2(c[i][0], c[i][1]);
  }
  // a fixed shot from a camera or an empty
  shot(n, look, fov = 42) {
    const q = this.named[n]; if (!q) return null; let cam = null; q.traverse((o) => { if (o.isCamera && !cam) cam = o; }); const src = cam || q, pos = new THREE.Vector3().setFromMatrixPosition(src.matrixWorld), quat = new THREE.Quaternion(), sc = new THREE.Vector3(); src.matrixWorld.decompose(new THREE.Vector3(), quat, sc);
    const T = q.userData.target || src.userData.target; if (T) look = new THREE.Vector3().fromArray(T);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(quat), want = look ? new THREE.Vector3().subVectors(look, pos).normalize() : null, m = new THREE.Matrix4();
    if (want && f.dot(want) < (T ? .985 : .82)) { this.warn(`${n} does not look at its subject along -Z; aiming it`); quat.setFromRotationMatrix(m.lookAt(pos, look, new THREE.Vector3(0, 1, 0))); }
    return { pos, quat, fov: cam && cam.isPerspectiveCamera ? cam.fov : fov };
  }
  glowMat(L, m) { if (!L.mats.includes(m)) { m.userData.base = m.emissiveIntensity; L.mats.push(m); } }
  eggPatch() {
    const E = this.light.egg, h = new THREE.Box3().setFromObject(E.node), s = h.getSize(new THREE.Vector3()), c = h.getCenter(new THREE.Vector3());
    if (!this.eggU) { this.eggBox = { c, s }; this.eggU = { uEggP: { value: c }, uEggS: { value: Math.max(.05, s.y * .5) }, uCrack: { value: 0 }, uOpen: { value: 0 }, uWarm: { value: 0 }, uNoise: G.uNoise }; }
    return { key: 'egg', ambSelf: .06, uniforms: this.eggU, fragColor: 'diffuseColor.rgb *= .22;', fragPars: `uniform vec3 uEggP; uniform float uEggS, uCrack, uOpen, uWarm; uniform sampler2D uNoise;
        vec2 eggCell(vec3 q){ vec3 i = floor(q), f = fract(q); float a = 9., b = 9.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++) { vec3 g = vec3(x,y,z), h = fract(sin(vec3(dot(i+g, vec3(127.1,311.7,74.7)), dot(i+g, vec3(269.5,183.3,246.1)), dot(i+g, vec3(113.5,271.9,124.6)))) * 43758.5453); float d = length(g + h - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return vec2(a, b); }`,
      fragDiscard: `vec3 eq = (vWP - uEggP) / uEggS; { float az = atan(eq.z, eq.x); float jag = .02 + .16 * abs(fract(az * 1.75) * 2. - 1.) + .07 * abs(fract(az * 4.3 + .3) * 2. - 1.) - .1; if (uOpen > .5 && eq.y > jag) discard; }`,
      fragEmissive: `{ vec2 k = eggCell(eq * 2.3 + 4.); float line = smoothstep(.055, .0, k.y - k.x); float reach = smoothstep(uCrack * 2.6, uCrack * 2.6 - .35, length(eq - vec3(.2, .9, .3))); totalEmissiveRadiance += line * reach * vec3(1., .62, .28) * 9. * step(.001, uCrack) * (1. - .94 * uOpen * (1. - min(uWarm, 1.)));
        float nv = abs(dot(normalize(normal), normalize(vViewPosition))); totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1., .56, .24) * dot(totalEmissiveRadiance, vec3(.33)), min(1., uWarm * 1.4)) * (.45 + .75 * nv); totalEmissiveRadiance += vec3(1., .58, .25) * uWarm * uWarm * (.25 + nv * .9); }` };
  }
  conduitMat(n, o, m, own) {
    const id = n.match(/(\d+)/), own_ = n.match(/^conduit_([a-z]+_\d+)$/i) /* conduit_keylamp_01 hangs from keylamp_01 */, f = own_ ? own_[1] : id ? 'feeder_' + id[1] : null, C = this.conduits[n] || (this.conduits[n] = { id: n, feeder: f, u: { uFront: { value: 0 }, uPulse: { value: 0 }, uLong: { value: Math.max(1, (o.userData.length || 0) / 18) } }, node: o, on: false });
    if (!o.geometry.attributes.aPath) { o.geometry = o.geometry.clone(); const from = f && this.light[f] ? this.light[f].p : this.center; if (!uvPath(o, from)) pathAttr(o, from); }
    return own(m, n, { key: 'conduit', uniforms: C.u, vertPars: 'attribute float aPath; varying float vPa;', vertMain: 'vPa = aPath;', fragPars: 'varying float vPa; uniform float uFront, uPulse, uLong; /* a long one keeps a short bright head */', fragEmissive: `{ float on = smoothstep(uFront, uFront - .03 / uLong, vPa), hd = exp(-pow((vPa - uFront) * 26. * uLong, 2.)) * step(.001, uFront) * step(uFront, 1.04); vec3 gc = ${isGlow(m.name) ? 'totalEmissiveRadiance' : 'vec3(1., .56, .22) * 1.6'}; float fl = .55 + .45 * sin(vPa * 60. * uLong - uTime * 5.) ; totalEmissiveRadiance = gc * on * mix(.55, 1.1, fl * uPulse + (1. - uPulse) * .5) + vec3(1., .7, .4) * hd * 14.; }` });
  }
  lights() {
    this.pool = Array.from({ length: this.game.stage.q.lights || 6 }, () => { const l = new THREE.PointLight(0xffab5c, 0, 8, 1.3); this.scene.add(l); return { l, own: null }; });
    if (!this.def.dome) this.pl = null; else { const p = this.pl = new THREE.PointLight(0xffc890, 0, 40, 1.15); p.position.copy(this.proj); p.castShadow = true; p.shadow.mapSize.setScalar(this.game.stage.q.proj); p.shadow.camera.near = this.def.projectorNear || 1.7; p.shadow.camera.far = 40; p.shadow.bias = -.002; p.shadow.normalBias = .03; p.shadow.radius = 2.5; p.shadow.autoUpdate = false; p.shadow.needsUpdate = true; this.scene.add(p); }
    const s = this.sun = new THREE.DirectionalLight(0x9fc0ee, 0); const d = this.sunDir = this.out.clone().multiplyScalar(.80).setY(.60).normalize(), c = this.center; s.position.copy(c).addScaledVector(d, 45); s.target.position.copy(c); s.castShadow = true; s.shadow.mapSize.setScalar(this.game.stage.q.lamp); if (this.def.sun) this.sunDir.fromArray(this.def.sun.dir).normalize(); const k = this.def.sun ? this.def.sun.size : this.domeR * 1.7, sc = s.shadow.camera; sc.left = -k; sc.right = k; sc.top = k; sc.bottom = -k; sc.near = 2; sc.far = 100; s.shadow.bias = -.0008; s.shadow.normalBias = .04; s.shadow.radius = 3; s.shadow.autoUpdate = false; s.shadow.needsUpdate = true; this.scene.add(s, s.target); this.sunK = 0;
    this.hatchL = new THREE.PointLight(0xffa35a, 0, 5, 2); this.scene.add(this.hatchL);
  }
  // ---- scripting -------------------------------------------------------
  run(gen) { const c = { g: gen, w: 0, f: null }; this.co.push(c); this.stepCo(c); return c; }
  stepCo(c) { const r = c.g.next(); if (r.done) c.done = true; else if (typeof r.value === 'function') { c.f = r.value; c.w = 0; } else { c.f = null; c.w = r.value || 0; } }
  *tween(T, f) { let t = 0; while (t < T) { f(t / T); yield 0; t += this.dt; } f(1); }
  event(name, arg) { const h = this.def.on[name]; if (h) { const r = h(this, arg); if (r && r.next) this.run(r); } }
  // the closed door goes, and its leaves become solid where the opening clip leaves them
  openDoor() {
    this.col.setGroup(2, false); this.camCol.setGroup(2, false); const c = this.clip('dome_open'); if (this.doorSet || !c || !this.leaves.length) return; this.doorSet = true;
    const a = this.mixer.clipAction(c), t = a.time; a.time = c.duration; this.mixer.update(0); this.root.updateMatrixWorld(true); for (const o of this.leaves) this.col.addMesh(o, 3, .004); a.time = t; this.mixer.update(0);
  }
  play(name, o = {}) { const c = this.clip(name); if (!c) { if (!o.quiet) this.warn(`cannot play "${name}"`); return 0; } const a = this.mixer.clipAction(c); a.setLoop(o.loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.reset().play(); const F = o.from && this.clip(o.from); if (F) { this.mixer.clipAction(F).fadeOut(1.2); a.fadeIn(1.2); } if (o.end) { a.time = c.duration; this.mixer.update(0); } return c.duration; }
  isLocked(L) { return !!(L.wait || L.def.ready && !L.def.ready(this) || L.def.needs && Object.values(this.light).some((q) => L.def.needs.test(q.id) && !q.lit)); }
  lit(L, quiet) { if (L.lit) return; L.lit = true; L.charge = 1; const n = Object.values(this.light).filter((q) => q.lit).length; if (!quiet) { L.flick = 1; this.game.audio.lit(n); this.game.drain(L.def.drain || 0); if (!L.def.dud) this.opens(L); this.event('lit', L); this.event('lit:' + L.kind, L); } }
  // what a lamp sets going by itself: its gates, its shadow-play. Where that takes the whale or the view away (def.eatsFirst), she has the light first
  *eaten(id) { const t0 = this.t, pet = this.game.pet; if (!(this.def.eatsFirst || []).includes(id)) return; yield .1; yield () => !pet.hungry || this.t - t0 > 8; }
  opens(L) { const z = this; const P = Object.values(this.plays).find((p) => p.key === L.id), pre = this.def.prelude && this.def.prelude[L.id], Q = this.keyed(L.id).filter((g) => !g.lift); if (Q.length || P || pre) this.run((function* () { yield* z.eaten(L.id); yield z.def.gateDelay ?? .7; if (pre) yield* pre(z); if (P) yield* z.watch(P, L); for (const g of Q) z.openGate(g); })()); }
  // a shadow-play is worth standing still for: hold the shot on the wall until it ends. Any button after the first seconds moves on.
  *watch(P, L) {
    const g = this.game; if (!P.fx || !P.mesh) { this.playReel(P.id); return; } const b = new THREE.Box3().setFromObject(P.mesh), c = b.getCenter(V3()), s = b.getSize(V3()), n = s.x < s.z ? V3(1, 0, 0) : V3(0, 0, 1); { const e = P.mesh.geometry.attributes.normal; if (e) { const q = V3().fromBufferAttribute(e, 0).transformDirection(P.mesh.matrixWorld).setY(0); if (q.length() > .7) n.copy(q.normalize()); } } if (V3().subVectors(g.player.p, c).dot(n) < 0) n.negate();
    const own = this.def.reelShot && this.def.reelShot(this, P, c, n, s), fov = 40, w = Math.hypot(s.x, s.z), D = Math.max(s.y, w / 1.78) * .5 / Math.tan(fov * Math.PI / 360) * 1.22, h = this.col.ray(c.x + n.x * .3, c.y, c.z + n.z * .3, n.x, 0, n.z, D), d = h ? Math.max(D * .5, h.d) : D, eye = c.clone().addScaledVector(n, d); g.control = false; g.pet.wait = true; yield .3; this.playReel(P.id, L); g.cam.cut(own || { pos: eye, quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, c, V3(0, 1, 0))), fov, push: .02 });
    const t0 = this.t, over = settled(P.promise, 26, this); yield () => { const I = g.lastInput; return over() || (this.t - t0 > 3 && I && (I.call || I.hop)); }; if (P.fx.stop) P.fx.stop(); g.cam.cut(null); g.control = true; yield .3;
  }
  playReel(n, L) { const P = this.plays[n]; if (!P || P.played) return; P.played = true; if (P.fx) { try { P.promise = P.fx.play(L ? { from: L.p } : undefined); } catch (e) { console.warn('shadow-play:', e.message); } } this.event('reel:' + n, P); }
  conduit(L, instant) { for (const n in this.conduits) { const C = this.conduits[n]; if (C.feeder === L.id && !C.on) { C.on = true; if (instant) C.u.uFront.value = 1.1; else this.run(this.tween(this.def.conduitTime || 2.6, (k) => { C.u.uFront.value = k * 1.1; })); } } }
  // what a lost player should be shown next
  guide() { const id = this.next(); if (!id) return null; if (/^trigger_exit/.test(id) && this.def.exitGuide) return this.def.exitGuide(this); return this.stepAt(id); }
  target(chest, fwd, yaw) { return pourTarget(this, chest, fwd, yaw); }
  pours(L, chest) { return canPour(this, L, chest); }
  update(dt, pl) {
    this.t += dt; this.dt = dt; this.mixer.update(dt); const t = this.t;
    for (const c of [...this.co]) { if (c.done) continue; if (c.f) { if (c.f()) this.stepCo(c); } else { c.w -= dt; if (c.w <= 0) this.stepCo(c); } } this.co = this.co.filter((c) => !c.done);
    this.moving(dt, pl);
    // lightables: dim -> aware of the lamp -> charging -> lit
    const act = []; for (const k in this.light) { const L = this.light[k]; if (L.off) continue; const D = L.def, dx = L.p.x - pl.chest.x, dy = L.p.y - pl.chest.y, dz = L.p.z - pl.chest.z, d = Math.hypot(dx, dy, dz), locked = this.isLocked(L); L.dist = d;
      const face = clamp((dx * pl.dir.x + dy * pl.dir.y + dz * pl.dir.z) / Math.max(.01, d) * .7 + .5); L.near = damp(L.near, L.lit || locked ? 0 : smooth(5.2, 1.1, d) * face * pl.lamp, 5, dt); if (!L.lit && !(pl.pouring === L) && !D.keep) L.charge = Math.max(0, L.charge - dt * .22); L.flick = Math.max(0, L.flick - dt * .8);
      const idle = L.idle ?? D.idle ?? 0, w = .5 + .5 * Math.sin(t * 2.1 + L.seed), nb = L.near * (D.optional ? .13 + .09 * w : .035 + .03 * w) * (this.def.aware ?? 1) /* a dead required lamp should look dead; def.aware = 0: nothing warms up by itself when the robot comes near */, ch = L.charge * L.charge * .8 * (.85 + .15 * Math.sin(t * 31 + L.seed)); let s = L.lit ? 1 + L.flick * 1.4 * Math.abs(Math.sin(t * 24)) : Math.max(idle * (.7 + .3 * w), 0) + nb + ch; if (L.lit) s *= .97 + .03 * Math.sin(t * 7 + L.seed); if (L.mul !== undefined) s *= L.mul; L.state = L.lit && L.state < .9 ? damp(L.state, s, 9, dt) : damp(L.state, s, 14, dt);
      for (const m of L.mats) m.emissiveIntensity = m.userData.base * L.state * (D.idleGain && !L.lit ? lerp(D.idleGain, D.gain || 1, L.charge) : D.gain || 1); if (L.state > .012) act.push(L); }
    for (const k in this.chains) for (const c of this.chains[k]) { if (!c.lit && c.state < .001) continue; c.flick = Math.max(0, c.flick - dt * .8); c.state = damp(c.state, c.lit ? (1 + c.flick * 1.6) * (c.mul ?? 1) : 0, 7, dt); /* mul: 0..1, dims one lamp of a chain, as L.mul does for a lamp */ c.dist = c.p.distanceTo(pl.p); for (const m of c.mats) m.emissiveIntensity = m.userData.base * c.state; if (c.dist < 26) act.push(c); }
    for (const m of this.hallGlow) m.emissiveIntensity = m.userData.base * (this.hallK || 0);
    if (this.fuse) this.fuse();
    // six real lights follow the nearest lit things
    act.sort((a, b) => (a.dist - (a.lit ? 0 : 1.5)) - (b.dist - (b.lit ? 0 : 1.5))); const want = act.slice(0, this.pool.length); for (const p of this.pool) if (p.own && !want.includes(p.own)) { p.l.intensity = damp(p.l.intensity, 0, 8, dt); if (p.l.intensity < .02) p.own = null; } for (const L of want) if (!this.pool.some((p) => p.own === L)) { const f = this.pool.find((p) => !p.own); if (f) { f.own = L; f.l.position.copy(L.lp && L.lit ? L.lp : L.p); f.l.position.y += L.def.lift || 0; f.l.intensity = 0; } }
    for (const p of this.pool) if (p.own && want.includes(p.own)) { const L = p.own, D = L.def, c = L.lit || !D.idleColor ? D.color : D.idleColor; if (!L.col) L.col = new THREE.Color(c); L.col.lerp(TC.set(c), 1 - Math.exp(-dt * 3)); if (D.idleColor && !L.lit) L.col.lerp(TC.set(D.color), L.charge * .3); p.l.color.copy(L.col); const U = L.lp && L.lit ? L.node.userData : null; if (U) p.l.position.copy(L.lp); /* a lamp may stand apart from where it is fed: glb properties light, light_power, light_range */ p.l.distance = (U && U.light_range) || D.range || 8; p.l.intensity = damp(p.l.intensity, L.state * (D.idlePower && !L.lit ? lerp(D.idlePower, D.power, L.charge) : (U && U.light_power) || D.power || 7), 14, dt); }
    this.glows = act.slice(0, 7).map((L) => ({ p: L.lp && L.lit ? L.lp : L.p, r: L.def.halo || 3, c: L.col || TC.set(L.def.color), k: L.state * (L.def.idleHalo && !L.lit ? L.def.idleHalo : L.def.haloK || .8) }));
    if (this.def.update) this.def.update(this, dt, pl);
    if (this.triggers) for (const n in this.triggers) { const b = this.triggers[n]; if (!this.flags[n] && !/^trigger_lift/.test(n) && !(this.def.hold && this.def.hold(this, n)) && pl.p.x > b.min.x - .1 && pl.p.x < b.max.x + .1 && pl.p.z > b.min.z - .1 && pl.p.z < b.max.z + .1 && pl.p.y + .9 > b.min.y && pl.p.y < b.max.y) { this.flags[n] = true; this.event(n); } }
  }
  // lifts: once the key is lit, standing on the platform starts the ride, and the edge of the platform holds the robot in
  moving(dt, pl) {
    const g = this.game, P = g.player; this.riding = null;
    for (const n in this.gates) {
      const G_ = this.gates[n]; if (!G_.lift || G_.done) continue; const key = this.light[G_.key]; G_.ready = !key || key.lit; if (!G_.ready) continue;
      const T = (this.triggers && this.triggers['trigger_' + n]) || G_.box, on = pl.p.x > T.min.x && pl.p.x < T.max.x && pl.p.z > T.min.z && pl.p.z < T.max.z;
      if (!G_.open) { G_.wait = on && P.mv === G_.mv ? (G_.wait || 0) + dt : 0; if (G_.wait > .45) { G_.open = true; G_.t = 0; g.audio.gate(true); this.event('lift:start', G_); } continue; }
      G_.t += dt; const k = Math.min(1, G_.t / G_.time); this.setGate(G_, smooth(0, 1, k) * .75 + k * .25); this.riding = G_;
      P.p.x = clamp(P.p.x, T.min.x + .28, T.max.x - .28); P.p.z = clamp(P.p.z, T.min.z + .28, T.max.z - .28);
      if (k >= 1) { G_.done = true; this.riding = null; g.audio.gate(false); this.event('lift:end', G_); }
    }
  }
  // unlit required lamps answer the Call with a silent flicker
  flicker(p, r = 30) { let n = 0; for (const k in this.light) { const L = this.light[k]; if (L.lit || L.off || L.def.optional || this.isLocked(L) || L.p.distanceTo(p) > r) continue; n++; const t0 = L.p.distanceTo(p) * .02; this.run((function* () { yield .25 + t0; for (const [a, w] of [[.5, .09], [0, .12], [.8, .16], [.2, .1], [.55, .3], [0, 0]]) { L.idle = a; yield w; } L.idle = undefined; })()); } return n; }
  // give everything back: geometry, materials, textures, lights
  dispose() {
    if (this.rooms) this.rooms.dispose(); this.co = []; for (const f of this.live) { try { if (f.dispose) f.dispose(); } catch { /* already gone */ } } this.live = []; this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.root); const geo = new Set(), mat = new Set(this.raw), tex = new Set();
    for (const r of [this.root, ...this.extras]) { r.traverse((o) => { if (o.userData.shared) return; if (o.geometry) geo.add(o.geometry); for (const m of [].concat(o.material || [])) mat.add(m); if (o.isInstancedMesh) o.dispose(); if (o.isLight && o.dispose) o.dispose(); }); this.scene.remove(r); }
    for (const m of mat) { for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]); m.dispose(); } for (const t of tex) { t.dispose(); if (t.image && t.image.close) t.image.close(); } for (const g of geo) g.dispose();
    for (const l of [...this.pool.map((p) => p.l), this.pl, this.sun, this.hatchL]) if (l) { this.scene.remove(l); if (l.target) this.scene.remove(l.target); l.dispose(); }
  }
}
const TC = new THREE.Color();

// A conduit unwrapped with u running 0..1 along its length already says where each point is.
function uvPath(o, from) {
  const u = o.geometry.attributes.uv, p = o.geometry.attributes.position; if (!u) return false; let lo = 9, hi = -9, a = 0, b = 0; for (let i = 0; i < u.count; i++) { const x = u.getX(i); if (x < lo) { lo = x; a = i; } if (x > hi) { hi = x; b = i; } } if (Math.abs(lo) > .02 || Math.abs(hi - 1) > .02) return false;
  const d = (i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).distanceTo(from), flip = d(a) > d(b), A = new Float32Array(u.count); for (let i = 0; i < A.length; i++) A[i] = flip ? 1 - u.getX(i) : u.getX(i); o.geometry.setAttribute('aPath', new THREE.BufferAttribute(A, 1)); return true;
}
// Otherwise: distance along the conduit from its feeder, 0..1, found by walking the mesh's own edges.
function pathAttr(o, from) {
  const p = o.geometry.attributes.position, ix = o.geometry.index, n = p.count, v = new THREE.Vector3(), W = [], key = new Map(), id = new Int32Array(n);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const k = `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`; let q = key.get(k); if (q === undefined) { q = W.length; key.set(k, q); W.push(v.clone()); } id[i] = q; }
  const adj = W.map(() => []), c = ix ? ix.count : n, at = (i) => id[ix ? ix.getX(i) : i]; for (let i = 0; i < c; i += 3) { const a = at(i), b = at(i + 1), d = at(i + 2); adj[a].push(b, d); adj[b].push(a, d); adj[d].push(a, b); }
  const D = new Float32Array(W.length).fill(1e9); let left = W.length; const done = new Uint8Array(W.length); let src = 0, bd = 1e9; W.forEach((w, i) => { const d = w.distanceToSquared(from); if (d < bd) { bd = d; src = i; } }); D[src] = 0; const heap = [[0, src]];
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const q = i - 1 >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = i * 2 + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[a][0] >= heap[i][0]) break; [heap[a], heap[i]] = [heap[i], heap[a]]; i = a; } } return t; };
  while (left > 0) {
    while (heap.length) { const [d, i] = pop(); if (done[i]) continue; done[i] = 1; left--; for (const j of adj[i]) if (!done[j]) { const e = d + W[i].distanceTo(W[j]); if (e < D[j]) { D[j] = e; push([e, j]); } } }
    if (left <= 0) break; let bi = -1, bj = -1, b = 1e9; const step = Math.max(1, W.length / 400 | 0); // jump to the nearest separate piece
    for (let j = 0; j < W.length; j++) if (!done[j]) { for (let i = 0; i < W.length; i += step) if (done[i]) { const d = W[i].distanceToSquared(W[j]); if (d < b) { b = d; bi = i; bj = j; } } if (W.length > 4000 && b < .01) break; }
    if (bj < 0) break; D[bj] = D[bi] + Math.sqrt(b); push([D[bj], bj]);
  }
  let mx = 0; for (const d of D) if (d < 1e8 && d > mx) mx = d; const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.min(1, D[id[i]] / (mx || 1)); o.geometry.setAttribute('aPath', new THREE.BufferAttribute(a, 1));
}
