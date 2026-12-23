// Set-piece puzzles, built from real parts on a bench between you and the café.
import { THREE, Kit, loadBin, ASSET, material, setGlow, glowMat, clamp, lerp, damp, smooth, tween, wait, outBack, B2T, tex, patchMat } from './core.js';
import { S } from './world.js';
import { A as Snd } from './audio.js';
import { $, } from './core.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let K = null; export async function loadPuzzles(prog) { K = S.pz = new Kit(await loadBin(ASSET + 'puzzles.json', prog)); }
const part = (n, key = '') => { const g = K.node(n, { mats: (m, mode) => ['sight', 'planetb'].includes(m) && m === 'sight' ? sight(key) : m === 'sun' ? material('sun', mode, 'pz') : null }); g.traverse(o => o.layers.enable(1)); return g; };
const sights = {}; const sight = k => sights[k] ||= Object.assign(new THREE.MeshStandardMaterial({ color: 0x1b2a2a, roughness: .15, emissive: new THREE.Color(1, .55, .16), emissiveIntensity: 0 }), { userData: {} });
class Bench {
  constructor(eng) { this.eng = eng; this.root = new THREE.Group(); this.root.position.copy(B2T(0, -1.33, 1.75)); this.z = new THREE.Group(); this.z.rotation.x = -Math.PI / 2; this.root.add(this.z); eng.scene.add(this.root); this.picks = []; this.t = 0; this.root.position.y -= .9; tween(.8, k => this.root.position.y = 1.75 - .9 * (1 - k), outBack); this.rc = new THREE.Raycaster(); this.rc.layers.enableAll(); Snd.play('whoosh'); }
  hit(w, h, d, x, y, z, data) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), Bench.hm ||= new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData = data; this.z.add(m); this.picks.push(m); return m; }
  pick(ndc) { this.rc.setFromCamera(ndc, this.eng.cam); return this.rc.intersectObjects(this.picks, false)[0]; }
  planeAt(ndc) { this.rc.setFromCamera(ndc, this.eng.cam); const p = V(); this.rc.ray.intersectPlane(new THREE.Plane(V(0, 0, 1), -this.root.position.z), p); return this.z.worldToLocal(p); }
  world(x, y, z) { return this.z.localToWorld(V(x, y, z)); }
  update(dt) { this.t += dt; } down() { } move() { } up() { } key() { }
  spark(x, z, n = 14, c) { S.parts.spark(this.world(x, -.04, z), n, c); }
  async finish() { if (this.done) return; this.done = 1; await wait(1.1); await tween(.6, k => this.root.position.y = 1.75 - 1.1 * k * k); this.eng.scene.remove(this.root); this.res(); }
  run() { return new Promise(r => this.res = r); }
}
// ---------------------------------------------------------------- 1: wake the boiler
class Valves extends Bench {
  constructor(e) {
    super(e); this.z.add(part('pz.valves')); this.M = [[2, 0, 1], [1, 2, 0], [0, 1, 2]]; this.goal = [2, 1, 3]; this.v = [0, 0, 0]; this.need = []; this.wh = []; this.n = [0, 0, 0]; this.a = [0, 0, 0]; this.target = this.M.map(r => r.reduce((s, m, j) => s + m * this.goal[j], 0));
    for (let i = 0; i < 3; i++) { const x = (i - 1) * .38; const nd = part('pz.needle'); nd.position.set(x, -.012, .145); this.z.add(nd); this.need.push(nd); const w = part('pz.wheel'); w.position.set(x, -.035, -.17); this.z.add(w); this.wh.push(w); this.hit(.24, .24, .12, x, -.05, -.17, { i }); this.zone(x, .145, this.target[i]); }
    this.lamp = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.SphereGeometry(.013, 16, 10), glowMat('pv' + i, [.25, 1, .6], 5)); m.position.set((i - 1) * .38, -.02, .295); this.z.add(m); setGlow('pv' + i, .02); return m; });
  }
  ang(q) { return -(-1.5 * Math.PI / 2 + q / 10 * 1.5 * Math.PI); }
  zone(x, z, q) { const a0 = Math.PI / 2 + this.ang(q + .55), a1 = Math.PI / 2 + this.ang(q - .55), g = new THREE.RingGeometry(.088, .104, 24, 1, a0, a1 - a0), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(.06, .42, .28) })); m.rotation.x = Math.PI / 2; m.position.set(x, -.002, z); this.z.add(m); }
  down(ndc) { const h = this.pick(ndc); if (!h || this.done) return; const i = h.object.userData.i, lp = this.z.worldToLocal(h.point.clone()); this.turn(i, lp.x > (i - 1) * .38 ? 1 : -1); }
  turn(i, d) { const n = this.v[i] + d; if (n < 0 || n > 4) { Snd.play('no'); tween(.2, k => this.wh[i].userData.w = Math.sin(k * 12) * .06 * (1 - k)); return; } this.v[i] = n; Snd.play('valve', { r: .9 + n * .08 }); this.check(); }
  check() { const g = this.M.map(r => r.reduce((s, m, j) => s + m * this.v[j], 0)); this.g = g; const ok = g.map((x, i) => x === this.target[i]); ok.forEach((k, i) => { setGlow('pv' + i, k ? 1 : .02); if (k && !this.was?.[i]) Snd.play('ding', { r: 1 + i * .12 }); }); this.was = ok; if (ok.every(x => x)) { this.spark(0, .1, 30); Snd.play('burst'); this.finish(); } }
  update(dt) { super.update(dt); for (let i = 0; i < 3; i++) { const q = (this.g || [0, 0, 0])[i]; this.n[i] = damp(this.n[i], q + Math.sin(this.t * 11 + i) * .06, 5, dt); this.need[i].rotation.y = -this.ang(this.n[i]); this.a[i] = damp(this.a[i], this.v[i] * Math.PI / 2, 8, dt); this.wh[i].rotation.y = this.a[i] + (this.wh[i].userData.w || 0); if (this.v[i] && Math.random() < dt * 2) S.parts.steam(this.world((i - 1) * .38 + .05, -.05, -.06), 1, { a: .08, s: .008 }); } }
  solve() { const i = this.v.findIndex((x, j) => x !== this.goal[j]); if (i >= 0) this.turn(i, Math.sign(this.goal[i] - this.v[i])); }
}
// ---------------------------------------------------------------- 2: play back the song on the cups
class Song extends Bench {
  constructor(e) {
    super(e); this.R = [[0, 2, 4], [0, 2, 4, 3, 2], [1, 2, 3, 0]]; this.g = []; this.k = [0, 0, 0, 0, 0]; const cols = [[.75, .12, .05], [.85, .42, .06], [.15, .55, .32], [.10, .35, .75], [.50, .16, .55]]; const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.25, .22, .03), material('wood', 0)); shelf.position.set(0, .02, -.215); this.z.add(shelf); const lip = new THREE.Mesh(new THREE.BoxGeometry(1.26, .012, .036), material('brass', 0)); lip.position.set(0, -.094, -.215); this.z.add(lip);
    for (let i = 0; i < 5; i++) { const x = (i - 2) * .235, c = S.kit.node('cupL'); c.scale.setScalar(2.05); c.position.set(x, 0, -.20); this.z.add(c); const lv = .075 - i * .011; const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...cols[i]).multiplyScalar(.6), roughness: .08, emissive: new THREE.Color(...cols[i]), emissiveIntensity: .12, transparent: true, opacity: .92 }); patchMat(m, 0); const P = [[.001, .0625], [.019, .0645], [.033, .0755], [.0383, .0965], [.0392, .0965 + lv * .5], [.0394, .0965 + lv * .6], [.001, .0965 + lv * .6]].map(p => new THREE.Vector2(...p)); const q = new THREE.Mesh(new THREE.LatheGeometry(P, 36), m); q.rotation.x = Math.PI / 2; c.add(q); this.g.push({ c, m, x }); this.hit(.2, .36, .2, x, 0, -.03, { i }); }
    this.r = -1; this.busy = 1; setTimeout(() => this.next(), 900);
  }
  strike(i, v = 1) { this.k[i] = 1; Snd.play('glass' + i, { v }); this.spark(this.g[i].x, .13, 5, [2, 1.6, 1]); }
  async next() { this.r++; if (this.r >= this.R.length) { this.busy = 1; await wait(.6); for (const n of [...this.R[1], ...this.R[2]]) { this.strike(n); await wait(.27); } for (let i = 0; i < 5; i++) this.k[i] = 1; this.spark(0, .1, 40); this.finish(); return; } this.play(); }
  async play() { this.busy = 1; this.say?.('Listen.'); await wait(.55); for (const n of this.R[this.r]) { this.strike(n); await wait(.52); } this.i = 0; this.busy = 0; this.say?.('Now you.'); }
  down(ndc) { const h = this.pick(ndc); if (h) this.hitGlass(h.object.userData.i); } key(k) { const i = '12345'.indexOf(k); if (i >= 0) this.hitGlass(i); }
  async hitGlass(i) { if (this.busy || this.done) return; this.strike(i); if (this.R[this.r][this.i] === i) { this.i++; if (this.i === this.R[this.r].length) { this.busy = 1; await wait(.5); Snd.play('ding'); await wait(.4); this.next(); } } else { this.busy = 1; await wait(.35); Snd.play('no'); this.say?.('Not quite. Once more.'); await wait(.7); this.play(); } }
  update(dt) { super.update(dt); this.g.forEach((g, i) => { this.k[i] = Math.max(0, this.k[i] - dt * 1.9); g.m.emissiveIntensity = .10 + 1.5 * this.k[i] * this.k[i]; g.c.rotation.z = Math.sin(this.t * 60) * .02 * this.k[i]; g.c.position.x = g.x + Math.sin(this.t * 80) * .0015 * this.k[i]; }); }
  solve() { if (!this.busy) this.hitGlass(this.R[this.r][this.i]); }
}
// ---------------------------------------------------------------- 3: put the plumbing back
class Pipes extends Bench {
  constructor(e) {
    super(e); const W = this.W = 6, H = this.H = 4, s = this.s = .145; this.z.add(part('pp.frame'));
    this.cells = []; this.layRoute();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = this.route[x + ',' + y]; let sh, sol; if (r) [sh, sol] = r; else { sh = 'lit'[(x * 7 + y * 5) % 3 === 2 ? 1 : (x * 7 + y * 5) % 3 === 1 ? 0 : 0]; sol = null; } const key = 'c' + x + y, g = part('pp.' + sh, key); g.position.set((x - (W - 1) / 2) * s, 0, ((H - 1) / 2 - y) * s); this.z.add(g); let rot = r ? (sol + 1 + (x * 3 + y) % 3) % 4 : (x + y) % 4; if (sh === 'i' && r) rot = (sol + 1) % 4; const c = { x, y, sh, sol, rot, g, key, a: rot * Math.PI / 2, on: 0, w: 0 }; this.cells.push(c); this.hit(s, s, .06, g.position.x, -.01, g.position.z, { c }); }
    const port = (x, y, f) => { const p = part('pp.port'); p.position.set(x, 0, y); if (f) p.rotation.z = Math.PI; this.z.add(p); }; const X = W / 2 * s + .055; port(-X, ((H - 1) / 2 - 1) * s); port(X, ((H - 1) / 2 - 0) * s, 1); port(X, ((H - 1) / 2 - 3) * s, 1);
    this.lamps = [0, 3].map((y, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(.015, 16, 10), glowMat('pp' + i, i ? [.3, .7, 1] : [1, .45, .15], 5)); m.position.set(X + .035, -.03, ((H - 1) / 2 - y) * s + .05); this.z.add(m); setGlow('pp' + i, .02); return m; }); this.flood();
  }
  // openings at rotation 0: i = left,right ; l = left,down ; t = left,right,down. dirs 0 left,1 up,2 right,3 down; rotating adds clockwise quarter-turns
  open(sh, r) { return ({ i: [0, 2], l: [0, 3], t: [0, 2, 3] })[sh].map(d => (d + r) % 4); }
  layRoute() { // derive rotations from the path so the art and the logic can't disagree
    const paths = [['-1,1', '0,1', '1,1', '1,2', '2,2', '3,2', '3,1', '3,0', '4,0', '5,0', '6,0'], ['2,2', '2,3', '3,3', '4,3', '5,3', '6,3']]; const need = {}; const D = (a, b) => { const [x, y] = a.split(',').map(Number), [u, v] = b.split(',').map(Number); return u < x ? 0 : v < y ? 1 : u > x ? 2 : 3; }; for (const p of paths) for (let i = 0; i < p.length; i++) { const s = need[p[i]] ||= new Set(); if (i) s.add(D(p[i], p[i - 1])); if (i < p.length - 1) s.add(D(p[i], p[i + 1])); }
    this.route = {}; for (const k in need) { const s = [...need[k]]; if (k.startsWith('-1') || k.startsWith('6')) continue; const sh = s.length === 3 ? 't' : (s[0] + 2) % 4 === s[1] ? 'i' : 'l'; for (let r = 0; r < 4; r++) if (this.open(sh, r).every(d => need[k].has(d))) { this.route[k] = [sh, r]; break; } }
  }
  at(x, y) { return this.cells.find(c => c.x === x && c.y === y); }
  flood() { for (const c of this.cells) c.on = 0; const st = []; const a = this.at(0, 1); if (this.open(a.sh, a.rot).includes(0)) { a.on = 1; st.push(a); } const dx = [-1, 0, 1, 0], dy = [0, -1, 0, 1]; const out = [0, 0]; while (st.length) { const c = st.pop(); for (const d of this.open(c.sh, c.rot)) { const x = c.x + dx[d], y = c.y + dy[d]; if (x === this.W) { if (y === 0) out[0] = 1; if (y === 3) out[1] = 1; } const n = this.at(x, y); if (n && !n.on && this.open(n.sh, n.rot).includes((d + 2) % 4)) { n.on = c.on + 1; st.push(n); } } } out.forEach((o, i) => { if (o && !this.out?.[i]) Snd.play('ding', { r: 1 + i * .2 }); setGlow('pp' + i, o ? 1 : .02); }); this.out = out; if (out[0] && out[1]) { this.spark(.4, .2, 24); Snd.play('pour'); this.finish(); } }
  down(ndc) { const h = this.pick(ndc); if (!h || this.done) return; this.rot(h.object.userData.c); }
  rot(c) { c.rot = (c.rot + 1) % 4; c.want = (c.want ?? c.a) + Math.PI / 2; Snd.play('clank', { v: .7, r: 1.1 + Math.random() * .15 }); this.flood(); }
  update(dt) { super.update(dt); for (const c of this.cells) { c.a = damp(c.a, c.want ?? c.a, 14, dt); c.g.rotation.y = c.a; c.w = damp(c.w, c.on ? 1 : 0, 5, dt); sight(c.key).emissiveIntensity = c.w * (1.6 + .5 * Math.sin(this.t * 6 - c.on * .9)); } }
  solve() { const c = this.cells.find(c => c.sol !== null && this.route[c.x + ',' + c.y] && !this.same(c)); if (c) this.rot(c); } same(c) { const [sh, r] = this.route[c.x + ',' + c.y]; return this.open(sh, r).sort().join() === this.open(c.sh, c.rot).sort().join(); }
}
// ---------------------------------------------------------------- 4: line up the sky
class Orrery extends Bench {
  constructor(e) { super(e); this.z.add(part('po.base')); this.r = []; this.p = [0, 0, 0, 0]; this.want = [0, 0, 0, 0]; this.a = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) { const g = part('po.ring' + i); this.z.add(g); this.r.push(g); } this.hit(.74, .74, .02, 0, -.02, 0, {}); this.moves = [[2, 1], [0, 1], [3, -1], [1, 1], [2, 1], [3, -1]]; for (const [i, d] of [...this.moves].reverse()) this.apply(i, -d); this.a = this.p.map(x => x * Math.PI / 4); this.want = [...this.a]; this.hist = []; }
  apply(i, d) { this.p[i] += d; if (i < 3) this.p[i + 1] -= d; }
  turn(i, d) { if (this.done) return; const b = [...this.p]; this.apply(i, d); this.want = this.want.map((w, j) => w + (this.p[j] - b[j]) * Math.PI / 4); this.hist.push([i, d]); Snd.play('valve', { r: .8 + i * .12 }); Snd.play('tock', { r: .9 + i * .1 }); const ok = this.p.map(x => ((x % 8) + 8) % 8 === 0); if (ok.every(x => x)) { setTimeout(() => { this.spark(0, .3, 40, [1, 1.5, 3]); Snd.play('chime', { v: .7, r: 1.5 }); this.finish(); }, 420); } }
  down(ndc) { const h = this.pick(ndc); if (!h) return; const p = this.z.worldToLocal(h.point.clone()), R = Math.hypot(p.x, p.z), i = [.09, .15, .21, .275].reduce((b, r, j, A) => Math.abs(r - R) < Math.abs(A[b] - R) ? j : b, 0); this.turn(i, p.x > 0 ? 1 : -1); }
  update(dt) { super.update(dt); for (let i = 0; i < 4; i++) { this.a[i] = damp(this.a[i], this.want[i], 8, dt); this.r[i].rotation.y = this.a[i]; } setGlow('sunpz', .8 + .15 * Math.sin(this.t * 3)); }
  solve() { // undo what the player did, then walk the known solution
    if (this.hist.length && !this.sol) { this.sol = [...this.hist.map(([i, d]) => [i, -d]).reverse(), ...this.moves]; this.net(); } this.sol ||= [...this.moves]; const m = this.sol.shift(); if (m) this.turn(...m); }
  net() { const s = [0, 0, 0, 0]; for (const [i, d] of this.sol) s[i] += d; this.sol = []; s.forEach((n, i) => { n = ((n + 4) % 8 + 8) % 8 - 4; for (let k = 0; k < Math.abs(n); k++) this.sol.push([i, Math.sign(n)]); }); }
}
// ---------------------------------------------------------------- 5: gears for the ledger box
class Gears extends Bench {
  constructor(e) {
    super(e); this.z.add(part('pg.frame')); const R = n => n * .005; this.R = R; const at = (p, a, d) => [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d]; const D = [-.50, .06];
    const A = at(D, .55, R(18) + R(24)), B = at(A, -.45, R(24) + R(12)), C = at(B, -.95, R(12) + R(18)), E = at(C, .35, R(18) + R(24)), L = at(E, .05, R(24) + R(18)); // right way: 24,12,18,24
    this.drive = D; this.lock = L; const X = at(D, -.75, R(18) + R(12)), Y = at(X, -.05, R(12) + R(24)); this.pegs = [A, B, C, E, X, Y].map((p, i) => { const g = part('pg.peg'); g.position.set(p[0], 0, p[1]); this.z.add(g); return { x: p[0], z: p[1], gear: null, i }; });
    this.gears = []; const mk = (n, x, z, fixed) => { const g = part(fixed || 'pg.' + n); g.position.set(x, -.016, z); this.z.add(g); return { n, r: R(n), g, x, z, hx: x, hz: z, fixed, peg: null, a: 0, dir: 0 }; }; this.d = mk(18, D[0], D[1], 'pg.drive'); this.l = mk(18, L[0], L[1], 'pg.lock'); this.sol = [24, 12, 18, 24];
    [[24, -.40, -.195], [12, -.215, -.225], [18, -.06, -.21], [24, .16, -.195], [12, .345, -.225]].forEach(([n, x, z]) => { const q = mk(n, x, z); this.gears.push(q); this.hit(q.r * 2, q.r * 2, .03, x, -.02, z, { q }); q.h = this.picks.at(-1); }); 
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(.016, 16, 10), glowMat('pg', [.25, 1, .6], 5)); this.lamp.position.set(L[0], -.02, L[1] + .135); this.z.add(this.lamp); setGlow('pg', .02); this.arrow(L);
  }
  arrow(L) { const c = new THREE.Mesh(new THREE.TorusGeometry(.115, .004, 8, 30, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, .75, .2) })); c.rotation.x = Math.PI / 2; c.rotation.y = 0; c.position.set(L[0], -.012, L[1]); const h = new THREE.Group(); h.position.copy(c.position); c.position.set(0, 0, 0); h.add(c); const k = new THREE.Mesh(new THREE.ConeGeometry(.012, .03, 14), c.material); k.position.set(.115 * Math.cos(1.55), 0, .115 * Math.sin(1.55)); k.rotation.z = Math.PI / 2; h.add(k); h.rotation.y = -.75; this.z.add(h); }
  down(ndc) { const h = this.pick(ndc); if (!h || this.done) return; const q = h.object.userData.q; if (!q) return; this.drag = q; if (q.peg) { q.peg.gear = null; q.peg = null; } Snd.play('lock', { v: .5 }); this.move(ndc); this.link(); }
  move(ndc) { const q = this.drag; if (!q) return; const p = this.planeAt(ndc); q.x = p.x; q.z = p.z; }
  up() {
    const q = this.drag; if (!q) return; this.drag = null; let best = null, bd = .075; for (const p of this.pegs) { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd && !p.gear) { bd = d; best = p; } }
    if (best) { const clash = [this.d, this.l, ...this.gears].find(o => o !== q && (o.fixed || o.peg) && Math.hypot(o.x - best.x, o.z - best.z) < o.r + q.r - .008); if (clash) { best = null; this.say?.('Too big for that peg, with its neighbour there.'); Snd.play('no'); } }
    if (best) { q.peg = best; best.gear = q; q.x = best.x; q.z = best.z; Snd.play('clank'); this.spark(q.x, q.z, 8); } else { q.x = q.hx; q.z = q.hz; } this.link();
  }
  link() { const all = [this.d, this.l, ...this.gears.filter(q => q.peg)]; for (const q of [...all, ...this.gears]) q.dir = 0; this.d.dir = -1; const st = [this.d]; while (st.length) { const a = st.pop(); for (const b of all) if (b !== a && !b.dir && Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r) < .006) { b.dir = -a.dir; const th = Math.atan2(b.z - a.z, b.x - a.x), T = 2 * Math.PI, w = th + Math.PI - (T / b.n) * (.5 - a.n * (th - a.a) / T), p = T / b.n; b.a += ((w - b.a) % p + p) % p; st.push(b); } } if (this.l.dir) { if (this.l.dir > 0) { setGlow('pg', 1); this.spark(this.l.x, this.l.z, 34); Snd.play('chime', { v: .5, r: 2 }); this.finish(); } else { this.say?.('It turns, but backwards. One more wheel in the train would flip it.'); Snd.play('meh'); } } }
  update(dt) { super.update(dt); for (const q of [this.d, this.l, ...this.gears]) { q.a += q.dir * 1.3 * (18 / q.n) * dt; const g = q.g; g.position.x = damp(g.position.x, q.x, 22, dt); g.position.z = damp(g.position.z, q.z, 22, dt); g.position.y = damp(g.position.y, this.drag === q ? -.075 : -.016, 14, dt); g.rotation.y = -q.a; if (q.h) q.h.position.set(q.x, -.02, q.z); } }
  solve() { for (let i = 0; i < 4; i++) { const p = this.pegs[i], n = this.sol[i]; if (p.gear?.n === n) continue; for (const j of [4, 5]) if (this.pegs[j].gear) { const g = this.pegs[j].gear; g.peg = null; this.pegs[j].gear = null; g.x = g.hx; g.z = g.hz; } if (p.gear) { const g = p.gear; g.peg = null; p.gear = null; g.x = g.hx; g.z = g.hz; } const q = this.gears.find(g => g.n === n && !g.peg) || this.gears.find(g => g.n === n); if (q.peg) q.peg.gear = null; q.peg = p; p.gear = q; q.x = p.x; q.z = p.z; Snd.play('clank'); this.link(); return; } }
}
export const PUZZLES = {
  valves: { C: Valves, title: 'Wake the boiler', text: 'All three needles in the green.', hint: 'Tap the right side of a wheel to open it, the left to close it.' },
  song: { C: Song, title: 'Madame Vox’s song', text: 'Play it back.' },
  pipes: { C: Pipes, title: 'What the Captain did', text: 'Water to both taps.', hint: 'Tap a pipe to turn it.' },
  orrery: { C: Orrery, title: 'An hour out of place', text: 'All four planets to the red marker.', hint: 'Each ring drags the next one out the other way.' },
  gears: { C: Gears, title: 'The Comptroller’s ledger box', text: 'Join the crank to the lock.', hint: 'The lock only turns the way its arrow points.' },
};
