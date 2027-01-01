// Renderer, camera, bloom, and the small helpers every scene shares.
import * as THREE from 'three';
import { EffectComposer } from '../lib/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '../lib/three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../lib/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/three/addons/postprocessing/OutputPass.js';
import { damp, clamp } from './fx.js';

export const canvas = document.getElementById('gl');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
export const camera = new THREE.PerspectiveCamera(38, 1, .1, 80);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
const pass = new RenderPass(new THREE.Scene(), camera);
export const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .55, .86);
const out = new OutputPass();
export const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, flash: { value: new THREE.Color(1, 1, 1) }, amount: { value: 0 }, dark: { value: 0 }, vig: { value: .5 }, ab: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 flash; uniform float amount,dark,vig,ab; varying vec2 u;
  void main(){ vec2 d=u-.5; vec3 c; if(ab>.0005){ c=vec3(texture2D(tDiffuse,u+d*ab).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-d*ab).b);} else c=texture2D(tDiffuse,u).rgb;
  c*=1.-vig*smoothstep(.25,.95,length(d)*1.25); c*=1.-dark; c=mix(c,flash,amount); gl_FragColor=vec4(c,1.); }` });
composer.addPass(pass); composer.addPass(bloom); composer.addPass(out); composer.addPass(grade);

let scene = null, quality = 1, slow = 0, rest = 0;
export const setScene = (s, cam = camera) => { scene = s; pass.scene = s; pass.camera = cam; };
export const view = { w: 1, h: 1, aspect: 1, portrait: false };
export const onResize = new Set();
export function resize() {
  rest = 0; const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 2) * quality;
  view.w = w; view.h = h; view.aspect = w / h; view.portrait = w < h * .9;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix(); onResize.forEach(f => f());
}
addEventListener('resize', resize);
export const fade = { flash: 0, dark: 0, ab: 0 };
// still: a menu or dialog covers the room with a blur. After a moment the picture holds, so the blur is not drawn again every frame.
export function render(dt, still) {
  rest = still ? rest + dt : 0; if (rest > .6) return;
  // drop the resolution a step when frames run long for a while
  if (dt > .026 && !document.hidden) { if (++slow > 90 && quality > .55) { quality -= .15; slow = 0; resize(); } } else slow = Math.max(0, slow - 1);
  grade.uniforms.amount.value = clamp(fade.flash); grade.uniforms.dark.value = clamp(fade.dark); grade.uniforms.ab.value = fade.ab;
  if (scene) composer.render(dt);
}
export const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = 1 - e.clientY / innerHeight * 2; });
export function tickPointer(dt) { pointer.sx = damp(pointer.sx, pointer.x, 4, dt); pointer.sy = damp(pointer.sy, pointer.y, 4, dt); }

const loader = new THREE.TextureLoader(), cache = new Map();
export function tex(url, { srgb = true, repeat = false } = {}) {
  if (cache.has(url)) return cache.get(url);
  const p = loader.loadAsync(url).then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; });
  p.catch(() => cache.delete(url));
  cache.set(url, p); return p;
}
export function dropTex(url) { const p = cache.get(url); if (p) { cache.delete(url); p.then(t => t.dispose()).catch(() => {}); } }

export function makeEnv() {
  // a little room of coloured light strips: this is what the gold and lacquer reflect
  const s = new THREE.Scene(); s.background = new THREE.Color('#1c0a14');
  const strip = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  strip('#ffe2b0', 9, 5, 1.2, 0, 6, 3); strip('#ffe9cc', 6, 1, 5, -6, 2, 3); strip('#ff7fa8', 5, 1, 5, 6, 1.5, 3); strip('#ffd9a0', 4, 8, .6, 0, 2.5, 7); strip('#ff4f86', 3, 6, .4, 0, -2, 7); strip('#8fd8ff', 2.4, .5, 4, 7, 2, -2); strip('#ffcf90', 3, 7, 2, 0, 5, -5);
  for (let i = 0; i < 14; i++) strip('#ffe0a8', 14, .3, .3, Math.cos(i * 2.4) * 5, 3.4 + Math.sin(i * 5) * 1.4, Math.sin(i * 2.4) * 5);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .02).texture; g.dispose(); return t;
}
export const mats = {};
export function makeMats(env) {
  const P = (o) => new THREE.MeshPhysicalMaterial({ envMap: env, envMapIntensity: 1, ...o });
  Object.assign(mats, {
    gold: P({ color: '#f0b650', metalness: 1, roughness: .22 }), goldDark: P({ color: '#a8742c', metalness: 1, roughness: .38 }),
    lacquer: P({ color: '#5c0a20', metalness: .15, roughness: .35, clearcoat: 1, clearcoatRoughness: .08 }), plum: P({ color: '#2a0a24', metalness: .2, roughness: .4, clearcoat: 1, clearcoatRoughness: .1 }),
    teal: P({ color: '#0d4a4c', metalness: .2, roughness: .35, clearcoat: 1, clearcoatRoughness: .08 }), black: P({ color: '#0d060b', roughness: .6 }), chrome: P({ color: '#ffffff', metalness: 1, roughness: .06, envMapIntensity: 1.5 }),
    ruby: P({ color: '#ff1f4b', roughness: .06, metalness: 0, clearcoat: 1, emissive: '#7a0018', emissiveIntensity: .7 }), velvet: P({ color: '#4a0b1e', roughness: .95, sheen: 1, sheenColor: new THREE.Color('#ff6f93'), sheenRoughness: .4 }),
    pearl: P({ color: '#ffe9ef', roughness: .12, metalness: .1, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6 }),
  });
}
// Lights and signs that follow the neon color the player picked. Slot a takes the main color and b the second one;
// with no color picked each keeps the one it was built with.
const followers = []; export const follow = (slot, set) => { followers.push({ slot, set }); };
export function setNeon(a, b) { for (const f of followers) f.set(a ? (f.slot === 'a' ? a : b) : null); }
export const neon = (c, i = 2.4, slot) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) }); if (slot) follow(slot, k => m.color.set(k || c).multiplyScalar(i)); return m; };
export const neonLight = (l, slot) => { const c = l.color.clone(); follow(slot, k => l.color.set(k || c)); return l; };
// A photo of a neon sign on black, added over the scene
export function sign(url, w, h, gain = 1.5, slot = 'a') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: null }, gain: { value: gain }, tint: { value: new THREE.Color() }, own: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D map;uniform float gain,own;uniform vec3 tint;varying vec2 u;void main(){vec4 t=texture2D(map,u);float a=min(t.r,min(t.g,t.b)),b=max(t.r,max(t.g,t.b));vec3 c=mix(vec3(a)+(b-a)*tint*1.15,t.rgb,own);gl_FragColor=vec4(c*t.a*gain,1.);}' }));
  const q = m.material.uniforms; follow(slot, k => { q.own.value = k ? 0 : 1; if (k) q.tint.value.set(k); });
  m.visible = false; tex(url).then(t => { m.material.uniforms.map.value = t; m.visible = true; }).catch(() => {});
  return m;
}
export function blob(w, d, a = .6) {           // soft contact shadow
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m;
}
export class Bulbs {
  constructor(points, r = .035, colors = ['#ffd27a', '#ff5f8f'], slots = null) {
    this.n = points.length; this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial(), this.n); const o = new THREE.Object3D();
    points.forEach((p, i) => { o.position.set(...p); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); this.m.setColorAt(i, new THREE.Color()); });
    this.c = colors.map(c => new THREE.Color(c)); this.t = 0; this.mode = 'chase'; this.k = new THREE.Color(); this.m.frustumCulled = false;
    if (slots) this.c.forEach((q, i) => { const own = colors[i]; follow(slots[i], k => q.set(k || own)); });
  }
  update(dt) {
    this.t += dt; const { t, n } = this;
    for (let i = 0; i < n; i++) {
      let v, c = 0;
      if (this.mode === 'party') { v = Math.sin(t * 16 + i * 1.7) > 0 ? 3.4 : .25; c = Math.floor(t * 5 + i / 2) % 2; } else if (this.mode === 'spin') { const f = ((i / n * 3 - t * 1.6) % 1 + 1) % 1; v = .3 + 3 * f ** 4; } else { v = (i + Math.floor(t * 3)) % 3 === 0 ? 2.4 : .55; }
      this.m.setColorAt(i, this.k.copy(this.c[c]).multiplyScalar(v));
    }
    this.m.instanceColor.needsUpdate = true;
  }
}
export const G = { ball: new THREE.SphereGeometry(1, 24, 16) };
