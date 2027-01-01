// The casino hall: floor, backdrop, the velvet door and every guest you have met.
import * as THREE from 'three';
import { Reflector } from '../lib/three/addons/Reflector.js';
import { RoundedBoxGeometry } from '../lib/three/addons/geometries/RoundedBoxGeometry.js';
import { camera, tex, mats, sign, blob, neon, neonLight, Bulbs, view, pointer, makeEnv, makeMats } from './stage.js';
import { clamp, damp, ease, lerp, Drift } from './fx.js';
import { byId } from './roster.js';

export const SLOT_AT = [-4.25, .45, .3, .3], PACHI_AT = [4.25, .45, .3, -.3], DOOR_AT = [0, .75, -4.4];
export const DAIS = .45;
export const scene = new THREE.Scene();
export const env = makeEnv(); makeMats(env);
scene.background = new THREE.Color('#12060d'); scene.fog = new THREE.Fog('#1d0914', 16, 40);

// --- lights
scene.add(new THREE.HemisphereLight('#ffdcc0', '#4a1028', .9));
const key = new THREE.DirectionalLight('#ffe6c4', 1.7); key.position.set(3, 9, 9); scene.add(key);
const pinkL = new THREE.PointLight('#ff4f86', 15, 12, 1.8); pinkL.position.set(-5.4, 6, 4.4); scene.add(neonLight(pinkL, 'a'));
const tealL = new THREE.PointLight('#38d6cf', 14, 12, 1.8); tealL.position.set(5.4, 6, 4.4); scene.add(neonLight(tealL, 'b'));
export const doorL = new THREE.PointLight('#ffb35c', 8, 12, 1.8); doorL.position.set(0, 4.6, -1.4); scene.add(doorL);

// --- floor: a dim, soft mirror under a patterned carpet runner
const floor = new Reflector(new THREE.PlaneGeometry(46, 30), { textureWidth: 960, textureHeight: 540, multisample: 0, clipBias: .003, shader: {
  name: 'Floor', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, carpet: { value: null }, has: { value: 0 } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW; void main(){ vU=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: `uniform sampler2D tDiffuse,carpet; uniform float has; varying vec4 vU; varying vec3 vW;
  float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){ vec2 u=vU.xy/vU.w; vec3 r=vec3(0.); float s=.0028; for(int i=-2;i<=2;i++) for(int j=-1;j<=1;j++) r+=texture2D(tDiffuse,u+vec2(float(i)*s*.7,float(j)*s*1.6)).rgb; r=min(r/15.,vec3(1.1));
  vec2 p=vW.xz; float v=abs(n(p*1.3+n(p*2.7)*2.)-.5); vec3 m=mix(vec3(.05,.014,.026),vec3(.013,.005,.01),smoothstep(0.,.18,v)); vec2 t=abs(fract(p/1.6)-.5); float g=smoothstep(.492,.497,max(t.x,t.y)); m=mix(m,vec3(.24,.13,.045),g);
  float fr=pow(1.-clamp(normalize(cameraPosition-vW).y,0.,1.),2.2); vec3 c=m+r*(.16+.5*fr);
  float run=smoothstep(1.5,1.47,abs(p.x)); if(has>.5){ vec3 k=texture2D(carpet,p*.42).rgb; float ed=smoothstep(1.32,1.34,abs(p.x))*run; c=mix(c,k*k*.75+r*.05,run); c=mix(c,vec3(.5,.29,.09),ed); }
  float d=length(p-vec2(0.,1.)); c=mix(c,vec3(.03,.01,.017),smoothstep(11.,22.,d)); gl_FragColor=vec4(c,1.); }` } });
floor.rotation.x = -Math.PI / 2; scene.add(floor);
tex('assets/ui/carpet.webp', { repeat: true }).then(t => { floor.material.uniforms.carpet.value = t; floor.material.uniforms.has.value = 1; }).catch(() => {});

// --- backdrop: painted hall, cut where its own floor begins
const back = new THREE.Mesh(new THREE.PlaneGeometry(68, 34 * 896 / 2048 * .78), new THREE.MeshBasicMaterial({ color: '#b9a3a8', fog: false }));
back.position.set(0, 34 * 896 / 2048 * .39 - .25, -9.5); back.visible = false; scene.add(back);
tex('assets/ui/hall.webp').then(t => { t = t.clone(); t.wrapS = THREE.MirroredRepeatWrapping; t.repeat.set(2, .78); t.offset.set(-.5, .22); back.material.map = t; back.material.needsUpdate = true; back.visible = true; }).catch(() => {});
const dust = new Drift('stars', '#ffcf8a', 46, [20, 7, 9], .075); dust.mesh.position.set(0, 3.6, 0); scene.add(dust.mesh);

// --- daises under the machines, steps up to the door
for (const [x, y, z, r] of [SLOT_AT, PACHI_AT]) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; scene.add(g);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.42, DAIS, 64), mats.plum); top.position.y = DAIS / 2; g.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.36, .035, 10, 96), mats.gold); rim.rotation.x = Math.PI / 2; rim.position.y = DAIS; g.add(rim);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(2.43, .02, 8, 96), neon(x < 0 ? '#ff3f78' : '#2fe3d3', 2.2, x < 0 ? 'a' : 'b')); glow.rotation.x = Math.PI / 2; glow.position.y = .05; g.add(glow);
  const s = blob(4, 2.4, .8); s.position.y = DAIS + .01; g.add(s);
}
for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new RoundedBoxGeometry(5.6 - i * .7, .25, 3.4 - i * .7, 3, .03), i % 2 ? mats.lacquer : mats.plum); s.position.set(0, .125 + i * .25, -4.9 + i * .05); scene.add(s); const e = new THREE.Mesh(new THREE.BoxGeometry(5.5 - i * .7, .03, .03), mats.gold); e.position.set(0, .24 + i * .25, -4.9 + i * .05 + 1.7 - i * .35); scene.add(e); }

// --- the door to the Velvet Floor
export const door = new THREE.Group(); door.position.set(...DOOR_AT); scene.add(door);
const DW = 2.9, DH = 4;
export const leaves = [];
{
  const arch = new THREE.Shape(); const o = DW / 2 + .34, H = DH + .1;
  arch.moveTo(-o, 0); arch.lineTo(-o, H); arch.absarc(0, H, o, Math.PI, 0, true); arch.lineTo(o, 0); arch.lineTo(DW / 2, 0); arch.lineTo(DW / 2, DH); arch.lineTo(-DW / 2, DH); arch.lineTo(-DW / 2, 0);
  const f = new THREE.Mesh(new THREE.ExtrudeGeometry(arch, { depth: .3, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 4, curveSegments: 40 }), mats.lacquer); f.position.z = -.2; door.add(f);
  const edge = (w, h, y0) => { const s = []; s.push(new THREE.Vector3(-w, y0, 0), new THREE.Vector3(-w, h, 0)); for (let i = 0; i <= 30; i++) { const a = Math.PI - i / 30 * Math.PI; s.push(new THREE.Vector3(Math.cos(a) * w, h + Math.sin(a) * w, 0)); } s.push(new THREE.Vector3(w, y0, 0)); return s; };
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge(o + .02, H, 0), false, 'catmullrom', .02), 160, .05, 8), mats.gold); tube.position.z = .13; door.add(tube);
  const inner = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1, 0], [-1, 1], [1, 1], [1, 0]].map(([a, b]) => new THREE.Vector3(a * (DW / 2 + .03), b * (DH + .03), 0)), false, 'catmullrom', .001), 120, .03, 8), mats.gold); inner.position.z = .15; door.add(inner);
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * DW / 2, 0, 0); door.add(p); leaves.push(p);
    const m = new THREE.Mesh(new THREE.BoxGeometry(DW / 2, DH, .1), mats.lacquer.clone()); m.position.set(-s * DW / 4, DH / 2, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(DW / 2, DH), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .45, metalness: .25, envMap: env, envMapIntensity: .8 })); face.position.set(-s * DW / 4, DH / 2, .056);
    tex('assets/ui/doors.webp').then(t => { t = t.clone(); t.repeat.set(.5, 1); t.offset.set(s < 0 ? 0 : .5, 0); face.material.map = t; face.material.needsUpdate = true; }).catch(() => {});
    p.add(m, face);
  }
}
export const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ color: '#000' })); doorGlow.position.set(0, DH / 2, -.12); door.add(doorGlow);
export const crack = new THREE.Mesh(new THREE.PlaneGeometry(.5, DH), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color('#ffd27a') }, a: { value: .35 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float a;varying vec2 u;void main(){float d=abs(u.x-.5)*2.;gl_FragColor=vec4(c*(exp(-d*7.)*.8+smoothstep(.06,.0,d)*2.)*a*smoothstep(0.,.05,u.y)*smoothstep(1.,.95,u.y),1.);}' })); crack.position.set(0, DH / 2, .09); door.add(crack);
// ten lamps over the arch, one for each pull
export const lamps = [];
for (let i = 0; i < 10; i++) { const a = Math.PI - (i + .5) / 10 * Math.PI, r = DW / 2 + .17; const m = new THREE.Mesh(new THREE.SphereGeometry(.1, 20, 14), new THREE.MeshBasicMaterial({ color: '#3a2024' })); m.position.set(Math.cos(a) * r, DH + .1 + Math.sin(a) * r, .2); const ring = new THREE.Mesh(new THREE.TorusGeometry(.115, .022, 8, 24), mats.gold); ring.position.copy(m.position); ring.position.z -= .03; door.add(m, ring); lamps.push(m); }
const vs = sign('assets/ui/sign_velvet.webp', 2.7, 1.08, 1.6); vs.position.set(0, DH + .72, .16); door.add(vs);
export const lock = new THREE.Group(); lock.position.set(0, DH * .47, .11); door.add(lock);
{ const h = new THREE.Shape(); h.moveTo(0, -.3); h.bezierCurveTo(-.5, .05, -.27, .4, 0, .16); h.bezierCurveTo(.27, .4, .5, .05, 0, -.3); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(h, { depth: .05, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 4 }), mats.gold); lock.add(m); const k = new THREE.Mesh(new THREE.CircleGeometry(.035, 20), mats.black); k.position.set(0, .06, .08); const k2 = new THREE.Mesh(new THREE.PlaneGeometry(.028, .1), mats.black); k2.position.set(0, .01, .08); lock.add(k, k2); }

// --- guests: acrylic standees on glowing discs
const guests = []; export const guestList = guests;
const crowd = new THREE.Group(); scene.add(crowd);
const discG = new THREE.CylinderGeometry(.34, .37, .05, 28), quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, .5, 0);
const shadowProto = blob(1.2, .8, .7);
// spots in the order they fill: near the front and middle first, never on the red carpet or a dais
const SPOTS = [];
{
  let s = 7; const rnd = () => ((s = s * 16807 % 2147483647) / 2147483647), want = 104;
  for (let tries = 0, gap = 1.35; SPOTS.length < want && tries < 60000; tries++) {
    if (tries % 2500 === 2499) gap *= .93;
    const x = (rnd() - .5) * 19, z = -5.4 + rnd() * 10.4;
    if (Math.abs(x) < 1.35 || (z < -2.4 && Math.abs(x) < 3.2)) continue;
    if ([SLOT_AT, PACHI_AT].some(m => Math.hypot(x - m[0], z - m[2]) < 2.85)) continue;
    if (z < 0 && Math.abs(x / (13 - z)) > .22 && Math.abs(x / (13 - z)) < .46) continue;    // hidden behind a machine
    if (Math.abs(x) > .62 * (13.4 - z)) continue;                                            // off screen
    if (SPOTS.some(p => Math.hypot(p.x - x, (p.z - z) * 1.25) < gap)) continue;
    SPOTS.push({ x, z, w: Math.abs(z - 2.9) * .8 + Math.abs(Math.abs(x) - 2.6) * .55 + rnd() });
  }
  // fill order: always the spot furthest from everyone already here, so the room looks lived in at any count
  const out = [SPOTS.reduce((a, b) => a.w < b.w ? a : b)]; const rest = new Set(SPOTS); rest.delete(out[0]);
  while (rest.size) { let best = null, bs = -1; for (const q of rest) { const d = Math.min(...out.map(p => Math.hypot((p.x - q.x) * 1.15, p.z - q.z))) * (1 + q.z * .045); if (d > bs) { bs = d; best = q; } } rest.delete(best); out.push(best); }
  SPOTS.splice(0, SPOTS.length, ...out);
}
export function addGuest(id, i, pop = false) {
  const c = byId[id], sp = SPOTS[i % SPOTS.length]; if (!c || guests.some(g => g.id === id)) return;
  const five = c.stars === 5, g = new THREE.Group(); g.position.set(sp.x, 0, sp.z);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .12, side: THREE.DoubleSide, color: new THREE.Color('#ffffff').multiplyScalar(.84) });
  const m = new THREE.Mesh(quad, mat); m.visible = false; m.position.y = .05;
  const h = (c.sex === 'm' ? 1.92 : 1.78) * (c.id === 'bram' ? 1.1 : 1) * (five ? 1.06 : 1);
  tex(`assets/s/${id}.webp`).then(t => { mat.map = t; mat.needsUpdate = true; m.scale.set(h * t.image.width / t.image.height, h, 1); m.visible = true; }).catch(() => {});
  const d = new THREE.Mesh(discG, new THREE.MeshPhysicalMaterial({ color: c.color, emissive: c.color, emissiveIntensity: five ? .5 : .2, roughness: .2, envMap: env })); d.position.y = .025;
  const sh = shadowProto.clone(); sh.position.y = .012;
  g.add(sh, d, m);
  if (five) { const r = new THREE.Mesh(new THREE.TorusGeometry(.4, .012, 6, 40), neon('#ffcf6b', 2)); r.rotation.x = Math.PI / 2; r.position.y = .03; g.add(r); }
  crowd.add(g);
  const o = { id, c, g, m, h, sp, t: Math.random() * 9, hop: 0, show: pop ? 0 : 1, want: 1, face: Math.random() < .5 ? 1 : -1, flip: 1, next: 2 + Math.random() * 14 };
  guests.push(o); if (pop) o.hop = 1; return o;
}
// clear a view between the camera and a machine
export function clearFor(cam, target, half = 1.9) {
  for (const g of guests) {
    if (!cam) { g.want = 1; continue; }
    const dx = target.x - cam.x, dz = target.z - cam.z, L = Math.hypot(dx, dz), k = ((g.sp.x - cam.x) * dx + (g.sp.z - cam.z) * dz) / L, side = Math.abs((g.sp.x - cam.x) * dz - (g.sp.z - cam.z) * dx) / L;
    g.want = k > -1.5 && k < L + .4 && side < half * (.35 + .75 * k / L) + .55 ? 0 : 1;
  }
}
export function cheer(n = 6) { const a = guests.filter(g => g.show > .5); for (let i = 0; i < n && a.length; i++) a[Math.floor(Math.random() * a.length)].hop = 1; }
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
export function pick(x, y) {
  v2.set(x, y); ray.setFromCamera(v2, camera);
  const hit = ray.intersectObjects(guests.filter(g => g.m.visible && g.show > .5).map(g => g.m), false)[0];
  if (hit) return { guest: guests.find(g => g.m === hit.object) };
  const boxes = [['slot', SLOT_AT, 1.8, 4.6], ['pachi', PACHI_AT, 1.6, 4.6], ['door', DOOR_AT, 2, 5.6]];
  for (const [id, p, hw, h] of boxes) { const b = new THREE.Box3(new THREE.Vector3(p[0] - hw, 0, p[2] - .8), new THREE.Vector3(p[0] + hw, h, p[2] + .8)); if (ray.ray.intersectsBox(b)) return { place: id }; }
  return null;
}
const v3 = new THREE.Vector3();
export function screenOf(g, up = 1.08) { v3.set(g.g.position.x, g.g.position.y + g.h * up, g.g.position.z).project(camera); return { x: (v3.x + 1) / 2 * view.w, y: (1 - v3.y) / 2 * view.h, ok: v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1.1 }; }
// whoever stands at the player's side is not also out on the floor
let gone = new Set(); export const setGone = ids => { gone = new Set(ids); };      // out on a mission
let beside = null; export const setBeside = id => { beside = id; };
export let hover = null; export const setHover = g => { hover = g; };
export function update(dt, t) {
  dust.update(dt); dust.mesh.visible = camera.position.z > 9; floor.material.uniforms.has.value = floor.material.uniforms.carpet.value ? 1 : 0;
  for (const g of guests) {
    g.t += dt; g.next -= dt;
    if (g.next < 0) { g.next = 5 + Math.random() * 16; if (Math.random() < .5) g.hop = 1; else g.face *= -1; }
    g.show = damp(g.show, g.id === beside || gone.has(g.id) ? 0 : g.want, 9, dt); g.flip = damp(g.flip, g.face, 7, dt);
    if (g.hop > 0) g.hop = Math.max(0, g.hop - dt * 2.4);
    const y = Math.sin((1 - g.hop) * Math.PI) * .22 * (g.hop > 0 ? 1 : 0), big = g === hover ? 1.08 : 1;
    g.g.visible = g.show > .02; g.g.scale.setScalar(Math.max(.001, ease.out(g.show)) * big);
    g.g.position.y = y; g.m.rotation.y = Math.atan2(camera.position.x - g.sp.x, camera.position.z - g.sp.z) * .8 + (1 - Math.abs(g.flip)) * 1.2;
    g.m.rotation.z = Math.sin(g.t * 1.3 + g.sp.x) * .016 + (g.hop > 0 ? Math.sin(g.hop * 12) * .05 : 0);
  }
  if (leaves[0].rotation.y === 0) crack.material.uniforms.a.value = .28 + Math.sin(t * 1.7) * .1;
}
