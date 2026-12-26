// Reflections of the real place. A small cube picture of the surroundings is taken from where the robot stands, one face at a time over a few frames,
// filtered into the levels three.js reads for each roughness, and faded in over the last one. It is taken again when the robot has moved on or the lamps have changed,
// so puddles, brass and glass show the street, the sky and whatever has been lit.
//   const env = makeEnvmap(zone, ctx)   ctx as for the water. Call it once at zone load, after everything is warm: it takes the first picture at once and puts itself in zone.live.
//   env.refresh()                       take a new picture soon (it notices lamps, chains, gates and z.dawn by itself)
// The roughest level stays that of the stand-in room, because three.js reads diffuse light from it: how bright the stone is does not depend on where the picture was taken.
import * as THREE from 'three';
import { G, clamp, smooth } from './glsl.js';

const TIER = { low: { size: 64, every: 4, fade: 6, move: 16, far: 60 }, med: { size: 128, every: 2, fade: 12, move: 8, far: 110 }, high: { size: 256, every: 1, fade: 18, move: 6, far: 160 } };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MAX = 256, LEVELS = 6;
const vert = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const quad = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: vert, fragmentShader });
// one broken pixel would spread over every level, and one very bright one would sparkle in every puddle
// a little of the stand-in room, blurred, keeps metal from going black at night
const CLEAN = 'varying vec3 d; uniform samplerCube t, base; uniform vec2 g; void main(){ vec3 c = textureLod(t, d, 0.).rgb; c = min(max(c, vec3(0.)), vec3(60.)) * g.x + textureLod(base, d, 3.6).rgb * g.y; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * min(1., 14. / max(m, 1e-4)), 1.); }';
const MIX = 'varying vec3 d; uniform samplerCube a, b; uniform vec2 k; void main(){ vec3 n = normalize(d); gl_FragColor = vec4(mix(textureLod(a, n, k.y).rgb, textureLod(b, n, k.y).rgb, k.x), 1.); }';
// light spread as a surface of this roughness spreads it, read from the level whose texels match each sample
const GGX = `varying vec3 d; uniform samplerCube t; uniform float r, size; const int N = 40;
  void main(){ vec3 n = normalize(d); if (r < .001) { gl_FragColor = vec4(textureLod(t, n, 0.).rgb, 1.); return; }
    float a = r * r, a2 = a * a; vec3 u = abs(n.z) < .999 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), T = normalize(cross(u, n)), B = cross(n, T), c = vec3(0.); float w = 0.;
    float bias = log2(size) + .5 * log2(6. / (float(N) * a2 * a2)) + .5 + log2(a2);
    for (int i = 0; i < N; i++) { float x = (float(i) + .5) / float(N), q = 1. / (1. - x + a2 * x), nl = (1. - x - a2 * x) * q; if (nl <= 0.) continue; float p = float(i) * 2.39996323, s = 2. * a * sqrt(x * (1. - x)) * q; vec3 L = n * nl + (T * cos(p) + B * sin(p)) * s;
      c += textureLod(t, L, max(0., log2(q) + bias)).rgb * nl; w += nl; }
    gl_FragColor = vec4(c / max(w, 1e-4), 1.); }`;

const cube = (size, mips, depth) => { const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: depth, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }); return rt; };

export function makeEnvmap(z, ctx) {
  const g = z.game, r = ctx.renderer, sc = ctx.scene, T = TIER[ctx.quality.name] || TIER.high, pm = g.pm, draw = pm._cubeMapGenerator;
  pm._cubeSize = MAX; const A = [pm._allocateTarget(), pm._allocateTarget()], out = pm._allocateTarget(), raw = cube(T.size, false, true), src = cube(T.size, true, false), cam = new THREE.CubeCamera(.12, T.far, raw), P = V(), at = V(1e9, 0, 0), lo = V(), hi = V();
  const mClean = quad({ t: { value: raw.texture }, base: { value: g.baseEnv }, g: { value: new THREE.Vector2(1.6, .35) } }, CLEAN), mGGX = quad({ t: { value: src.texture }, r: { value: 0 }, size: { value: T.size } }, GGX), mMix = quad({ a: { value: null }, b: { value: null }, k: { value: new THREE.Vector2() } }, MIX);
  const mixTo = (rt, a, b, k, l) => { const u = mMix.uniforms; u.a.value = a; u.b.value = b; u.k.value.set(k, l); draw.render(rt, l, mMix); };
  const rough = (l) => 1 - Math.sqrt(1 - l / (LEVELS - 1)), box = { p: V(), a: V(), b: V(), p1: V(), a1: V(), b1: V() };
  let now = 0, step = -1, wait = 0, dirty = false, since = 0, sig = '', first = true, t = 0; const self = { out, raw, faces: 0, shots: 0, gain: mClean.uniforms.g.value };

  // what must not be in the picture: whatever moves, and whatever only makes sense from the player's own eyes
  let hide = [], own = []; const collect = () => { hide = []; own = [z.hatchL]; for (const q of [g.robot.g, g.pet.g]) q.traverse((o) => { if (o.isLight) own.push(o); }); if (g.robot.spot && !own.includes(g.robot.spot)) own.push(g.robot.spot); const add = (o) => { if (o && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) hide.push([o, o.layers.mask]); }, all = (o) => o && o.traverse && o.traverse(add); all(g.robot.g); all(g.pet.g); all(g.dust && g.dust.m); all(g.pourFx && g.pourFx.pts); all(g.pourFx && g.pourFx.rib); all(g.sky.bolt); z.waters.forEach(add); if (z.beam) all(z.beam.o); sc.traverse((o) => { if (o.userData.noReflect) all(o); }); };
  const face = (i) => {
    const was = own.map((l) => l.intensity), fl = G.uFlash.value.w, au = r.shadowMap.autoUpdate, ac = r.autoClear, rt = r.getRenderTarget(), bg = sc.background, need = r.shadowMap.needsUpdate;
    for (const e of hide) { e[1] = e[0].layers.mask; e[0].layers.mask = 0; } own.forEach((l) => { l.intensity = 0; }); G.uFlash.value.w = 0; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; r.autoClear = true;
    try { r.setRenderTarget(raw, i); r.render(sc, cam.children[i]); self.calls = r.info.render.calls; self.tris = r.info.render.triangles; } finally { for (const [o, m] of hide) o.layers.mask = m; own.forEach((l, j) => { l.intensity = was[j]; }); G.uFlash.value.w = fl; r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = need; r.autoClear = ac; sc.background = bg; r.setRenderTarget(rt); } self.faces++;
  };
  const filter = (l) => { const rt = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; if (l < 0) draw.render(src, 0, mClean); else { mGGX.uniforms.r.value = rough(l); draw.render(A[1 - now], l, mGGX); } r.autoClear = ac; r.setRenderTarget(rt); };
  const fade = (k) => { const rt = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; for (let l = 0; l < LEVELS - 1; l++) mixTo(out, A[now].texture, A[1 - now].texture, k, l); r.autoClear = ac; r.setRenderTarget(rt); G.uProbeP.value.set(0, 0, 0, 1); const m = (o, a, b) => o.lerpVectors(a, b, k); m(P, box.p, box.p1); G.uProbeP.value.set(P.x, P.y, P.z, 1); m(G.uProbeA.value, box.a, box.a1); m(G.uProbeB.value, box.b, box.b1); };

  // how far things are from the middle of the picture, so a reflection lies where the thing stands
  const reach = (o, d, max) => { if (z.vox) { const h = z.vox.s * .7; for (let s = .5; s < max; s += h) if (z.vox.get(o.x + d.x * s, o.y + d.y * s, o.z + d.z * s)) return s; return max; } const q = z.col.ray(o.x, o.y, o.z, d.x, d.y, d.z, max); return q ? q.d : max; };
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const measure = (o) => {
    const side = (x, w) => mid([-.5, -.25, 0, .25, .5].map((q) => reach(o, V(x - w * q, .22, w + x * q).normalize(), 46) / Math.hypot(1, q))), up = mid([[0, 0], [.25, 0], [-.25, 0], [0, .25], [0, -.25]].map(([x, w]) => reach(o, V(x, 1, w).normalize(), 34))), dn = z.col.ground(o.x, o.y, o.z, 6);
    lo.set(o.x - side(-1, 0), dn ? dn.y : o.y - 3, o.z - side(0, -1)); hi.set(o.x + side(1, 0), o.y + (up > 33 ? 90 : up), o.z + side(0, 1)); self.box = [lo.clone(), hi.clone()];
  };
  const place = () => { // above the robot, a little away from any lamp it stands beside
    const p = g.player.p, h = z.col.ray(p.x, p.y + .5, p.z, 0, 1, 0, 1.9), o = V(p.x, p.y + .5 + Math.min(1.35, h ? h.d - .3 : 1.35), p.z); for (const n in z.light) { const L = z.light[n], x = o.x - L.p.x, w = o.z - L.p.z, d = Math.hypot(x, w); if (d < 1.7 && Math.abs(o.y - L.p.y) < 2.5) { const k = 1.7 - d, dx = x / (d || 1), dz = w / (d || 1); if (!z.col.ray(o.x, o.y, o.z, dx, 0, dz, k + .3)) { o.x += dx * k; o.z += dz * k; } } } return o;
  };
  const begin = () => { const o = place(); if (!Number.isFinite(o.x + o.y + o.z)) { dirty = false; since = t; return; } at.copy(g.player.p); cam.position.copy(o); cam.updateMatrixWorld(true); if (cam.coordinateSystem !== r.coordinateSystem) { cam.coordinateSystem = r.coordinateSystem; cam.updateCoordinateSystem(); } cam.updateMatrixWorld(true); collect(); measure(o); box.p1.copy(o); box.a1.copy(lo); box.b1.copy(hi); dirty = false; since = t; step = 0; self.shots++; };
  const done = () => { now = 1 - now; box.p.copy(box.p1); box.a.copy(box.a1); box.b.copy(box.b1); step = -1; since = t; };
  const FACES = 6, FILT = LEVELS, last = FACES + FILT; // 6 faces, cleaning, 5 levels, then the fade
  const go = () => { if (step < FACES) face(step); else if (step < last) filter(step - FACES - 1); else { const k = (step - last + 1) / T.fade; fade(smooth(0, 1, k)); if (k >= 1) { done(); return; } } step++; };
  const all = () => { begin(); if (step < 0) return; for (let i = 0; i < last && step < last; i++) go(); fade(1); done(); };
  const lamps = () => { let n = 0, c = 0, q = 0; for (const k in z.light) if (z.light[k].lit) n++; for (const k in z.chains) for (const e of z.chains[k]) if (e.lit) c++; for (const k in z.gates) if (z.gates[k].done) q++; return `${n}|${Math.ceil(c / 6)}|${q}`; };

  self.refresh = () => { dirty = true; };
  self.now = all;
  // whatever goes wrong while the picture is taken must not stop the game's own frame: give up on this picture, and after the third time on all of them
  let fails = 0; self.update = (dt) => { if (fails > 2) return; try { tick(dt); } catch (e) { fails++; step = -1; dirty = false; since = t; console.warn('[envmap]', e); } };
  const tick = (dt) => {
    t += dt; G.uProbeP.value.w = sc.environment === out.texture ? 1 : 0; if (g.takeover || z.dawn || sc.environment !== out.texture) return; if (++wait < (step >= last ? Math.min(2, T.every) : T.every)) return; wait = 0;
    if (step >= 0) { go(); return; } const s = lamps(); if (s !== sig) { sig = s; dirty = true; since = Math.max(since, t - .3); }
    const p = g.player.p, d = Math.hypot(p.x - at.x, p.z - at.z) + Math.abs(p.y - at.y) * 1.5; if (d > T.move * 4) { begin(); return; } if ((dirty && t - since > 1.3) || d > T.move) begin();
  };
  self.dispose = () => { for (const q of [...A, out, raw, src]) q.dispose(); for (const m of [mClean, mGGX, mMix]) m.dispose(); G.uProbeP.value.w = 0; if (sc.environment === out.texture) sc.environment = g.baseEnv; };

  const base = () => { const rt = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; for (const q of [...A, out]) mixTo(q, g.baseEnv, g.baseEnv, 0, LEVELS - 1); r.autoClear = ac; r.setRenderTarget(rt); }, ready = () => { sc.environment = out.texture; g.realEnv = true; z.live.push(self); };
  // ctx.later: the caller takes the first picture itself, a step at a time (js/slice.js), after building the shaders of self.mats
  self.mats = [mClean, mGGX, mMix]; self.first = function* () { base(); yield 'gpu'; sig = lamps(); begin(); for (let i = 0; step >= 0 && i < last; i++) { go(); yield 'gpu'; } if (step >= 0) { fade(1); done(); } ready(); };
  if (!ctx.later) { base(); sig = lamps(); all(); ready(); } void first; void clamp; return self;
}
