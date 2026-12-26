// Dark flood water. A flat mesh becomes a mirror for the lamps above it and a murky window onto what lies below.
//
//   const w = makeWater(mesh, ctx, opts)      ctx = { renderer, scene, camera, quality [, stage] }
//   w.update(dt, t)                           every frame, before the scene is rendered
//   w.splash(point, strength)                 one ring; w.touch(point, radius, strength) for a continuous push
//   w.pour(from, to, dt)                      call while the robot's light stream is on: it dimples the water it crosses
//   w.follow(object3D, { radius })            anything that dips in or skims the surface leaves rings; returns a function that stops it
//   w.set({ rain, chop, clarity, reflect })   any option, any time
//   opts.lamps / w.set({ lamps })             low tier: the lamps to draw as streaks, [{ p, k 0..1, c?, size? }] or a function returning that;
//                                             left out, they are read from ctx.game.zone, else from stage.glow
//
// How it works. The water draws first of all transparent things, so the opaque scene is already in the frame buffer: that
// colour and depth are copied (a blit, no second scene pass) and looked up with refraction, depth fog and caustics.
// The mirror is a planar reflection at reduced size with its own depth, so each reflection wavers by how far its object
// really is. The ripple slopes the pixel cannot resolve become a spread of samples along the line of sight, which is what
// draws a lamp out into a long streak. Rings are a small wave simulation that travels with the camera.
// It writes depth, so ambient occlusion, volumetric light and bloom treat it as any other surface.
import * as THREE from 'three';
import { now } from './slice.js';
import { G, HAZE, HASH, mulberry, clamp } from './glsl.js';

const MAX_LAMP = 16;
const TIERS = {
  low: { refl: 0, taps: 0, lamps: 16, sim: 256, span: 40, mip: false, halos: 1, layers: 2 },
  med: { cull: .022, refl: .42, taps: 6, sim: 256, span: 36, mip: true, halos: 1, layers: 3 },
  high: { cull: .015, refl: .5, taps: 11, sim: 512, span: 48, mip: true, halos: 1, layers: 3 },
};
const tierOf = (q) => { const n = typeof q === 'string' ? q : q && (q.name || q.id); if (TIERS[n]) return n; if (q && q.msaa !== undefined) return q.msaa >= 4 ? 'high' : q.msaa > 0 ? 'med' : 'low'; return 'med'; };
const MAX_GLOW = 10, MAX_TOUCH = 12;
const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };

// Tileable ripples: a sum of sines on whole wave numbers. RG slope, B slope squared (its mip average says how rough the
// unresolved part is), A height.
const floats = (r) => r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
let waveTex = null;
const waves = (r) => now(wavesS(r));
export function* wavesS(renderer, n = 256) { // made once, for all water
  if (waveTex) return waveTex;
  const rnd = mulberry(23), W = [], out = new Uint16Array(n * n * 4), sx = new Float32Array(n * n), sy = new Float32Array(n * n), hh = new Float32Array(n * n);
  for (let i = 0; i < 54; i++) { const k = 2 + 26 * Math.pow(rnd(), 1.7), a = rnd() * 6.2832, x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k), l = Math.hypot(x, y); if (l < 1) continue; W.push([x, y, Math.pow(l, -1.55), rnd() * 6.2832]); }
  const tab = new Float32Array(4096); for (let i = 0; i < 4096; i++) tab[i] = Math.sin(i / 4096 * 6.283185);
  for (const [x, y, a, p] of W) { yield; const p0 = p / 6.283185 * 4096; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const f = ((x * i + y * j) / n * 4096 + p0) & 4095, s = tab[f], c = tab[(f + 1024) & 4095], o = j * n + i; hh[o] += a * s; sx[o] += a * x * c; sy[o] += a * y * c; } }
  let q = 0; for (let i = 0; i < n * n; i++) q += sx[i] * sx[i] + sy[i] * sy[i]; q = 1 / Math.sqrt(q / (n * n)); const h = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < n * n; i++) { if ((i & 8191) === 0) yield; const a = sx[i] * q, b = sy[i] * q; out[i * 4] = h(a); out[i * 4 + 1] = h(b); out[i * 4 + 2] = h(a * a + b * b); out[i * 4 + 3] = h(hh[i]); }
  const t = waveTex = new THREE.DataTexture(out, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  // a card that cannot draw into float pictures cannot make their smaller copies either: they are made here
  if (renderer && !floats(renderer)) { t.generateMipmaps = false; const g = THREE.DataUtils.fromHalfFloat, M = t.mipmaps = [{ data: out, width: n, height: n }]; for (let m = n >> 1, A = Float32Array.from(out, g); m >= 1; m >>= 1) { const B = new Float32Array(m * m * 4), w = m * 2; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let k = 0; k < 4; k++) { const i = (y * 2 * w + x * 2) * 4 + k; B[(y * m + x) * 4 + k] = (A[i] + A[i + 4] + A[i + w * 4] + A[i + w * 4 + 4]) / 4; } M.push({ data: Uint16Array.from(B, h), width: m, height: m }); A = B; } }
  return t;
}

const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// ---- rings ---------------------------------------------------------------------------------------------------------
class Ripples {
  constructor(renderer, n, span) {
    this.r = renderer; this.n = n; this.span = span; this.cell = span / n; this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(n, n, HF)); this.i = 0; this.ox = this.oz = 0; this.acc = 0; this.quiet = 99; this.list = [];
    this.u = { tH: { value: null }, uN: { value: n }, uShift: { value: new THREE.Vector2() }, uO: { value: new THREE.Vector3() }, uT: { value: Array.from({ length: MAX_TOUCH }, () => new THREE.Vector4()) }, uC: { value: 0 } };
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tH; uniform float uN, uC; uniform vec2 uShift; uniform vec3 uO; uniform vec4 uT[${MAX_TOUCH}];
      vec2 at(vec2 u){ return any(greaterThan(abs(u - .5), vec2(.5))) ? vec2(0.) : textureLod(tH, u, 0.).rg; }
      void main(){ float e = 1. / uN; vec2 u = vUv + uShift, c = at(u);
        float l = at(u + vec2(e, 0.)).r + at(u - vec2(e, 0.)).r + at(u + vec2(0., e)).r + at(u - vec2(0., e)).r, d = at(u + e).r + at(u - e).r + at(u + vec2(e, -e)).r + at(u + vec2(-e, e)).r;
        float lap = (l * 4. + d - 20. * c.r) / 6., v = (c.r - c.g) * .9925, h = c.r + v + uC * lap; h *= .9988;
        vec2 w = uO.xy + vUv * uO.z;
        for (int i = 0; i < ${MAX_TOUCH}; i++) { if (uT[i].w == 0.) continue; vec2 q = (w - uT[i].xy) / uT[i].z; float s = dot(q, q); if (s < 9.) h -= uT[i].w * (1. - s) * exp(-s); }
        vec2 b = smoothstep(vec2(.5), vec2(.44), abs(vUv - .5)); float k = b.x * b.y; gl_FragColor = vec4(clamp(h, -.6, .6) * k, c.r * k, 0., 1.); }` });
  }
  touch(x, z, r, k) { if (this.list.length < 64) this.list.push([x, z, Math.max(r, this.cell * 1.3), k]); this.quiet = 0; }
  get on() { return this.quiet < 14; }
  update(dt, cx, cz) {
    this.quiet += dt; if (!this.on) { this.live = false; return; }
    const c = this.cell, nx = Math.round((cx - this.span / 2) / c) * c, nz = Math.round((cz - this.span / 2) / c) * c, r = this.r, old = r.getRenderTarget(), ac = r.autoClear;
    r.autoClear = false; if (!this.live) { this.live = true; this.ox = nx; this.oz = nz; this.acc = 0; r.setClearColor(0, 1); for (const t of this.rt) { r.setRenderTarget(t); r.clear(true, false, false); } }
    this.acc = Math.min(this.acc + dt, .05); const h = 1 / 60, u = this.u; u.uC.value = Math.min(.45, Math.pow(1.35 * h / c, 2)); let first = true; quad.material = this.m;
    while (this.acc >= h) {
      this.acc -= h; if (first) { u.uShift.value.set((nx - this.ox) / this.span, (nz - this.oz) / this.span); this.ox = nx; this.oz = nz; first = false; } else u.uShift.value.set(0, 0);
      for (let i = 0; i < MAX_TOUCH; i++) { const q = this.list.shift(); q ? u.uT.value[i].set(...q) : u.uT.value[i].set(0, 0, 1, 0); }
      u.uO.value.set(this.ox, this.oz, this.span); u.tH.value = this.rt[this.i].texture; this.i ^= 1; r.setRenderTarget(this.rt[this.i]); r.render(quadScene, quadCam);
    }
    r.setRenderTarget(old); r.autoClear = ac;
  }
  dispose() { this.rt.forEach((t) => t.dispose()); this.m.dispose(); }
}

// ---- one per scene and water level: the mirror, the rings, the frame copy --------------------------------------------
const hubs = new WeakMap(), hooked = new WeakSet();
// The mirror is drawn just before the scene, not from inside it: a render within a render has its own set of lights in three, and
// every lit material would have to look its program up again twice a frame (that cost more script time than all the rest of the frame).
function hook(scene) {
  if (hooked.has(scene)) return; hooked.add(scene); const old = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, cam, rt) { old.call(this, r, s, cam, rt); const L = hubs.get(scene); if (L) for (const h of L) if (cam === h.ctx.camera && rt && h.mdirty) h.early(r, scene, cam, rt); };
}
class Hub {
  constructor(ctx, level, tier) {
    this.ctx = ctx; this.level = level; this.tier = { ...TIERS[tier] }; this.name = tier; this.meshes = []; this.dirty = this.need = true; this.scanT = 0; this.hide = []; this.followers = []; this.k = 0;
    const T = this.tier; this.rip = new Ripples(ctx.renderer, T.sim, T.span); this.vcam = new THREE.PerspectiveCamera(); this.vcam.matrixAutoUpdate = this.vcam.matrixWorldAutoUpdate = false;
    this.u = { uGrab: { value: null }, uGrabD: { value: null }, uHasGrab: { value: 0 }, uRefl: { value: null }, uReflD: { value: null }, uReflRes: { value: new THREE.Vector2(1, 1) }, uReflVP: { value: new THREE.Matrix4() }, uReflInv: { value: new THREE.Matrix4() }, uHasRefl: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) }, uPz: { value: new THREE.Vector2() }, uRev: { value: 0 }, uCamF: { value: new THREE.Vector3() }, uRip: { value: null }, uRipO: { value: new THREE.Vector4() },
      uGlowP: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector4(0, 0, 0, 1)) }, uGlowC: { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector3()) } };
    this.u.uLampP = { value: Array.from({ length: MAX_LAMP }, () => new THREE.Vector4(0, 0, 0, .2)) }; this.u.uLampC = { value: Array.from({ length: MAX_LAMP }, () => new THREE.Vector3()) }; this.near = []; this.pickT = 0;
    const st = ctx.stage || (ctx.game && ctx.game.stage); if (st && st.glow) { this.u.uGlowP = st.glow.pos; this.u.uGlowC = st.glow.col; }
  }
  update(dt) {
    const e = this.ctx.camera.matrixWorld.elements, F = -1, half = this.tier.span * .30, l = Math.hypot(e[8], e[10]) || 1;
    for (const f of this.followers) this.follow(f, dt);
    this.rip.update(dt, e[12] + F * e[8] / l * half, e[14] + F * e[10] / l * half);
    const r = this.rip; this.u.uRip.value = r.rt[r.i].texture; this.u.uRipO.value.set(r.ox, r.oz, 1 / r.span, r.live ? 1 : 0); this.dirty = this.mdirty = true; this.scanT -= dt; if (this.tier.lamps || this.reflect === false) this.pick(dt);
  }
  // The lamps nearest the camera, for tiers that draw reflections of light by formula instead of with a mirror pass.
  lampList() {
    const L = typeof this.lamps === 'function' ? this.lamps() : this.lamps; if (L) return L; const z = this.ctx.game && this.ctx.game.zone; if (!z || !z.light) return null;
    if (!this.zl || this.zl.z !== z) { const chain = [].concat(...Object.values(z.chains || {})); this.zl = { z, all: Object.values(z.light).concat(chain) }; } return this.zl.all;
  }
  pick(dt) {
    const P = this.u.uLampP.value, C = this.u.uLampC.value, all = this.lampList();
    if (!all) { const gp = this.u.uGlowP.value, gc = this.u.uGlowC.value; for (let i = 0; i < MAX_LAMP; i++) { if (i < gp.length) { P[i].set(gp[i].x, gp[i].y, gp[i].z, .16); C[i].copy(gc[i]); } else C[i].set(0, 0, 0); } return; }
    const power = (l) => (l.off ? 0 : l.k !== undefined ? l.k : l.state !== undefined ? l.state * (l.def && l.def.haloK || .8) : 0), e = this.ctx.camera.matrixWorld.elements;
    this.pickT -= dt; if (this.pickT <= 0) { this.pickT = .25; const s = []; for (const l of all) { const k = power(l); if (k < .02 || !l.p) continue; const d = Math.hypot(l.p.x - e[12], l.p.y - e[13], l.p.z - e[14]); if (d < 140) s.push([d / Math.sqrt(k), l]); } s.sort((a, b) => a[0] - b[0]); const want = s.slice(0, MAX_LAMP).map((q) => q[1]); this.near = this.near.filter((q) => want.includes(q.l) || q.k > .01); for (const l of want) if (this.near.length < MAX_LAMP && !this.near.some((q) => q.l === l)) this.near.push({ l, k: 0 }); this.want = want; }
    const f = 1 - Math.exp(-dt * 6); for (let i = 0; i < MAX_LAMP; i++) { const q = this.near[i]; if (!q) { C[i].set(0, 0, 0); continue; } q.k += ((this.want.includes(q.l) ? power(q.l) : 0) - q.k) * f; const c = q.l.col || q.l.c || WARM; P[i].set(q.l.p.x, q.l.p.y, q.l.p.z, q.l.size || .22); C[i].set(c.r * q.k, c.g * q.k, c.b * q.k); }
  }
  // rings from a moving thing: bow and wake while it is close to the surface, a splash as it goes through
  follow(f, dt) {
    const o = f.o; if (!o.visible) { f.y = null; return; } const p = f.p.setFromMatrixPosition(o.matrixWorld), R = typeof f.radius === 'function' ? f.radius() : f.radius, y = p.y - this.level, d = f.y === null ? 0 : (y - f.y) / Math.max(dt, .001), hv = f.y === null ? 0 : Math.hypot(p.x - f.x, p.z - f.z) / Math.max(dt, .001);
    if (f.y !== null && Math.abs(y) < R * 1.15) { const near = 1 - Math.abs(y) / (R * 1.15), v = clamp(hv * .5 + Math.abs(d), 0, 4); if (v > .05) this.rip.touch(p.x + (Math.random() - .5) * R * .5, p.z + (Math.random() - .5) * R * .5, R * .55, .011 * near * v * Math.min(1, R * 2) * (d < 0 ? 1 : -1)); }
    if (f.y !== null && f.y * y < 0) this.rip.touch(p.x, p.z, R * .7, clamp(Math.abs(d) * .05, .02, .16)); f.x = p.x; f.z = p.z; f.y = y;
  }
  // What the mirror can do without, looked at twice a second. A lamp that burns is never left out, however small: its streak is what the water is for.
  // Left out: motes; whatever says so; fine kit and the backs of glass; what lies under the water; things too small to notice; small stuff far off; and dark things
  // the water could only show at a steep angle, where it reflects a twenty-fifth of the light (the top of the tower, seen from its foot).
  scan() {
    this.hide.length = 0; this.scanT = .5; const c = this.ctx.camera.matrixWorld.elements, k = this.tier.cull || 0, S = new THREE.Sphere(), B = new THREE.Box3(), up = c[13] - this.level, put = (o) => { this.hide.push(o); };
    this.ctx.scene.traverse((o) => { const ud = o.userData; if ((o.isPoints && !ud.reflect) || ud.noReflect) { put(o); return; } if (!o.isMesh || !o.visible || !k || ud.reflect) return; const m = [].concat(o.material)[0], g = o.geometry;
      if (ud.lod === 'high' || /^kit_fine_|^glass_far$|^lens_far_faces$/.test(o.name)) { put(o); return; } const E = o.matrixWorld.elements, here = Math.hypot(E[12] - c[12], E[13] - c[13], E[14] - c[14]); if (o.isSkinnedMesh && /^(eyes|lids)$/.test(o.name) && here > 2.2) { put(o); return; }
      if (o.isInstancedMesh || o.isSkinnedMesh || !o.frustumCulled) return; if (this.skip && this.skip.test(m.name)) { put(o); return; } if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); S.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); B.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
      if (B.max.y < this.level + .02) { put(o); return; } const d = Math.hypot(S.center.x - c[12], S.center.y - c[13], S.center.z - c[14]); if (m.emissive && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * m.emissiveIntensity > .01 && !/^(moss|inlay)$/.test(m.name)) return;
      if (m.name === 'glass' && m.transparent || S.radius < k * d) { put(o); return; } const nx = Math.max(B.min.x - c[12], c[12] - B.max.x, 0), nz = Math.max(B.min.z - c[14], c[14] - B.max.z, 0), near = Math.hypot(nx, nz); if (near > 90 && /^(leaf|bark|moss|moss_light|copper2|scales|shadowplay|iron)$/.test(m.name)) { put(o); return; }
      if (near > 12) { const fx = Math.max(Math.abs(B.min.x - c[12]), Math.abs(B.max.x - c[12])), fz = Math.max(Math.abs(B.min.z - c[14]), Math.abs(B.max.z - c[14])); if (B.min.y - this.level + up > .70 * Math.hypot(fx, fz)) put(o); else if (B.min.y - this.level > 15) { const p = g.attributes.position, n = Math.max(1, p.count / 90 | 0); let q = 9; for (let i = 0; i < p.count; i += n) { V6.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); q = Math.min(q, (V6.y - this.level + up) / Math.hypot(V6.x - c[12], V6.z - c[14])); } if (q > .66) put(o); /* its box is wider than it is */ } } });
  }
  // called from the first water mesh drawn in a frame, by then the camera is final
  prepare(renderer, scene, camera) {
    if (!this.dirty) return; this.dirty = false; const rt = renderer.getRenderTarget(), u = this.u, gl = renderer.getContext(), rev = renderer.state.buffers.depth.getReversed();
    if (rev && !camera.reversedDepth) { camera._reversedDepth = true; camera.updateProjectionMatrix(); }
    const e = camera.projectionMatrix.elements, w = camera.matrixWorld.elements; u.uPz.value.set(e[10], e[14]); u.uRev.value = rev ? 1 : 0; u.uCamF.value.set(-w[8], -w[9], -w[10]); this.grab(renderer, gl, rt);
    this.seen = true; if (!(this.tier.refl > 0 && this.reflect !== false)) u.uHasRefl.value = 0;
  }
  early(renderer, scene, camera, rt) { // nothing to do while no water is on screen
    this.mdirty = false; const on = this.seen && this.tier.refl > 0 && this.reflect !== false; this.seen = false; if (!on) return; const z = this.ctx.game && this.ctx.game.zone, sun = z && z.sun && z.sun.shadow; const w = camera.matrixWorld.elements, v = this.vcam.position, f = this.u.uCamF.value, same = Math.hypot(w[12] - v.x, 2 * this.level - w[13] - v.y, w[14] - v.z) < .5 && -(f.x * w[8] + f.y * w[9] + f.z * w[10]) > .98; /* no cut since */ if (sun && sun.needsUpdate && this.u.uHasRefl.value && same && !this.held) { this.held = true; return; } /* never in the frame that also draws the sun's shadow: the last picture is one frame old, and is looked up from where it was taken */ this.held = false; const rev = renderer.state.buffers.depth.getReversed();
    if (rev && !camera.reversedDepth) { camera._reversedDepth = true; camera.updateProjectionMatrix(); } this.mirror(renderer, scene, camera, rt, rev);
  }
  grab(renderer, gl, rt) {
    const u = this.u, dt = rt && rt.depthTexture; if (!rt || !dt || dt.type !== THREE.FloatType || rt.texture.type !== THREE.HalfFloatType) { u.uHasGrab.value = 0; if (rt) u.uRes.value.set(rt.width, rt.height); return; }
    let g = this.g; if (!g || g.width !== rt.width || g.height !== rt.height) { if (g) { g.depthTexture.dispose(); g.dispose(); } const d = new THREE.DepthTexture(rt.width, rt.height, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; g = this.g = new THREE.WebGLRenderTarget(rt.width, rt.height, { ...HF, depthBuffer: true, depthTexture: d, minFilter: this.tier.mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: this.tier.mip }); renderer.initRenderTarget(g); }
    const P = renderer.properties, s = P.get(rt), src = rt.samples > 0 && s.__webglMultisampledFramebuffer ? s.__webglMultisampledFramebuffer : s.__webglFramebuffer, dst = P.get(g).__webglFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst); gl.blitFramebuffer(0, 0, rt.width, rt.height, 0, 0, rt.width, rt.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, src);
    if (this.tier.mip) { renderer.state.bindTexture(gl.TEXTURE_2D, P.get(g.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); renderer.state.unbindTexture(); }
    u.uGrab.value = g.texture; u.uGrabD.value = g.depthTexture; u.uHasGrab.value = 1; u.uRes.value.set(rt.width, rt.height);
  }
  mirror(renderer, scene, camera, rt, rev) {
    const u = this.u, size = rt || renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, Math.round((size.width || size.x) * this.tier.refl)), h = Math.max(2, Math.round((size.height || size.y) * this.tier.refl));
    if (camera.matrixWorld.elements[13] < this.level + .02) { u.uHasRefl.value = 0; return; }
    let m = this.m; if (!m || m.width !== w || m.height !== h) { if (m) { m.depthTexture.dispose(); m.dispose(); } const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; m = this.m = new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: true, depthTexture: d, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
    if (this.scanT <= 0) this.scan();
    // the camera mirrored in the water, then mirrored left to right so triangles keep their winding
    const v = this.vcam, S = M1.set(1, 0, 0, 0, 0, -1, 0, 2 * this.level, 0, 0, 1, 0, 0, 0, 0, 1), X = M2.makeScale(-1, 1, 1); v.matrixWorld.copy(S).multiply(camera.matrixWorld).multiply(X); v.matrixWorldInverse.copy(v.matrixWorld).invert(); v.matrix.copy(v.matrixWorld); v.position.setFromMatrixPosition(v.matrixWorld);
    v.near = camera.near; v.far = camera.far; v.fov = camera.fov; v.aspect = camera.aspect; v._reversedDepth = rev; v.layers.mask = camera.layers.mask;
    const P = v.projectionMatrix.copy(camera.projectionMatrix), p = P.elements; for (const i of [0, 4, 8, 12, 1, 5, 9, 13]) p[i] /= 1.12;   // a little wider, for ripples that look past the edge
    // slanted near plane at the water, so nothing below the surface shows in the mirror
    const C = V4.set(0, 1, 0, -(this.level - .015)).applyMatrix4(M3.copy(v.matrixWorld).transpose()), I = M4.copy(P).invert(), sx = Math.sign(C.x) || 1, sy = Math.sign(C.y) || 1, Q = V5.set(sx, sy, rev ? 0 : 1, 1).applyMatrix4(I), rq = p[3] * Q.x + p[7] * Q.y + p[11] * Q.z + p[15] * Q.w, a = rq / C.dot(Q);
    if (a > 0 && isFinite(a)) { const k = rev ? -a : 2 * a, s = rev ? 1 : -1; p[2] = s * p[3] + k * C.x; p[6] = s * p[7] + k * C.y; p[10] = s * p[11] + k * C.z; p[14] = s * p[15] + k * C.w; }
    v.projectionMatrixInverse.copy(P).invert(); u.uReflVP.value.multiplyMatrices(P, v.matrixWorldInverse); u.uReflInv.value.copy(u.uReflVP.value).invert(); u.uReflRes.value.set(w, h);
    const sm = renderer.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, ac = renderer.autoClear, was = this.hide.map((o) => o.visible), wm = this.meshes.map((o) => o.visible), all = hubs.get(scene) || [], mw = scene.matrixWorldAutoUpdate;
    this.hide.forEach((o) => { o.visible = false; }); for (const q of all) for (const o of q.meshes) { o.userData._v = o.visible; o.visible = false; }
    sm.autoUpdate = false; sm.needsUpdate = false; renderer.autoClear = true; scene.matrixWorldAutoUpdate = false; renderer.setRenderTarget(m); renderer.render(scene, v); renderer.setRenderTarget(rt); renderer.autoClear = ac; sm.autoUpdate = au; sm.needsUpdate = nu; scene.matrixWorldAutoUpdate = mw;
    this.hide.forEach((o, i) => { o.visible = was[i]; }); for (const q of all) for (const o of q.meshes) o.visible = o.userData._v; this.meshes.forEach((o, i) => { o.visible = wm[i]; });
    u.uRefl.value = m.texture; u.uReflD.value = m.depthTexture; u.uHasRefl.value = 1;
  }
  dispose() { this.rip.dispose(); for (const t of [this.g, this.m]) if (t) { t.depthTexture.dispose(); t.dispose(); } }
}
const WARM = new THREE.Color(1, .60, .28), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), M4 = new THREE.Matrix4(), V4 = new THREE.Vector4(), V5 = new THREE.Vector4(), V6 = new THREE.Vector3();

// ---- the surface ---------------------------------------------------------------------------------------------------
const FRAG = (T) => /* glsl */`precision highp float; varying vec3 vW;
uniform sampler2D uWave, uNoise, uGrab, uGrabD, uRefl, uReflD, uRip; uniform vec2 uRes, uReflRes, uPz; uniform float uRev, uHasGrab, uHasRefl, uTime, uRain, uChop, uClarity, uMirror; uniform vec4 uRipO; uniform vec3 uCamF, uDeep, uAbsorb;
uniform mat4 uReflVP, uReflInv, projectionMatrix; uniform vec4 uGlowP[${MAX_GLOW}]; uniform vec3 uGlowC[${MAX_GLOW}], uAmb; uniform vec4 uLampP[${MAX_LAMP}]; uniform vec3 uLampC[${MAX_LAMP}];
${HASH}${HAZE}
float viewZ(float d){ return uRev > .5 ? uPz.y / max(d + uPz.x, 1e-7) : uPz.y / min(d * 2. - 1. + uPz.x, -1e-7); }
vec3 dimmed(vec2 uv){ vec3 c = textureLod(uGrab, uv, 0.).rgb; float m = max(c.r, max(c.g, c.b)); return c * min(1., .30 / max(m, .001)); } // lamps are left out of the short march: they have streaks of their own
vec4 rainLayer(vec2 p, float t, float cell, float k){ // xy slope
  vec2 q = p / cell + k * 17.31, c = floor(q); float ph = h21(c + k * 7.7), T = t * (.9 + .5 * h21(c.yx + k)) + ph * 9., n = floor(T), f = T - n;
  vec3 h = h33(vec3(c, n + k * 3.)); if (h.z > uRain) return vec4(0.); vec2 o = .34 + .32 * h.xy, d = q - c - o; float r = length(d) + 1e-4, R = f * .33, x = (r - R) * 26.;
  float a = (1. - f) * (1. - f) * smoothstep(0., .05, f); return vec4(d / r * -sin(x * 1.7) * exp(-x * x * .5) * a, exp(-r * r * 260.) * smoothstep(.12, 0., f), 0.); }
vec3 mirrorAt(vec3 P, vec3 R, float d, vec2 prev, out vec2 uv){ vec4 c = uReflVP * vec4(P + R * d, 1.); uv = clamp(c.xy / c.w * .5 + .5, .002, .998); float sp = length((uv - prev) * uReflRes); return min(textureLod(uRefl, uv, clamp(log2(max(sp, 1.)) - .35, 0., 5.)).rgb, vec3(48.)); }
void main(){
  vec3 V = vW - cameraPosition; float dist = length(V); V /= dist; vec2 p = vW.xz; float t = uTime, foot = max(length(dFdx(p)), length(dFdy(p)));
  // slopes: slow long swells, finer ripples over them, patches of glass-calm between
  float calm = texture2D(uNoise, p * .011 + t * .0012).r, calm2 = texture2D(uNoise, p * .047 - t * .003).b; float amp = (mix(.010, .040, smoothstep(.35, .75, calm)) + .016 * calm2) * uChop;
  vec4 a = texture2D(uWave, p / 11.3 + vec2(.011, .006) * t), b = texture2D(uWave, mat2(.8, .6, -.6, .8) * p / 4.7 + vec2(-.018, .014) * t);
  vec2 s = a.xy * .55 + (b.xy * mat2(.8, .6, -.6, .8)) * .55; float var = .3 * max(0., a.z - dot(a.xy, a.xy)) + .3 * max(0., b.z - dot(b.xy, b.xy));
  ${T.layers > 2 ? 'vec4 c = texture2D(uWave, mat2(-.28, .96, -.96, -.28) * p / 1.45 + vec2(.05, -.032) * t); s += (c.xy * mat2(-.28, .96, -.96, -.28)) * .42; var += .18 * max(0., c.z - dot(c.xy, c.xy));' : 'var += .18;'}
  s *= amp; var = var * amp * amp + 9e-5 * uChop; vec2 sM = (a.xy * .55 + (b.xy * mat2(.8, .6, -.6, .8)) * .30) * amp, s0 = s;
  float spark = 0.;
  if (uRain > .001) { float near = smoothstep(.16, .02, foot); if (near > 0.) { vec4 r = rainLayer(p, t, .62, 1.) + rainLayer(p * mat2(.8, .6, -.6, .8), t, .93, 2.) + rainLayer(p * mat2(.28, .96, -.96, .28), t, .43, 3.); s += r.xy * .17 * near; spark = r.z * near; } var += uRain * .0011 * (1. - near * .8); }
  if (uRipO.w > .5) { vec2 u = (p - uRipO.xy) * uRipO.z; if (all(lessThan(abs(u - .5), vec2(.495)))) { float e = .75 / ${T.sim}., m = 2. * e / uRipO.z; vec2 g = vec2(textureLod(uRip, u + vec2(e, 0.), 0.).r - textureLod(uRip, u - vec2(e, 0.), 0.).r, textureLod(uRip, u + vec2(0., e), 0.).r - textureLod(uRip, u - vec2(0., e), 0.).r) / m; g /= 1. + length(g) * 1.6; s += g * 1.15; } }
  sM += (s - s0) * .8; vec3 N = normalize(vec3(-s.x, 1., -s.y)); float nv0 = max(-V.y, 0.), nv = max(dot(N, -V), 0.); nv = mix(nv, max(nv, .5 * nv0), .5); float F = .024 + .976 * pow(1. - clamp(sqrt(nv * nv + var * 1.5), 0., 1.), 5.); F = clamp(F * mix(1.25, 1., F) + .018, 0., 1.) * uMirror;

  // the mirror
  vec2 az = normalize(V.xz + 1e-5), cr = vec2(-az.y, az.x); vec3 R = reflect(V, N); R.y = max(R.y, .015); R = normalize(R); vec3 refl = vec3(0.); float hitL = 1e4;
  if (uHasRefl > .5) {
    ${T.taps ? `vec4 q0 = uReflVP * vec4(vW, 1.); vec2 u0 = q0.xy / q0.w * .5 + .5; float id = 0.; for (int i = 0; i < 5; i++) { vec2 k = u0 + vec2(i == 1 ? 1. : i == 2 ? -1. : 0., i == 3 ? 1. : i == 4 ? -1. : 0.) * 3.5 / uReflRes; float z = textureLod(uReflD, k, 0.).r; vec4 h = uReflInv * vec4(k * 2. - 1., uRev > .5 ? max(z, 1e-9) : z * 2. - 1., 1.); id += 1. / clamp(length(h.xyz / h.w - vW), .15, 260.); } float d = 5. / id;
    float sig = sqrt(var) * 1.9, j = ign(gl_FragCoord.xy) - .5, W = 0.; vec2 pu = u0, uv; vec3 acc = vec3(0.);
    for (int i = 0; i < ${T.taps}; i++) { float x = ((float(i) + .5 + j * .9) / ${T.taps}. * 2. - 1.) * 2.4, w = exp(-x * x * .9) + .035, y = (fract(float(i) * .618 + .3) - .5) * 1.8; vec2 o = s + (az * x + cr * y) * sig; vec3 r = reflect(V, normalize(vec3(-o.x, 1., -o.y))); r.y = max(r.y, .004);
      if (i == 0) { vec4 c = uReflVP * vec4(vW + reflect(V, normalize(vec3(-(o - az * 4.8 / ${T.taps}. * sig).x, 1., -(o - az * 4.8 / ${T.taps}. * sig).y))) * d, 1.); pu = c.xy / c.w * .5 + .5; }
      acc += mirrorAt(vW, r, d, pu, uv) * w; W += w; pu = uv; }
    refl = acc / W;` : ''}
  } else {
    refl = hazeColor(R) * .55;
    ${T.taps ? '' : `if (uHasGrab > .5) { mat4 vp = projectionMatrix * viewMatrix; float st = .35, j = .75 + .5 * ign(gl_FragCoord.xy), l = 0.; vec3 r2 = reflect(V, normalize(vec3(-sM.x - s.x * .25, 1., -sM.y - s.y * .25))); r2.y = max(r2.y, .015) + .5 * sqrt(var); r2 = normalize(r2); // a short march through the frame: enough for walls, posts and lamps
      for (int i = 0; i < 12; i++) { l += st * j; j = 1.; vec4 c = vp * vec4(vW + r2 * l, 1.); vec2 uv = c.xy / c.w * .5 + .5; if (any(greaterThan(abs(uv - .5), vec2(.5)))) break; float z = viewZ(textureLod(uGrabD, uv, 0.).r); if (z < c.w && c.w - z < st * 1.6 + .4) { vec2 q = smoothstep(vec2(.5), vec2(.40), abs(uv - .5)); vec2 px = vec2(1.2, 2.6) / uRes; vec3 g = dimmed(uv + px) + dimmed(uv - px) + dimmed(uv + vec2(px.x, -px.y)) + dimmed(uv - vec2(px.x, -px.y)); refl = mix(refl, g * .25, q.x * q.y); hitL = l; break; } st *= 1.42; } }`}
  }
  vec3 pool = vec3(0.), sub = vec3(0.);
  // No mirror pass: each lamp near by is drawn as the streak it would make. The slope a ripple needs to throw its light at the
  // eye is compared with the slope that is there; whatever the pixel cannot resolve widens the streak instead of sparkling.
  if (uHasRefl < .5) for (int i = 0; i < ${MAX_LAMP}; i++) { vec3 k = uLampC[i]; if (k.r + k.g + k.b < .001) continue; vec3 o = uLampP[i].xyz - vW; float d = length(o); if (o.y < -.05) { if (d < 9.) { float bb = dot(o, V), h = sqrt(max(d * d - bb * bb, 0.) + .012), w = max(0., 1. - h / 3.6); sub += k * w * w * exp(-uAbsorb / uClarity * d * .55) * (1.5708 + atan(bb / h)) / h * .026; } continue; } vec3 hv = o / d - V; vec2 ds = -hv.xz / max(hv.y, .02) - mix(sM, s, .30); vec2 q = vec2(dot(ds, az), dot(ds, cr)), gx = dFdx(ds), gy = dFdy(ds);
    float rr = uLampP[i].w / d; rr *= rr * .20; float v0 = var * 1.1 + rr, fw = min((dot(gx, gx) + dot(gy, gy)) * .5, .02), va = v0 * 3.2 + fw, vc = v0 * .95 + rr + fw, seen = smoothstep(.0, .12, o.y) * (1. - smoothstep(hitL * 1.08 + .5, hitL * 1.3 + 1.6, d));
    float ex = .5 * (q.x * q.x / va + q.y * q.y / vc); refl += k * vec3(1., .82, .62) * (exp(-ex) + .10 * exp(-ex * .22)) * (v0 + rr) / (v0 + rr + fw * .6) * seen * 4.2 / (1. + d * d * .0012); }
  // light round the lamps, seen in the mirror
  for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 k = uGlowC[i]; if (k.r + k.g + k.b < .001) continue; vec3 o = uGlowP[i].xyz - vW; float d2 = dot(o, o);
    if (o.y > -.05) { float bb = dot(o, R), h = sqrt(max(d2 - bb * bb, 0.) + .02 + d2 * var * 2.), w = max(0., 1. - h / uGlowP[i].w); refl += k * w * w * (1.5708 + atan(bb / h)) / h * .0036;
      pool += k / (.5 + d2) * max(0., 1. - d2 / 90.); }
    else if (uHasRefl > .5) { float bb = dot(o, V), h = sqrt(max(d2 - bb * bb, 0.) + .012), w = max(0., 1. - h / (uGlowP[i].w * 1.6)); sub += k * w * w * exp(-uAbsorb / uClarity * sqrt(d2) * .55) * (1.5708 + atan(bb / h)) / h * .020; } }

  // what lies below
  vec3 under = uDeep; float shore = 0.;
  if (uHasGrab > .5) {
    vec2 uv = gl_FragCoord.xy / uRes; float zw = dot(V, uCamF) * dist, z0 = viewZ(texelFetch(uGrabD, ivec2(gl_FragCoord.xy), 0).r), th0 = max(z0 / zw - 1., 0.) * dist, dep0 = th0 * -V.y;
    vec2 off = vec2(dot(s, cr), dot(s, az) * .6) * min(dep0, 1.6) * .85 / max(dist, .6) * vec2(uRes.y / uRes.x, 1.); vec2 u2 = clamp(uv + off, .001, .999); float z2 = viewZ(textureLod(uGrabD, u2, 0.).r); if (z2 < zw * 1.0005) { u2 = uv; z2 = z0; }
    float th = max(z2 / zw - 1., 0.) * dist, dep = th * max(-V.y, .02); vec3 B = vW + V * th;
    vec3 e = texture2D(uGrab, u2).rgb; e = min(e, vec3(60.));
    float ca = min(texture2D(uNoise, B.xz * .23 + vec2(.021, .013) * t).b, texture2D(uNoise, B.xz * .29 - vec2(.017, .024) * t + .37).b); e *= mix(1., .62 + 2.1 * smoothstep(.45, .92, ca), .75 * smoothstep(.05, .5, dep) * exp(-dep * .22) * smoothstep(60., 20., dist));
    float path = min(th, 40.) * .55 + dep * .75; vec3 tr = exp(-uAbsorb / uClarity * path); vec3 murk = uDeep;
    ${T.mip ? 'float sc = smoothstep(.1, 2.5, path); vec3 g = textureLod(uGrab, u2, 3.5).rgb * .4 + textureLod(uGrab, u2, 5.).rgb * .35 + textureLod(uGrab, u2, 6.3).rgb * .3; e = mix(e, textureLod(uGrab, u2, min(2.2, path * .28)).rgb, sc * .7); murk += max(g - .02, 0.) * vec3(.20, .23, .20) * sc;' : ''}
    under = e * tr + murk * (1. - tr); shore = smoothstep(.055, .0, dep0) * smoothstep(40., 8., dist);
  }
  under += sub + pool * vec3(.55, .62, .5) * .020;
  vec3 col = mix(under, refl, F); col += (uHazeCol * 1.2 + pool * .05) * (shore * smoothstep(.3, .8, calm2) * .45 + spark * .9);
  col = mix(col, hazeColor(V), hazeAmount(cameraPosition, vW)); gl_FragColor = vec4(max(col, 0.), 1.);
}`;

export function makeWater(mesh, ctx, opts = {}) {
  const box = new THREE.Box3().setFromObject(mesh), ud = mesh.userData || {}, o = { rain: 0, chop: 1, clarity: 1, reflect: 1, deep: [.0035, .0095, .0115], absorb: [.35, .27, .35], ...pick(ud), ...(ctx.water || {}), ...opts }, level = o.level !== undefined ? o.level : (box.min.y + box.max.y) / 2;
  const name = o.quality || tierOf(ctx.quality), list = hubs.get(ctx.scene) || []; hubs.set(ctx.scene, list); let H = list.find((h) => Math.abs(h.level - level) < .03 && h.name === name); if (!H) { H = new Hub(ctx, level, name); H.seen = true; list.push(H); } hook(ctx.scene);
  const lm = o.lamps || ctx.lamps; if (lm) H.lamps = lm; H.meshes.push(mesh); const u = { ...H.u, uWave: { value: waves(ctx.renderer) }, uNoise: G.uNoise, uTime: G.uTime, uAmb: G.uAmb, uHaze: G.uHaze, uHazeCol: G.uHazeCol, uZenCol: G.uZenCol, uStorm: G.uStorm, uFlash: G.uFlash, uRain: { value: o.rain }, uChop: { value: o.chop }, uClarity: { value: o.clarity }, uMirror: { value: o.reflect }, uDeep: { value: new THREE.Vector3(...o.deep) }, uAbsorb: { value: new THREE.Vector3(...o.absorb) } };
  const mat = new THREE.ShaderMaterial({ name: 'water', uniforms: u, transparent: true, blending: THREE.NoBlending, depthWrite: true, side: THREE.DoubleSide, toneMapped: false, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: FRAG(H.tier) });
  const oldMat = mesh.material; mesh.material = mat; mesh.renderOrder = -10; mesh.castShadow = mesh.receiveShadow = false; const old = mesh.onBeforeRender;
  mesh.onBeforeRender = (r, sc, cam) => { if (cam === ctx.camera) H.prepare(r, sc, cam); };
  const first = H.meshes[0] === mesh, P = (p) => (p.isObject3D ? new THREE.Vector3().setFromMatrixPosition(p.matrixWorld) : p);
  return {
    mesh, material: mat, level, hub: H,
    update(dt) { if (H.meshes[0] === mesh) H.update(dt); },
    splash(p, k = 1, r = .28) { p = P(p); H.rip.touch(p.x, p.z, r, .12 * k); },
    touch(p, r = .3, k = .02) { p = P(p); H.rip.touch(p.x, p.z, r, k); },
    // the stream of light sheds small drops where it passes low over the water
    pour(a, b, dt = 1 / 60) { H.pt = (H.pt || 0) + dt * 16; while (H.pt > 1) { H.pt--; const f = Math.random(), y = a.y + (b.y - a.y) * f - level; if (y < 0 || y > 2.2) continue; H.rip.touch(a.x + (b.x - a.x) * f + (Math.random() - .5) * .25, a.z + (b.z - a.z) * f + (Math.random() - .5) * .25, .11 + Math.random() * .08, .035 * (1 - y / 2.4)); } },
    follow(obj, { radius = .5 } = {}) { const f = { o: obj, radius, p: new THREE.Vector3(), y: null, x: 0, z: 0 }; H.followers.push(f); return () => { H.followers = H.followers.filter((q) => q !== f); }; },
    set(q) { if (q.rain !== undefined) u.uRain.value = q.rain; if (q.chop !== undefined) u.uChop.value = q.chop; if (q.clarity !== undefined) u.uClarity.value = q.clarity; if (q.reflect !== undefined) u.uMirror.value = q.reflect; if (q.mirrorPass !== undefined) H.reflect = q.mirrorPass; if (q.mirror !== undefined) H.tier.refl = q.mirror; if (q.mirrorSkip !== undefined) { H.skip = q.mirrorSkip; H.scanT = 0; } if (q.lamps !== undefined) H.lamps = q.lamps; if (q.deep) u.uDeep.value.set(...q.deep); if (q.absorb) u.uAbsorb.value.set(...q.absorb); },
    dispose() { mesh.material = oldMat; mesh.onBeforeRender = old; mat.dispose(); H.meshes = H.meshes.filter((m) => m !== mesh); if (!H.meshes.length) { H.dispose(); hubs.set(ctx.scene, (hubs.get(ctx.scene) || []).filter((h) => h !== H)); } },
    first,
  };
}
const pick = (u) => { const o = {}; for (const k of ['rain', 'chop', 'clarity', 'reflect', 'level', 'deep', 'absorb']) if (u[k] !== undefined) o[k] = u[k]; return o; };
