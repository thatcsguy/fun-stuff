// Café assembly: baked rooms, city outside, lights, particles.
import { THREE, LG, U, ASSET, loadBin, Kit, material, tex, pending, patchMat, clamp, lerp, B2T, setGlow, texMats } from './core.js';
import { makeArt, canvasTex } from './art.js';
const ZR = -Math.PI / 2;
export const S = {};     // shared handles
export async function loadWorld(eng, prog) {
  makeArt();
  const lm = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  loadBin(ASSET + 'aqua.json').then(b => { S.aqua = new Kit(b); S.aquaReady?.forEach(f => f()); }).catch(e => console.warn('aqua', e));
  const [cafe, cast, lim] = await Promise.all([loadBin(ASSET + 'cafe.json', n => prog(n)), loadBin(ASSET + 'patrons.json', n => prog(n)), new Promise((r, j) => lm.load(ASSET + 'lightmap.webp', r, undefined, j))]);
  const lt = new THREE.Texture(lim); lt.flipY = false; lt.generateMipmaps = false; lt.minFilter = THREE.LinearFilter; lt.needsUpdate = true; U.lgMap.value = lt; LG.scale.fromArray(cafe.meta.lmscale);
  const K = S.kit = new Kit(cafe); S.cast = new Kit(cast); const sc = eng.scene, names = Object.keys(cafe.nodes).filter(n => !/^(cup[SML]|saucer|iceone|near)$/.test(n));
  if (K.by.static) names.unshift('static'); names.unshift('near'); const t = S.tree = K.tree(names, {}); sc.add(t.root); S.n = t.n;
  for (const n in t.n) { const near = !/^(static|spin_ch|spin_gw|clock_)/.test(n); t.n[n].traverse(o => { if (near) o.layers.enable(1); if (o.isMesh && (n === 'near' || n === 'static')) { o.castShadow = false; o.receiveShadow = false; if (o.name === 'marble') o.layers.disable(1); } if (o.isMesh && /^(spin_|clock_)/.test(n)) { o.castShadow = false; } if (o.isMesh && /^(spin_gw|spin_ch|clock_)/.test(n) && !o.material.isMeshBasicMaterial) { o.material = material(o.name, 3, 'nd'); o.receiveShadow = false; } }); }
  t.root.traverse(o => { if (o.isMesh) { o.updateMatrixWorld(true); } });
  for (const n of ['static', 'near']) t.n[n].traverse(o => { o.matrixAutoUpdate = false; });
  for (const k of ['clock_hour', 'clock_min']) { const q = S.n[k]; q.traverse(o => { if (o.isMesh) { o.geometry = o.geometry.clone(); o.geometry.translate(0, 0, -3.3); } }); q.position.z += 3.3; q.userData.rest.p.z += 3.3; } // modelled about the floor
  S.n.press.traverse(o => { if (o.isMesh && o.name === 'gilt') o.material = material('signgold', 3); }); S.n.press.scale.setScalar(1.22);
  city(sc); lights(eng); await Promise.all(pending);
}
function city(sc) {
  const sky = S.sky = new THREE.Mesh(new THREE.SphereGeometry(110, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime, noise: { value: tex('noise', false) }, dawn: { value: 0 }, storm: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float uTime,dawn,storm; uniform sampler2D noise; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
    void main(){ vec3 n=normalize(d); float y=n.y; vec3 c=mix(vec3(.030,.075,.185),vec3(.006,.014,.050),smoothstep(-.02,.42,y)); c+=vec3(.10,.17,.27)*exp(-max(y,0.)*13.);
      vec3 m=normalize(vec3(.085,.300,-1.)); float a=acos(clamp(dot(n,m),-1.,1.)); vec2 q=(n.xy/-n.z-m.xy/-m.z)/.058; float r=length(q); float disk=smoothstep(1.,.965,r); float cr=texture2D(noise,q*.22+.3).r*.65+texture2D(noise,q*.7).g*.35; vec3 moon=vec3(1.,.95,.82)*(.55+1.0*cr)*sqrt(max(0.,1.-r*r*.45)); c=mix(c,moon*1.7,disk*(1.-dawn)); c+=vec3(.42,.58,.85)*(exp(-a*7.5)*.20+exp(-a*26.)*.30)*(1.-dawn);
      vec2 g=floor(n.xy/abs(n.z)*180.); vec2 fg=fract(n.xy/abs(n.z)*180.)-.5; float st=step(.9955,h(g))*smoothstep(.34,.05,length(fg)); c+=1.7*st*(1.-disk)*vec3(.7,.8,1.)*(.4+.6*sin(uTime*2.+h(g+3.)*40.))*smoothstep(.05,.25,y)*(1.-dawn);
      vec2 w=n.xz/max(.12,y+.16); float f=texture2D(noise,w*.13+vec2(uTime*.0016,0.)).r*.6+texture2D(noise,w*.37+vec2(uTime*.003,.2)).g*.4; float cl=smoothstep(.50-.12*storm,.72,f)*smoothstep(-.02,.12,y); vec3 cc=mix(vec3(.045,.075,.14),vec3(.30,.40,.55),exp(-a*3.2)); cc=mix(cc,vec3(.05,.05,.07),storm*.6); 
      vec3 D=mix(vec3(1.35,.62,.26),vec3(.30,.44,.66),smoothstep(-.03,.38,y)); D+=vec3(1.4,.7,.25)*exp(-length(n.xy-vec2(-.05,.05))*5.); vec3 dc=mix(vec3(1.5,.75,.42),vec3(.75,.62,.68),smoothstep(.0,.4,y)); c=mix(c,D,dawn); cc=mix(cc,dc,dawn); c=mix(c,cc,cl*.82); gl_FragColor=vec4(c,1.); }` }));
  const cg = S.cityG = new THREE.Group(); sc.add(cg); sc = cg; sky.position.set(0, 2, 0); sky.renderOrder = -10; sky.frustumCulled = false; sc.add(sky);
  const mk = (name, w, h, x, y, z, fog, ord) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tex(name, false) }, fog: { value: fog }, dawn: sky.material.uniforms.dawn, uTime: U.uTime, lit: S.cityLit, face: S.towerLit, hands: S.towerHands, noise: { value: tex('noise', false) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t,noise; uniform float fog,dawn,uTime,lit,face; uniform vec2 hands; ${name === 'city_tower' ? 'float hd(vec2 p,float an,float l,float w){ float c=cos(an),s=sin(an); p=vec2(c*p.x-s*p.y,s*p.x+c*p.y); float q=clamp(p.y/l,0.,1.),W=w*mix(.75,1.2,smoothstep(0.,.62,q))*(1.-smoothstep(.62,1.,q)*.92); float d=max(abs(p.x)-W,max(p.y-l,-.24-p.y)); return d; }' : ''} void main(){ vec4 k=texture2D(t,v); float a=k.a; ${name === 'city_tower' ? 'vec2 hp=(v-vec2(.5,.59655))*vec2(13.5,27.); float hx=min(hd(hp,hands.x,.74,.085),min(hd(hp,hands.y,1.08,.058),length(hp)-.13)); k.rgb*=mix(.02,1.,smoothstep(-.5,.5,hx/max(fwidth(hx),1e-4)));' : ''} k.rgb*=k.rgb; vec3 n=vec3(.50,.68,1.)*k.r*.85+vec3(.035,.06,.12)*k.b*.8; float fl=.85+.15*texture2D(noise,v*3.+uTime*.01).r; n+=vec3(1.,.55,.19)*k.g*2.4*fl*lit; vec3 d=vec3(1.5,.92,.62)*k.b*1.1+vec3(1.,.6,.25)*k.g*.3;
        vec3 c=mix(n,d,dawn); vec3 fc=mix(vec3(.055,.105,.20),vec3(1.05,.66,.42),dawn); float m=clamp(fog+(1.-v.y)*${name === 'city_tower' ? '.10' : '.62'}*(.6+.6*texture2D(noise,vec2(v.x*1.5+uTime*.004,v.y*.6)).r),0.,.96); c=mix(c,fc,m); gl_FragColor=vec4(c,a); }` })); m.position.set(x, y, z); m.renderOrder = ord; m.frustumCulled = false; sc.add(m); return m;
  };
  S.towerHands = { value: new THREE.Vector2(0, 0) }; S.cityLit = { value: 1 }; S.towerLit = { value: 1 };
  S.far = mk('city_far', 92, 28.7, 0, 7.2, -78, .42, -8); S.tower = mk('city_tower', 13.5, 27, -5.6, 7.6, -58, .12, -7); S.near = mk('city_near', 62, 25.4, 4, -3.2, -42, .06, -5);
  // tower hands (frozen at twelve) and airship
  const turner = k => ({ rotation: { get z() { return -S.towerHands.value[k]; }, set z(a) { S.towerHands.value[k] = -a; } } }); S.tHr = turner('x'); S.tMin = turner('y');
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(1024, 512, (g, w, h) => {
    const G = g.createLinearGradient(0, 90, 0, 330); G.addColorStop(0, '#7f93b8'); G.addColorStop(.35, '#33405e'); G.addColorStop(1, '#0c1120'); g.fillStyle = G; g.beginPath(); g.ellipse(500, 210, 400, 118, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(8,12,26,.6)'; g.lineWidth = 3; for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(500, 210, 400, Math.abs(i) * 38, 0, i < 0 ? Math.PI : 0, i < 0 ? 2 * Math.PI : Math.PI); g.stroke(); } for (let x = 180; x < 860; x += 85) { const q = Math.sqrt(1 - ((x - 500) / 400) ** 2) * 118; g.beginPath(); g.moveTo(x, 210 - q); g.lineTo(x, 210 + q); g.stroke(); }
    g.fillStyle = '#1a2138'; g.beginPath(); g.moveTo(130, 210); g.lineTo(20, 110); g.lineTo(90, 200); g.lineTo(20, 310); g.closePath(); g.fill(); g.fillStyle = '#10131f'; g.beginPath(); g.moveTo(360, 350); g.lineTo(650, 350); g.lineTo(610, 402); g.lineTo(390, 402); g.fill(); g.strokeStyle = '#141a2c'; for (const x of [380, 460, 550, 630]) { g.beginPath(); g.moveTo(x, 300); g.lineTo(x, 352); g.stroke(); } g.fillStyle = '#ffc56b'; for (let x = 395; x < 620; x += 30) g.fillRect(x, 364, 16, 14); g.fillStyle = '#ff6a40'; g.beginPath(); g.arc(898, 210, 7, 0, 7); g.fill(); }) })); sh.position.set(10, 15, -50); sh.renderOrder = -7; sc.add(sh); S.ship = sh;
}
function lights(eng) {
  const sc = eng.scene; S.L = {};
  const warm = 0xffc48a; const key = S.L.key = new THREE.SpotLight(warm, 34, 7, .95, .75, 2); key.position.set(.35, 3.35, -.05); key.target.position.set(.1, 1.0, -1.15); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = .5; key.shadow.camera.far = 6; key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 5; sc.add(key, key.target);
  const f = (x, y, z, i, c, d) => { const l = new THREE.PointLight(c, i, d, 2); l.position.set(x, y, z); sc.add(l); return l; };
  S.L.pendL = f(-.78, 2.33, -.25, 3.2, warm, 4); S.L.pendR = f(.78, 2.33, -.25, 3.2, warm, 4); S.L.fire = f(-1.05, 1.78, .55, .9, 0xff5a1c, 2.6);
  const rim = S.L.rim = new THREE.DirectionalLight(0x6fa0ff, 1.5); rim.position.set(1.0, 5.0, -9); rim.target.position.set(0, 1, 0); sc.add(rim, rim.target);
  const fill = S.L.fill = new THREE.PointLight(0xffb878, 1.4, 6, 2); fill.position.set(.2, 2.35, 1.9); sc.add(fill);
  sc.traverse(o => { if (o.isLight) o.layers.enable(1); });
  S.pend = [-2.35, -.78, .78, 2.35].map(x => ({ p: new THREE.Vector3(x, 2.36, -.25), c: new THREE.Color(1, .60, .26), k: .0045 }));
  eng.volLights = [...S.pend, { p: new THREE.Vector3(0, 4.35, -4.8), c: new THREE.Color(1, .62, .3), k: .016 }, S.vFire = { p: B2T(-1.16, -.24, 1.84), c: new THREE.Color(1, .3, .06), k: .007 }, { p: new THREE.Vector3(-3.1, 2.25, -8.98), c: new THREE.Color(1, .6, .28), k: .008 }, { p: new THREE.Vector3(3.1, 2.25, -8.98), c: new THREE.Color(1, .6, .28), k: .008 }];
}
// global light state, 0..1 each
export const lit = { lamp: 1, moon: 1, fire: 1 };
export function applyLit(eng, dt, time) {
  if (S.place && S.L) { S.place.light(S.L, dt, time); return; }
  const fl = 1 + .05 * Math.sin(time * 9.1) + .04 * Math.sin(time * 14.7 + 1) + .03 * Math.sin(time * 23.3); const f = lit.fire * fl;
  LG.w.set(lit.moon, lit.lamp, f); setGlow('glow', .02 + lit.lamp * .98); setGlow('opalglow', .02 + lit.lamp * .98); setGlow('opal', .02 + lit.lamp * .98); setGlow('firebox', .1 + f * .9 * (S.mouth ?? 1)); setGlow('glassgreen', lit.lamp); setGlow('glassamber', lit.lamp);
  const L = S.L; if (!L) return; if (S.placeWas) { S.placeWas = 0; L.key.position.set(.35, 3.35, -.05); L.key.target.position.set(.1, 1.0, -1.15); L.key.angle = .95; L.key.color.set(0xffc48a); L.key.distance = 7; L.pendL.position.set(-.78, 2.33, -.25); L.pendR.position.set(.78, 2.33, -.25); L.fire.position.set(-1.05, 1.78, .55); for (const q of [L.pendL, L.pendR]) { q.color.set(0xffc48a); q.distance = 4; } L.fire.color.set(0xff5a1c); L.fire.distance = 2.6; L.fill.color.set(0xffb878); L.fill.distance = 6; L.rim.position.set(1, 5, -9); L.rim.color.set(0x6fa0ff); }
  L.key.intensity = 34 * lit.lamp; L.pendL.intensity = L.pendR.intensity = 3.2 * lit.lamp; L.fill.intensity = (S.fillK || 1.4) * lit.lamp + .12; L.fire.intensity = .9 * f; L.rim.intensity = 1.5 * lit.moon; S.pend.forEach(p => p.k = .0045 * lit.lamp); eng.volLights[4].k = .016 * lit.lamp; S.vFire.k = .007 * f; eng.volLights[6].k = eng.volLights[7].k = .008 * lit.lamp;
}
// ------------------------------------------------------------------ particles
export class Particles {
  constructor(sc, max = 420) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.max = max; this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.C = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const a of [this.A, this.B, this.C]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', this.A); g.setAttribute('b', this.B); g.setAttribute('c', this.C);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { noise: { value: tex('noise', false) }, uTime: U.uTime }, vertexShader: `attribute vec4 a,b,c; varying vec2 v; varying vec4 C; varying float K,S; void main(){ v=position.xy; C=c; K=b.y; S=b.w; vec4 p=viewMatrix*vec4(a.xyz,1.); float s=sin(b.x),q=cos(b.x); vec2 o=mat2(q,s,-s,q)*position.xy; if(K>1.5&&K<2.5){ o=position.xy*vec2(.12,1.); o=mat2(q,s,-s,q)*o; } p.xy+=o*a.w; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 v; varying vec4 C; varying float K,S; uniform sampler2D noise; uniform float uTime; void main(){ float r=length(v); if(r>1.) discard; float a; vec3 c=C.rgb;
      if(K<.5){ float n=texture2D(noise,v*.22+S+vec2(0.,-uTime*.03)).r; float n2=texture2D(noise,v*.5+S*3.1).g; a=smoothstep(1.,.15,r)*smoothstep(.30,.72,n*.7+n2*.45)*C.a; c*=.8+.5*n2; gl_FragColor=vec4(c*a,a); }
      else if(K<1.5){ a=pow(1.-r,2.2)*C.a; gl_FragColor=vec4(c*a,0.); }
      else if(K<2.5){ a=(1.-r)*C.a; gl_FragColor=vec4(c*a,a*.2); }
      else { a=smoothstep(1.,.8,r)*C.a; gl_FragColor=vec4(c*a*(.7+.5*v.y),a); } }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.layers.enable(1); sc.add(this.mesh); this.p = []; this.g = g;
  }
  // kind: 0 smoke/steam, 1 additive glow, 2 streak, 3 droplet
  add(o) { if (this.p.length >= this.max) this.p.shift(); this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: .05, gs: .1, life: 1, t: 0, r: Math.random() * 6.3, vr: (Math.random() - .5) * .8, k: 0, c: [.9, .85, .78], a: .3, g: 0, drag: .8, seed: Math.random() * 10, fi: .15, ...o }); }
  steam(pos, n = 1, o = {}) { const sp = o.spread ?? .02; for (let i = 0; i < n; i++) this.add({ x: pos.x + (Math.random() - .5) * sp, y: pos.y, z: pos.z + (Math.random() - .5) * sp, vy: .16 + Math.random() * .12, vx: (Math.random() - .5) * .04, vz: (Math.random() - .5) * .04, s: .02 + Math.random() * .02, gs: .06, life: 1.6 + Math.random(), a: .16, ...o }); }
  jet(pos, dir, n = 2, o = {}) { for (let i = 0; i < n; i++) this.add({ x: pos.x, y: pos.y, z: pos.z, vx: dir.x * 1.6 + (Math.random() - .5) * .3, vy: dir.y * 1.6 + (Math.random() - .5) * .3, vz: dir.z * 1.6 + (Math.random() - .5) * .3, s: .025, gs: .34, life: .7 + Math.random() * .4, a: .34, drag: 3, ...o }); }
  spark(pos, n = 10, c = [3, 1.7, .5], o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, e = Math.random() * 2.4 - .6, v = .3 + Math.random() * .7; this.add({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * v * .7, vy: e * v * .8 + .3, vz: Math.sin(a) * v * .7, s: .006 + Math.random() * .007, gs: -.004, life: .5 + Math.random() * .6, k: 1, c, a: 1, g: -1.6, drag: 1, fi: 0, ...o }); } }
  step(dt) {
    const P = this.p, A = this.A.array, B = this.B.array, C = this.C.array; let n = 0; const lampK = .25 + .75 * lit.lamp;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t >= p.life) P.splice(i, 1); }
    for (const p of P) {
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d + p.g * dt; if (p.k === 0) { p.vx += Math.sin(p.seed * 9 + p.t * 2.3) * .06 * dt; p.vy += .05 * dt; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.gs * dt; p.r += p.vr * dt;
      const q = p.t / p.life, a = p.a * clamp(q / Math.max(p.fi, 1e-3)) * (1 - q) * (p.k === 0 ? 1.4 : 1); const j = n * 4; A[j] = p.x; A[j + 1] = p.y; A[j + 2] = p.z; A[j + 3] = Math.max(p.s, .001); B[j] = p.k === 2 ? Math.atan2(-p.vx, p.vy) : p.r; B[j + 1] = p.k; B[j + 2] = q; B[j + 3] = p.seed; const m = p.k === 0 ? lampK : 1; C[j] = p.c[0] * m; C[j + 1] = p.c[1] * m; C[j + 2] = p.c[2] * m; C[j + 3] = a; n++;
    } this.g.instanceCount = n; for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
export function dust(sc, n = 900) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 7 - 3.5; p[i * 3 + 1] = Math.random() * 3.6 + .6; p[i * 3 + 2] = 1.8 - Math.random() * 10; s[i] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, k: S.dustK = { value: 1 }, px: S.dustPx = { value: 1 } }, vertexShader: `attribute float s; uniform float uTime,px; varying float a; void main(){ vec3 p=position; p.x+=sin(uTime*.13+s*40.)*.35; p.y=.5+mod(p.y+uTime*(.012+.02*s)+sin(uTime*.2+s*70.)*.08,3.6); p.z+=cos(uTime*.11+s*90.)*.3; vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=px*(1.2+2.2*s)*2.6/max(.4,-q.z); a=(.35+.65*sin(uTime*(.5+s)+s*50.))*smoothstep(.3,1.2,-q.z); }`, fragmentShader: `varying float a; uniform float k; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.78,.52)*max(a,0.)*smoothstep(1.,.0,r)*.24*k,1.); }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 7; sc.add(o); return o;
}
export function contactShadow(sc, r = .08) { S.csTex ||= canvasTex(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.85)'); q.addColorStop(.45, 'rgba(0,0,0,.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); }); const m = new THREE.Mesh(S.csGeo ||= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), S.csMat ||= new THREE.MeshBasicMaterial({ map: S.csTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.scale.setScalar(r); m.renderOrder = 1; sc.add(m); return m; }
