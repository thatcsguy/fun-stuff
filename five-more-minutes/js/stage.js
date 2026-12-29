// The paper park: flat painted cels standing about in real depth, a few dozen instanced draws. From Theo's stage, made light enough for a phone.
// World: x right, y up, z = -(distance ahead of the boy). A cel faces the camera (+z) until it is turned.
//   cut   card with a hard edge          tile  repeats, no edge (floors, walls, sides)
//   soft  shadows, smoke, light washes   glow  adds light           pop  full colour: the film does not print it
import {
  AddEquation, CustomBlending, DoubleSide, DynamicDrawUsage, GLSL3, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, NoColorSpace,
  OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RawShaderMaterial, RepeatWrapping, Scene, Texture, Vector2, Vector3, Vector4, ZeroFactor, DataTexture, RGBAFormat,
} from '../lib/three.module.js';

const VS = `
in vec3 position; in vec2 uv; in mat4 instanceMatrix; in vec4 aA, aB, aC;
uniform mat4 projectionMatrix, viewMatrix; uniform vec2 uGrid, uSize, uBend; uniform float uTime, uRoll;
out vec2 vUv, vLocal; out vec3 vW; flat out vec4 vA, vB; out float vFar, vNear;
void main(){
  vA=aA; vB=aB; vec2 q=uv; vec3 p=position;
  float k=aB.y; if(k!=0.){ float h=k>0.?1.-uv.y:uv.y; p.z+=abs(k)*sin(aC.w+uv.x*7.+uTime*1.6)*h; } // cloth from its foot, leaves from their tips
#ifdef TILE
  vUv=vec2(q.x*aC.x,1.-q.y*aC.y-aC.z);
#else
  vec2 c=vec2(mod(aA.x,uGrid.x),floor(aA.x/uGrid.x)); vUv=vec2(q.x+c.x,1.-q.y+c.y)/uGrid;
#endif
  vLocal=uv*uSize; vec4 w=instanceMatrix*vec4(p,1.); vW=w.xyz;
  vec4 v=viewMatrix*w; float d=max(0.,-w.z); vFar=d;
  // the park rolls over hills and round corners; the rules never know
  w.x+=uBend.x*d*d; w.y+=uBend.y*d*d; if(uRoll!=0.){ float a=uRoll*smoothstep(0.,60.,d); w.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*(w.xy-vec2(0.,1.))+vec2(0.,1.); }
  vNear=-v.z; gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FS = `precision highp float; precision highp sampler2D;
in vec2 vUv, vLocal; in vec3 vW; flat in vec4 vA, vB; in float vFar, vNear; out vec4 o;
uniform sampler2D map, uNoise; uniform float uAspect; uniform vec4 uSpot; uniform vec3 uGloom, uKey, uHaze; uniform vec2 uTexel, uFar, uGrid, uSize;
void main(){
  vec4 c=texture(map,vUv); float lens=smoothstep(.7,2.1,vNear); // what brushes past the lens dissolves
#ifdef CUT
  float a=clamp((c.a-.5)/max(fwidth(c.a),.08)+.5,0.,1.)*lens; if(a<.06) discard; vec3 col=c.rgb/max(c.a,.02);
#elif defined(TILE)
  float a=1.; vec3 col=c.rgb;
#else
  float a=c.a; if(a<.004) discard; vec3 col=c.rgb/max(a,.004); a*=lens;
#endif
#ifdef GLOW
  o=vec4(col*a*vA.y*(1.-smoothstep(uFar.x,uFar.y,vFar)*.7),0.); return;
#endif
#ifdef POP
  a*=clamp(vA.w>0.?1.-vA.w:1.,0.,1.); o=vec4(col*a*vA.y,a); return;
#endif
  float paint=vA.z;
#ifdef CUT
  if(paint>0.){ float e=c.a-texture(map,vUv+vec2(-.022,-.026)/uSize/uGrid).a; col=mix(col,vec3(1.,.95,.84),clamp(e,0.,1.)*.5); } // the lit edge of the card
#endif
  if(paint>0.){ vec2 p=vLocal*.11+vB.zz*.37; vec3 n=vec3(texture(uNoise,p*.5).r,texture(uNoise,p*1.7).g,texture(uNoise,p*9.).b); col*=1.+paint*((n.x*.6+n.y*.4-.5)*.40+(n.z-.5)*.13); }
  // one follow spot, falling on the same place in the picture however deep the set is
  vec2 s=(gl_FragCoord.xy*uTexel-uSpot.xy)*vec2(uAspect,1.); float d=length(s)/uSpot.z;
  float spot=(1.-smoothstep(.94,1.05,d))*uSpot.w, halo=exp(-max(d-1.,0.)*3.)*.22*uSpot.w, lit=clamp(spot+halo,0.,1.);
  vec3 back=mix(col*uGloom,mix(col,vec3(1.,.93,.80),.10*spot)*uKey,lit);
  vec3 r=mix(back,col*uKey*(1.+.06*spot),1.-clamp(paint*1.4,0.,1.))*vA.y;
  float far=smoothstep(uFar.x,uFar.y,vFar); r=mix(r,uHaze,clamp(vB.x+far*.9,0.,.94)*(1.-lit*.25));
#ifdef SOFT
  o=vec4(r*a*(1.-far*.8),a*(1.-far*.8));
#else
  o=vec4(r,a);
#endif
}`;

let blobs = 0;
/** One piece of card. (x, y, z): z is metres further on than its group. */
export class Cel {
  constructor(batch, x, y, z, o = {}) {
    this.batch = batch; this.x = x; this.y = y; this.z = z; this.on = true;
    this.yaw = o.yaw ?? 0; this.tilt = o.tilt ?? 0; this.roll = o.roll ?? 0; this.sx = o.sx ?? o.scale ?? 1; this.sy = o.sy ?? o.scale ?? 1;
    this.cell = o.cell ?? 0; this.gain = o.gain ?? 1; this.paint = o.paint ?? 0; this.fade = o.fade ?? 0; this.haze = o.haze ?? 0; this.bend = o.bend ?? 0;
    this.tx = o.tx ?? 1; this.ty = o.ty ?? 1; this.oy = o.oy ?? 0; this.phase = o.phase ?? (blobs = (blobs * 7 + 3) % 97) * 0.13; this.act = o.act ?? null; this.fps = o.fps ?? 0; this.from = o.from ?? 0; this.count = o.count ?? batch.sheet.n;
  }
}
/** All the copies of one cel. */
class Batch {
  constructor(stage, sheet, kind, geo, order) {
    this.sheet = sheet; this.kind = kind; this.geo = geo; this.scene = stage.scene; this.order = order; this.n = 0; this.room = 0; this.used = 0;
    const solid = kind === 'cut' || kind === 'tile';
    this.mat = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VS, fragmentShader: FS, defines: { [kind.toUpperCase()]: 1 }, side: DoubleSide,
      uniforms: { ...stage.u, map: { value: sheet.tex }, uGrid: { value: new Vector2(sheet.cols, Math.ceil(sheet.n / sheet.cols)) }, uSize: { value: new Vector2(sheet.w, sheet.h) } },
      transparent: !solid, depthWrite: solid, alphaToCoverage: kind === 'cut', blending: CustomBlending, blendEquation: AddEquation,
      // the picture's alpha says how much of it the film prints: 1 all of it, 0 none (pop)
      blendSrc: OneFactor, blendDst: solid ? ZeroFactor : kind === 'glow' ? OneFactor : OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: kind === 'pop' ? OneMinusSrcAlphaFactor : OneFactor });
    this.grow(8);
  }
  grow(k) {
    const old = this.mesh, g = this.geo.clone(), A = (m) => { const q = new InstancedBufferAttribute(new Float32Array(k * m), m); q.setUsage(DynamicDrawUsage); return q; }, a = A(4), b = A(4), c = A(4);
    g.setAttribute('aA', a); g.setAttribute('aB', b); g.setAttribute('aC', c);
    const m = new InstancedMesh(g, this.mat, k); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = this.order; m.count = 0;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); a.array.set(this.a.array); b.array.set(this.b.array); c.array.set(this.c.array); this.scene.remove(old); old.geometry.dispose(); old.dispose(); }
    this.mesh = m; this.a = a; this.b = b; this.c = c; this.room = k; this.scene.add(m);
  }
  put(q, gx, gy, gz) {
    if (this.n >= this.room) this.grow(this.room * 2);
    const i = this.n++, e = this.mesh.instanceMatrix.array, j = i * 16, s = this.sheet, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), cx = Math.cos(q.tilt), sx = Math.sin(q.tilt), cz = Math.cos(q.roll), sz = Math.sin(q.roll);
    const xx = cy * cz + sy * sx * sz, xy = cx * sz, xz = -sy * cz + cy * sx * sz, yx = -cy * sz + sy * sx * cz, yy = cx * cz, yz = sy * sz + cy * sx * cz;
    const w = s.w * q.sx, h = s.h * q.sy, ox = (s.w / 2 - s.ax) * q.sx, oy = (s.h / 2 - s.ay) * q.sy;
    e[j] = xx * w; e[j + 1] = xy * w; e[j + 2] = xz * w; e[j + 3] = 0; e[j + 4] = yx * h; e[j + 5] = yy * h; e[j + 6] = yz * h; e[j + 7] = 0; e[j + 8] = sy * cx; e[j + 9] = -sx; e[j + 10] = cy * cx; e[j + 11] = 0;
    e[j + 12] = gx + q.x + xx * ox + yx * oy; e[j + 13] = gy + q.y + xy * ox + yy * oy; e[j + 14] = gz - q.z + xz * ox + yz * oy; e[j + 15] = 1;
    const a = this.a.array, b = this.b.array, c = this.c.array, k = i * 4, n = s.n;
    a[k] = ((Math.floor(q.cell) % n) + n) % n; a[k + 1] = q.gain; a[k + 2] = q.paint; a[k + 3] = q.fade; b[k] = q.haze; b[k + 1] = q.bend; b[k + 2] = q.phase; b[k + 3] = 0; c[k] = q.tx; c[k + 1] = q.ty; c[k + 2] = q.oy; c[k + 3] = q.phase * 9;
  }
  flush() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return;
    for (const [q, m] of [[this.mesh.instanceMatrix, 16], [this.a, 4], [this.b, 4], [this.c, 4]]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * m); q.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mat.dispose(); }
}
/** Cels that belong together: a stretch of scenery, one obstacle. `s` is where along the run its origin is. */
export class Group {
  constructor(stage, s = 0, x = 0, y = 0) { this.stage = stage; this.s = s; this.x = x; this.y = y; this.cels = []; this.on = true; }
  /** place('name', x, y, z, { kind, order, ... }): put a cel into the group. */
  place = (name, x, y, z, o = {}) => { const c = new Cel(this.stage.batch(name, o.kind ?? (name.endsWith('_pop') ? 'pop' : 'cut'), o.order, o.long), x, y, z, o); this.cels.push(c); return c; };
}

export class Stage {
  constructor() {
    this.scene = new Scene(); this.sheets = new Map(); this.batches = new Map(); this.groups = new Set(); this.missing = new Set(); this.queue = []; this.tiles = new Set();
    this.flat = new PlaneGeometry(1, 1); this.strip = new PlaneGeometry(1, 1, 8, 8);
    const px = new Uint8Array(256 * 256 * 4); let s = 77; for (let i = 0; i < px.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; px[i] = s >> 16; }
    this.noise = new DataTexture(px, 256, 256, RGBAFormat); this.noise.wrapS = this.noise.wrapT = RepeatWrapping; this.noise.minFilter = LinearMipmapLinearFilter; this.noise.magFilter = LinearFilter; this.noise.generateMipmaps = true; this.noise.needsUpdate = true;
    this.u = { uTime: { value: 0 }, uAspect: { value: 1 }, uSpot: { value: new Vector4(0.5, 0.35, 0.3, 1) }, uGloom: { value: new Vector3(0.45, 0.6, 0.6) }, uKey: { value: new Vector3(1, 1, 1) }, uHaze: { value: new Vector3(0.1, 0.25, 0.27) }, uTexel: { value: new Vector2(1, 1) }, uFar: { value: new Vector2(45, 130) }, uBend: { value: new Vector2(0, -0.0008) }, uRoll: { value: 0 }, uNoise: { value: this.noise } };
  }
  /** Loads a baked set (assets/art/<set>.json). Names are shared by the whole park, so a ride's begin with its own letters. */
  async load(set, base = './assets/art/') {
    const list = await (await fetch(`${base}${set}.json`)).json();
    await Promise.all(Object.entries(list).map(async ([name, m]) => {
      if (this.sheets.has(name)) return;
      const blob = await (await fetch(base + (m.file.includes('/') ? m.file : `${set}/${m.file}`))).blob();
      this.sheet(name, await createImageBitmap(blob, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }), m, set);
    }));
  }
  sheet(name, image, m, set = '') {
    const tex = new Texture(image); tex.colorSpace = NoColorSpace; tex.flipY = false; tex.premultiplyAlpha = false; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter; tex.needsUpdate = true;
    const s = { name, set, tex, w: m.w, h: m.h, ax: m.ax, ay: m.ay, n: m.n, cols: m.cols ?? m.n }; if (this.tiles.has(name)) tex.wrapS = tex.wrapT = RepeatWrapping; this.sheets.set(name, s); this.queue.push(s); return s;
  }
  /** Pictures go to the graphics card one a frame, before they are wanted. first: all of them at once, while nothing moves. */
  ahead(r) { const s = this.queue.shift(); if (s && this.sheets.get(s.name) === s) { r.initTexture(s.tex); if (s.set !== 'cast' && s.tex.image.close) { s.px = s.tex.image.width * s.tex.image.height; s.tex.image.close(); s.gone = true; } } } // the card has it: one copy is enough
  first(r) { while (this.queue.length) this.ahead(r); }
  /** Gives back a set's pictures. Its groups must be gone. */
  drop(set) { for (const [k, b] of this.batches) if (b.sheet.set === set) { b.dispose(); this.batches.delete(k); } for (const [k, s] of this.sheets) if (s.set === set) { s.tex.dispose(); s.tex.image?.close?.(); this.sheets.delete(k); } }
  batch(name, kind, order = { cut: 0, tile: 5, soft: 50, pop: 55, glow: 60 }[kind], long = kind === 'tile') {
    const id = `${name}/${kind}/${order}/${+long}`; let b = this.batches.get(id); if (b) return b;
    let s = this.sheets.get(name);
    if (!s) { if (!this.missing.has(name)) { this.missing.add(name); console.warn('no cel called', name); } s = this.blank ??= (() => { const c = new OffscreenCanvas(8, 8), x = c.getContext('2d'); x.fillStyle = '#d23e22'; x.fillRect(0, 0, 8, 8); x.fillStyle = '#fbeed2'; x.fillRect(0, 0, 4, 4); x.fillRect(4, 4, 4, 4); return this.sheet('?', c, { w: 1, h: 1, ax: 0.5, ay: 0, n: 1 }); })(); }
    if (kind === 'tile' && s.gone && s.tex.wrapS !== RepeatWrapping) console.warn('assets/art/tiles.json lacks', name); else if (kind === 'tile' && s.tex.wrapS !== RepeatWrapping) { this.tiles.add(name); s.tex.wrapS = s.tex.wrapT = RepeatWrapping; s.tex.needsUpdate = true; }
    b = new Batch(this, s, kind, long ? this.strip : this.flat, order); this.batches.set(id, b); return b;
  }
  group(s = 0, x = 0, y = 0) { const g = new Group(this, s, x, y); this.groups.add(g); return g; }
  remove(g) { this.groups.delete(g); }
  /** Poses everything for this moment. now: { t, f8, f12, f24, beat, s, ... } */
  pose(now) {
    for (const b of this.batches.values()) b.n = 0; let count = 0;
    for (const g of this.groups) {
      if (!g.on) continue; const z = now.s - g.s; g.act?.(g, now);
      for (const c of g.cels) { if (c.fps) c.cell = c.from + (Math.floor(now.t * c.fps + c.phase * 7) % c.count); if (c.act) c.act(c, now); if (c.on) { c.batch.put(c, g.x, g.y, z); count++; } }
    }
    for (const b of this.batches.values()) b.flush(); this.count = count;
  }
}
