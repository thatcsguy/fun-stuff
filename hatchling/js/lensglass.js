// The great lens of the storm tower: thick green lighthouse glass that splits what shines through it, and throws bars of
// light round the room.
//
//   const lens = makeLensGlass(mesh, ctx, opts)     ctx = { renderer, scene, camera, quality [, stage] }; call while loading
//   lens.update(dt, t)                              every frame, before the scene is rendered
//   lens.flash(amount)                              a strike: 0..1 and a little over; lightning in G.uFlash is picked up by itself
//   lens.set({ warm, bars, auto })                  warm: strength of the steady lamp-lit bars (0 off; left alone it follows the
//                                                   lamps near the lens); bars: strength of all bars; auto false: ignore G.uFlash
//   opts: windows  the openings light comes in by, [{ p: Vector3, r }]; left out: six round ones, as in the tower's lens room
//         room     root of what the bars fall on (the scene), or false for none; reach (13) how far from the lens they fall; radius of the room (found from the windows)
//
// How it works. Nothing is rendered twice. A ray bent into the glass is followed into a sketch of the room made of the round
// openings, the lamps and the lightning, once for red, green and blue with their own refraction, so every prism holds a small
// stretched picture of the windows with coloured edges. The bars are worked out in the room's own materials from the angle at
// which a surface sees the lens, so they bend over ribs and floor as light would.
import * as THREE from 'three';
import { G, patch, damp, clamp } from './glsl.js';

const MAX_WIN = 8, MAX_GLOW = 10;
const NOISE = 'uniform sampler2D uLgNoise;';
const BARS = /* glsl */`
uniform vec4 uLgC, uLgF, uLgPh; uniform vec3 uLgWarm; // uLgPh: slow time, flash time, radius of the room, height of its floor
// one family of bars at angle ph above the lens, az round it; colours part a little
vec3 lgSet(float az, float ph, float n, float spin, float f, float pw, float split){ vec3 x = ph * f + n * 1.5 + .16 * cos(az * 8. + spin) + vec3(-split, 0., split); vec3 c = .5 + .5 * cos(6.2832 * x); return pow(c, vec3(pw)); }
vec3 lensBars(vec3 P, vec3 N){
  vec3 q = P - uLgC.xyz; float d = length(q); if (d > uLgC.w) return vec3(0.); float h = length(q.xz), in_ = smoothstep(uLgPh.z + .5, uLgPh.z, h) * smoothstep(uLgPh.w - .5, uLgPh.w - .2, P.y); if (in_ <= 0.) return vec3(0.); float az = atan(q.z, q.x), ph = atan(q.y, h); vec3 L = q / d; float nl = clamp(.12 - dot(N, L), 0., 1.); if (nl < .01) return vec3(0.);
  float n = (textureLod(uLgNoise, vec2(az * .3183, ph * .35) + vec2(uLgPh.x * .013, uLgPh.x * .021), 3.).r - .5) * .30, n2 = smoothstep(.25, .75, textureLod(uLgNoise, vec2(az * .6366 - uLgPh.x * .02, ph * .8), 2.).b);
  float panel = smoothstep(.02, .30, abs(sin(az * 4. + uLgPh.y * .15))), bull = exp(-ph * ph * 5.), fall = in_ * smoothstep(uLgC.w, uLgC.w * .6, d) * nl * panel * (.35 + .9 * n2);
  vec3 c = vec3(0.);
  if (uLgF.w > .004) { float to = dot(normalize(q.xz + 1e-4), normalize(uLgF.xz + 1e-4)); vec3 b = lgSet(az, ph + uLgPh.y * .10, n, uLgPh.y, 5.2, 10., .030) * 1.1 + lgSet(az, ph - uLgPh.y * .16 + az * .3080, n * 1.6, -uLgPh.y * 1.7, 3.1, 30., .022) * 1.7; c += b * vec3(.70, .84, 1.) * uLgF.w * (.35 + .9 * smoothstep(.2, -.9, to) + .5 * smoothstep(.8, 1., to)) * (.55 + bull); }
  if (uLgWarm.r > .002) { vec3 b = lgSet(az, ph + .02 * sin(uLgPh.x * .7), n * .8, uLgPh.x * .25, 4.4, 9., .024) + lgSet(az, ph + az * .2076 + uLgPh.x * .012, n, -uLgPh.x * .2, 2.3, 26., .018) * .8; c += b * uLgWarm * (.5 + bull); }
  return c * fall;
}`;
const FRAG = (low) => /* glsl */`precision highp float; varying vec3 vP, vN; ${NOISE}
uniform vec4 uWin[${MAX_WIN}], uLgF, uLgC; uniform int uWinN; uniform vec4 uLgGlowP[${MAX_GLOW}]; uniform vec3 uLgGlowC[${MAX_GLOW}], uSkyLo, uSkyHi; uniform float uBack, uK, uEnvK; uniform samplerCube uEnv; uniform vec4 uProbeP; uniform vec3 uProbeA, uProbeB;
// the room itself, as js/envmap.js last saw it, looked up from where the glass is
vec3 seen(vec3 P, vec3 d){ vec3 p = clamp(P, uProbeA + .05, uProbeB - .05), i = 1. / (d + step(abs(d), vec3(1e-4)) * 1e-4), t = max((uProbeA - p) * i, (uProbeB - p) * i); vec3 q = p - uProbeP.xyz + d * max(0., min(min(t.x, t.y), t.z)); return clamp(textureLod(uEnv, q, .4).rgb - textureLod(uEnv, q, 4.).rgb * .92, vec3(0.), vec3(6.)); } // only what stands out of the general light: lamps, brass, the edges of the windows
vec3 room(vec3 P, vec3 d){
  vec4 g = textureLod(uLgNoise, vec2(atan(d.z, d.x) * .3183, d.y * .9 + P.y * .04), 3.); float band = smoothstep(.30, .72, g.r); vec3 c = uSkyLo * mix(.06, .40, smoothstep(-.6, .7, d.y)) * (.25 + 1.6 * band) + vec3(.10, .13, .16) * uLgF.w * band * band; vec3 F = normalize(uLgF.xyz); float to = max(dot(d, F), 0.);
  for (int i = 0; i < ${MAX_WIN}; i++) { if (i >= uWinN) break; vec3 o = uWin[i].xyz - P; float D = length(o), s = sqrt(max(2. - 2. * dot(d, o / D), 0.)), R = uWin[i].w / D, w = smoothstep(R * 1.04, R * .80, s); if (w > 0.) c += w * (mix(uSkyLo, uSkyHi, clamp(.5 - d.y, 0., 1.)) * 2.6 + vec3(.60, .74, 1.) * uLgF.w * (.6 + 2.6 * to * to * to)); }
  for (int i = 0; i < ${MAX_GLOW}; i++) { vec3 k = uLgGlowC[i]; if (k.r + k.g + k.b < .001) continue; vec3 o = uLgGlowP[i].xyz - P; float D2 = dot(o, o), x = 1. - dot(d, o) * inversesqrt(D2); c += k * (exp(-x * (30. + 14. * D2)) * 7. + exp(-x * 9.) * .22) / (1. + .05 * D2); }
  return c;
}
void main(){
  vec3 V = normalize(vP - cameraPosition), N = normalize(vN); if (!gl_FrontFacing) N = -N; if (dot(N, V) > 0.) N = normalize(N - V * dot(N, V) * 1.02);
  // hand-poured: a slow unevenness, and a few scratches and chips that catch light
  vec2 k = vec2(atan(vP.z - uLgC.z, vP.x - uLgC.x) * 3., vP.y); vec3 w = vec3(texture2D(uLgNoise, k * .31).r, texture2D(uLgNoise, k * .31 + .37).r, texture2D(uLgNoise, k.yx * .27 + .71).r) - .5; vec3 M = normalize(N + w * .16);
  float c = clamp(-dot(M, V), 0., 1.), F = .045 + .955 * pow(1. - c, 5.), thick = 1. / (c * .8 + .22); float edge = smoothstep(.05, .75, length(fwidth(N))) * (1. - smoothstep(.02, .10, fwidth(vP.y) + fwidth(vP.x)));
  vec3 rd = reflect(V, M), refl = room(vP, rd), a = refract(V, M, 1. / 1.47), b = refract(V, M, 1. / 1.52), e = refract(V, M, 1. / 1.575), O = normalize(vec3(vP.x - uLgC.x, 0., vP.z - uLgC.z));
  // out through the far face, which leans the other way: bends again and parts the colours further
  vec3 X = normalize(M * .55 + O * .25 * sign(dot(M, O) + .001)); a = normalize(a - X * .45 * dot(a, X)); b = normalize(b - X * .52 * dot(b, X)); e = normalize(e - X * .60 * dot(e, X));
  ${low ? 'vec3 mid = room(vP, b); vec3 refr = mid; { vec3 r1 = room(vP, a); refr.r = r1.r; refr.b = mix(mid.b, 2. * mid.b - r1.b, .6); refr = max(refr, 0.); }' : 'vec3 refr = vec3(room(vP, a).r, room(vP, b).g, room(vP, e).b);'}
  if (uEnvK > .01) { refl += seen(vP, rd) * uEnvK * 1.6; refr += seen(vP, b) * uEnvK * .16; }
  vec3 green = exp(-vec3(1.05, .16, .46) * thick * .42); float sp = dot(b, normalize(uLgF.xyz)); vec3 fan = exp(-pow((vec3(sp) - vec3(.80, .845, .89)) * 11., vec3(2.))) * uLgF.w;
  vec3 col = refl * F * 1.25 + refr * (1. - F) * green * .80 + (uSkyHi * .16 + vec3(.08, .11, .13) * uLgF.w) * vec3(.10, .30, .22) * thick * .42 + fan * vec3(1., .9, 1.1) * .8 * (.4 + F) + (uSkyHi * .5 + refr * .35 + vec3(.5, .65, .8) * uLgF.w) * edge * .8;
  float chip = smoothstep(.80, .95, texture2D(uLgNoise, k * vec2(3.7, 6.3)).b * .6 + texture2D(uLgNoise, k * 13.7).a * .4); col += (refr * .5 + uSkyHi * .3) * chip * .28;
  float al = clamp(mix(.24, .92, F) + .12 * (thick - 1.) + edge * .25, 0., .95); col /= 1. + .45 * min(uLgF.w, 1.) * max(col.r, max(col.g, col.b)); gl_FragColor = vec4(min(col, vec3(24.)) * uBack * uK, al * mix(.75, 1., uBack));
}`;
const tierOf = (q) => { const n = typeof q === 'string' ? q : q && (q.name || q.id); if (n === 'low' || n === 'med' || n === 'high') return n; if (q && q.msaa !== undefined) return q.msaa >= 4 ? 'high' : q.msaa > 0 ? 'med' : 'low'; return 'med'; };

export function makeLensGlass(mesh, ctx, opts = {}) {
  const tier = tierOf(opts.quality || ctx.quality), stage = ctx.stage || (ctx.game && ctx.game.stage), box = new THREE.Box3().setFromObject(mesh), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), reach = opts.reach || 13;
  // the tower: openings 60 degrees apart, 4.9 m above the floor the lens stands on, 9.6 m from its axis
  const win = opts.windows || Array.from({ length: 6 }, (_, i) => { const a = (-36 + 60 * i) * Math.PI / 180; return { p: new THREE.Vector3(c.x + Math.cos(a) * 9.6, box.min.y + 4.4, c.z - Math.sin(a) * 9.6), r: 2.5 }; });
  const glowP = stage && stage.glow ? stage.glow.pos : { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector4(0, 0, 0, 1)) }, glowC = stage && stage.glow ? stage.glow.col : { value: Array.from({ length: MAX_GLOW }, () => new THREE.Vector3()) };
  const U = { uLgNoise: { value: G.uNoise.value }, uLgC: { value: new THREE.Vector4(c.x, c.y, c.z, reach) }, uLgF: { value: new THREE.Vector4(1, .2, 0, 0) }, uLgWarm: { value: new THREE.Vector3() }, uLgPh: { value: new THREE.Vector4(0, 0, opts.radius || (win.length ? Math.hypot(win[0].p.x - c.x, win[0].p.z - c.z) + .4 : 99), box.min.y - .8) }, uWin: { value: Array.from({ length: MAX_WIN }, (_, i) => (win[i] ? new THREE.Vector4(win[i].p.x, win[i].p.y, win[i].p.z, win[i].r) : new THREE.Vector4())) }, uWinN: { value: Math.min(MAX_WIN, win.length) }, uLgGlowP: glowP, uLgGlowC: glowC, uSkyLo: { value: new THREE.Vector3() }, uSkyHi: { value: new THREE.Vector3() }, uK: { value: 1 }, uEnvK: { value: 0 }, uEnv: { value: null }, uProbeP: G.uProbeP, uProbeA: G.uProbeA, uProbeB: G.uProbeB };
  const make = (side, back) => new THREE.ShaderMaterial({ name: 'lens-glass', uniforms: { ...U, uBack: { value: back } }, side, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: FRAG(tier === 'low') });
  if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
  const old = mesh.material, order = mesh.renderOrder, front = make(THREE.FrontSide, 1), rear = make(THREE.BackSide, .62); mesh.material = front; mesh.renderOrder = 9; mesh.castShadow = mesh.receiveShadow = false; const far = new THREE.Mesh(mesh.geometry, rear); far.renderOrder = 8; far.name = 'lens_far_faces'; far.castShadow = false; far.userData.noRain = true; mesh.userData.noRain = true; mesh.add(far); let envK = 0;
  // while the room's picture is being taken the lens must not read the last one: it would see itself, brighter each time
  mesh.onBeforeRender = far.onBeforeRender = (r, sc, cam, geo, m) => { const u = m.uniforms && m.uniforms.uEnvK, k = cam === ctx.camera ? envK : 0; if (u && u.value !== k) { u.value = k; m.uniformsNeedUpdate = true; } };
  // the room takes the bars: every standard material that comes near the lens
  const lit = new Set(); if (opts.room !== false) { const B = new THREE.Box3(), R = new THREE.Sphere(c, reach); (opts.room || ctx.scene).traverse((o) => { if (!o.isMesh || o === mesh || o === far) return; for (const m of [].concat(o.material)) { if (!m || lit.has(m) || !m.isMeshStandardMaterial || m.transparent) continue; if (!o.isInstancedMesh && !o.isSkinnedMesh && !B.setFromObject(o).intersectsSphere(R)) continue; lit.add(m); } }); lit.forEach(light); }
  const me = { size: s.x * s.y * s.z }; if (opts.room !== false && (!owner || me.size > owner.size)) owner = me; // the largest lens lights the room, small ones only shine
  let f = 0, auto = opts.auto !== false, warm = null, bars = opts.bars ?? 1, wk = 0; const col = new THREE.Vector3();
  return {
    mesh, material: front, uniforms: U, get level() { return f; },
    flash(a = 1) { f = Math.max(f, a); U.uLgPh.value.y += .6 + Math.random() * 2; },
    set(q) { if (q.warm !== undefined) warm = q.warm; if (q.bars !== undefined) bars = q.bars; if (q.auto !== undefined) auto = q.auto; },
    update(dt) {
      const e = ctx.scene && ctx.scene.environment, live = e && e.isCubeTexture && G.uProbeP.value.w > .5; if (e && e.isCubeTexture) U.uEnv.value = e; envK = this.noEnv ? 0 : damp(envK, live ? 1 : 0, 2, dt); const g = G.uFlash.value, a = auto && g.w > 0 && g.w < 9 && Number.isFinite(g.x + g.y + g.z) ? g.w : 0; /* one bad number would stay in the glass for good */ if (a > f + .25) U.uLgPh.value.y += .6 + Math.random() * 2; f = Math.max(f * Math.exp(-dt * 5.5), a); if (f < .003) f = 0; U.uLgNoise.value = G.uNoise.value; if (a) U.uLgF.value.set(g.x, g.y, g.z, f); else U.uLgF.value.w = f; U.uLgPh.value.x += dt; U.uLgPh.value.y += dt * f * 2.6;
      const h = G.uHazeCol.value, z = G.uZenCol.value; U.uSkyLo.value.set(h.r, h.g, h.b).multiplyScalar(1.5); U.uSkyHi.value.set(z.r + h.r, z.g + h.g, z.b + h.b).multiplyScalar(1.4);
      let k = 0; col.set(0, 0, 0); glowP.value.forEach((p, i) => { const q = glowC.value[i], w = q.x + q.y + q.z; if (w < .001) return; const d = Math.hypot(p.x - c.x, p.z - c.z) + Math.max(0, Math.abs(p.y - c.y) - s.y / 2); if (d > 9) return; const e = 1 / (1 + d * d * .05); k += e * w; col.addScaledVector(q, e); }); if (warm !== null) { if (k < .001) col.set(1, .6, .28); k = Math.max(k, .001); col.multiplyScalar(warm / Math.max(col.x, .001)); } else col.multiplyScalar(.55);
      wk = damp(wk, bars, 3, dt); U.uLgWarm.value.x = damp(U.uLgWarm.value.x, col.x * wk, 3, dt); U.uLgWarm.value.y = damp(U.uLgWarm.value.y, col.y * wk, 3, dt); U.uLgWarm.value.z = damp(U.uLgWarm.value.z, col.z * wk, 3, dt); if (opts.room !== false && !owner) owner = me; if (owner === me) { BK.value = wk; LU.uLgNoise.value = G.uNoise.value; for (const k of ['uLgC', 'uLgF', 'uLgWarm', 'uLgPh']) LU[k].value.copy(U[k].value); }
    },
    dispose() { mesh.remove(far); mesh.onBeforeRender = () => {}; mesh.material = old; mesh.renderOrder = order; front.dispose(); rear.dispose(); if (owner === me) { owner = null; BK.value = 0; } },
  };
}
// one set for all bars, so a room kept in memory takes them from whichever lens is alive now
let owner = null; const BK = { value: 0 }, LU = { uLgNoise: { value: null }, uLgC: { value: new THREE.Vector4(0, 0, 0, 1) }, uLgF: { value: new THREE.Vector4(1, 0, 0, 0) }, uLgWarm: { value: new THREE.Vector3() }, uLgPh: { value: new THREE.Vector4() } }, litDone = new WeakSet();
function light(m) {
  if (litDone.has(m)) return; litDone.add(m); if (!m.userData.patched) patch(m); const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => { base.call(m, s, r); Object.assign(s.uniforms, LU); s.uniforms.uLgB = BK;
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uLgB; ${NOISE}\n${BARS}\nvoid main() {`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (uLgB > .001) { vec3 lb_ = lensBars(vWP, normalize((vec4(normal, 0.) * viewMatrix).xyz)) * uLgB; reflectedLight.directDiffuse += lb_ * (material.diffuseColor * .9 + .05); reflectedLight.directSpecular += lb_ * material.specularColorBlended * .5 * (1. - material.roughness * .7); }'); };
  m.customProgramCacheKey = () => key.call(m) + '-lens'; m.needsUpdate = true;
}
