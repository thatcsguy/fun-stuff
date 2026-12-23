// The working side of the counter: cups, liquids, stations, hands-on actions.
import { THREE, U, Kit, material, patchMat, clamp, lerp, damp, smooth, tween, wait, outBack, outCubic, inCubic, B2T, texMats, setGlow } from './core.js';
import { S, contactShadow } from './world.js';
import { stencilPath, plate, BEANS, SYRUPS, STENCILS } from './art.js';
import { A as Snd } from './audio.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LVL = { S: [.013, .046, .024, .030], M: [.016, .074, .034, .0465], L: [.063, .142, .022, .0398] };
const HT = { S: .058, M: .088, L: .157 };
const BEANCOL = { ember: [.085, .030, .010], orchard: [.13, .035, .016], thicket: [.075, .040, .012], midnight: [.030, .012, .016] };
let cupId = 0;
export class Cup {
  constructor(sc, size) {
    this.id = ++cupId; this.size = size; this.sc = sc; const g = this.g = new THREE.Group(); const z = new THREE.Group(); z.rotation.x = -Math.PI / 2; g.add(z); z.add(this.body = S.kit.node('cup' + size)); if (size !== 'L') { this.sau = S.kit.node('saucer'); this.sau.visible = false; z.add(this.sau); }
    this.body.rotation.z = -.5; this.bean = null; this.dose = 0; this.shot = 0; this.state = 'empty'; this.milk = 0; this.water = 0; this.ice = 0; this.syr = null; this.pumps = 0; this.top = null; this.q = {}; this.level = 0; this.vis = 0; this.col = new THREE.Color(.05, .02, .01); this.foam = 0;
    const cv = this.cv = document.createElement('canvas'); cv.width = cv.height = 256; this.tx = new THREE.CanvasTexture(cv); this.tx.colorSpace = THREE.SRGBColorSpace; this.surf = new THREE.Mesh(Cup.disc ||= new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), patchMat(new THREE.MeshPhysicalMaterial({ map: this.tx, roughness: .22, clearcoat: .5, clearcoatRoughness: .1 }), 0)); this.surf.visible = false; g.add(this.surf);
    if (size === 'L') { const P = [[.004, .0625], [.019, .0645], [.033, .0755], [.0383, .0965], [.0394, .13], [.0398, .1425]].map(p => new THREE.Vector2(...p)); this.uL = { uLevel: { value: 0 }, uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uB: { value: 0 } }; const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .12, side: THREE.DoubleSide }); patchMat(m, 0); const pre = m.onBeforeCompile; m.onBeforeCompile = s => { pre(s); Object.assign(s.uniforms, this.uL); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLevel,uB; uniform vec3 uC0,uC1;').replace('#include <color_fragment>', 'if(vW.y>uLevel) discard; { float k=clamp((uLevel-vW.y)/.075,0.,1.); diffuseColor.rgb=mix(uC1,uC0,smoothstep(0.,1.,k)*uB); }'); }; m.customProgramCacheKey = () => 'liq'; this.liq = new THREE.Mesh(new THREE.LatheGeometry(P, 40), m); this.liq.visible = false; g.add(this.liq); }
    this.cubes = []; g.traverse(o => o.layers.enable(1)); this.sh = contactShadow(sc, { S: .05, M: .065, L: .06 }[size]); sc.add(g); this.paint();
  }
  get done() { return this.state === 'shot'; }
  paint() { // crema / foam / stencil
    const c = this.cv.getContext('2d'), w = 256; const b = this.bean ? BEANCOL[this.bean] : [.05, .02, .01], F = (r, g, bl) => `rgb(${[r, g, bl].map(x => Math.round(Math.pow(clamp(x), 1 / 2.2) * 255)).join(',')})`;
    const milky = this.milk > 0; const base = milky ? [.62, .40, .20] : [b[0] * 1.1 + .02, b[1] * 1.1 + .008, b[2]]; c.fillStyle = F(...base); c.fillRect(0, 0, w, w); let r = c.createRadialGradient(128, 128, 20, 128, 128, 128); const cr = milky ? [.36, .17, .055] : [.42, .20, .055]; r.addColorStop(0, F(...cr).replace('rgb', 'rgba').replace(')', milky ? ',0)' : `,${this.water ? .15 : .55})`)); r.addColorStop(.78, F(...cr).replace('rgb', 'rgba').replace(')', milky ? ',.35)' : `,${this.water ? .3 : .8})`)); r.addColorStop(1, F(cr[0] * .6, cr[1] * .5, cr[2] * .4)); c.fillStyle = r; c.fillRect(0, 0, w, w);
    let s = this.id * 7.3; const rnd = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647; for (let i = 0; i < (milky ? 26 : 60); i++) { c.fillStyle = milky ? 'rgba(255,244,225,.10)' : 'rgba(235,170,90,.10)'; c.beginPath(); const a = rnd() * 6.28, q = 40 + rnd() * 84; c.arc(128 + q * Math.cos(a), 128 + q * Math.sin(a), 2 + rnd() * 9, 0, 7); c.fill(); }
    if (milky && !this.top && !this.plain) { c.fillStyle = 'rgba(255,246,230,.95)'; for (let i = 0; i < 4; i++) { const y = 170 - i * 26, q = 62 - i * 11; c.beginPath(); c.ellipse(128, y, q, 17, 0, Math.PI, 0); c.ellipse(128, y, q * .72, 7, 0, 0, Math.PI, true); c.fill(); } c.beginPath(); c.moveTo(128, 44); c.quadraticCurveTo(140, 120, 128, 196); c.quadraticCurveTo(116, 120, 128, 44); c.fill(); }
    if (this.top) { c.save(); c.translate(128, 128); c.fillStyle = 'rgba(255,247,232,.96)'; c.beginPath(); c.arc(0, 0, 96, 0, 7); c.fill(); c.rotate(this.topA || 0); c.fillStyle = 'rgba(70,28,8,.95)'; c.filter = 'blur(1px)'; stencilPath(c, this.top, 70); c.fill('evenodd'); c.restore(); }
    this.tx.needsUpdate = true;
  }
  target() { return (1 - (this.drunk || 0)) * clamp(this.shot * .52 + (this.milk ? .30 : 0) + (this.water ? .30 : 0) + (this.ice ? .10 : 0) + this.pumps * .02, 0, 1); }
  update(dt, time) {
    this.vis = damp(this.vis, this.target(), 5, dt); const L = LVL[this.size], y = lerp(L[0], L[1], this.vis), r = lerp(L[2], L[3], Math.pow(this.vis, .6)); const on = this.vis > .004; this.surf.visible = on; if (on) { this.surf.position.y = y; this.surf.scale.set(r, 1, r); }
    if (this.liq) { this.liq.visible = on; this.uL.uLevel.value = this.g.position.y + y - .0004; const b = this.bean ? BEANCOL[this.bean] : [.05, .02, .01]; const mk = this.milk ? 1 : 0; this.mk = damp(this.mk || 0, mk, 2.5, dt); const c1 = new THREE.Color(...b).multiplyScalar(this.water ? 2.2 : 1.2); this.uL.uC1.value.copy(c1).lerp(new THREE.Color(.45, .24, .10), this.mk); this.uL.uC0.value.copy(c1).lerp(new THREE.Color(.85, .74, .58), this.mk); if (this.syr) { const s = { vanilla: [.75, .5, .18], hazel: [.35, .14, .04], amber: [.85, .26, .03] }[this.syr]; this.uL.uC0.value.lerp(new THREE.Color(...s), .55); } this.uL.uB.value = 1; }
    this.cubes.forEach((c, i) => { c.visible = !(this.drunk > .85); c.position.y = y - .004 + Math.sin(time * 1.4 + i * 2) * .0012; });
    const p = this.g.position; this.sh.position.set(p.x, Math.max(1.0525, this.floor || 1.0525), p.z); const h = p.y - (this.floor || 1.05); this.sh.visible = this.g.visible && h < .12 && !this.nosh; this.sh.scale.setScalar({ S: .05, M: .065, L: .058 }[this.size] * (1 + h * 5));
    if (this.done && !this.ice && S.parts && Math.random() < dt * 9) S.parts.steam(V(p.x, p.y + HT[this.size] - .005, p.z), 1, { a: .12, s: .010, gs: .035, spread: .03, vy: .10 });
  }
  async moveTo(p, dur = .42, arc = .16) { const a = this.g.position.clone(), b = p.clone(); this.moving = 1; await tween(dur, k => { this.g.position.lerpVectors(a, b, k); this.g.position.y += Math.sin(Math.PI * k) * arc; this.g.rotation.z = Math.sin(Math.PI * k) * .10 * Math.sign(a.x - b.x); }); this.moving = 0; }
  addIce() { this.ice = 1; }
  spec() { return { size: this.size, bean: this.bean, milk: this.milk ? 1 : 0, water: this.water ? 1 : 0, ice: this.ice ? 1 : 0, syr: this.syr ? [this.syr, this.pumps] : null, top: this.top }; }
  dispose() { this.sc.remove(this.g, this.sh); this.tx.dispose(); }
}
// ------------------------------------------------------------------ stream meshes
class Stream { // falling liquid between two points
  constructor(sc, col, r) { this.m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...col), roughness: .1, clearcoat: 1 }); patchMat(this.m, 0); this.o = new THREE.Mesh(Stream.g ||= new THREE.CylinderGeometry(1, .8, 1, 10, 1).translate(0, -.5, 0), this.m); this.o.visible = false; this.o.layers.enable(1); this.r = r; sc.add(this.o); this.k = 0; }
  set(a, len, on, dt, t) { this.k = damp(this.k, on ? 1 : 0, on ? 9 : 14, dt); this.o.visible = this.k > .02; if (!this.o.visible) return; if (a) this.o.position.copy(a); else len = this.o.scale.y; const w = this.r * (.85 + .15 * Math.sin(t * 41)) * Math.min(1, this.k * 1.3); this.o.scale.set(w, Math.max(.001, len * Math.min(1, this.k * 1.5)), w); }
}
// ------------------------------------------------------------------ the bar itself
export const TRAY = [-.3, 0, .3].map(x => B2T(x, -.33, 1.0635));
export class Bar {
  constructor(eng) {
    this.eng = eng; const sc = this.sc = eng.scene, n = S.n; this.cups = []; this.groups = [null, null, null]; this.tray = [null, null, null]; this.active = null; this.time = 0; this.leverK = [0, 0, 0]; this.streams = []; this.busy = {}; this.nG = 2; this.leak = [0, 0, 0]; this.enabled = new Set();
    S.tree.root.updateMatrixWorld(true); this.gp = [0, 1, 2].map(i => { const p = n['porta' + i].getWorldPosition(V()); return p; }); this.cupAt = this.gp.map(p => V(p.x, 1.05 + .152, p.z));
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) this.streams.push(new Stream(sc, [.16, .06, .02], .0024));
    this.pour = new Stream(sc, [.9, .86, .78], .0035); n.bell.position.x += .165; this.home = {}; for (const k of ['milk', 'kettle', 'ice', 'syrup0', 'syrup1', 'syrup2', 'press', 'bell']) { this.home[k] = { p: n[k].position.clone(), q: n[k].quaternion.clone() }; this[k + 'Sh'] = contactShadow(sc, k === 'press' ? .085 : .075); this[k + 'Sh'].visible = k !== 'bell'; }
    this.stations = []; const st = (id, x, y, z, w, h, d, label, key, o = {}) => this.stations.push({ id, p: B2T(x, y, z), w, h, d, label, key, ...o });
    st('cupS', .72, -.36, 1.13, .15, .19, .15, 'Small', '1', { ly: -.085 }); st('cupM', .90, -.36, 1.14, .16, .21, .15, 'Middle', '2', { ly: -.09 }); st('cupL', 1.09, -.36, 1.14, .16, .21, .15, 'Goblet', '3', { ly: -.09 });
    BEANS.forEach((b, i) => st('bean' + i, .976 + i * .216, .12, 1.47, .20, .40, .2, b.name, 'QWER'[i], { hold: 1, ly: -.17, dy: i % 2 ? 23 : 0 }));
    st('milk', -.52, .06, 1.13, .2, .2, .16, 'Milk', 'A', { hold: 1, up: 1 }); st('kettle', -.27, .1, 1.14, .22, .22, .16, 'Water', 'S', { up: 1 }); st('ice', .27, .1, 1.12, .17, .17, .16, 'Ice', 'D', { up: 1 }); SYRUPS.forEach((s, i) => st('syrup' + i, [.45, .59, .73][i], .1, 1.13, .125, .23, .13, s.name, 'ZXC'[i], { up: 1, dy: i === 1 ? -23 : 0 })); st('press', 0, .10, 1.17, .15, .27, .16, 'Press', 'F', { up: 1 });
    for (let i = 0; i < 3; i++) { const p = this.gp[i]; this.stations.push({ id: 'group' + i, p: V(p.x, 1.36, p.z), w: .26, h: .55, d: .25, label: 'Pull', key: 'Space', ly: .42, grp: i }); } st('bell', .165, .44, 1.2, .14, .12, .12, 'Bell', 'B');
    this.st = Object.fromEntries(this.stations.map(s => [s.id, s])); const hm = new THREE.MeshBasicMaterial({ visible: false }); this.hit = new THREE.Group(); for (const s of this.stations) { const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), hm); m.position.copy(s.p); m.userData.st = s; this.hit.add(m); s.mesh = m; } sc.add(this.hit); this.hit.updateMatrixWorld(true);
    BEANS.forEach((b, i) => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: plate(b.id, b.col), transparent: true, roughness: .35 }); patchMat(m, 0); const d = new THREE.Mesh(new THREE.CircleGeometry(.066, 48), m), t = new THREE.Mesh(new THREE.TorusGeometry(.0665, .0052, 10, 56), material('brass', 0)); m.emissive = new THREE.Color(.10, .085, .06); m.emissiveMap = m.map; d.position.z = .003; g.add(d, t); g.position.copy(B2T(.976 + i * .216, .024, 1.452)); g.rotation.x = -.04; sc.add(g); g.traverse(o => o.layers.enable(1)); });
    this.trayHit = TRAY.map((p, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.17, .17, .16), hm); m.position.set(p.x, p.y + .075, p.z); m.userData.tray = i; m.updateMatrixWorld(true); return m; });
  }
  float(p, s, c) { this.onFloat && this.onFloat(p, s, c); }
  setActive(c) { this.active = c; }
  // -- cups
  freeGroup() { for (const i of [2, 1, 0]) if (i >= 3 - this.nG && !this.groups[i] && !this.leak[i]) return i; return -1; }
  async newCup(size) {
    const i = this.freeGroup(), s = this.st['cup' + size]; if (i < 0) { this.float(s.p, this.leak.some(x => x) ? 'Fix the leak first' : 'No free spout', 0); Snd.play('no'); return; } const c = new Cup(this.sc, size); c.g.position.copy(s.p).y += .02; this.groups[i] = c; c.loc = ['g', i]; this.cups.push(c); this.setActive(c); Snd.play('cup', { r: { S: 1.25, M: 1, L: 1.4 }[size] }); await c.moveTo(this.cupAt[i], .45, .22); Snd.play('set'); c.floor = this.cupAt[i].y; if (c.gone) return; return c;
  }
  // -- dosing
  doseTarget() { const a = this.active; if (a && a.loc?.[0] === 'g' && (a.state === 'empty' || a.state === 'dosing')) return a; return this.groups.filter(c => c && (c.state === 'empty' || c.state === 'dosing')).pop(); }
  zoneDose(size) { const w = this.wide ? .035 : 0, z = { S: [.20, .36], M: [.45, .63], L: [.72, .90] }[size]; return [z[0] - w, z[1] + w]; }
  zonePull() { const w = this.wide ? .04 : 0; return [.74 - w, .92 + w * .5]; }
  startDose(i) {
    const c = this.doseTarget(), s = this.st['bean' + i]; if (!c) { this.float(s.p, this.groups.some(x => x) ? 'Already ground' : 'Pick a cup first', 0); Snd.play('no'); return false; } const b = BEANS[i].id; if (c.dose > .02 && c.bean !== b) { this.float(s.p, 'That one has ' + BEANS.find(x => x.id === c.bean).name + ' in it', 0); Snd.play('no'); return false; }
    c.bean = b; c.state = 'dosing'; this.setActive(c); this.dosing = { c, i }; Snd.loop('grind', .5); return true;
  }
  endDose() {
    const d = this.dosing; if (!d) return; this.dosing = null; Snd.stop('grind'); const c = d.c, z = this.zoneDose(c.size); if (c.dose < z[0]) { this.float(this.st['bean' + d.i].p, 'A little more', 0); return; }
    const over = c.dose > z[1]; c.q.dose = over ? .45 : 1; this.float(this.st['bean' + d.i].p, over ? 'Too much' : 'Perfect dose', over ? 0 : 2); Snd.play(over ? 'meh' : 'ding'); c.state = 'ready'; Snd.play('lock'); const n = S.n['porta' + c.loc[1]], r = n.userData.rest; tween(.35, k => { n.position.z = r.p.z - Math.sin(Math.PI * k) * .05; n.rotation.z = Math.sin(Math.PI * k) * -.6; }); this.onEvent?.('dosed', c);
  }
  // -- pulling a shot
  tapGroup(i) {
    if (this.leak[i]) return 'leak'; const c = this.groups[i]; if (!c) return; if (c.state === 'ready') { c.state = 'pulling'; c.pt = 0; this.setActive(c); Snd.play('lever'); Snd.loop('hiss' + i, .25, 'brew'); this.onEvent?.('pull', c); return; }
    if (c.state === 'pulling') { if (c.pt < .3) return; this.stopPull(c); return; } this.setActive(c); if (c.state === 'empty' || c.state === 'dosing') this.float(this.st['group' + i].p, 'Needs beans', 0);
  }
  stopPull(c, auto) {
    const z = this.zonePull(), p = c.pt; let q, t, k; if (p < z[0]) { q = clamp(.25 + .45 * p / z[0]); t = 'Weak'; k = 0; } else if (p <= z[1]) { q = auto ? .85 : 1; t = auto ? 'Governed' : 'Perfect shot'; k = 2; } else { q = clamp(.55 - (p - z[1]) * 1.3, .12, 1); t = 'Bitter'; k = 0; this.onEvent?.('burnt', c); } c.q.shot = q; c.state = 'shot'; const i = c.loc[1]; Snd.stop('hiss' + i); Snd.play(k ? 'ding' : 'meh'); Snd.play('leverup'); this.float(V(this.gp[i].x, 1.42, this.gp[i].z), t, k); if (k) S.parts.spark(V(c.g.position.x, c.g.position.y + .1, c.g.position.z), 14); c.shot = clamp(p, .5, 1.1); c.paint(); this.onEvent?.('shot', c); if (!auto) this.setActive(c); this.toTray(c);
  }
  async toTray(c) { const t = this.tray.indexOf(null); if (t < 0) return; const i = c.loc[1]; await wait(.28); if (c.gone || this.tray[t] || c.loc[0] !== 'g') return; this.groups[i] = null; this.tray[t] = c; c.loc = ['t', t]; if (c.sau) c.sau.visible = true; await c.moveTo(TRAY[t].clone().add(V(0, c.sau ? .006 : 0, 0)), .5, .16); c.floor = TRAY[t].y; Snd.play('set'); if (!this.active || this.active.gone) this.setActive(c); }
  finishTarget(s) { let c = this.active; if (!(c && c.done && c.loc[0] === 't')) c = this.tray.filter(x => x && x.done && !x.moving)[0]; if (!c) { this.float(s.p, this.cups.length ? 'Needs a shot first' : 'Pick a cup first', 0); Snd.play('no'); return null; } this.setActive(c); return c; }
  // tool = a jug that flies to the left of the cup and tips until its spout is over the middle of it
  async tool(name, c, { up = .035, tilt = 1.0, col, t = .55, spout }, mid) {
    const n = S.n[name], h = this.home[name], root = S.tree.root, wp = c.g.position.clone(), tip = root.worldToLocal(V(wp.x, wp.y + HT[c.size] + up, wp.z)); const a = n.position.clone(), qa = n.quaternion.clone(), q0 = new THREE.Quaternion(), qt = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), tilt), at = q => tip.clone().sub(spout.clone().applyQuaternion(q)); this.busy[name] = 1; const b = at(q0); b.x -= .02;
    await tween(.34, k => { n.position.lerpVectors(a, b, k); n.position.z += Math.sin(Math.PI * k) * .09; n.quaternion.slerpQuaternions(qa, q0, k); }); const lean = k => { n.quaternion.slerpQuaternions(q0, qt, k); n.position.copy(at(n.quaternion)); n.position.x -= .02 * (1 - k); }; await tween(.24, lean); this.pouring = { n, c, spout }; this.pour.m.color.setRGB(...col); mid && mid(); await wait(t); this.pouring = null; await tween(.2, k => lean(1 - k));
    await tween(.34, k => { n.position.lerpVectors(b, h.p, k); n.position.z += Math.sin(Math.PI * k) * .09; n.quaternion.slerpQuaternions(q0, h.q, k); }); n.position.copy(h.p); n.quaternion.copy(h.q); this.busy[name] = 0; Snd.play('set', { v: .5 });
  }
  addWater() { const s = this.st.kettle; if (this.busy.kettle) return; const c = this.finishTarget(s); if (!c) return; if (c.water) { this.float(s.p, 'It has water', 0); return; } c.water = 1e-3; Snd.play('pour'); this.tool('kettle', c, { tilt: .80, col: [.75, .85, .92], spout: V(.145, 0, .14), t: .7 }, () => { c.water = 1; c.paint(); }); this.onEvent?.('add', c); }
  addIceTo() { const s = this.st.ice; if (this.busy.icea) return; const c = this.finishTarget(s); if (!c) return; if (c.ice) { this.float(s.p, 'It has ice', 0); return; } this.busy.icea = 1; c.ice = 1; const N = 3; for (let i = 0; i < N; i++) { const z = new THREE.Group(); z.rotation.x = -Math.PI / 2; const m = S.kit.node('iceone'); z.add(m); const h = new THREE.Group(); h.add(z); h.traverse(o => o.layers.enable(1)); const a = s.p.clone().add(V(0, .03, 0)), r = { S: .010, M: .018, L: .015 }[c.size], an = i * 2.1 + 1, sc = c.size === 'S' ? .62 : .9; h.scale.setScalar(sc); this.sc.add(h); tween(.42, k => { const b = c.g.position; h.position.set(lerp(a.x, b.x + r * Math.cos(an), k), lerp(a.y, b.y + HT[c.size] * .8, k) + Math.sin(Math.PI * k) * .16, lerp(a.z, b.z + r * Math.sin(an), k)); h.rotation.set(k * 6, k * 4 + i, .2); }, t => t, i * .09).then(() => { Snd.play('ice', { r: 1 + i * .12 }); this.sc.remove(h); c.g.add(h); h.position.set(r * Math.cos(an), .05, r * Math.sin(an)); h.rotation.set(.3 * i, i, .25); c.cubes.push(h); if (i === N - 1) this.busy.icea = 0; }); } this.onEvent?.('add', c); }
  addSyrup(i) {
    const s = this.st['syrup' + i], id = SYRUPS[i].id; if (this.busy['syrup' + i]) return; const c = this.finishTarget(s); if (!c) return; if (c.syr && c.syr !== id) { this.float(s.p, 'It has ' + SYRUPS.find(x => x.id === c.syr).name + ' already', 0); Snd.play('no'); return; } if (c.pumps >= 4) { this.float(s.p, 'That’s plenty', 0); return; }
    c.syr = id; c.pumps++; this.busy['syrup' + i] = 1; const p = S.n['pump' + i], z = p.userData.rest.p.z; Snd.play('pump', { r: 1 + c.pumps * .10 }); tween(.22, k => p.position.z = z - Math.sin(Math.PI * k) * .024).then(() => this.busy['syrup' + i] = 0); const a = s.p.clone().add(V(0, .07, .045)), col = { vanilla: [2.2, 1.5, .5], hazel: [.9, .38, .12], amber: [2.6, .8, .1] }[id]; for (let j = 0; j < 9; j++) { const b = c.g.position, T = .34, d = V((b.x - a.x) / T, 0, (b.z - a.z) / T), vy = (b.y + HT[c.size] - a.y + .5 * 5 * T * T) / T; S.parts.add({ x: a.x, y: a.y, z: a.z, vx: d.x, vy, vz: d.z, g: -5, drag: 0, s: .006, gs: 0, life: T, k: 3, c: col, a: .95, fi: 0, t: -j * .02, vr: 0 }); } this.float(V(c.g.position.x, c.g.position.y + HT[c.size] + .03, c.g.position.z), SYRUPS[i].name + ' ×' + c.pumps, 1); this.onEvent?.('add', c);
  }
  // -- milk: tapping lifts the needle; the jug only froths while the needle is in the green
  startMilk() {
    const s = this.st.milk; if (this.froth || this.busy.milk) return false; const c = this.finishTarget(s); if (!c) return false; if (c.milk) { this.float(s.p, 'It has milk', 0); return false; } this.froth = { c, t: 0, need: 1.7, n: .10, v: 0, z: .5, p: 0, out: 0, was: true, ph: Math.random() * 6, d: .33 + (this.wide ? .08 : 0) }; this.busy.milk = 1; const n = S.n.milk, a = this.home.milk.p, w = this.wand ||= S.tree.root.worldToLocal(V(-.80, 1.17, .30)); tween(.25, k => { n.position.lerpVectors(a, w, k); n.position.z += Math.sin(Math.PI * k) * .05; }); Snd.loop('steam', .45); return true;
  }
  async endMilk() {
    const f = this.froth, c = f.c, w = this.wide ? 1.6 : 1; this.froth = null; Snd.stop('steam'); this.frothed = (this.frothed || 0) + 1; const q = f.p < 1 ? 0 : clamp(1.06 - f.out / (4.6 * w)); c.q.milk = lerp(.25, 1, q); this.float(this.st.milk.p, f.p < 1 ? 'Scalded' : q > .8 ? 'Silky' : q > .45 ? 'Good foam' : 'Bubbly', q > .8 ? 2 : q > .45 ? 1 : 0); Snd.play(q > .45 ? 'ding' : 'meh');
    await this.tool('milk', c, { tilt: .95, up: .02, col: [.95, .90, .82], spout: V(.066, 0, .146), t: .55 }, () => { c.milk = 1; c.paint(); Snd.play('pour'); }); this.onEvent?.('add', c);
  }
  // -- stencil press
  startPress(kind) { const s = this.st.press; if (this.stamp || this.busy.press) return; const c = this.finishTarget(s); if (!c) return; if (c.top) { this.float(s.p, 'It’s been stamped', 0); return; } this.stamp = { c, kind, a: Math.random() * 6.28, sp: 3.1, t: 0 }; Snd.loop('ratchet', .3); }
  stopPress() {
    const s = this.stamp; if (!s || s.t < .25) return; this.stamp = null; Snd.stop('ratchet'); let e = Math.abs(((s.a + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI); const w = this.wide ? 1.35 : 1, q = e < .24 * w ? 1 : e < .62 * w ? .7 : .35; const c = s.c; c.q.top = q; this.busy.press = 1; const n = S.n.press, h = this.home.press, tgt = S.tree.root.worldToLocal(c.g.position.clone().add(V(0, HT[c.size] - .10, 0))), a = h.p.clone(); (async () => { await tween(.3, k => { n.position.lerpVectors(a, tgt, k); n.position.z += Math.sin(Math.PI * k) * .12 + .06; }); await tween(.12, k => n.position.z = tgt.z + .06 * (1 - k)); Snd.play('stamp'); c.top = s.kind; c.topA = ((s.a + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; c.paint(); S.parts.spark(c.g.position.clone().add(V(0, HT[c.size], 0)), 10, [2, 1.6, 1]); this.float(c.g.position.clone().add(V(0, .16, 0)), q === 1 ? 'Straight as a die' : q > .5 ? 'Near enough' : 'Crooked', q === 1 ? 2 : q > .5 ? 1 : 0); Snd.play(q > .5 ? 'ding' : 'meh'); await tween(.3, k => { n.position.lerpVectors(tgt, a, k); n.position.z += Math.sin(Math.PI * k) * .12; }); this.busy.press = 0; this.onEvent?.('add', c); })();
  }
  // -- leaving the counter
  remove(c) { c.gone = 1; const [k, i] = c.loc; if (k === 'g') { this.groups[i] = null; if (c.state === 'pulling') Snd.stop('hiss' + i); } if (k === 't') this.tray[i] = null; this.cups = this.cups.filter(x => x !== c); if (this.active === c) this.active = this.tray.find(x => x) || this.groups.find(x => x) || null; }
  async dump(c = this.active) { if (!c || c.moving || this.froth || this.stamp) return; if (this.dosing?.c === c) return; this.remove(c); Snd.play('dump'); await c.moveTo(c.g.position.clone().add(V(0, -.35, .75)), .45, .2); c.dispose(); }
  clear() { Snd.stopLoops(); this.dosing = this.froth = this.stamp = null; for (const c of [...this.cups]) { this.remove(c); c.dispose(); } for (const k in this.home) { S.n[k].position.copy(this.home[k].p); S.n[k].quaternion.copy(this.home[k].q); } this.busy = {}; this.pouring = null; this.leak = [0, 0, 0]; }
  // ---------------------------------------------------------------- per frame
  update(dt, input) {
    const t = this.time += dt; const n = S.n;
    if (this.dosing) { const d = this.dosing; d.c.dose = Math.min(1.02, d.c.dose + dt * (this.mill ? .60 : .42)); if (Math.random() < dt * 60) { const p = this.st['bean' + d.i].p; S.parts.add({ x: p.x + (1.30 - p.x) * Math.random() * .8, y: 1.24, z: -.09, vy: -.3, g: -2, s: .005, gs: 0, life: .25, k: 3, c: [.12, .05, .02], a: 1, fi: 0 }); } if (d.c.dose >= 1) this.endDose(); n['jarlid' + d.i].position.z = n['jarlid' + d.i].userData.rest.p.z + .004 * Math.abs(Math.sin(t * 40)); }
    const gsp = this.dosing ? 16 : .6; n.spin_grind.rotation.x += dt * gsp; n.crank.rotation.x += dt * (this.dosing ? 12 : 0);
    let any = 0; for (let i = 0; i < 3; i++) {
      const c = this.groups[i], pull = c && c.state === 'pulling'; if (pull) { any = 1; c.pt += dt / ({ S: 4.4, M: 5.6, L: 7.0 }[c.size] * (this.slow || 1)); c.shot = clamp(c.pt, 0, 1.1); { const z = this.zonePull(); if (c.pt > z[0] && !c.cue) { c.cue = 1; Snd.play('tick', { v: 1.6, r: 1.5 }); Snd.play('tick', { v: 1.6, r: 2, d: .09 }); } if (c.pt > z[1] && c.cue === 1) { c.cue = 2; Snd.play('no', { r: 1.3, v: .7 }); } } if (this.gov && c.pt >= this.zonePull()[1] - .02) this.stopPull(c, true); else if (c.pt > 1.3) this.stopPull(c); }
      this.leverK[i] = damp(this.leverK[i], pull ? 1 : 0, 6, dt); const l = n['lever' + i]; l.quaternion.copy(l.userData.rest.q).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), this.leverK[i] * 1.25)); const P = this.gp[i], lv = c ? c.g.position.y + lerp(LVL[c.size][0], LVL[c.size][1], c.vis) : 1.2; for (const s of [0, 1]) { const st = this.streams[i * 2 + s]; const a = V(P.x + (s ? 1 : -1) * .012 * Math.cos(.4), P.y - .066, P.z - (s ? 1 : -1) * .012 * Math.sin(.4)); if (c && c.bean) st.m.color.setRGB(...BEANCOL[c.bean].map((v, j) => v * 1.4 + [.05, .015, 0][j])); st.set(a, a.y - lv, pull && c.pt > .06, dt, t + i); }
      if (pull && Math.random() < dt * 14) S.parts.steam(V(P.x, P.y - .02, P.z + .03), 1, { a: .15 });
      if (this.leak[i]) { const d = V(.5, .35, .75).normalize(); S.parts.jet(V(P.x + .03, P.y + .06, P.z + .05), d, Math.random() < dt * 90 ? 2 : 1, { a: .30 }); }
    }
    if (this.froth) {
      const f = this.froth; f.t += dt; const h = !!input.hold; if (h && !f.was) { f.v = Math.max(f.v, 0) + .30; Snd.play('tick', { v: .8, r: 1.3 + f.n }); } f.was = h; f.v += (h ? 1.9 : -1.75) * dt; f.v *= Math.exp(-2.6 * dt); f.n += f.v * dt; if (f.n < 0) { f.n = 0; f.v = Math.max(0, f.v); } if (f.n > 1) { f.n = 1; f.v = Math.min(0, f.v); }
      f.z = .56 + .16 * Math.sin(f.t * 1.05 + f.ph); const e = f.n - f.z, ok = Math.abs(e) < f.d / 2; if (ok && !f.ok && f.t > .3) Snd.play('tick', { v: 1.2, r: 2 }); f.ok = ok; f.st = ok ? 0 : e < 0 ? -1 : 1; if (ok) f.p = Math.min(1, f.p + dt / f.need); else if (f.t > 1) f.out += dt * (f.st > 0 ? 1.4 : 1); Snd.gain('steam', ok ? .55 : f.st > 0 ? .38 : .16);
      const m = n.milk.getWorldPosition(V()); if (Math.random() < dt * (ok ? 46 : f.st > 0 ? 70 : 12)) S.parts.steam(V(m.x, m.y + .14, m.z), 1, { a: ok ? .16 : .26, s: f.st > 0 ? .035 : .02 }); n.milk.rotation.z = Math.sin(t * 30) * (ok ? .02 : .04); if (f.p >= 1 || f.t > 14) this.endMilk();
    }
    { const m = this.jugMilk ||= n.milk.children.find(o => o.isMesh && o.name === 'milk'); if (m) m.position.z = damp(m.position.z, this.froth ? this.froth.p * .032 : 0, 6, dt); }
    if (this.stamp) { this.stamp.t += dt; this.stamp.a += dt * this.stamp.sp; }
    if (this.pouring) { const { n: q, c, spout } = this.pouring, a = q.localToWorld(spout.clone()), lv = c.g.position.y + lerp(LVL[c.size][0], LVL[c.size][1], c.vis); this.pour.set(a, Math.max(.01, a.y - lv), true, dt, t); } else this.pour.set(null, 0, false, dt, t);
    for (const k of ['milk', 'kettle', 'ice', 'syrup0', 'syrup1', 'syrup2', 'press']) { const s = this[k + 'Sh'], p = n[k].getWorldPosition(V()); s.position.set(p.x, 1.0525, p.z); s.visible = n[k].visible && p.y < 1.12; s.scale.setScalar(k.startsWith('syr') ? .055 : k === 'press' ? .08 : .075); }
    for (const c of this.cups) c.update(dt, t); if (this.extraCups) for (const c of this.extraCups) c.update(dt, t);
    return any;
  }
}
// ------------------------------------------------------------------ orders
export function sameOrder(o, c) {
  const bad = []; if (o.size !== c.size) bad.push(['size', { S: 'a small one', M: 'the middle size', L: 'a goblet' }[o.size]]); if (o.bean !== c.bean) bad.push(['bean', BEANS.find(b => b.id === o.bean).name]); if (!!o.milk !== !!c.milk) bad.push(['milk', o.milk ? 'milk' : 'no milk']); if (!!o.water !== !!c.water) bad.push(['water', o.water ? 'hot water' : 'no water']); if (!!o.ice !== !!c.ice) bad.push(['ice', o.ice ? 'ice' : 'no ice']);
  const a = o.syr ? o.syr[0] + o.syr[1] : '', b = c.syr ? c.syr[0] + c.syr[1] : ''; if (a !== b) bad.push(['syr', o.syr ? `${o.syr[1]} ${SYRUPS.find(s => s.id === o.syr[0]).name}` : 'no syrup']); if ((o.top || null) !== (c.top || null)) bad.push(['top', o.top ? 'a ' + o.top + ' on top' : 'a plain top']); return bad;
}
export const quality = c => { const q = Object.values(c.q); return q.reduce((a, b) => a + b, 0) / Math.max(1, q.length); };
