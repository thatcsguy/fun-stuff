// The citizens: object heads on tailored bodies, IK arms, mood shown by the head itself.
import { THREE, Kit, tex, material, setGlow, clamp, lerp, damp, smooth, tween, outBack } from './core.js';
import { S, lit } from './world.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HEADS = {
  lamp: { root: 'h.lamp', kids: ['h.lamp.flame'], h: .46 }, gram: { root: 'h.gram', kids: ['h.gram.disc'], h: .42 }, helm: { root: 'h.helm', kids: ['h.helm.fish'], h: .40 }, orr: { root: 'h.orr', kids: ['h.orr.r0', 'h.orr.r1', 'h.orr.r2'], h: .40 }, cage: { root: 'h.cage', kids: ['h.cage.swing'], h: .40 },
  clock: { root: 'h.clock', kids: ['h.clock.hr', 'h.clock.min', 'h.clock.sec'], h: .42 }, pot: { root: 'h.pot', kids: [], h: .40 }, bulb: { root: 'h.bulb', kids: ['h.bulb.fil'], h: .38 }, gauge: { root: 'h.gauge', kids: ['h.gauge.needle'], h: .38 }, cam: { root: 'h.cam', kids: ['h.cam.flash'], h: .34 }, tea: { root: 'h.tea', kids: [], h: .30 },
  hour: { root: 'h.hour', kids: [], h: .36 }, whistle: { root: 'h.whistle', kids: [], h: .42 }, cup: { root: 'h.cup', kids: [], h: .26 },
};
export const CAST = {
  wick: { name: 'Wick Tallow', body: 'gent', head: 'lamp', col: { cloth1: [.10, .085, .05], cloth2: [.42, .17, .05], silk: [.55, .30, .06], glove: [.5, .35, .2] }, voice: 'clarinet', pitch: 0 },
  vox: { name: 'Madame Vox', body: 'gown', head: 'gram', extra: ['shawl'], col: { cloth1: [.17, .012, .028], cloth2: [.20, .02, .035], silk: [.03, .10, .085], glove: [.55, .50, .42] }, voice: 'trumpet', pitch: 0 },
  fathom: { name: 'Captain Fathom', body: 'heavy', head: 'helm', col: { cloth1: [.020, .042, .115], cloth2: [.22, .025, .022], silk: [.4, .3, .1], glove: [.35, .22, .12] }, voice: 'marimba', pitch: 0 },
  orrery: { name: 'Professor Orrery', body: 'gown', head: 'orr', extra: ['shawl'], col: { cloth1: [.022, .024, .085], cloth2: [.10, .10, .34], silk: [.42, .33, .14], glove: [.10, .10, .22] }, voice: 'celesta', pitch: 0 },
  cage: { name: 'Juniper Cage', body: 'gent', head: 'cage', extra: ['cape'], scale: .95, col: { cloth1: [.045, .012, .05], cloth2: [.20, .06, .22], silk: [.03, .22, .17], glove: [.02, .02, .025] }, voice: 'musicbox', pitch: 0 },
  meridian: { name: 'Comptroller Meridian', body: 'gent', head: 'clock', extra: ['cape'], scale: 1.05, col: { cloth1: [.014, .014, .018], cloth2: [.09, .09, .11], silk: [.20, .012, .018], glove: [.70, .68, .62] }, voice: 'bassoon', pitch: 0 },
  ottoline: { name: 'Ottoline Quill', body: 'gown', head: 'pot', extra: ['shawl'], col: { cloth1: [.030, .115, .095], cloth2: [.05, .20, .17], silk: [.50, .38, .20], glove: [.62, .58, .48] }, voice: 'cello', pitch: 0 },
  her: { name: 'Her', body: 'gown', head: 'pot', extra: ['shawl'], col: { cloth1: [.030, .115, .095], cloth2: [.05, .20, .17], silk: [.50, .38, .20], glove: [.62, .58, .48] }, voice: 'cello', pitch: 0 },
  filament: { name: 'Mr Filament', body: 'gent', head: 'bulb', col: { cloth1: [.12, .11, .10], cloth2: [.09, .10, .13], silk: [.06, .20, .32], glove: [.62, .60, .55] }, voice: 'vibes', pitch: 5 },
  pressley: { name: 'Miss Pressley', body: 'gown', head: 'gauge', hat: null, col: { cloth1: [.14, .06, .02], cloth2: [.24, .10, .035], silk: [.30, .17, .05], glove: [.32, .2, .1] }, voice: 'bassoon', pitch: 12 },
  snap: { name: 'Snap Daguerre', body: 'gent', head: 'cam', hat: ['bowler', 0, .02, .262], col: { cloth1: [.16, .13, .075], cloth2: [.26, .20, .09], silk: [.45, .06, .04], glove: [.12, .08, .06] }, voice: 'clarinet', pitch: 7 },
  bergamot: { name: 'Aunt Bergamot', body: 'gown', head: 'tea', extra: ['shawl'], col: { cloth1: [.10, .075, .15], cloth2: [.20, .13, .30], silk: [.60, .52, .42], glove: [.7, .66, .6] }, voice: 'celesta', pitch: -5 },
  you: { name: 'You', body: 'gent', head: 'hour', col: { cloth1: [.055, .05, .045], cloth2: [.05, .22, .17], silk: [.022, .11, .09], glove: [.62, .58, .5] }, voice: 'musicbox', pitch: 0 },
};
const NECK = { gent: 1.525, gown: 1.505, heavy: 1.475 }, ARM = [.285, .255];
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
// ---- hands: fingers are modelled straight and bent here, one curl per finger (0 flat, 1.6 round a cup, 2.6 a fist)
const FN = 40, FL = .125, tabs = [0, 1, 2, 3].map(() => new Float32Array((FN + 1) * 3));
function bendHand(h, c) {
  for (let k = 0; k < 4; k++) { const T = tabs[k], A = c[k]; let y = 0, z = 0; for (let i = 0; i <= FN; i++) { const u = i / FN * FL, a = A * (.38 * ss(0, .016, u) + .37 * ss(.032, .050, u) + .25 * ss(.058, .074, u)); T[i * 3] = y; T[i * 3 + 1] = z; T[i * 3 + 2] = a; y += Math.sin(a) * FL / FN; z += Math.cos(a) * FL / FN; } }
  for (const g of h.geo) { const P = g.P0, N = g.N0, p = g.attributes.position.array, n = g.attributes.normal.array, F = g.F; for (let i = 0, j = 0; i < F.length; i++, j += 3) { if (F[i] < 0) continue; const T = tabs[F[i]], q = Math.min(FN - .001, (-P[j + 2] - .080) / FL * FN), a = q | 0, f = q - a, th = T[a * 3 + 2] * (1 - f) + T[a * 3 + 5] * f, cs = Math.cos(th), sn = Math.sin(th), Y = P[j + 1]; p[j + 1] = T[a * 3] * (1 - f) + T[a * 3 + 3] * f + Y * cs; p[j + 2] = -.080 - (T[a * 3 + 1] * (1 - f) + T[a * 3 + 4] * f) + Y * sn; n[j + 1] = N[j + 1] * cs - N[j + 2] * sn; n[j + 2] = N[j + 1] * sn + N[j + 2] * cs; } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; }
}
const v3 = a => new THREE.Vector3(...a);
const STYLE = { wick: 'flat', vox: 'clasp', fathom: 'wide', orrery: 'clasp', cage: 'fold', meridian: 'clasp', filament: 'fold', pressley: 'clasp', snap: 'one', bergamot: 'clasp', you: 'flat', ottoline: 'clasp' };
const LEAN = { flat: .045, wide: .03, clasp: .02, fold: .085, one: .06 };
// where a cup meets each head: distance in front, height above the neck
for (const [k, m] of Object.entries({ lamp: [.13, .16], gram: [.20, .20], helm: [.215, .19], orr: [.12, .14], cage: [.165, .12], clock: [.16, .16], pot: [.17, .14], bulb: [.12, .16], gauge: [.14, .14], cam: [.16, .14], tea: [.17, .13] })) HEADS[k].m = m;
// ------------------------------------------------------------------ what lives in the Captain's helmet
const fishy = new THREE.MeshBasicMaterial({ color: new THREE.Color(.75, 1.0, 1.05), transparent: true, opacity: .55, depthWrite: false });
class Aquarium {
  constructor(head, shell) {
    const K = S.aqua, T = K.tree(Object.keys(K.bin.nodes), { shadow: false }); this.n = {}; for (const k in T.n) this.n[k.slice(3)] = T.n[k]; const g = this.g = new THREE.Group(); for (const c of [...T.root.children]) g.add(c); head.add(g); shell.traverse(o => { if (o.isMesh && /^(gravel|weed)$/.test(o.name)) o.visible = false; });
    this.wm = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: { value: 0 }, n: { value: tex('noise', false) } }, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; uniform float t; uniform sampler2D n; void main(){ vec3 d=normalize(p); float h=d.z*.5+.5; vec3 c=mix(vec3(.010,.075,.105),vec3(.055,.30,.36),smoothstep(.15,.75,h)); c=mix(c,vec3(.30,.80,.82),smoothstep(.72,1.,h)*.8); vec2 q=vec2(atan(d.y,d.x)*1.6,d.z*.7); float a=abs(texture2D(n,q*.20+vec2(t*.010,t*.016)).r-.5),b=abs(texture2D(n,q*.27-vec2(t*.013,-t*.009)).g-.5); float k=1.-smoothstep(0.,.16,a+b*.8); c+=vec3(.05,.20,.20)*k*k*(.25+h); float r=pow(max(0.,sin(d.x*22.+sin(t*.4)*2.+d.z*5.)),6.)*smoothstep(.35,1.,h); c+=vec3(.05,.16,.16)*r; gl_FragColor=vec4(c,1.); }' });
    const w = new THREE.Mesh(new THREE.SphereGeometry(.1575, 40, 26), this.wm); w.position.set(0, 0, .165); g.add(w); const flat = this.wm.clone(); flat.uniforms = this.wm.uniforms; flat.side = THREE.DoubleSide; for (const sx of [-1, 1]) { const q = new THREE.CircleGeometry(.071, 36); q.rotateY(Math.PI / 2); q.translate(sx * .1335, .02, 0); const m = new THREE.Mesh(q, flat); m.position.set(0, 0, .165); g.add(m); } this.bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), fishy, 26); this.bub.frustumCulled = false; g.add(this.bub); this.b = Array.from({ length: 26 }, () => ({ l: 0 })); this.m = new THREE.Matrix4();
    const tet = this.n.tet; tet.parent.remove(tet); this.tet = Array.from({ length: 7 }, (_, i) => { const c = new THREE.Group(); tet.children.forEach(m => c.add(m.clone())); g.add(c); return { g: c, o: [(i % 3 - 1) * .55 + .1 * i, ((i * 5) % 7) / 7 * .9 - .45, ((i * 3) % 7) / 7 * .030 - .015] }; }); this.a = Math.random() * 6; this.k = 0; this.open = 0; g.traverse(o => { o.layers.enable(1); if (o.isMesh) o.castShadow = o.receiveShadow = false; }); this.rest = {}; for (const k in this.n) this.rest[k] = this.n[k].quaternion.clone();
  }
  pop(x, y, z, r) { const b = this.b[this.k++ % this.b.length]; b.x = x; b.y = y; b.z = z; b.r = r; b.l = 1; b.p = Math.random() * 6; }
  swim(o, p, q, wag, bank = 0) { o.position.set(...p); o.rotation.set(bank, -Math.atan2(q[2] - p[2], Math.hypot(q[0] - p[0], q[1] - p[1])) * .8, Math.atan2(q[1] - p[1], q[0] - p[0]) + wag, 'ZYX'); }
  step(dt, t, hero, talk, imp) {
    const n = this.n, sp = 1 + 1.6 * imp + .9 * talk; this.wm.uniforms.t.value = t; this.a += dt * sp * .62; const a = this.a;
    const H = u => [.058 * Math.cos(u), -.052 + .034 * Math.sin(u * 2) * .7 + .018 * Math.sin(u), .178 + .020 * Math.sin(u * 1.5)]; hero.scale.setScalar(.74); hero.parent !== this.g && this.g.attach(hero); this.swim(hero, H(a), H(a + .06), Math.sin(t * 9 * sp) * .13);
    const Q = u => [.088 * Math.cos(u), .024 + .056 * Math.sin(u), .212 + .024 * Math.sin(u * 1.7)]; this.tet.forEach((f, i) => { const u = -a * 1.35 + f.o[0] * .42, P = Q(u), N = Q(u - .06), y = f.o[1] * .036; P[2] += f.o[2] + .003 * Math.sin(t * 2 + i); N[2] += f.o[2]; const k = 1 + y * 4; P[0] *= k; P[1] = (P[1] - .024) * k + .024; N[0] *= k; N[1] = (N[1] - .024) * k + .024; this.swim(f.g, P, N, Math.sin(t * 16 + i * 2) * .20); });
    const A = u => [.066 * Math.cos(u) + .012, .038 + .030 * Math.sin(u), .150 + .014 * Math.sin(u * 2.3)]; this.swim(n.angel, A(a * .45 + 2), A(a * .45 + 2.05), Math.sin(t * 4.5) * .07); n.angel.scale.setScalar(.92);
    n.horse.position.set(.066 + .004 * Math.sin(t * .5), -.052 + .003 * Math.cos(t * .7), .100 + .007 * Math.sin(t * .9)); n.horse.rotation.set(0, .06 * Math.sin(t * 1.1), Math.PI * .92 + .25 * Math.sin(t * .31));
    const c = -2.35 + .5 * Math.sin(t * .045); n.snail.position.set(.074 * Math.cos(c), -.1345, .165 + .074 * Math.sin(c)); n.snail.rotation.set(0, -c - Math.PI / 2, 0);
    for (let i = 0; i < 8; i++) { const w = n['weed' + i], q = this.rest['weed' + i]; w.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.10 * Math.sin(t * .8 + i * 1.7), .13 * Math.sin(t * .63 + i), .25 * Math.sin(t * .4 + i * 2)))); }
    const ph = t % 7.5; this.open = damp(this.open, ph < 2.2 ? 1 : 0, ph < 2.2 ? 5 : 9, dt); n.lid.rotation.x = -.18 - .85 * this.open; if (this.open > .5 && Math.random() < dt * 9) this.pop(-.004 + .02 * (Math.random() - .5), -.010, .098, .0022 + .0030 * Math.random()); if (Math.random() < dt * 1.3) this.pop(-.052, .034, .165, .0016); if (talk > .3 && Math.random() < dt * 10) { const p = hero.position; this.pop(p.x, p.y - .01, p.z + .008, .0018 + .002 * Math.random()); }
    this.b.forEach((b, i) => { if (b.l) { b.z += dt * (.050 + b.r * 6); b.x += Math.sin(t * 6 + b.p) * dt * .012; if (b.z > .302 - (b.x * b.x + b.y * b.y) * 3) b.l = 0; } this.m.makeScale(b.l ? b.r : 0, b.l ? b.r : 0, b.l ? b.r : 0); this.m.setPosition(b.x || 0, b.y || 0, b.z || 0); this.bub.setMatrixAt(i, this.m); }); this.bub.instanceMatrix.needsUpdate = true;
  }
}
export class Patron {
  constructor(id, opt = {}) {
    const d = this.d = { ...CAST[id], ...opt }; this.id = id; this.key = id + (opt.seated ? 'S' : ''); const K = S.cast; this.mood = 1; this.talk = 0; this.t = Math.random() * 50; this.walk = 0; this.face = 0; this.look = V(0, 0, 0); this.lookW = 0; this.hands = { L: { t: V(), f: V(0, 0, -1), p: V(0, 1, 0), e: V(0, 1, 0), c: .5, th: .3 }, R: { t: V(), f: V(0, 0, -1), p: V(0, 1, 0), e: V(0, 1, 0), c: .5, th: .3 } }; this.ges = { L: 0, R: 0 }; this.tip = 0; this.gl = 1; this.nod = 0; this.shake = 0; this.squash = 0; this.lean = 0;
    const col = d.col, key = this.key; const mats = (n, mode) => {
      if (col[n]) { const m = material(n, mode, key); m.color.setRGB(...col[n]); if (m.sheenColor) m.sheenColor.setRGB(...col[n].map(c => clamp(c * 1.8 + .04))); if (n === 'silk') { m.color.multiplyScalar(1.5); } if (n === 'glove') m.color.multiplyScalar(2.2); return m; }
      if (n === 'hat') return material('hat', mode); if (['flame', 'sun', 'filament', 'flashbulb', 'glowcoffee', 'patcopper', 'patbrass'].includes(n)) return material(n, mode, key); return null;
    };
    const b = d.body, H = HEADS[d.head], bn = [b + '.torso', b + '.armL', b + '.foreL', b + '.armR', b + '.foreR', b + '.handL', b + '.handR', b + '.thumbL', b + '.thumbR']; if (b === 'gown') bn.push(d.seated ? 'gown.seat' : 'gown.skirt'); if (d.extra) bn.push(...d.extra); const T = K.tree(bn, { mats }); this.root = new THREE.Group(); this.root.add(T.root); this.zup = T.root; this.n = T.n; this.torso = T.n[b + '.torso'];
    for (const e of d.extra || []) if (T.n[e].parent !== this.torso) this.torso.add(T.n[e]);
    const h = K.tree([H.root, ...H.kids], { mats }); this.head = new THREE.Group(); this.head.rotation.order = 'ZXY'; this.head.position.set(0, .004, NECK[b]); this.torso.add(this.head); this.hk = {}; this.head.add(h.n[H.root]); this.headMesh = h.n[H.root]; H.kids.forEach((k, i) => this.hk[k.split('.').pop()] = h.n[k]); this.H = H;
    if (d.hat) { const [hn, x, y, z] = d.hat, hh = K.node(hn, { mats }); hh.position.set(x, y, z); this.head.add(hh); }
    this.root.scale.setScalar((d.scale || 1) * .96); this.root.traverse(o => o.layers.enable(1)); if (d.seated) T.root.position.y = -.40;
    this.aL = T.n[b + '.armL']; this.aR = T.n[b + '.armR']; this.fL = T.n[b + '.foreL']; this.fR = T.n[b + '.foreR']; this.sc = (d.scale || 1) * .96;
    for (const s of 'LR') { const h = this.hands[s], sg = s === 'L' ? -1 : 1; h.H = T.n[b + '.hand' + s]; h.T = T.n[b + '.thumb' + s]; h.F = this['f' + s]; h.A = this['a' + s]; h.geo = []; h.k = [9, 9, 9, 9]; h.H.traverse(o => { if (!o.isMesh) return; o.receiveShadow = false; if (o.parent !== h.H) return; const g = o.geometry = o.geometry.clone(), P = g.attributes.position.array; g.P0 = P.slice(); g.N0 = g.attributes.normal.array.slice(); const F = g.F = new Int8Array(P.length / 3).fill(-1); for (let i = 0, j = 0; i < F.length; i++, j += 3) if (P[j + 2] < -.080) { const x = P[j] * -sg / (1 + .1 * clamp((-P[j + 2] - .084) / .08)); F[i] = x > .021 ? 0 : x > 0 ? 1 : x > -.0195 ? 2 : 3; } h.geo.push(g); }); }
    if (d.head === 'helm') { const go = () => this.head && (this.aq = new Aquarium(this.head, this.headMesh)); S.aqua ? go() : (S.aquaReady ||= []).push(go); }
    this.style = STYLE[id] || 'flat'; this.rest(1); if (d.head === 'pot') { this.tm = []; this.root.traverse(o => { const u = o.isMesh && o.material.userData.u?.uTarn; if (u && !this.tm.includes(u)) this.tm.push(u); }); this.tarnish(id === 'ottoline' ? 1.2 : -.25); }
  }
  // ---- poses, in the patron's own z-up space (x right as seen from the front, -y is forward, z up)
  // t wrist, f where the fingers point, p where the palm faces, e which way the elbow goes, c curl, th thumb across the palm
  P(kind, s) {
    const g = s === 'L' ? -1 : 1, X = (s === 'L' ? this.aL : this.aR).position.x, z = (this.barY || 1.178) / this.sc, heavy = this.d.body === 'heavy';
    switch (kind) {
      case 'rest': return { t: [X + g * (heavy ? .065 : .050), -.035, .868], f: [-g * .05, -.16, -1], p: [-g, .30, 0], e: [g * .45, 1, 0], c: .62, th: .35 };
      case 'flat': return { t: [g * .155, -.405, z + .044], f: [-g * .22, -1, -.18], p: [0, -.2, -1], e: [g, .30, -.30], c: .06, th: 0 };
      case 'wide': return { t: [g * .235, -.41, z + .044], f: [-g * .35, -1, -.18], p: [0, -.2, -1], e: [g, .30, -.30], c: .10, th: 0 };
      case 'one': return s === 'L' ? this.P('rest', s) : { t: [.10, -.38, z + .046], f: [-.75, -.66, -.16], p: [0, 0, -1], e: [1, .25, -.35], c: .16, th: 0 };
      case 'fold': return s === 'L' ? { t: [-.045, -.335, z + .046], f: [.97, -.25, -.13], p: [0, 0, -1], e: [-1, .2, -.35], c: .22, th: .1 } : { t: [.06, -.425, z + .048], f: [-.92, -.38, -.13], p: [0, 0, -1], e: [1, .2, -.35], c: .18, th: .1 };
      case 'clasp': return s === 'L' ? { t: [-.088, -.375, z + .042], f: [.72, -.70, -.14], p: [0, 0, -1], e: [-1, .25, -.35], c: .16, th: .1 } : { t: [.092, -.372, z + .074], f: [-.80, -.60, -.20], p: [0, 0, -1], e: [1, .25, -.35], c: .42, th: .2 };
      case 'talk': return { t: [g * .20, -.36, z + .15], f: [-g * .30, -.85, .42], p: [-g, .05, -.35], e: [g * .8, .35, -.7], c: .38, th: .15 };
      case 'give': return { t: [g * .10, -.45, z + .06], f: [-g * .15, -1, -.05], p: [-g * .25, 0, -1], e: [g * .8, .3, -.5], c: .15, th: 0 };
    }
  }
  // the elbow a person would use: forearm in line with the hand if it can be, elbow low, outside, never through the ribs
  elbow(s, q) {
    const h = this.hands[s], g = s === 'L' ? -1 : 1, A = h.A.position, [u, f] = ARM, F = v3(q.f).normalize(), d = v3(q.t).sub(A), L = clamp(d.length(), .10, u + f - .003); d.normalize(); const ca = clamp((u * u + L * L - f * f) / (2 * u * L), -1, 1), sa = Math.sqrt(1 - ca * ca), a = V().crossVectors(d, Math.abs(d.z) < .9 ? V(0, 0, 1) : V(0, 1, 0)).normalize(), b = V().crossVectors(d, a), w = d.clone().multiplyScalar(L), want = V(g * .55, .30, -.78).normalize(); let best = null, bs = -1e9;
    for (let i = 0; i < 48; i++) { const t = i / 48 * Math.PI * 2, ed = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)), e = d.clone().multiplyScalar(ca * u).addScaledVector(ed, sa * u), fa = w.clone().sub(e).normalize(), ex = (A.x + e.x) * g; let c = 1.25 * Math.min(fa.dot(F), .92) + 1.0 * ed.dot(want) - 3 * Math.max(0, e.z - .06) / u; if (ex < .19) c -= (.19 - ex) * 9 * (A.y + e.y > -.24 ? 1 : .3); if (h.nat) c += .35 * ed.dot(h.e); if (c > bs) { bs = c; best = ed; } }
    return best.toArray();
  }
  set(s, q) { const h = this.hands[s]; if (this.nat && !q.keep) { q = { ...q, e: this.elbow(s, q) }; h.nat = 1; } h.lim = this.nat && !q.keep && !q.free ? 1 : 0; h.t.set(...q.t); h.f.set(...q.f).normalize(); h.p.set(...q.p).normalize(); h.e.set(...q.e).normalize(); h.c = q.c; h.th = q.th; }
  pose(s, q, dur = .45, arc = 0) { // blend a hand into a pose
    if (typeof q === 'string') q = { ...this.P(q, s), keep: 1 }; const h = this.hands[s]; if (this.nat && !q.keep) { h.nat = 0; q = { ...q, e: this.elbow(s, q) }; } h.lim = this.nat && !q.keep && !q.free ? 1 : 0; const a = { t: h.t.clone(), f: h.f.clone(), p: h.p.clone(), e: h.e.clone(), c: h.c, th: h.th }, b = { t: v3(q.t), f: v3(q.f).normalize(), p: v3(q.p).normalize(), e: v3(q.e).normalize() }, tok = h.tok = (h.tok || 0) + 1;
    return tween(dur, k => { if (tok !== h.tok) return; h.t.lerpVectors(a.t, b.t, k); h.t.z += Math.sin(Math.PI * k) * arc; for (const n of ['f', 'p', 'e']) h[n].lerpVectors(a[n], b[n], k).normalize(); h.c = lerp(a.c, q.c, k); h.th = lerp(a.th, q.th, k); });
  }
  // a pose given in world space
  world(t, f, p, o = {}) { const z = this.zup; z.updateWorldMatrix(true, false); const q = z.getWorldQuaternion(new THREE.Quaternion()).invert(), d = v => v3(v).applyQuaternion(q).toArray(); return { t: z.worldToLocal(v3(t)).toArray(), f: d(f), p: d(p), e: [0, .3, -1], c: .3, th: .2, ...o }; }
  tarnish(v) { this.green = v; this.tm.forEach(u => u.value = v); } // 1.2 all green, -.25 bright copper
  rest(now) { this.at = 0; for (const s of 'LR') this.set(s, this.P('rest', s)); }
  ledge(on = true) { // settle at the bar, each in their own way
    const k = on ? this.style : 'rest', d = this.d.body === 'heavy' ? .6 : .5; this.at = on ? 1 : 0; this.leanT = on ? LEAN[k] : 0; return Promise.all([this.pose('L', k, d, on ? .05 : 0), this.pose('R', k, d + .14, on ? .06 : 0)]);
  }
  solve(s) {
    const h = this.hands[s], A = h.A, F = h.F, sg = s === 'L' ? -1 : 1, [u, f] = ARM, W = this.walk, g = this.ges[s];
    const t = h.t.clone(), fd = h.f.clone(), pd = h.p.clone(), ed = h.e.clone(); let c = h.c, th = h.th;
    if (g > .002) { const q = this.P('talk', s), T = this.t, b = v3(q.t); b.x += Math.sin(T * 2.3 + sg) * .025; b.z += Math.sin(T * 5.1) * .022 + Math.sin(T * 3.3) * .02; b.y += Math.sin(T * 2.9) * .02; t.lerp(b, g); fd.lerp(v3(q.f).add(V(Math.sin(T * 2.7) * .25, 0, Math.sin(T * 4.3) * .25)).normalize(), g).normalize(); pd.lerp(v3(q.p).normalize(), g).normalize(); ed.lerp(v3(q.e).normalize(), g).normalize(); c = lerp(c, q.c + .2 * Math.sin(T * 3.7), g); th = lerp(th, q.th, g); }
    if (W > .01) { const w = Math.sin(this.t * 8.2) * .15 * W * sg; t.y += w; t.z += Math.abs(w) * .25; fd.y += w * .8; fd.normalize(); }
    const tq = this.torso.quaternion.clone().invert(); t.sub(this.torso.position).applyQuaternion(tq); fd.applyQuaternion(tq); pd.applyQuaternion(tq); ed.applyQuaternion(tq); // hands stay put while the body sways
    const d = t.clone().sub(A.position); const L = clamp(d.length(), .10, u + f - .003); d.normalize(); ed.addScaledVector(d, -ed.dot(d)).normalize(); const ca = clamp((u * u + L * L - f * f) / (2 * u * L), -1, 1), sa = Math.sqrt(1 - ca * ca), e = V().addScaledVector(d, ca * u).addScaledVector(ed, sa * u), w = V().addScaledVector(d, L);
    const orient = (dir, hint) => { const z = dir.clone().negate(), x = V().crossVectors(hint, z); if (x.lengthSq() < 1e-4) x.crossVectors(V(0, 1, .3), z); x.normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)); };
    const fa = w.clone().sub(e).normalize(); h.lk = damp(h.lk || 0, h.lim, 9, .016); if (h.lk > .01) { const m = .90, an = fa.angleTo(fd); if (an > m) { const ax = V().crossVectors(fa, fd).normalize(), q0 = new THREE.Quaternion().setFromAxisAngle(ax, -(an - m) * h.lk); fd.applyQuaternion(q0); pd.applyQuaternion(q0); } } const q1 = orient(e.clone().normalize(), V(0, 1, .25)), q2 = orient(fa, pd.clone().addScaledVector(V(0, 1, .2), .35)), q3 = orient(fd, pd);
    A.quaternion.copy(q1); F.position.set(0, 0, -u); F.quaternion.copy(q1.clone().invert().multiply(q2)); h.H.quaternion.copy(q2.clone().invert().multiply(q3));
    h.T.quaternion.setFromAxisAngle(V(0, 0, 1), -sg * th * 1.25); const drum = this.drum && s === 'R' && !g ? this.drum : 0, k = h.k; let ch = 0; for (let i = 0; i < 4; i++) { const v = c * (1 + i * .10) + .03 * i - drum * .42 * Math.max(0, Math.sin(this.t * 9 - (3 - i) * .85)); if (Math.abs(v - k[i]) > .004) ch = 1; h.v ||= [0, 0, 0, 0]; h.v[i] = v; } if (ch) { for (let i = 0; i < 4; i++) k[i] = h.v[i]; bendHand(h, k); }
  }
  // ---- picking up a cup, drinking it, putting it back. The cup is the thing that's animated; the hand is worked out from it.
  async drink(cup, set) {
    const D = { S: [.036, .030, .056], M: [.050, .044, .086], L: [.043, .100, .155] }[cup.size], [r, gh, H] = D, sc = this.sc, R = r / sc, gH = gh / sc, HH = H / sc; const g = cup.g, root = this.zup; root.updateWorldMatrix(true, false); const b0 = root.worldToLocal(g.position.clone()); const m = this.H.m || [.13, .12], mouth = V(.012, -m[0], NECK[this.d.body] + m[1]);
    const sau = cup.sau, s0 = sau && sau.visible ? { p: sau.position.clone(), q: sau.quaternion.clone(), w: sau.getWorldPosition(V()), wq: sau.getWorldQuaternion(new THREE.Quaternion()) } : null, stay = () => { if (s0) { const P = sau.parent; P.updateWorldMatrix(true, false); sau.position.copy(P.worldToLocal(s0.w.clone())); sau.quaternion.copy(P.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(s0.wq)); } }; const st = { b: b0.clone(), th: 0, al: -.15, c: .5, open: .035 }, X = V(1, 0, 0), Z = V(0, 0, 1); const grip = o => { const q = new THREE.Quaternion().setFromAxisAngle(X, -st.th).multiply(new THREE.Quaternion().setFromAxisAngle(Z, st.al)); const w = V(R + .021 + (o ?? st.open), .074, gH).applyQuaternion(q).add(st.b), f = V(0, -1, 0).applyQuaternion(q), p = V(-1, 0, 0).applyQuaternion(q); return { t: w.toArray(), f: f.toArray(), p: p.toArray(), e: [.45, .05, -1], c: .45, th: .1 }; };
    const close = clamp(.098 / (R + .010), 1.1, 1.75); this.busy = 1; const hd = cup.body, h0 = hd.rotation.z; tween(.35, k => hd.rotation.z = lerp(h0, -2.75, k)); await this.pose('R', grip(), .42, .05); const hand = this.hands.R; const hold = () => { const q = grip(); hand.t.set(...q.t); hand.f.set(...q.f); hand.p.set(...q.p); const w = root.localToWorld(st.b.clone()); g.position.copy(w); g.quaternion.setFromAxisAngle(X, -st.th); stay(); };
    await tween(.16, k => { st.open = .035 * (1 - k); hand.c = lerp(.45, close, k); hand.th = lerp(.1, .75, k); hold(); }); cup.nosh = 1; cup.sh.visible = false;
    const at = th => V(mouth.x, mouth.y - (R * Math.cos(th) + HH * Math.sin(th)), mouth.z - (HH * Math.cos(th) - R * Math.sin(th))); const a = st.b.clone(), up = at(.12);
    await tween(.62, k => { st.b.lerpVectors(a, up, k); st.b.y -= Math.sin(Math.PI * k) * .05; st.th = .12 * k; st.al = lerp(-.15, -.62, k); this.tip = .10 * k; hold(); });
    await tween(.34, k => { st.th = lerp(.12, .50, k); st.b.copy(at(st.th)); this.tip = lerp(.10, .24, k); hold(); }); cup.state = 'drunk';
    await tween(1.15, k => { st.th = lerp(.50, 1.02, k); st.b.copy(at(st.th)); this.tip = .24 + .05 * k + .035 * Math.sin(k * Math.PI * 6); cup.drunk = k; this.gulp = Math.max(0, Math.sin(k * Math.PI * 6)); hold(); }, t => t); this.gulp = 0;
    const b1 = st.b.clone(); await tween(.62, k => { st.b.lerpVectors(b1, a, k); st.b.y -= Math.sin(Math.PI * k) * .06; st.th = 1.02 * (1 - k) * (1 - k); st.al = lerp(-.62, -.15, k); this.tip = .29 * (1 - k); hold(); }); cup.nosh = 0; set && set();
    await tween(.14, k => { st.open = .035 * k; hand.c = lerp(close, .45, k); hand.th = lerp(.75, .1, k); const q = grip(); hand.t.set(...q.t); }); g.quaternion.identity(); if (s0) { sau.position.copy(s0.p); sau.quaternion.copy(s0.q); } this.busy = 0; if (this.at) this.pose('R', this.style, .45, .05);
  }
  headWorld(out = V()) { return this.head.getWorldPosition(out).add(V(0, .2 * (this.d.scale || 1), 0)); }
  async walkTo(x, z, face = null, sp = 1.15) { const a = this.root.position.clone(), b = V(x, 0, z), L = a.distanceTo(b); if (L < .02) { if (face !== null) this.turn(face); return; } const dir = Math.atan2(b.x - a.x, b.z - a.z); await this.turn(dir, .25); this.walking = 1; await tween(L / sp, k => this.root.position.lerpVectors(a, b, k), t => lerp(t, smooth(t), .55)); this.walking = 0; if (face !== null) await this.turn(face, .35); }
  turn(a, dur = .4) { let s = this.root.rotation.y; let d = ((a - s + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return tween(dur, k => this.root.rotation.y = s + d * k); }
  happy() { this.nod = 1; this.jump = 1; } angry() { this.shake = 1; }
  update(dt, time, cam) {
    const t = this.t += dt; this.walk = damp(this.walk, this.walking ? 1 : 0, 7, dt); this.nod = Math.max(0, this.nod - dt * 1.1); this.shake = Math.max(0, this.shake - dt * 1.2); this.jump = Math.max(0, (this.jump || 0) - dt * 1.6);
    if (this.dead) { this.solve('L'); this.solve('R'); return; }
    const w = this.walk, ph = t * 8.2, T = this.torso; T.position.z = Math.abs(Math.sin(ph)) * .022 * w + Math.sin(t * 1.5) * .0025 + Math.sin(Math.PI * clamp(this.jump)) * .035; T.rotation.set(Math.sin(t * .9) * .006 + .03 * w + this.lean, Math.sin(ph) * .035 * w + Math.sin(t * .61) * .010, Math.sin(ph * .5) * .02 * w);
    this.lean = damp(this.lean, this.leanT || 0, 4, dt); const say = this.at && !this.busy ? smooth(clamp(this.talk * 1.6)) : 0, cy = Math.sin(t * .83 + this.sc * 40), two = this.style === 'fold' || this.style === 'clasp'; this.ges.R = damp(this.ges.R, say * clamp((cy + .45) * 2.4), 6, dt); this.ges.L = damp(this.ges.L, two || this.style === 'one' ? 0 : say * clamp((-cy - .1) * 2.4), 6, dt); this.drum = damp(this.drum || 0, this.at && !this.busy && this.style !== 'clasp' && this.mood < .5 ? 1 : 0, 4, dt);
    this.solve('L', dt); this.solve('R', dt);
    const imp = 1 - this.mood; let yaw = Math.sin(t * .43) * .10 + Math.sin(t * 1.1 + 2) * .04, pit = Math.sin(t * .7) * .03, rol = Math.sin(t * .37 + 1) * .05; pit += Math.sin(this.nod * 9) * .22 * this.nod; yaw += Math.sin(this.shake * 16) * .35 * this.shake; rol += imp * Math.sin(t * 6) * .025; if (this.talk > .01) { pit += Math.sin(t * 11) * .05 * this.talk; rol += Math.sin(t * 5.3) * .05 * this.talk; }
    if (this.lookAt) { const p = this.head.getWorldPosition(V()), q = this.lookAt.clone().sub(p); let a = Math.atan2(q.x, q.z) - this.root.rotation.y; a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; this.ly = damp(this.ly || 0, clamp(a, -1.1, 1.1), 5, dt); this.lp = damp(this.lp || 0, clamp(-Math.atan2(q.y - .2, Math.hypot(q.x, q.z)), -.5, .5), 5, dt); } else { this.ly = damp(this.ly || 0, 0, 5, dt); this.lp = damp(this.lp || 0, 0, 5, dt); }
    this.head.rotation.set(pit * 1 + this.lp - this.tip, rol, yaw + this.ly);
    this.head.scale.setScalar(1 + .03 * this.talk * Math.abs(Math.sin(t * 13)) + .06 * Math.sin(Math.PI * clamp(this.jump)) + .035 * (this.gulp || 0));
    const k = this.hk, d = this.d.head, m = this.mood; // head-specific life
    if (d === 'lamp') { const f = (.55 + .45 * m) * (1 + .10 * Math.sin(t * 13) + .08 * Math.sin(t * 21.7) + .5 * this.talk * Math.abs(Math.sin(t * 9))); k.flame.scale.set(.9 + .1 * Math.sin(t * 17), .9 + .1 * Math.cos(t * 15), f); setGlow('flame' + this.key, .5 + f * .6 * this.gl); }
    if (d === 'gram') { k.disc.rotation.z = t * (2 + 6 * this.talk); const s = 1 + .035 * this.talk * Math.sin(t * 24); this.headMesh.scale.set(s, s, 1); }
    if (d === 'helm') this.aq?.step(dt, t, k.fish, this.talk, imp);
    if (d === 'orr') { const sp = .5 + 2.6 * imp + 1.5 * this.talk; ['r0', 'r1', 'r2'].forEach((r, i) => { this['o' + i] = (this['o' + i] || i) + dt * sp * [1.3, .8, .5][i] * (i % 2 ? -1 : 1); k[r].quaternion.copy(k[r].userData.rest.q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), this['o' + i])); }); setGlow('sun' + this.key, (.7 + .3 * m + .4 * this.talk * Math.abs(Math.sin(t * 8))) * this.gl); }
    if (d === 'cage') k.swing.rotation.set(0, Math.sin(t * (1.6 + 2 * imp)) * (.10 + .15 * this.talk), 0), k.swing.rotation.x = Math.sin(t * 2.2) * .06;
    if (d === 'clock') { const tt = this.frozen ? 0 : t; const s = Math.floor(tt * (1 + 2 * imp)), q = tt * (1 + 2 * imp) - s; const a = -(s + outBack(clamp(q * 6))) * Math.PI / 30; k.sec.rotation.set(0, -a, 0); k.min.rotation.set(0, -(this.min ?? 0), 0); k.hr.rotation.set(0, -(this.hr ?? 0), 0); }
    if (d === 'gauge') { this.ga = damp(this.ga ?? -1.6, lerp(2.0, -1.6, m) + .25 * this.talk * Math.sin(t * 14) + .05 * Math.sin(t * 9) * (1 + 3 * imp), 6, dt); k.needle.rotation.set(0, this.ga, 0); }
    if (d === 'bulb') setGlow('filament' + this.key, (.35 + .65 * m + .8 * this.talk * Math.abs(Math.sin(t * 10))) * (imp > .6 ? (.6 + .4 * Math.sign(Math.sin(t * 17))) : 1) * this.gl);
    if (d === 'cam') { this.fz = Math.max(0, (this.fz || 0) - dt * 3); setGlow('flashbulb' + this.key, 1 + this.fz * 40); }
    if ((d === 'tea' || d === 'pot') && this.steam !== false && S.parts && Math.random() < dt * (d === 'tea' ? 3 + 12 * imp : 5)) { const p = this.headMesh.localToWorld(d === 'tea' ? V(-.215, 0, .235) : V(0, -.2, .24)); S.parts.steam(p, 1, { a: .10, s: .012 }); }
    if (d === 'cup' && S.parts && Math.random() < dt * 8) S.parts.steam(this.headMesh.localToWorld(V(0, 0, .22)), 1, { a: .14, s: .03, spread: .1 });
  }
  dispose() { for (const s of 'LR') this.hands[s].geo.forEach(g => g.dispose()); this.root.parent?.remove(this.root); this.hsh?.parent?.remove(this.hsh); }
}
