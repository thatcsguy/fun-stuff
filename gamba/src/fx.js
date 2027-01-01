// Shared drawing helpers: sprite sheet, particles, coin showers, easing.
import * as THREE from 'three';
export const ease = { out: t => 1 - (1 - t) ** 3, inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, in: t => t ** 3 };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wait = ms => new Promise(r => setTimeout(r, ms));
// tweens run on the game clock
const T = new Set();
export function tween(sec, f, e = ease.inOut, rate = null) { return new Promise(done => T.add({ t: 0, sec, f, e, done, rate })); }       // rate: how many times faster than normal, asked every frame
export function tickTweens(dt) { for (const w of [...T]) { w.t += dt * (w.rate?.() ?? 1); const k = clamp(w.t / w.sec); w.f(w.e(k), k); if (k >= 1) { T.delete(w); w.done(); } } }

export const KINDS = ['petals', 'embers', 'snow', 'bubbles', 'coins', 'feathers', 'stars', 'leaves', 'lightning', 'butterflies', 'notes', 'cards', 'rain', 'smoke', 'hearts', 'ink'];
let sheet;
// a 4x4 sheet of white sprites, tinted when drawn
export function spriteSheet() {
  if (sheet) return sheet;
  const C = 128, cv = document.createElement('canvas'); cv.width = cv.height = C * 4;
  const g = cv.getContext('2d');
  const cell = (n, f) => { g.save(); g.translate(n % 4 * C + C / 2, Math.floor(n / 4) * C + C / 2); g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = g.lineCap = 'round'; f(); g.restore(); };
  const glow = (r, a = 1) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(.3, `rgba(255,255,255,${a * .5})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.fillStyle = '#fff'; };
  const shade = (a, b) => { const q = g.createLinearGradient(-40, -40, 40, 40); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; };
  const heart = s => { g.beginPath(); g.moveTo(0, s * .9); g.bezierCurveTo(-s * 1.5, -s * .1, -s * .8, -s * 1.1, 0, -s * .4); g.bezierCurveTo(s * .8, -s * 1.1, s * 1.5, -s * .1, 0, s * .9); g.fill(); };
  cell(0, () => { shade('#fff', '#bbb'); g.beginPath(); g.moveTo(0, 48); g.bezierCurveTo(-52, 10, -34, -46, -6, -44); g.lineTo(0, -32); g.lineTo(8, -46); g.bezierCurveTo(38, -40, 48, 12, 0, 48); g.fill(); });
  cell(1, () => { glow(60); g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); });
  cell(2, () => { glow(50, .5); g.lineWidth = 5; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -46); g.moveTo(-12, -38); g.lineTo(0, -26); g.lineTo(12, -38); g.stroke(); } });
  cell(3, () => { g.lineWidth = 4; g.globalAlpha = .8; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.stroke(); g.globalAlpha = .12; g.fill(); g.globalAlpha = 1; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 36, 3.5, 4.5); g.stroke(); });
  cell(4, () => { shade('#fff', '#999'); g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill(); g.fillStyle = '#8a8a8a'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); shade('#fff', '#ccc'); g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill(); g.fillStyle = '#888'; heart(20); });
  cell(5, () => { g.rotate(.5); shade('#fff', '#ccc'); g.beginPath(); g.moveTo(0, 58); g.quadraticCurveTo(-34, 10, -6, -56); g.quadraticCurveTo(36, -10, 0, 58); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 2.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, 30 - i * 14); g.lineTo(i % 2 ? 26 : -26, 14 - i * 14); g.stroke(); } });
  cell(6, () => { glow(60, .8); g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 9 : 54; g.lineTo(Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r); } g.fill(); });
  cell(7, () => { g.rotate(.7); shade('#fff', '#aaa'); g.beginPath(); g.moveTo(0, 54); g.quadraticCurveTo(-44, 0, 0, -54); g.quadraticCurveTo(44, 0, 0, 54); g.fill(); g.strokeStyle = '#999'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 54); g.lineTo(0, -40); g.stroke(); });
  cell(8, () => { glow(60, .5); g.beginPath(); g.moveTo(12, -58); g.lineTo(-26, 8); g.lineTo(-2, 8); g.lineTo(-14, 58); g.lineTo(28, -12); g.lineTo(4, -12); g.closePath(); g.fill(); });
  cell(9, () => { for (const s of [-1, 1]) { g.save(); g.scale(s, 1); shade('#fff', '#bbb'); g.beginPath(); g.moveTo(3, 0); g.bezierCurveTo(16, -54, 62, -50, 52, -14); g.bezierCurveTo(48, 6, 20, 6, 3, 4); g.fill(); g.beginPath(); g.moveTo(3, 4); g.bezierCurveTo(40, 6, 46, 40, 26, 44); g.bezierCurveTo(12, 44, 6, 20, 3, 4); g.fill(); g.restore(); } g.fillStyle = '#666'; g.fillRect(-3, -20, 6, 44); });
  cell(10, () => { g.beginPath(); g.ellipse(-24, 36, 17, 12, -.4, 0, 7); g.ellipse(28, 26, 17, 12, -.4, 0, 7); g.fill(); g.lineWidth = 7; g.beginPath(); g.moveTo(-9, 34); g.lineTo(-9, -36); g.lineTo(43, -46); g.lineTo(43, 24); g.stroke(); g.lineWidth = 13; g.beginPath(); g.moveTo(-9, -32); g.lineTo(43, -42); g.stroke(); });
  cell(11, () => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-34, -50, 68, 100, 9); g.fill(); g.strokeStyle = '#aaa'; g.lineWidth = 4; g.beginPath(); g.roundRect(-28, -44, 56, 88, 6); g.stroke(); g.fillStyle = '#777'; heart(17); });
  cell(12, () => { const q = g.createLinearGradient(0, -60, 0, 60); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.fillRect(-3, -60, 6, 120); });
  cell(13, () => { for (let i = 0; i < 9; i++) { g.save(); g.translate(Math.cos(i * 2.4) * 20, Math.sin(i * 2.4) * 20); glow(36, .28); g.restore(); } });
  cell(14, () => { glow(60, .35); shade('#fff', '#ddd'); heart(38); });
  cell(15, () => { g.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 26 + Math.sin(i * 2.3) * 9 + (i % 5 === 0 ? 18 : 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); });
  sheet = new THREE.CanvasTexture(cv); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  return sheet;
}
const ADD = new Set(['embers', 'stars', 'lightning', 'bubbles', 'snow', 'smoke']);
const MOVE = { petals: [0, -.5, 1.4, 1], embers: [0, .9, .5, .6], snow: [.1, -.35, .4, .6], bubbles: [0, .5, .3, .5], coins: [0, -1.5, 5, .1], feathers: [.1, -.28, .8, 1.2], stars: [0, .06, .5, .2], leaves: [.4, -.5, 2, 1], lightning: [0, 0, 0, 0], butterflies: [.2, .18, .5, 1.2], notes: [.05, .35, .4, .8], cards: [.05, -.7, 3, .4], rain: [-.25, -7, 0, 0], smoke: [.12, .12, .2, .4], hearts: [0, .42, .3, .7], ink: [.03, -.12, .3, .2] };

// A cloud of drifting sprites filling a box. Colour and shape come from the character.
export class Drift {
  constructor(kind, color, count = 60, box = [16, 9, 4], size = .3) {
    this.kind = kind; this.box = box; this.count = count; this.size = size; this.move = MOVE[kind]; this.wind = 1; this.burst = 0;
    const n = KINDS.indexOf(kind), geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    geo.setAttribute('ia', this.a); geo.setAttribute('ib', this.b); geo.instanceCount = count;
    const add = ADD.has(kind);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: spriteSheet() }, cell: { value: new THREE.Vector2(n % 4 / 4, .75 - Math.floor(n / 4) / 4) }, color: { value: new THREE.Color(kind === 'ink' ? '#120a24' : color) }, alpha: { value: 1 }, gain: { value: add ? 1.7 : 1 } },
      vertexShader: `attribute vec4 ia, ib; varying vec2 vUv; varying float vA, vL; void main(){ vUv=uv; vA=ib.z; float c=cos(ib.x), s=sin(ib.x); vec2 p=position.xy*ia.w; p.x*=mix(1.,cos(ib.y),ib.w); vL=mix(1.,.65+.35*abs(cos(ib.y)),ib.w); p=mat2(c,s,-s,c)*p; vec4 mv=modelViewMatrix*vec4(ia.xyz,1.); mv.xy+=p; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 cell; uniform vec3 color; uniform float alpha, gain; varying vec2 vUv; varying float vA, vL; void main(){ vec4 t=texture2D(map,cell+vUv*.25); float a=t.a*alpha*vA; if(a<.004) discard; gl_FragColor=vec4(mix(color,vec3(1.),t.r*t.r*.35)*t.r*vL*gain,a); }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false;
    this.p = Array.from({ length: count }, () => this.seed({}, true)); this.t = 0;
  }
  seed(p) { const [w, h, d] = this.box, r = Math.random; p.x = (r() - .5) * w; p.y = (r() - .5) * h; p.z = (r() - .5) * d; p.s = this.size * (.45 + r() * .95); p.a = r() * 6.3; p.f = r() * 6.3; p.k = .5 + r(); p.vx = p.vy = 0; p.life = r(); return p; }
  explode(v = 9) { for (const p of this.p) { const a = Math.random() * 6.283, s = v * (.3 + Math.random()); p.x = p.y = 0; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s * .7; } }
  update(dt) {
    this.t += dt;
    const [mx, my, spin, sway] = this.move, [w, h] = this.box, bolt = this.kind === 'lightning', tw = this.kind === 'stars' || this.kind === 'embers';
    this.p.forEach((p, i) => {
      p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt; if (p.vx !== p.vx) p.vx = p.vy = 0;
      p.x += (mx * p.k * this.wind + Math.sin(this.t * p.k + p.f) * sway * .5 + p.vx) * dt; p.y += (my * p.k * this.wind + p.vy) * dt; p.a += spin * dt * (p.f > 3 ? 1 : -1) * .6 * p.k;
      if (p.x > w / 2) p.x -= w; if (p.x < -w / 2) p.x += w; if (p.y > h / 2) p.y -= h; if (p.y < -h / 2) p.y += h;
      let al = 1;
      if (bolt) { p.life += dt * (.6 + p.k); if (p.life > 1) { this.seed(p); p.life = 0; } al = Math.max(0, 1 - p.life * 5); } else if (tw) al = .55 + .45 * Math.sin(this.t * 3 * p.k + p.f * 5);
      if (this.kind === 'rain') p.a = -.035;
      if (this.kind === 'notes' || this.kind === 'hearts') p.a = Math.sin(this.t * p.k + p.f) * .35;
      this.a.setXYZW(i, p.x, p.y, p.z, p.s * (this.kind === 'smoke' ? 7 : this.kind === 'rain' ? 3 : bolt ? 3 : 1));
      this.b.setXYZW(i, p.a, this.t * (this.kind === 'butterflies' ? 9 : 2) * p.k + p.f, al * (this.kind === 'smoke' ? .35 : 1), ['petals', 'coins', 'leaves', 'butterflies', 'cards', 'feathers'].includes(this.kind) ? 1 : 0);
    });
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}

// Real 3D coins (or pearls) that fountain out, bounce and fade.
export class Shower {
  constructor(scene, geo, mat, max = 260, floor = 0) { this.m = new THREE.InstancedMesh(geo, mat, max); this.m.frustumCulled = false; this.m.count = 0; this.max = max; this.p = []; this.floor = floor; this.o = new THREE.Object3D(); scene.add(this.m); }
  spray(n, pos, { up = 4, out = 1.6, z = 1.5, rain = 0 } = {}) { for (let i = 0; i < n && this.p.length < this.max; i++) { const a = Math.random() * 6.3, r = Math.random; this.p.push({ x: pos.x + (r() - .5) * (rain || .5), y: pos.y + r() * (rain ? 5 : .1), z: pos.z + (rain ? (r() - .5) * 1.5 : 0), vx: Math.cos(a) * out * r(), vy: up * (.6 + r() * .7), vz: z * (.3 + r()), a: r() * 6, b: r() * 6, wa: (r() - .5) * 16, wb: (r() - .5) * 16, t: 0, life: 2.2 + r() * 1.2 }); } }
  update(dt) {
    let k = 0;
    this.p = this.p.filter(p => p.t < p.life);
    for (const p of this.p) { p.t += dt; p.vy -= 11 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < this.floor + .04 && p.vy < 0) { p.y = this.floor + .04; p.vy *= -.42; p.vx *= .7; p.vz *= .6; p.wa *= .5; p.wb *= .5; } p.a += p.wa * dt; p.b += p.wb * dt; const o = this.o, s = clamp((p.life - p.t) * 3) * clamp(p.t * 12); o.position.set(p.x, p.y, p.z); o.rotation.set(p.a, p.b, 0); o.scale.setScalar(s); o.updateMatrix(); this.m.setMatrixAt(k++, o.matrix); }
    this.m.count = k; this.m.visible = k > 0; this.m.instanceMatrix.needsUpdate = true;
  }
}
